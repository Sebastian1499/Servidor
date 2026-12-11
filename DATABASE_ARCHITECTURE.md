# 📊 Arquitectura de Base de Datos - Inventario App

## Diagrama de Relaciones

```
┌─────────────────┐
│   Distributor   │
│   (Tenant)      │
└────────┬────────┘
         │
    ┌────┴─────────────────────────────┬────────────┬────────────┐
    │                                   │            │            │
┌───▼───────┐  ┌──────────────┐  ┌────▼──────┐  ┌──▼─────┐  ┌──▼──────────┐
│   User    │  │   Product    │  │ Customer  │  │  Sale  │  │  Payment    │
│           │  │              │  │           │  │        │  │             │
│ - id      │  │ - id         │  │ - id      │  │ - id   │  │ - id        │
│ - email   │  │ - sku        │  │ - busName │  │ - cust │  │ - saleId    │
│ - name    │  │ - name       │  │ - type    │  │ - total│  │ - customerId│
│ - role    │  │ - stock      │  │ - credit  │  │ - paid │  │ - amount    │
└───────────┘  │ - costPrice  │  └───┬──────┘  └───┬────┘  │ - method    │
               │ - salePrice  │      │            │        └─────────────┘
               └──────┬───────┘      │            │
                      │              │            │
                  ┌───▼──────────┐   │            │
                  │InventoryMove │   │            │
                  │              │   │            │
                  │ - type (IN)  │   │            │
                  │ - quantity   │   │            │
                  │ - note       │   │            │
                  └──────────────┘   │            │
                                     │            │
                                  ┌──▼──────────┐
                                  │  SaleItem   │
                                  │             │
                                  │ - productId │
                                  │ - quantity  │
                                  │ - unitPrice │
                                  │ - subtotal  │
                                  └─────────────┘
```

## Flujo de Datos

### 1. Inventario
```
Producto → Stock Base
         ↓
    Movimientos de Inventario
         ├─ IN (Entrada/Compra)
         ├─ OUT (Salida/Venta)
         └─ ADJUSTMENT (Ajuste)
         ↓
    Stock Actualizado
```

### 2. Venta
```
Cliente + Productos
    ↓
Crear Venta
    ├─ Items de Venta
    └─ Estado: PENDING/CREDIT
    ↓
Registrar Pago(s)
    ├─ PAID (Pagado completo)
    ├─ PARTIAL (Pagado parcial)
    └─ CREDIT (Crédito)
    ↓
Movimiento de Inventario OUT
    ↓
Actualizar Balance de Crédito del Cliente
```

### 3. Control de Crédito
```
Cliente
    ├─ creditLimit (Límite permitido)
    ├─ creditBalance (Deuda pendiente)
    └─ Pagos registrados
         ↓
    Validar antes de crear venta a crédito
```

## Enums y Tipos

### UserRole
- `ADMIN` - Acceso completo
- `MANAGER` - Gestión de operaciones
- `STAFF` - Operaciones básicas

### BusinessType
- `RESTAURANT`
- `SALSAMENTARIA`
- `COMIDA_RAPIDA`
- `OTRO`

### InventoryMovType
- `IN` - Entrada de inventario
- `OUT` - Salida de inventario
- `ADJUSTMENT` - Ajuste manual

### SaleStatus
- `PENDING` - En proceso
- `PAID` - Pagada completamente
- `PARTIAL` - Pagada parcialmente
- `CREDIT` - A crédito
- `CANCELLED` - Cancelada

### PaymentMethod
- `CASH` - Efectivo
- `TRANSFER` - Transferencia
- `CHECK` - Cheque
- `CARD` - Tarjeta
- `CREDIT` - Crédito

## Estrategia de Isolamiento de Datos (Multi-Tenant)

Cada modelo incluye `distributorId` para garantizar:
- Separación completa de datos entre distribuidoras
- Consultas de base de datos siempre filtradas por `distributorId`
- Validación de acceso en middleware y rutas API

```typescript
// Ejemplo: Obtener productos de un distribuidor
const products = await db.product.findMany({
  where: {
    distributorId: tenantId,  // ← Siempre incluir
    active: true
  }
})
```

## Índices de Rendimiento

Se han creado índices en:
- `User.distributorId` - Búsquedas por tenant
- `Product.distributorId, active` - Productos activos
- `Sale.distributorId, createdAt` - Historial de ventas
- `Customer.distributorId, businessType` - Filtros de clientes
- `Payment.paidAt` - Reportes de pagos
- `InventoryMovement.createdAt` - Historial de movimientos

## Consideraciones de Desarrollo

1. **Siempre validar tenantId**: En cada ruta API, verificar que el usuario 
   pertenece al distribuidor antes de hacer operaciones

2. **Cascadas de eliminación**: 
   - Distributor DELETE → cascada a todos sus datos
   - Sale DELETE → cascada a SaleItems y Payments
   - Usar RESTRICT en relaciones críticas (Product, Customer)

3. **Transacciones**: Para operaciones complejas (crear venta + movimiento inventario)

4. **Validaciones de negocio**:
   - Stock suficiente antes de crear venta
   - Deuda pendiente acumulada por ventas a crédito
   - Pago no puede exceder monto total de venta
