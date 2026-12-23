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
   El propietario debe crear la cuenta desde una terminal privada en la máquina
   que tiene acceso a la base de datos:
   ```bash
   npm run setup:admin
   ```
   Ejecuta el comando en una terminal interactiva. Escribe el nombre de la
   distribuidora, el nombre y correo del superadministrador, y una contraseña de
   al menos 12 caracteres y máximo 72 bytes; la contraseña no se muestra.
   Solo funciona si no hay usuarios ni distribuidoras. No existe un formulario
   ni una API web para crear superadministradores. Restringe el acceso al equipo,
   al servidor y a las credenciales de la base de datos; quien los controle puede
   modificar los usuarios directamente. No envíes la contraseña al chat ni la
   guardes en Git.

   Visitar `http://localhost:3000/auth/login` e iniciar sesión con el correo
   y la contraseña elegidos.

   Otras distribuidoras pueden usar **Solicitar registro de distribuidora**.
   La cuenta y la distribuidora se crean solo cuando el superadministrador
   aprueba la solicitud en Soporte de plataforma. El registro exige que ya exista
   el primer superadministrador. No se verifica el correo ni se envían avisos:
   confirma la identidad y comunica la aprobación por otro medio.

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
- `costPrice` (Decimal)
- `salePrice` (Decimal)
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
- `creditBalance` (Decimal)
- `creditLimit` (Decimal)
- `active` (Boolean)

### Sale
- `id` (cuid)
- `distributorId` (FK)
- `customerId` (FK)
- `totalAmount` (Decimal)
- `paidAmount` (Decimal)
- `status` (PENDING | PAID | PARTIAL | CREDIT | CANCELLED)
- `note` (Text, opcional)
- `createdAt` (DateTime)

### SaleItem
- `id` (cuid)
- `saleId` (FK)
- `productId` (FK)
- `quantity` (Float)
- `unitPrice` (Decimal)
- `subtotal` (Decimal)

### Payment
- `id` (cuid)
- `distributorId` (FK)
- `saleId` (FK)
- `customerId` (FK)
- `amount` (Decimal)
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
por correo mediante PostgreSQL, compartido entre instancias que usan la misma
base de datos y el mismo `NEXTAUTH_SECRET`. En producción, el inicio de sesión,
registro y cambio de contraseña también limitan cada IP a 50 solicitudes por
acción cada 15 minutos. El límite no se borra al iniciar sesión y puede afectar
a usuarios que comparten red. Los cuerpos de autenticación y soporte están
limitados a 16 KiB, incluso sin `Content-Length`. En producción se necesita
HTTPS para la cookie segura.
El primer superadministrador se crea únicamente por terminal con
`npm run setup:admin`. Las nuevas distribuidoras requieren aprobación manual,
pero el registro no verifica correo; verifica la identidad por otro medio.

Las acciones de soporte exitosas se registran en `support_audit` dentro de
la misma transacción: actor, acción, identificadores afectados, estado y fecha,
sin contraseñas ni hashes. Si falla el registro, se revierte la acción. No
registra consultas ni intentos fallidos; protege el acceso a la base, conserva
las copias y supervisa estos registros fuera de la aplicación.

El panel `/admin` es exclusivo del superadministrador. Permite ver
distribuidoras y usuarios, crear gerentes o vendedores, suspender o reactivar
distribuidoras, activar o desactivar usuarios y restablecer contraseñas. Un
gerente accede a las operaciones de su distribuidora; un vendedor solo puede
consultar su inventario (incluidos precios de costo y venta), cerrar sesión y
cambiar su contraseña. Estas restricciones se aplican también en las API. El
rol `ADMIN` de cuentas existentes conserva los permisos de gerente, no de
superadministrador. Solo el superadministrador puede crear usuarios.
El panel no permite operar inventarios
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
En Inventario, los gerentes y administradores pueden usar «Editar precios»
para cambiar el costo y el precio de venta de un producto activo. La operación
no cambia el stock ni las ventas anteriores; el precio nuevo se usa por defecto
al seleccionar el producto en una venta nueva. La API correspondiente es
`POST /api/products/{id}/prices`, con `costPrice` y `salePrice`.
La acción «Retirar» solo permite productos con stock cero: los desactiva sin
borrar movimientos ni ventas. El SKU permanece reservado y no hay una pantalla
de reactivación.
Las ventas se registran por defecto como consumidor final, sin crear un cliente.
En «Nueva venta», «Imprimir Factura» imprime el carrito sin guardar la venta.
El ticket siempre dice «CONSUMIDOR FINAL», aunque se haya seleccionado
un cliente, y no tiene número de venta. Para conservar la venta hay que usar
«Guardar venta»; después el carrito se vacía. La impresión está diseñada para
papel de 58 mm: selecciona en Windows y en el navegador un tamaño de papel de
58 mm de ancho y suficiente longitud para el ticket, sin encabezados ni pies del
navegador. El tamaño y avance del papel, así como la compatibilidad con el
controlador Generic / Text Only, dependen del navegador, controlador e impresora
y deben verificarse en el equipo.
Se puede seleccionar un cliente existente; si una venta sin identificar tiene
saldo pendiente, se muestra por separado en cuentas con su identificador de
venta, pero no identifica quién debe. En `/accounts`, cada abono se aplica a una venta concreta; las ventas saldadas
desaparecen de la lista pendiente. El resumen calcula ventas y pagos desde el
inicio del mes actual hasta la hora de consulta, usando la zona horaria del
dispositivo. La cartera representa el saldo pendiente actual de todas las
ventas, no solo las del mes. Las ventas canceladas y sus pagos se excluyen.
En «Ventas por mes» se pueden consultar los totales por año y descargar un
archivo Excel por mes, con una fila por venta. Las fechas y límites de cada mes
usan la zona horaria del dispositivo; los abonos, saldos y estados del archivo
son los actuales, no los que había al terminar el mes. La consulta excluye las
ventas canceladas y no crea un cierre contable. Usa «Actualizar» para consultar
los datos nuevamente.
La ganancia bruta resta al importe vendido el costo de cada producto multiplicado
por su cantidad y redondeado por línea; no descuenta gastos. Las ventas nuevas
conservan el costo del momento de la venta. Las anteriores, sin costo histórico,
usan el costo actual como estimación y pueden cambiar al editarlo; las cifras
que incluyen esas ventas se identifican como estimadas. Las ganancias incluyen
ventas a crédito y no representan dinero cobrado.
El indicador de inventario muestra productos activos agotados (stock igual o
inferior a cero); no pretende estimar un punto de reposición.
«Inventario al costo» suma el stock de los productos activos multiplicado por
su costo de compra actual y redondea el total a dos decimales. No representa el
valor de venta ni el costo histórico de adquisición. Se actualiza al volver a
abrir o recargar el resumen.

Todos los importes son números con hasta dos decimales. Los subtotales se
redondean a dos decimales por línea. Los precios de venta se proporcionan en
la solicitud. `creditBalance` representa la **deuda pendiente**, no el crédito
disponible; estas rutas no aplican `creditLimit`. Si ya existen datos con otra
interpretación, deben conciliarse antes de utilizar estas rutas.
Los importes se almacenan como `Decimal` de dos decimales. La migración rechaza
datos antiguos con más decimales en lugar de redondearlos automáticamente; hay
que conciliarlos antes de volver a intentarla. Las cantidades de inventario
siguen siendo `Float`. `CREDIT` no se acepta como método de pago: el crédito es
el saldo sin pagar, no un abono recibido.

- `POST /api/inventory/movements`: entrada
  `{"productId":"...","type":"IN","quantity":10}`; ajuste por diferencia
  `{"productId":"...","type":"ADJUSTMENT","mode":"delta","quantity":-2}`;
  o ajuste a stock final
  `{"productId":"...","type":"ADJUSTMENT","mode":"stock","quantity":8}`.
  La cantidad guardada en el movimiento de ajuste es siempre la diferencia
  firmada. Se rechazan ajustes sin cambios y stock negativo.
- `POST /api/sales`:
  `{"items":[{"productId":"...","quantity":2,"unitPrice":15}],"payment":{"amount":10,"method":"CASH"}}`.
  `customerId`, `payment` y `note` son opcionales; sin cliente se registra
  como consumidor final y sin pago la venta queda a crédito.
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
npm run db:deploy        # Aplicar migraciones existentes en producción
npm run db:studio        # Abrir Prisma Studio
npm run setup:admin      # Crear la primera distribuidora y administrador
node --test tests/business.test.cjs  # Pruebas unitarias de lógica y validación
```

Las pruebas unitarias simulan Prisma; no sustituyen las pruebas de integración
con PostgreSQL, especialmente para verificar concurrencia y aislamiento real.

## Preparación para Railway

Railway ofrece el plan [Hobby](https://railway.com/pricing). Consulta el precio
y los cargos actuales: el consumo y las copias de seguridad pueden generar
costos adicionales. No se ha configurado ni publicado automáticamente.

**Antes de publicar para un negocio real:** verificar el proxy y la protección
por IP en Railway, probar la recuperación de copias en producción y revisar las
funciones de negocio. El registro no verifica la propiedad del correo. La
protección no sustituye una revisión de seguridad ni bloquea todo abuso.

La aplicación confía en `X-Real-IP` solo en producción cuando se configura
`AUTH_TRUST_PROXY=railway`; si falta la configuración o la IP no es válida,
rechaza las solicitudes de autenticación. **No activar esta opción si se puede
acceder directamente a la aplicación o si otro proxy permite falsificar esa
cabecera.** Aunque Railway documenta la cabecera, hay que comprobar que el
proxy real la sobrescriba incluso cuando un cliente la envía. Dejar PostgreSQL
y el servicio interno inaccesibles desde redes no confiables.

Ensayar en un entorno temporal de Railway antes de abrir el servicio a clientes:
desde la misma conexión, enviar 51 solicitudes JSON inválidas a
`/api/auth/login`, cada una con un `X-Real-IP` falso distinto. La última debe
recibir 429. Si no ocurre, no se puede confiar en la cabecera: no publicar
hasta corregir la configuración del proxy. Esperar 15 minutos para que venza
el límite de la conexión de prueba.

Pasos de preparación:

1. Crear un proyecto en Railway con un servicio para este repositorio y otro
   para PostgreSQL. Mantener PostgreSQL accesible solo por la red privada.
2. Configurar en el servicio de la aplicación `DATABASE_URL` con la URL privada
   de PostgreSQL, `NEXTAUTH_SECRET` con un valor aleatorio privado de al menos
   32 bytes, `NEXTAUTH_URL` con la URL HTTPS pública de la aplicación y
   `AUTH_TRUST_PROXY=railway` solo tras verificar el proxy como se indica
   arriba. No subir `.env.local` ni contraseñas a Git. Usar el mismo secreto
   en todas las instancias de la aplicación.
3. Configurar `npm run db:deploy` como comando de predespliegue en Railway
   y `npm run start` como comando de inicio. El build `npm run build` genera
   el cliente de Prisma. Comprobar que las migraciones terminen correctamente
   antes de aceptar tráfico.
4. En una base **vacía**, la migración inicial crea las tablas. Crear el
   superadministrador mediante `npm run setup:admin` en una terminal privada
   conectada a esa base, nunca mediante un formulario público.
5. Para conservar una base **existente**, primero hacer una copia y probar su
   restauración en otra base aislada. No ejecutar `db:push` ni `migrate deploy`
   a ciegas sobre datos reales. Si ya tiene historial de Prisma, conservarlo
   al restaurar y verificar que corresponda a las migraciones del repositorio.
   Si no tiene historial, comparar el esquema con la migración inicial y
   registrar la línea base con `prisma migrate resolve --applied` únicamente
   después de verificar que coinciden; consultar la documentación de Prisma
   sobre baselines. Ensayar el procedimiento completo en una copia antes de
   aplicarlo a la base definitiva.
6. Configurar copias automáticas, comprobar su restauración periódicamente y
   supervisar errores, disponibilidad y costos. La aplicación local y sus
   datos no se trasladan por conectar el repositorio: la migración de datos
   es una operación separada que requiere planificación y autorización.

`package.json` fuerza versiones corregidas de dependencias transitivas,
incluida una versión mayor de `deepmerge-ts` para la CLI de Prisma 6. Al
actualizar Prisma, revisar estas excepciones y volver a probar generación,
migraciones y despliegue. `npm audit --omit=dev` es una comprobación puntual,
no una garantía de ausencia de vulnerabilidades.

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
