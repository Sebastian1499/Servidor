# 🚀 INVENTARIO APP - REFERENCIA RÁPIDA

## 📍 Ubicación del Proyecto
```
C:\Users\famia\Desktop\app-dist
```

---

## ⚡ Inicio Rápido (10 minutos)

```bash
# 1. Ir a la carpeta
cd C:\Users\famia\Desktop\app-dist

# 2. Instalar dependencias
npm install

# 3. Crear .env.local (copia de .env.example y completa)
# - DATABASE_URL = tu conexión PostgreSQL
# - NEXTAUTH_SECRET = clave aleatoria

# 4. Crear BD
npm run db:push

# 5. Iniciar servidor
npm run dev

# 6. Acceder a http://localhost:3000
```

---

## 📂 Estructura Principal

```
app-dist/
├── app/                  ← Rutas y páginas
├── components/           ← Componentes React
├── lib/                  ← Lógica compartida
├── types/                ← Tipos TypeScript
├── prisma/               ← Esquema BD
└── [docs]               ← Documentación
```

---

## 🗄️ Modelos de BD (8)

| Modelo | Propósito | Tabla SQL |
|--------|-----------|-----------|
| Distributor | Empresa/tenant | distributors |
| User | Empleado | users |
| Product | Inventario | products |
| InventoryMovement | Auditoría stock | inventory_movements |
| Customer | Cliente | customers |
| Sale | Venta/factura | sales |
| SaleItem | Línea de venta | sale_items |
| Payment | Pago | payments |

---

## 🎯 Enums Importantes

**UserRole**: ADMIN, MANAGER, STAFF  
**BusinessType**: RESTAURANT, SALSAMENTARIA, COMIDA_RAPIDA, OTRO  
**SaleStatus**: PENDING, PAID, PARTIAL, CREDIT, CANCELLED  
**PaymentMethod**: CASH, TRANSFER, CHECK, CARD, CREDIT  
**InventoryMovType**: IN, OUT, ADJUSTMENT

---

## 💻 Comandos Principales

```bash
npm run dev              # Desarrollo (localhost:3000)
npm run build            # Build producción
npm run start            # Iniciar producción
npm run lint             # Linter
npm run db:push          # Sincronizar BD
npm run db:migrate       # Migraciones
npm run db:generate      # Regenerar Prisma
npm run db:studio        # UI de BD
```

---

## 🔒 Convención IMPORTANTE: Multi-Tenant

**Siempre incluir `distributorId` en queries:**

```typescript
// ✅ CORRECTO
await db.product.findMany({
  where: { 
    distributorId: tenantId,  // ← OBLIGATORIO
    active: true 
  }
})

// ❌ INCORRECTO
await db.product.findMany({
  where: { active: true }  // ← Falta distributorId!
})
```

---

## 📁 Dónde Crear Cada Cosa

| Qué | Dónde |
|-----|-------|
| Componentes UI | `components/ui/` |
| Formularios | `components/forms/` |
| Páginas | `app/(dashboard)/[feature]/page.tsx` |
| Rutas API | `app/api/[resource]/route.ts` |
| Validadores | `lib/validators/[entity].ts` |
| Hooks | `hooks/use[Feature].ts` |
| Tipos | `types/index.ts` |
| Funciones compartidas | `lib/utils.ts` |

---

## 🔐 Autenticación

Función principal:
```typescript
// lib/auth.ts
export async function getTenantId() {
  const auth = await verifyAuth()
  return auth.distributorId
}
```

Usar en rutas API:
```typescript
export async function GET(request: NextRequest) {
  const tenantId = await getTenantId()
  // ahora tenemos el ID del distribuidor autenticado
}
```

---

## ✔️ Validación con Zod

Ejemplo:
```typescript
// lib/validators/product.ts
export const CreateProductSchema = z.object({
  sku: z.string().min(1),
  name: z.string().min(1),
  costPrice: z.coerce.number().positive(),
  salePrice: z.coerce.number().positive(),
})

// Usar en API
const validated = CreateProductSchema.parse(body)
```

---

## 📊 Patrón API Routes

```typescript
// app/api/products/route.ts
import { db } from '@/lib/db'
import { getTenantId } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  try {
    const tenantId = await getTenantId()
    
    const data = await db.product.findMany({
      where: { distributorId: tenantId },
    })
    
    return NextResponse.json({ success: true, data })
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
    
    // Validar con Zod
    const validated = CreateProductSchema.parse(body)
    
    // Crear en BD
    const product = await db.product.create({
      data: {
        ...validated,
        distributorId: tenantId,  // ← Siempre incluir
      },
    })
    
    return NextResponse.json({ success: true, data: product }, { status: 201 })
  } catch (error) {
    // ... manejo de errores
  }
}
```

---

## 📄 Patrón Página del Dashboard

```typescript
// app/(dashboard)/products/page.tsx
import { db } from '@/lib/db'
import { getTenantId } from '@/lib/auth'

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

---

## 🧩 Patrón Componente Formulario

```typescript
// components/forms/ProductForm.tsx
'use client'

import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { CreateProductSchema } from '@/lib/validators/product'

export function ProductForm() {
  const form = useForm({
    resolver: zodResolver(CreateProductSchema),
  })
  
  async function onSubmit(data: CreateProductInput) {
    const response = await fetch('/api/products', {
      method: 'POST',
      body: JSON.stringify(data),
    })
    
    if (!response.ok) throw new Error('Error')
    
    const result = await response.json()
    console.log('Producto creado:', result.data)
  }
  
  return (
    <form onSubmit={form.handleSubmit(onSubmit)}>
      <input {...form.register('sku')} />
      <input {...form.register('name')} />
      {/* ... más campos */}
      <button type="submit">Crear</button>
    </form>
  )
}
```

---

## 🔄 Transacciones para Operaciones Complejas

```typescript
// Crear venta + actualizar inventario + registrar movimiento
const result = await db.$transaction(async (tx) => {
  // Crear venta
  const sale = await tx.sale.create({
    data: { customerId, totalAmount, distributorId: tenantId }
  })
  
  // Para cada item
  for (const item of items) {
    // Crear línea de venta
    await tx.saleItem.create({
      data: { saleId: sale.id, productId: item.productId, ... }
    })
    
    // Actualizar stock
    await tx.product.update({
      where: { id: item.productId },
      data: { stock: { decrement: item.quantity } }
    })
    
    // Registrar movimiento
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

---

## 📚 Documentación Completa

Leer en este orden:

1. **QUICKSTART.md** (5 min) - Resumen ejecutivo
2. **DATABASE_ARCHITECTURE.md** (10 min) - Esquema y relaciones
3. **PROJECT_STRUCTURE.md** (5 min) - Estructura de carpetas
4. **DEVELOPMENT.md** (15 min) - Guía de desarrollo
5. **SETUP_CHECKLIST.md** (10 min) - Checklist de instalación

---

## 🎯 Mapa de Desarrollo (Fases)

### Fase 1: Autenticación (3-4 horas)
- LoginForm.tsx
- RegisterForm.tsx
- API /auth/login, /register, /logout
- Middleware de protección

### Fase 2: Dashboard (2-3 horas)
- Sidebar.tsx
- Header.tsx
- Dashboard principal

### Fase 3: Inventario (3-4 horas)
- Listar productos
- Crear/editar/eliminar productos
- Movimientos de stock

### Fase 4: Clientes (2-3 horas)
- CRUD de clientes
- Perfil de cliente
- Historial

### Fase 5: Ventas (4-5 horas)
- Crear venta con múltiples items
- Validar stock
- Registrar pagos

### Fase 6: Reportes (3-4 horas)
- Reporte de ventas
- Inventario bajo
- Clientes con mora

---

## 🆘 Troubleshooting Rápido

| Problema | Solución |
|----------|----------|
| "Database connection refused" | Verifica PostgreSQL en ejecución y DATABASE_URL |
| "Module not found" | Ejecuta: `npm install` |
| "Prisma Client not found" | Ejecuta: `npm run db:generate` |
| "Port 3000 in use" | Usa otro puerto: `npm run dev -- -p 3001` |
| "Cambié schema.prisma" | Ejecuta: `npm run db:push` |

---

## 🔗 Enlaces Útiles

- [Prisma Docs](https://www.prisma.io/docs)
- [Next.js Docs](https://nextjs.org/docs)
- [TypeScript Handbook](https://www.typescriptlang.org/docs)
- [Tailwind CSS](https://tailwindcss.com/docs)
- [Zod Documentation](https://zod.dev)
- [React Hook Form](https://react-hook-form.com)

---

## ✨ Tips Profesionales

✅ Siempre valida en cliente Y servidor  
✅ Usa transacciones para operaciones críticas  
✅ Incluye `distributorId` en TODAS las queries  
✅ Comenta código complejo, no lo obvio  
✅ Haz commits frecuentes y descriptivos  
✅ Lee la documentación antes de empezar  
✅ Usa Prisma Studio para explorar BD  

---

**Última actualización**: Diciembre 2026  
**Versión**: 1.0  
**Estado**: Listo para desarrollo 🚀
