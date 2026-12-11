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
   Editar `.env.local` y configurar la `DATABASE_URL` y un `NEXTAUTH_SECRET`
   aleatorio de al menos 32 bytes. Para generar uno en tu terminal:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
   Copia el resultado en `.env.local`, sin compartirlo:
   ```env
   DATABASE_URL="postgresql://user:password@localhost:5432/inventario_app"
   NEXTAUTH_SECRET="<valor-aleatorio-generado>"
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
   `npm run dev` escucha únicamente en `127.0.0.1`. Nunca expongas el servidor
   de desarrollo a internet ni a una red compartida.

6. **Crear el primer superadministrador**
   En desarrollo local, abre `/auth/login` y selecciona **Crear cuenta de
   superadministrador**. El formulario crea tu distribuidora y tu usuario; solo
   aparece mientras la base de datos no tenga usuarios ni distribuidoras.

   Como alternativa, o para un despliegue de producción, usa:
   ```bash
   npm run setup:admin
   ```
   Ejecuta el comando en una terminal interactiva. Escribe el nombre de la
   distribuidora, el nombre y correo del superadministrador, y una contraseña de
   al menos 12 caracteres y máximo 72 bytes; la contraseña no se muestra.
   Solo funciona si no hay usuarios ni distribuidoras. No envíes la contraseña
   al chat ni la guardes en Git.

   Visitar `http://localhost:3000/auth/login` e iniciar sesión con el correo
   y la contraseña elegidos.

   Otras distribuidoras pueden usar **Registrar una distribuidora** en esa
   pantalla. Se crean con datos independientes y acceso inmediato, pero sin
   permisos de superadministrador. El registro exige que ya exista el primer
   superadministrador.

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
- `active` (Boolean)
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
- `isSuperAdmin` (Boolean, acceso de soporte global)
- `sessionVersion` (Int, permite revocar sesiones)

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

## API de inventario, ventas y pagos

Estas rutas requieren una cookie `auth-token` con un JWT firmado por
`NEXTAUTH_SECRET`, con `userId`, `email` y `distributorId`. El usuario debe
existir, estar activo y pertenecer a la distribuidora indicada en el token.
La sesión dura hasta 8 horas; cerrar sesión elimina la cookie del navegador.
Las contraseñas se almacenan con bcrypt. El inicio de sesión limita intentos
por correo en memoria; este límite solo protege una instancia y se reinicia
al reiniciar el proceso, por lo que un despliegue distribuido requiere un
limitador compartido. En producción se necesita HTTPS para la cookie segura.
El registro web del primer superadministrador solo está habilitado en modo
desarrollo local; en producción debe usarse `npm run setup:admin`. El registro
de nuevas distribuidoras es inmediato y no verifica correo ni incluye protección
compartida contra abuso. Antes de exponerlo a internet se requiere añadir
verificación, limitación distribuida y auditoría de las acciones de soporte.

El panel `/admin` es exclusivo del superadministrador. Permite ver
distribuidoras y usuarios, suspender o reactivar distribuidoras, activar o
desactivar usuarios y restablecer contraseñas. No permite operar inventarios
ni ventas de otras distribuidoras, ni concede acceso al sistema operativo.
Para evitar bloqueos, no permite suspender una distribuidora con un
superadministrador ni modificar sus usuarios superadministradores.
Suspensiones, desactivaciones y cambios de contraseña invalidan las sesiones
afectadas. Los usuarios pueden elegir una nueva contraseña en `/password`.
No se acepta `distributorId` en el cuerpo de las solicitudes.
Las solicitudes deben usar `Content-Type: application/json`.

Las pantallas de operación están en `/`, `/inventory`, `/sales/new`, `/sales`
y `/accounts`.
Requieren la misma sesión activa y una base de datos configurada; no existe
todavía una pantalla para crear clientes, por lo que estos deben estar
registrados previamente. Las consultas `GET /api/products`, `GET /api/customers`
y `GET /api/sales` devuelven únicamente datos de la distribuidora autenticada;
`POST /api/products` crea un producto con stock inicial cero.
En `/accounts`, cada abono se aplica a una venta concreta; las ventas saldadas
desaparecen de la lista pendiente. El resumen calcula ventas y pagos desde el
inicio del mes actual hasta la hora de consulta, usando la zona horaria del
dispositivo. La cartera representa el saldo pendiente actual de todas las
ventas, no solo las del mes. Las ventas canceladas y sus pagos se excluyen.
El indicador de inventario muestra productos activos agotados (stock igual o
inferior a cero); no pretende estimar un punto de reposición.

Todos los importes son números con hasta dos decimales. Los subtotales se
redondean a dos decimales por línea. Los precios de venta se proporcionan en
la solicitud. `creditBalance` representa la **deuda pendiente**, no el crédito
disponible; estas rutas no aplican `creditLimit`. Si ya existen datos con otra
interpretación, deben conciliarse antes de utilizar estas rutas.
El esquema usa `Float`, por lo que para contabilidad de producción se recomienda
migrar los importes a `Decimal`. `CREDIT` no se acepta como método de pago:
el crédito es el saldo sin pagar, no un abono recibido.

- `POST /api/inventory/movements`: entrada
  `{"productId":"...","type":"IN","quantity":10}`; ajuste por diferencia
  `{"productId":"...","type":"ADJUSTMENT","mode":"delta","quantity":-2}`;
  o ajuste a stock final
  `{"productId":"...","type":"ADJUSTMENT","mode":"stock","quantity":8}`.
  La cantidad guardada en el movimiento de ajuste es siempre la diferencia
  firmada. Se rechazan ajustes sin cambios y stock negativo.
- `POST /api/sales`:
  `{"customerId":"...","items":[{"productId":"...","quantity":2,"unitPrice":15}],"payment":{"amount":10,"method":"CASH"}}`.
  `payment` y `note` son opcionales; sin pago, la venta queda a crédito.
  El saldo pendiente se devuelve como `pendingAmount`.
- `POST /api/payments`:
  `{"saleId":"...","amount":10,"method":"TRANSFER"}`. Una venta es obligatoria;
  no se aceptan pagos superiores al saldo ni a ventas canceladas.

Los métodos de pago aceptados son `CASH`, `TRANSFER`, `CHECK` y `CARD`.
Las respuestas exitosas tienen `{ "success": true, "data": ... }` y código 201.
Las respuestas de error incluyen `{ "success": false, "error": "..." }`;
400 indica datos inválidos, 401 falta de autorización, 404 recurso inexistente,
409 conflicto o inventario insuficiente, 415 tipo de contenido incorrecto y
500 error interno. Las transacciones
son serializables y los conflictos se reintentan de forma limitada.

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
npm run setup:admin      # Crear la primera distribuidora y administrador
node --test tests/business.test.cjs  # Pruebas unitarias de lógica y validación
```

Las pruebas unitarias simulan Prisma; no sustituyen las pruebas de integración
con PostgreSQL, especialmente para verificar concurrencia y aislamiento real.

## 🔄 Próximos Pasos

1. Crear componentes UI base (Button, Input, Modal, etc.)
2. Implementar administración de usuarios y recuperación de contraseña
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
