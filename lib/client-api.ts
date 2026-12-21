export interface ProductOption {
  id: string
  sku: string
  name: string
  unit: string
  stock: number
  costPrice: number
  salePrice: number
}

export interface CustomerOption {
  id: string
  businessName: string
  businessType: 'RESTAURANT' | 'SALSAMENTARIA' | 'COMIDA_RAPIDA' | 'OTRO'
}

export interface SaleRecord {
  id: string
  createdAt: string
  customer: { businessName: string } | null
  totalAmount: number
  paidAmount: number
  status: 'PENDING' | 'PAID' | 'PARTIAL' | 'CREDIT' | 'CANCELLED'
}

export interface ProfitSaleRecord extends SaleRecord {
  items: { quantity: number; subtotal: number; unitCost: number | null; product: { costPrice: number } }[]
}

export interface OutstandingSale extends Omit<SaleRecord, 'customer'> {
  customer: { id: string; businessName: string } | null
}

export interface PaymentResult {
  paidAmount: number
  pendingAmount: number
  status: SaleRecord['status']
}

export interface Summary {
  salesTotal: number
  collectedTotal: number
  pendingTotal: number
  outOfStock: number
  profitTotal: number
  profitEstimated: boolean
  inventoryValue: number
}

export async function apiRequest<T>(url: string, body?: unknown): Promise<T> {
  const response = await fetch(url, body === undefined ? { cache: 'no-store' } : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const result: { success: boolean; data?: T; error?: string } = await response.json()
  if (!response.ok || !result.success || result.data === undefined) {
    throw new Error(result.error || 'No se pudo completar la solicitud')
  }
  return result.data
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado'
}

export function formatAmount(amount: number): string {
  return new Intl.NumberFormat('es', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount)
}

export const customerTypes: Record<CustomerOption['businessType'], string> = {
  RESTAURANT: 'Restaurante',
  SALSAMENTARIA: 'Salsamentaria',
  COMIDA_RAPIDA: 'Comida rápida',
  OTRO: 'Otro',
}
