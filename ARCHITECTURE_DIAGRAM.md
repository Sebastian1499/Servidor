# 🏗️ Diagramas de Arquitectura

## 1. Arquitectura General del Sistema

```mermaid
graph TB
    User["👤 Usuario"]
    Browser["🌐 Navegador"]
    NextJS["Next.js App Router"]
    API["API Routes"]
    DB["PostgreSQL"]
    Prisma["Prisma ORM"]
    
    User -->|Visita| Browser
    Browser -->|HTTP| NextJS
    NextJS -->|Fetches| API
    API -->|Queries| Prisma
    Prisma -->|SQL| DB
    
    NextJS -->|Sirve| Components["React Components"]
    Components -->|Validación| Zod["Zod Schemas"]
    Components -->|Estilos| Tailwind["Tailwind CSS"]
```

## 2. Flujo de Autenticación

```mermaid
sequenceDiagram
    participant U as Usuario
    participant B as Browser
    participant N as Next.js
    participant A as API /auth/login
    participant DB as PostgreSQL
    participant JWT as JWT Token

    U->>B: Ingresa credenciales
    B->>N: POST /api/auth/login
    N->>A: Valida con Zod
    A->>DB: Busca usuario
    DB-->>A: Usuario encontrado
    A->>JWT: Genera token
    JWT-->>A: Token firmado
    A-->>B: { token, user }
    B->>B: Guarda en cookie HTTP-only
    B->>N: Redirect /dashboard
    N-->>U: Dashboard cargado
```

## 3. Flujo de Creación de Venta

```mermaid
graph LR
    A["Formulario Venta"]
    B["Validación Zod"]
    C["API POST /sales"]
    D["Transacción DB"]
    E["1. Crear Sale"]
    F["2. Crear SaleItems"]
    G["3. Verificar Stock"]
    H["4. Movimiento OUT"]
    I["5. Actualizar Stock"]
    J["Respuesta Success"]
    
    A -->|Envía datos| B
    B -->|Válido| C
    C -->|Inicia| D
    D -->|Paso 1| E
    E -->|Paso 2| F
    F -->|Validación| G
    G -->|Paso 3| H
    H -->|Paso 4| I
    I -->|Commit| J
    J -->|Redirect| A
```

## 4. Estructura de Multi-Tenant

```mermaid
graph TB
    Auth["🔐 Autenticación JWT"]
    Auth -->|distributorId| M["Middleware getTenantId()"]
    
    M -->|Valida acceso| D1["Distributor 1"]
    M -->|Valida acceso| D2["Distributor 2"]
    M -->|Valida acceso| D3["Distributor N"]
    
    D1 -->|Datos aislados| DB1["Tabla: distributors"]
    D2 -->|Datos aislados| DB2["Tabla: products"]
    D3 -->|Datos aislados| DB3["Tabla: sales"]
    
    DB1 -->|distributorId=1| FIL1["WHERE distributorId=1"]
    DB2 -->|distributorId=2| FIL2["WHERE distributorId=2"]
    DB3 -->|distributorId=N| FIL3["WHERE distributorId=N"]
```

## 5. Stack Tecnológico

```mermaid
graph LR
    FE["Frontend"]
    BE["Backend"]
    DB["Database"]
    
    FE -->|React 19| R["React"]
    FE -->|Styling| T["Tailwind CSS"]
    FE -->|Form State| H["React Hook Form"]
    FE -->|Validation| Z["Zod"]
    
    BE -->|Framework| N["Next.js 15"]
    BE -->|Type Safety| TS["TypeScript"]
    BE -->|ORM| P["Prisma"]
    BE -->|Auth| JWT["JWT"]
    
    DB -->|Base| PG["PostgreSQL"]
    DB -->|Indices| IDX["Performance"]
    
    P -->|Conecta| PG
    N -->|Sirve| R
    N -->|API Routes| P
```

---

**Nota**: Para versiones interactivas, usa [Mermaid Live Editor](https://mermaid.live)
