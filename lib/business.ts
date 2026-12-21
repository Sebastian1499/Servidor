import { Prisma, SaleStatus } from '@prisma/client'
import { db } from '@/lib/db'
import type { CreateInventoryMovementInput } from '@/lib/validators/inventory'
import type { CreatePaymentInput, CreateSaleInput } from '@/lib/validators/sale'

export class BusinessError extends Error {
  constructor(message: string, public readonly status = 400) {
    super(message)
  }
}

const decimal = (value: number | Prisma.Decimal) => new Prisma.Decimal(value)
const maxMoney = new Prisma.Decimal(Number.MAX_SAFE_INTEGER).div(100)

function money(value: Prisma.Decimal): number {
  const rounded = value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
  if (!rounded.isFinite() || rounded.isNegative() || rounded.gt(maxMoney)) {
    throw new BusinessError('El importe excede el límite permitido')
  }
  const result = rounded.toNumber()
  if (!decimal(result).equals(rounded)) {
    throw new BusinessError('El importe no se puede representar con precisión')
  }
  return result
}

function stockNumber(value: Prisma.Decimal): number {
  const result = value.toNumber()
  if (!Number.isFinite(result) || !decimal(result).equals(value)) {
    throw new BusinessError('La cantidad de inventario no se puede representar con precisión')
  }
  return result
}

function saleStatus(total: number | Prisma.Decimal, paid: number | Prisma.Decimal): SaleStatus {
  if (decimal(paid).equals(total)) return SaleStatus.PAID
  return decimal(paid).gt(0) ? SaleStatus.PARTIAL : SaleStatus.CREDIT
}

async function transaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await db.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
        if (attempt < 2) continue
        throw new BusinessError('La operación entró en conflicto con otra. Inténtalo nuevamente.', 409)
      }
      throw error
    }
  }
  throw new BusinessError('No se pudo completar la transacción', 500)
}

export async function registerInventoryMovement(distributorId: string, input: CreateInventoryMovementInput) {
  return transaction(async (tx) => {
    const product = await tx.product.findFirst({
      where: { id: input.productId, distributorId, active: true },
    })
    if (!product) throw new BusinessError('Producto no encontrado o inactivo', 404)

    const previous = decimal(product.stock)
    const delta = input.type === 'ADJUSTMENT' && input.mode === 'stock'
      ? decimal(input.quantity).minus(previous)
      : decimal(input.quantity)
    const next = previous.plus(delta)
    if (next.isNegative()) throw new BusinessError(`Inventario insuficiente para ${product.name}`, 409)
    if (delta.isZero()) throw new BusinessError('El ajuste no modifica el inventario')

    await tx.product.updateMany({
      where: { id: product.id, distributorId },
      data: { stock: stockNumber(next) },
    })
    return tx.inventoryMovement.create({
      data: {
        distributorId,
        productId: product.id,
        type: input.type,
        quantity: stockNumber(delta),
        note: input.note,
      },
    })
  })
}

export async function registerSale(distributorId: string, input: CreateSaleInput) {
  return transaction(async (tx) => {
    const customer = input.customerId ? await tx.customer.findFirst({
      where: { id: input.customerId, distributorId, active: true },
    }) : null
    if (input.customerId && !customer) throw new BusinessError('Cliente no encontrado o inactivo', 404)

    const ids = [...new Set(input.items.map((item) => item.productId))].sort()
    const products = await tx.product.findMany({
      where: { id: { in: ids }, distributorId, active: true },
    })
    const byId = new Map(products.map((product) => [product.id, product]))
    const quantities = new Map<string, Prisma.Decimal>()
    const items = input.items.map((item) => {
      const product = byId.get(item.productId)
      if (!product) throw new BusinessError('Producto no encontrado o inactivo', 404)
      quantities.set(item.productId, (quantities.get(item.productId) ?? decimal(0)).plus(item.quantity))
      const subtotal = money(decimal(item.quantity).times(item.unitPrice))
      if (subtotal === 0) throw new BusinessError('El subtotal de cada producto debe ser mayor a 0')
      return { ...item, subtotal, unitCost: product.costPrice }
    })
    const total = money(items.reduce((sum, item) => sum.plus(item.subtotal), decimal(0)))
    const paid = input.payment?.amount ?? 0
    if (decimal(paid).gt(total)) throw new BusinessError('El pago no puede superar el total de la venta')
    const balance = money(decimal(total).minus(paid))
    const newCreditBalance = customer ? money(decimal(customer.creditBalance).plus(balance)) : null

    for (const id of ids) {
      const product = byId.get(id)
      const quantity = quantities.get(id)
      if (!product || !quantity) throw new BusinessError('Producto no encontrado', 404)
      const next = decimal(product.stock).minus(quantity)
      if (next.isNegative()) {
        throw new BusinessError(`Inventario insuficiente para ${product.name}: disponible ${product.stock}, solicitado ${quantity.toString()}`, 409)
      }
      await tx.product.updateMany({
        where: { id, distributorId },
        data: { stock: stockNumber(next) },
      })
      await tx.inventoryMovement.create({
        data: { distributorId, productId: id, type: 'OUT', quantity: stockNumber(quantity), note: input.note },
      })
    }

    const sale = await tx.sale.create({
      data: {
        distributorId, customerId: customer?.id ?? null, totalAmount: total, paidAmount: paid,
        status: saleStatus(total, paid), note: input.note,
        items: { create: items },
        ...(input.payment ? { payments: { create: {
          distributorId, customerId: customer?.id ?? null, ...input.payment,
        } } } : {}),
      },
      include: { items: true, payments: true },
    })
    if (customer && balance > 0 && newCreditBalance !== null) {
      await tx.customer.updateMany({
        where: { id: customer.id, distributorId },
        data: { creditBalance: newCreditBalance },
      })
    }
    return { ...sale, pendingAmount: balance }
  })
}

export async function registerPayment(distributorId: string, input: CreatePaymentInput) {
  return transaction(async (tx) => {
    const sale = await tx.sale.findFirst({
      where: { id: input.saleId, distributorId },
    })
    if (!sale) throw new BusinessError('Venta no encontrada', 404)
    if (sale.status === SaleStatus.CANCELLED) throw new BusinessError('No se puede abonar a una venta cancelada', 409)
    const customer = sale.customerId ? await tx.customer.findFirst({
      where: { id: sale.customerId, distributorId },
    }) : null
    if (sale.customerId && !customer) throw new BusinessError('Cliente de la venta no encontrado', 404)
    const pending = decimal(sale.totalAmount).minus(sale.paidAmount)
    if (pending.lte(0)) throw new BusinessError('La venta no tiene saldo pendiente', 409)
    if (decimal(input.amount).gt(pending)) throw new BusinessError('El pago supera el saldo pendiente')
    const newBalance = customer ? decimal(customer.creditBalance).minus(input.amount) : null
    if (newBalance?.isNegative()) throw new BusinessError('El saldo del cliente es inconsistente; revisa sus cuentas', 409)
    const paid = money(decimal(sale.paidAmount).plus(input.amount))
    const remaining = money(decimal(sale.totalAmount).minus(paid))
    await tx.sale.updateMany({
      where: { id: sale.id, distributorId },
      data: { paidAmount: paid, status: saleStatus(sale.totalAmount, paid) },
    })
    if (customer && newBalance) {
      await tx.customer.updateMany({
        where: { id: customer.id, distributorId },
        data: { creditBalance: money(newBalance) },
      })
    }
    const payment = await tx.payment.create({
      data: {
        distributorId, saleId: sale.id, customerId: customer?.id ?? null,
        amount: input.amount, method: input.method, note: input.note,
      },
    })
    return { payment, paidAmount: paid, pendingAmount: remaining, status: saleStatus(sale.totalAmount, paid) }
  })
}
