import { UserRole, BusinessType, SaleStatus, PaymentMethod, InventoryMovType } from '@prisma/client'

export type {
  Distributor,
  User,
  Product,
  Customer,
  Sale,
  SaleItem,
  Payment,
  InventoryMovement,
} from '@prisma/client'

export type { UserRole, BusinessType, SaleStatus, PaymentMethod, InventoryMovType }

export interface AuthUser {
  id: string
  email: string
  name: string
  role: UserRole
  distributorId: string
}

export interface AuthContext {
  user: AuthUser | null
  loading: boolean
  logout: () => Promise<void>
}

export interface PaginationParams {
  skip: number
  take: number
}

export interface ApiResponse<T> {
  success: boolean
  data?: T
  error?: string
  message?: string
}

export interface ListResponse<T> {
  items: T[]
  total: number
  skip: number
  take: number
}
