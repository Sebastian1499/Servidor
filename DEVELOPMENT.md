# 🛠️ Guía de Desarrollo - Inventario App

## Convenciones del Proyecto

### 1. Estructura de Carpetas

```
app/
├── (grupo-layout)/          # Rutas agrupadas con layout compartido
│   ├── layout.tsx           # Layout solo para este grupo
│   └── pagina/page.tsx
├── api/
│   └── [recurso]/
│       ├── route.ts         # GET, POST, etc.
│       └── [id]/route.ts    # GET, PUT, DELETE por ID
└── page.tsx                 # Página raíz
```

### 2. Validadores

Cada entidad tiene un validador en `lib/validators/`:

```typescript
import { z } from 'zod'

export const CreateProductSchema = z.object({
  sku: z.string().min(1),
  name: z.string().min(1),
  // ...
})

export type CreateProductInput = z.infer<typeof CreateProductSchema>
```

### 3. Hooks Personalizados

Crear en `hooks/` para lógica reutilizable:

```typescript
export function useProducts(distributorId: string) {
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(false)
  
  useEffect(() => {
    // Fetch lógica
  }, [distributorId])
  
  return { products, loading }
}
```

### 4. Componentes

#### UI Components (reutilizables)
```typescript
// components/ui/Button.tsx
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger'
  size?: 'sm' | 'md' | 'lg'
}

export function Button({ variant = 'primary', size = 'md', ...props }: ButtonProps) {
  // Implementación
}
```

#### Form Components
```typescript
// components/forms/ProductForm.tsx
interface ProductFormProps {
  initialData?: Product
  onSubmit: (data: CreateProductInput) => Promise<void>
}

export function ProductForm({ initialData, onSubmit }: ProductFormProps) {
  const form = useForm<CreateProductInput>({
    resolver: zodResolver(CreateProductSchema),
  })
  // Implementación
}
```

### 5. Rutas API

#### Estructura base

```typescript
// app/api/products/route.ts
import { db } from '@/lib/db'
import { getTenantId } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'
import { CreateProductSchema } from '@/lib/validators/product'

export async function GET(request: NextRequest) {
  try {
    const tenantId = await getTenantId()
    
    const products = await db.product.findMany({
      where: { distributorId: tenantId },
    })
    
    return NextResponse.json({ success: true, data: products })
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Error interno' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const tenantId = await getTenantId()
    const body = await request.json()
    
    const validated = CreateProductSchema.parse(body)
    
    const product = await db.product.create({
      data: {
        ...validated,
        distributorId: tenantId,
      },
    })
    
    return NextResponse.json({ success: true, data: product }, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: error.errors },
        { status: 400 }
      )
    }
    return NextResponse.json(
      { success: false, error: 'Error interno' },
      { status: 500 }
    )
  }
}
```

### 6. Páginas del Dashboard

```typescript
// app/(dashboard)/products/page.tsx
import { db } from '@/lib/db'
import { getTenantId } from '@/lib/auth'
import { ProductList } from '@/components/products/ProductList'

export default async function ProductsPage() {
  const tenantId = await getTenantId()
  
  const products = await db.product.findMany({
    where: { distributorId: tenantId },
    orderBy: { name: 'asc' },
  })
  
  return (
    <div>
      <h1>Productos</h1>
      <ProductList products={products} />
    </div>
  )
}
```

## Checklist para Nueva Feature

- [ ] Crear validador en `lib/validators/`
- [ ] Crear tipos en `types/` si es necesario
- [ ] Crear rutas API en `app/api/[recurso]/`
- [ ] Crear componentes en `components/`
- [ ] Crear página en `app/(dashboard)/`
- [ ] Implementar error handling
- [ ] Añadir validación de tenantId en API
- [ ] Crear tests
- [ ] Documentar en README.md

## Mejores Prácticas

### 1. Siempre Validar TenantId
```typescript
// ❌ MAL
const products = await db.product.findMany({
  where: { active: true }
})

// ✅ BIEN
const products = await db.product.findMany({
  where: { 
    distributorId: tenantId,
    active: true 
  }
})
```

### 2. Usar Transacciones para Operaciones Complejas
```typescript
// Crear venta + actualizar inventario + registrar movimiento
const result = await db.$transaction(async (tx) => {
  const sale = await tx.sale.create({ data: { ... } })
  
  for (const item of items) {
    await tx.product.update({
      where: { id: item.productId },
      data: { stock: { decrement: item.quantity } }
    })
    
    await tx.inventoryMovement.create({
      data: {
        productId: item.productId,
        type: 'OUT',
        quantity: item.quantity,
        distributorId: tenantId,
      }
    })
  }
  
  return sale
})
```

### 3. Validación en Cliente y Servidor
```typescript
// Cliente (components/forms/ProductForm.tsx)
const form = useForm<CreateProductInput>({
  resolver: zodResolver(CreateProductSchema),
})

// Servidor (app/api/products/route.ts)
const validated = CreateProductSchema.parse(body)
```

### 4. Manejo de Errores Consistente
```typescript
export async function handleApiError(error: unknown) {
  if (error instanceof z.ZodError) {
    return { success: false, errors: error.errors, status: 400 }
  }
  
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return { success: false, error: 'Error en base de datos', status: 400 }
  }
  
  return { success: false, error: 'Error interno', status: 500 }
}
```

## Testing

### Unit Tests
```typescript
// __tests__/validators.test.ts
import { CreateProductSchema } from '@/lib/validators/product'

describe('CreateProductSchema', () => {
  it('should validate a valid product', () => {
    const data = {
      sku: 'SKU-001',
      name: 'Aceite',
      unit: 'L',
      costPrice: 100,
      salePrice: 150,
    }
    expect(CreateProductSchema.parse(data)).toEqual(data)
  })
  
  it('should reject invalid data', () => {
    expect(() => CreateProductSchema.parse({ sku: '' })).toThrow()
  })
})
```

## Performance

- Usar índices de Prisma para consultas frecuentes
- Implementar paginación en listados
- Usar `select` para traer solo campos necesarios
- Cachear datos frecuentes con React Query o SWR
- Lazy load componentes pesados

## Seguridad

- ✅ Validar tenantId en cada operación
- ✅ Usar prepared statements (Prisma)
- ✅ Sanitizar entrada con Zod
- ✅ CORS configurado
- ✅ Rate limiting en APIs
- ✅ Validar roles de usuario
- ✅ Logs de auditoría para operaciones críticas
