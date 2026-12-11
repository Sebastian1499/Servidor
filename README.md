# Inventario App - Sistema de Gestión para Distribuidoras

Una aplicación web interna para gestionar inventario, registro de ventas y control de cuentas de distribuidoras que abastecen restaurantes, salsamentarias y negocios de comidas rápidas.

## 🏗️ Características Principales

- **Gestión Multiempresa**: Cada distribuidora tiene sus propios datos separados por `tenantId`
- **Gestión de Inventario**: Control de stock, movimientos de entrada/salida y ajustes
- **Registro de Ventas**: Seguimiento de ventas, items y pagos
- **Control de Cuentas**: Gestión de crédito y pagos de clientes
- **Tipos de Clientes**: Restaurantes, salsamentarias, comidas rápidas, otros

## 🛠️ Stack Tecnológico

- **Frontend**: Next.js 15 (App Router) con TypeScript
- **Styling**: Tailwind CSS
- **Database**: PostgreSQL
- **ORM**: Prisma
- **Validation**: Zod
- **Form Management**: React Hook Form

## 📋 Requisitos Previos

- Node.js 18+ 
- npm o yarn
- PostgreSQL 14+

## 🚀 Instalación

1. **Clonar el repositorio**
   ```bash
   git clone <repository-url>
   cd inventario-app
   ```

2. **Instalar dependencias**
   ```bash
   npm install
   ```

3. **Configurar variables de entorno**
   ```bash
   cp .env.example .env.local
   ```
   Editar `.env.local` y configurer la `DATABASE_URL`:
   ```env
   DATABASE_URL="postgresql://user:password@localhost:5432/inventario_app"
   NEXTAUTH_SECRET="your-secure-secret-key"
   NEXTAUTH_URL="http://localhost:3000"
   ```

4. **Configurar la base de datos**
   ```bash
   npm run db:generate
   npm run db:push
   ```
   O usar migraciones:
   ```bash
   npm run db:migrate
   ```

5. **Iniciar servidor de desarrollo**
   ```bash
   npm run dev
   ```
   Visitar `http://localhost:3000`

## 📂 Estructura del Proyecto

```
inventario-app/
├── app/                    # Next.js App Router
│   ├── (auth)/            # Rutas de autenticación
│   ├── (dashboard)/       # Rutas del dashboard
│   ├── api/               # Rutas API
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── components/            # Componentes reutilizables
│   ├── ui/               # Componentes base UI
│   ├── layout/           # Componentes de layout
│   ├── forms/            # Componentes de formularios
│   └── dashboard/        # Componentes del dashboard
├── lib/                  # Utilidades y helpers
│   ├── auth.ts          # Funciones de autenticación
│   ├── db.ts            # Instancia de Prisma
│   ├── utils.ts         # Funciones auxiliares
│   └── validators/      # Validadores con Zod
├── hooks/               # Custom React hooks
├── types/               # Tipos TypeScript
├── prisma/
│   └── schema.prisma    # Esquema de base de datos
├── public/              # Archivos estáticos
└── package.json
```

## 🗄️ Modelos de Base de Datos

### Distributor
- `id` (cuid)
- `name` (String)
- `createdAt` (DateTime)
- `updatedAt` (DateTime)

### User
- `id` (cuid)
- `distributorId` (FK)
- `name` (String)
- `email` (String, único por distributor)
- `passwordHash` (String)
- `role` (ADMIN | MANAGER | STAFF)
- `active` (Boolean)

### Product
- `id` (cuid)
- `distributorId` (FK)
- `sku` (String, único por distributor)
- `name` (String)
- `unit` (String: kg, L, unit, etc.)
- `stock` (Float)
- `costPrice` (Float)
- `salePrice` (Float)
- `active` (Boolean)

### InventoryMovement
- `id` (cuid)
- `distributorId` (FK)
- `productId` (FK)
- `type` (IN | OUT | ADJUSTMENT)
- `quantity` (Float)
- `note` (Text, opcional)
- `createdAt` (DateTime)

### Customer
- `id` (cuid)
- `distributorId` (FK)
- `businessName` (String)
- `businessType` (RESTAURANT | SALSAMENTARIA | COMIDA_RAPIDA | OTRO)
- `phone` (String, opcional)
- `email` (String, único por distributor, opcional)
- `address` (Text, opcional)
- `creditBalance` (Float)
- `creditLimit` (Float)
- `active` (Boolean)

### Sale
- `id` (cuid)
- `distributorId` (FK)
- `customerId` (FK)
- `totalAmount` (Float)
- `paidAmount` (Float)
- `status` (PENDING | PAID | PARTIAL | CREDIT | CANCELLED)
- `note` (Text, opcional)
- `createdAt` (DateTime)

### SaleItem
- `id` (cuid)
- `saleId` (FK)
- `productId` (FK)
- `quantity` (Float)
- `unitPrice` (Float)
- `subtotal` (Float)

### Payment
- `id` (cuid)
- `distributorId` (FK)
- `saleId` (FK)
- `customerId` (FK)
- `amount` (Float)
- `method` (CASH | TRANSFER | CHECK | CARD | CREDIT)
- `note` (Text, opcional)
- `paidAt` (DateTime)

## 🔒 Seguridad

- **Isolamiento de datos por tenant**: Todas las consultas incluyen validación de `distributorId`
- **Autenticación basada en tokens JWT**: Cookies HTTP-only
- **Validación de datos con Zod**: Validación en servidor y cliente
- **TypeScript**: Type safety en toda la aplicación

## 📝 Comandos Disponibles

```bash
npm run dev              # Iniciar servidor de desarrollo
npm run build            # Crear build de producción
npm run start            # Iniciar servidor de producción
npm run lint             # Ejecutar ESLint
npm run db:push          # Sincronizar schema con la BD
npm run db:generate      # Generar cliente de Prisma
npm run db:migrate       # Crear y ejecutar migraciones
npm run db:studio        # Abrir Prisma Studio
```

## 🔄 Próximos Pasos

1. Crear componentes UI base (Button, Input, Modal, etc.)
2. Implementar autenticación (login/register)
3. Crear rutas API para productos, ventas, clientes
4. Desarrollar páginas del dashboard
5. Implementar reportes y analytics
6. Agregar validaciones y manejo de errores
7. Tests unitarios e integración

## 📚 Documentación Adicional

- [Next.js Docs](https://nextjs.org/docs)
- [Prisma Docs](https://www.prisma.io/docs)
- [Tailwind CSS](https://tailwindcss.com/docs)
- [Zod Documentation](https://zod.dev)

## 👤 Autor

Creado por: Desarrollador Senior Full-Stack

## 📄 Licencia

MIT
