import Decimal from 'decimal.js'

type Amount = number | { toString(): string }

export type ProfitItem = {
  quantity: number
  subtotal: Amount
  unitCost: Amount | null
  product: { costPrice: Amount }
}

export function saleProfit(items: ProfitItem[]) {
  let total = new Decimal(0)
  let estimated = false
  for (const item of items) {
    if (item.unitCost === null) estimated = true
    const cost = new Decimal((item.unitCost ?? item.product.costPrice).toString())
      .times(item.quantity).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
    total = total.plus(item.subtotal.toString()).minus(cost)
  }
  return { total, estimated }
}
