# 📐 Resumen de Estructura del Proyecto

## Árbol de Directorios

```
inventario-app/
│
├── 📁 app/
│   ├── 📁 (auth)/                    # Layout grupo - Autenticación
│   │   ├── login/page.tsx
│   │   ├── register/page.tsx
│   │   └── layout.tsx
│   │
│   ├── 📁 (dashboard)/               # Layout grupo - Dashboard
│   │   ├── layout.tsx                # Sidebar + Navbar
│   │   ├── dashboard/page.tsx        # Dashboard principal
│   │   │
│   │   ├── 📁 inventory/
│   │   │   ├── page.tsx              # Listar productos
│   │   │   ├── [id]/page.tsx         # Detalle + editar
│   │   │   └── new/page.tsx          # Crear producto
│   │   │
│   │   ├── 📁 sales/
│   │   │   ├── page.tsx              # Listar ventas
│   │   │   ├── [id]/page.tsx         # Detalle venta
│   │   │   └── new/page.tsx          # Nueva venta
│   │   │
│   │   ├── 📁 customers/
│   │   │   ├── page.tsx              # Listar clientes
│   │   │   ├── [id]/page.tsx         # Perfil cliente
│   │   │   └── new/page.tsx          # Nuevo cliente
│   │   │
│   │   └── 📁 settings/
│   │       ├── page.tsx              # Configuración general
│   │       └── users/page.tsx        # Gestión de usuarios
│   │
│   ├── 📁 api/
│   │   ├── 📁 auth/
│   │   │   ├── login/route.ts        # POST /api/auth/login
│   │   │   ├── register/route.ts     # POST /api/auth/register
│   │   │   └── logout/route.ts       # POST /api/auth/logout
│   │   │
│   │   ├── 📁 products/
│   │   │   ├── route.ts              # GET POST /api/products
│   │   │   └── [id]/route.ts         # GET PUT DELETE /api/products/[id]
│   │   │
│   │   ├── 📁 sales/
│   │   │   ├── route.ts              # GET POST /api/sales
│   │   │   └── [id]/route.ts         # GET PUT /api/sales/[id]
│   │   │
│   │   ├── 📁 customers/
│   │   │   ├── route.ts              # GET POST /api/customers
│   │   │   └── [id]/route.ts         # GET PUT /api/customers/[id]
│   │   │
│   │   ├── 📁 payments/
│   │   │   └── route.ts              # POST /api/payments
│   │   │
│   │   └── 📁 inventory/
│   │       └── movements/route.ts    # GET POST /api/inventory/movements
│   │
│   ├── globals.css                   # Estilos globales
│   ├── layout.tsx                    # Layout raíz
│   └── page.tsx                      # Página inicio
│
├── 📁 components/
│   ├── 📁 ui/                        # Componentes base
│   │   ├── Button.tsx
│   │   ├── Input.tsx
│   │   ├── Modal.tsx
│   │   ├── Table.tsx
│   │   ├── Card.tsx
│   │   ├── Badge.tsx
│   │   └── Navbar.tsx
│   │
│   ├── 📁 layout/
│   │   ├── Sidebar.tsx
│   │   ├── Header.tsx
│   │   └── DashboardLayout.tsx
│   │
│   ├── 📁 forms/
│   │   ├── ProductForm.tsx
│   │   ├── SaleForm.tsx
│   │   ├── CustomerForm.tsx
│   │   ├── PaymentForm.tsx
│   │   └── LoginForm.tsx
│   │
│   ├── 📁 dashboard/
│   │   ├── StatsCard.tsx
│   │   ├── SalesChart.tsx
│   │   └── RecentSales.tsx
│   │
│   ├── 📁 products/
│   │   └── ProductList.tsx
│   │
│   ├── 📁 sales/
│   │   ├── SalesList.tsx
│   │   └── SaleDetail.tsx
│   │
│   └── 📁 customers/
│       ├── CustomerList.tsx
│       └── CustomerProfile.tsx
│
├── 📁 lib/
│   ├── auth.ts                       # Autenticación JWT
│   ├── db.ts                         # Instancia Prisma
│   ├── utils.ts                      # Funciones auxiliares
│   │
│   └── 📁 validators/
│       ├── auth.ts                   # Validadores: login, register
│       ├── product.ts                # Validadores: crear, actualizar producto
│       ├── customer.ts               # Validadores: crear, actualizar cliente
│       ├── sale.ts                   # Validadores: crear venta, pago
│       └── inventory.ts              # Validadores: movimientos
│
├── 📁 hooks/
│   ├── useAuth.ts                    # Hook de autenticación
│   ├── useTenant.ts                  # Hook de tenant actual
│   ├── useProducts.ts                # Hook para productos
│   ├── useSales.ts                   # Hook para ventas
│   ├── useCustomers.ts               # Hook para clientes
│   └── usePagination.ts              # Hook de paginación
│
├── 📁 types/
│   ├── index.ts                      # Tipos principales (re-export de Prisma)
│   └── auth.ts                       # Tipos de autenticación
│
├── 📁 prisma/
│   ├── schema.prisma                 # ⭐ Esquema de BD
│   └── 📁 migrations/
│       └── (generadas automáticamente)
│
├── 📁 public/
│   ├── favicon.ico
│   └── images/
│
├── .env.example                      # Variables de entorno (plantilla)
├── .env.local                        # ⚠️ Variables de entorno (gitignored)
├── .gitignore
├── eslint.config.mjs
├── next.config.ts
├── package.json
├── postcss.config.js
├── tailwind.config.ts
├── tsconfig.json
│
├── README.md                         # 📖 Guía principal
├── DATABASE_ARCHITECTURE.md          # 📊 Arquitectura de BD
├── DEVELOPMENT.md                    # 🛠️ Guía de desarrollo
└── PROJECT_STRUCTURE.md              # 📐 Estructura del proyecto
```

## Flujo de Autenticación

```
Usuario
   ↓
[Página Login] app/(auth)/login/page.tsx
   ↓
[Formulario] components/forms/LoginForm.tsx
   ↓
[API] POST /api/auth/login
   ↓
[Validación Zod] lib/validators/auth.ts
   ↓
[BD] db.user.findUnique()
   ↓
[JWT] Generar token
   ↓
[Cookie] Guardar en HTTP-only cookie
   ↓
[Redirect] → Dashboard
```

## Flujo de Creación de Venta

```
Crear Venta
   ↓
[Página] app/(dashboard)/sales/new/page.tsx
   ↓
[Formulario] components/forms/SaleForm.tsx
   │   ├─ Seleccionar cliente
   │   ├─ Agregar productos
   │   └─ Especificar cantidades
   ↓
[API] POST /api/sales
   ↓
[Validación] CreateSaleSchema.parse()
   ↓
[Transacción DB]
   ├─ Crear Sale
   ├─ Crear SaleItems
   ├─ Crear InventoryMovement (OUT)
   └─ Actualizar stock de Product
   ↓
[Respuesta] { success: true, data: sale }
   ↓
[Redirect] → Detalle de venta
```

## Flujo de Gestión de Inventario

```
Producto Base
   ↓
   ├─ IN Movement (Compra/Entrada)
   │   ├─ stock += cantidad
   │   └─ Crear registro en InventoryMovement
   ↓
   ├─ OUT Movement (Venta/Salida)
   │   ├─ stock -= cantidad
   │   └─ Crear registro en InventoryMovement
   ↓
   └─ ADJUSTMENT Movement (Ajuste manual)
       ├─ stock ± cantidad
       └─ Crear registro con nota

Resultado: Stock actualizado + Auditoría completa
```

## Modelos Principales (Resumen)

| Modelo | Propósito | Datos Clave |
|--------|-----------|-------------|
| **Distributor** | Empresa principal (tenant) | id, name |
| **User** | Empleados | id, role (ADMIN/MANAGER/STAFF), distributorId |
| **Product** | Inventario | sku, name, stock, costPrice, salePrice |
| **InventoryMovement** | Auditoría | type (IN/OUT/ADJUST), quantity |
| **Customer** | Clientes | businessName, type, creditBalance |
| **Sale** | Venta | totalAmount, status (PAID/PARTIAL/CREDIT) |
| **SaleItem** | Líneas de venta | productId, quantity, unitPrice |
| **Payment** | Pagos | amount, method, saleId |

## Enums Principales

```
UserRole: ADMIN | MANAGER | STAFF
BusinessType: RESTAURANT | SALSAMENTARIA | COMIDA_RAPIDA | OTRO
SaleStatus: PENDING | PAID | PARTIAL | CREDIT | CANCELLED
PaymentMethod: CASH | TRANSFER | CHECK | CARD | CREDIT
InventoryMovType: IN | OUT | ADJUSTMENT
```

## Convenciones de Código

- **Componentes**: PascalCase (Button.tsx, ProductForm.tsx)
- **Hooks**: camelCase con prefijo "use" (useProducts.ts)
- **Rutas API**: kebab-case (GET /api/products, POST /api/sales)
- **Variables**: camelCase (tenantId, businessName)
- **Constantes**: UPPER_SNAKE_CASE (MAX_PRODUCTS_PER_PAGE)
- **Tipos**: PascalCase (CreateProductInput, AuthUser)

## Próximos Pasos Recomendados

1. ✅ Estructura base creada
2. ✅ Schema de Prisma definido
3. ⏳ Instalar dependencias: `npm install`
4. ⏳ Configurar BD PostgreSQL
5. ⏳ Correr migraciones: `npm run db:push`
6. ⏳ Crear componentes UI base
7. ⏳ Implementar autenticación
8. ⏳ Crear rutas API por entidad
9. ⏳ Desarrollar páginas del dashboard
10. ⏳ Testing y validación
