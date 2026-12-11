# ✅ CHECKLIST DE INSTALACIÓN Y CONFIGURACIÓN

## Fase 1: Setup Inicial (30 minutos)

- [ ] Ubicar proyecto en: `C:\Users\famia\Desktop\app-dist`
- [ ] Abrir terminal en la carpeta del proyecto
- [ ] Ejecutar: `npm install` (esperar a que termine)
- [ ] Crear archivo `.env.local` en la raíz del proyecto
- [ ] Copiar contenido de `.env.example` a `.env.local`
- [ ] Configurar `DATABASE_URL` con credenciales PostgreSQL

### Variables de entorno (.env.local)

```env
# Reemplazar con tus valores reales
DATABASE_URL="postgresql://usuario:contraseña@localhost:5432/inventario_app"
NEXTAUTH_SECRET="una-clave-secreta-super-larga-aqui"
NEXTAUTH_URL="http://localhost:3000"
```

---

## Fase 2: Base de Datos (15 minutos)

- [ ] Crear BD PostgreSQL: `inventario_app`
- [ ] Verificar conexión con `psql` o cliente favorito
- [ ] Ejecutar: `npm run db:push` (crear tablas)
- [ ] Verificar creación: `npm run db:studio` (abrirá Prisma Studio)
- [ ] Revisar tablas en Prisma Studio

### Comandos de BD

```bash
# Crear tablas de cero
npm run db:push

# Generar cliente Prisma
npm run db:generate

# Abrir Prisma Studio (interfaz gráfica)
npm run db:studio

# Para migraciones (si cambias schema.prisma)
npm run db:migrate -- --name nombre_migracion
```

---

## Fase 3: Verificación del Proyecto (10 minutos)

- [ ] Revisar estructura de carpetas:
  ```
  ✅ app/
  ✅ components/
  ✅ lib/
  ✅ hooks/
  ✅ types/
  ✅ prisma/schema.prisma
  ✅ package.json
  ✅ tsconfig.json
  ```

- [ ] Verificar archivos de configuración:
  - [ ] `tailwind.config.ts`
  - [ ] `next.config.ts`
  - [ ] `tsconfig.json`
  - [ ] `postcss.config.js`

- [ ] Revisar validadores:
  - [ ] `lib/validators/auth.ts`
  - [ ] `lib/validators/product.ts`
  - [ ] `lib/validators/customer.ts`
  - [ ] `lib/validators/sale.ts`

---

## Fase 4: Iniciar Desarrollo (5 minutos)

- [ ] Ejecutar: `npm run dev`
- [ ] Abrir navegador en: `http://localhost:3000`
- [ ] Verificar que cargue correctamente
- [ ] Ver página de inicio con botones "Iniciar Sesión" y "Registrarse"

---

## 📚 Documentación para Leer

**Antes de empezar a programar, lee en este orden:**

1. ✅ **[QUICKSTART.md](./QUICKSTART.md)** (5 min)
   - Resumen ejecutivo del proyecto
   - Decisiones arquitectónicas

2. ✅ **[DATABASE_ARCHITECTURE.md](./DATABASE_ARCHITECTURE.md)** (10 min)
   - Esquema de BD con diagramas
   - Relaciones y flujos de datos
   - Estrategia multi-tenant

3. ✅ **[PROJECT_STRUCTURE.md](./PROJECT_STRUCTURE.md)** (5 min)
   - Mapa visual de carpetas
   - Convenciones de código

4. ✅ **[DEVELOPMENT.md](./DEVELOPMENT.md)** (15 min)
   - Guía de desarrollo
   - Mejores prácticas
   - Ejemplos de código

5. ✅ **[README.md](./README.md)** (5 min)
   - Resumen general

---

## 🛠️ Desarrollo - Fase 1: Autenticación

Cuando estés listo para empezar a code, sigue este orden:

### 1. Crear componentes de formulario
- [ ] `components/forms/LoginForm.tsx`
- [ ] `components/forms/RegisterForm.tsx`
- [ ] `components/ui/Button.tsx`
- [ ] `components/ui/Input.tsx`

### 2. Crear rutas de autenticación
- [ ] `app/(auth)/login/page.tsx`
- [ ] `app/(auth)/register/page.tsx`
- [ ] `app/(auth)/layout.tsx`

### 3. Crear API de autenticación
- [ ] `app/api/auth/login/route.ts`
- [ ] `app/api/auth/register/route.ts`
- [ ] `app/api/auth/logout/route.ts`

### 4. Crear middleware de autenticación
- [ ] `middleware.ts` (en raíz)
- [ ] Proteger rutas del dashboard

---

## 💾 Commits Recomendados

```bash
# Initial setup
git commit -m "Initial project setup with Prisma schema and validations"

# After auth implementation
git commit -m "Add authentication with JWT and login/register pages"

# After dashboard
git commit -m "Add dashboard layout with sidebar and header"

# After each feature
git commit -m "Add inventory management CRUD"
git commit -m "Add customer management system"
git commit -m "Add sales creation and processing"
```

---

## 🧪 Testing

Una vez implementada cada feature:

```bash
# Correr tests (cuando los tengas)
npm run test

# Correr linter
npm run lint

# Build de producción
npm run build
```

---

## 🚀 Deploy

Cuando esté listo para producción:

```bash
# Vercel (recomendado para Next.js)
npm i -g vercel
vercel

# O servidor propio
npm run build
npm run start
```

---

## 🔍 Troubleshooting

### Error: "Database connection refused"
- Verifica que PostgreSQL esté ejecutándose
- Verifica `DATABASE_URL` en `.env.local`
- Verifica usuario/contraseña

### Error: "Module not found"
- Ejecuta: `npm install`
- Ejecuta: `npm run db:generate`

### Error: "Port 3000 already in use"
- Usa otro puerto: `npm run dev -- -p 3001`

### Error: "Prisma Client not found"
- Ejecuta: `npm run db:generate`

---

## ✨ Próximas Features

Después de autenticación, siguiendo este order:

1. **Dashboard Base** (semana 1)
   - Sidebar y header
   - Stats cards
   - Gráficos básicos

2. **Inventario** (semana 2)
   - Listar productos
   - Crear/editar productos
   - Movimientos de stock

3. **Clientes** (semana 2)
   - CRUD de clientes
   - Visualizar saldo de crédito
   - Historial de compras

4. **Ventas** (semana 3)
   - Crear venta con múltiples items
   - Validar stock
   - Registrar pagos

5. **Reportes** (semana 3-4)
   - Reporte de ventas
   - Inventario bajo stock
   - Clientes con mora

---

## 📞 Soporte y Referencias

| Tema | Recurso |
|------|---------|
| Next.js | https://nextjs.org/docs |
| Prisma | https://www.prisma.io/docs |
| TypeScript | https://www.typescriptlang.org/docs |
| Tailwind | https://tailwindcss.com/docs |
| Zod | https://zod.dev |
| React Hook Form | https://react-hook-form.com |

---

## ✅ Checklist Final

Cuando hayas completado todo:

- [ ] Proyecto inicializado
- [ ] BD configurada y conectada
- [ ] npm run dev funciona
- [ ] Página inicio carga correctamente
- [ ] Documentación leída
- [ ] Lista para comenzar desarrollo

---

**Felicidades! 🎉 Tu proyecto está listo para desarrollo.**

Próximo paso: Comienza con autenticación (lee DEVELOPMENT.md para ejemplos)
