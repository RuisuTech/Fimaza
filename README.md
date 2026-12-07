# Fimaza Multiplataforma

Sistema de inventario, ventas, compras y almacén para negocios de calzado. Funciona en web, Android e iOS con Expo y Supabase.

- Producción: `https://fimaza.ruisu.tech`
- Backend: Supabase (PostgreSQL, Auth, RLS, Edge Functions)
- Deploy web: Vercel
- Backups: GitHub Releases cifrados con GPG

## Stack

| Área | Tecnología |
| --- | --- |
| Framework | Expo SDK 54, React Native 0.81, React 19 |
| Router | expo-router v6 |
| Lenguaje | TypeScript estricto |
| Backend | Supabase PostgreSQL + Auth |
| Seguridad | RLS + RPCs `security definer` |
| PDF / archivos | expo-print, expo-file-system, expo-sharing |
| Tests | Playwright |
| Web | Vercel |

## Requisitos

- Node.js 22+
- npm
- Proyecto Supabase con Auth habilitado

## Inicio rápido

```bash
git clone https://github.com/RuisuTech/Fimaza.git
cd Fimaza
npm install
```

Crea `.env.local` a partir de `.env.example`:

```env
EXPO_PUBLIC_SUPABASE_URL=https://TU-PROJECT-REF.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=TU_ANON_KEY
```

Inicia la app:

```bash
npx expo start --web
```

Disponible en `http://localhost:8081`.

## Scripts

| Comando | Descripción |
| --- | --- |
| `npm start` | Inicia Expo |
| `npm run web` | Inicia web |
| `npm run android` | Inicia Android |
| `npm run ios` | Inicia iOS |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript sin emitir |
| `npm run export:web` | Build web en `dist/` |
| `npm run test:e2e` | Playwright |
| `npm run test:e2e:ui` | Playwright UI |

## Roles y módulos

| Rol | Acceso |
| --- | --- |
| Administrador | Todo: usuarios, ventas, compras, almacén, reportes, respaldos |
| Vendedor | Ventas, clientes, productos y reportes |
| Almacenero | Almacén, inventario, guías, productos y reportes |
| Jefe de Ventas | Ventas, compras, clientes, productos y reportes |

Los módulos se asignan en `empleados.modulos` (`Ventas`, `Compras`, `Almacen`) y se validan en rutas, RLS y RPCs.

## Flujo principal

```text
Ventas:   Carrito → Venta → Boleta → Guía de salida
Compras:  Pedido → Cotización → Orden → Guía de entrada → Factura
Almacén:  Inventario, guías de entrada/salida, ajustes y faltantes
```

**Regla clave:** el stock solo cambia al registrar una venta, una guía de entrada/salida o un ajuste de inventario. Cambiar el estado de un pedido, cotización, orden o factura no mueve stock; para ingresar mercadería se usa una **Guía de Entrada**.

- Pedido Enviado → **Atender y recibir** crea la guía de entrada y actualiza stock.
- Pedido Atendido → **Registrar entrada** si aún no tiene guía.
- Orden Emitida → **Recibir** crea la guía y actualiza stock.
- Evita pedidos repetidos: un pedido por necesidad y una sola recepción.

## Base de datos

- Migraciones en `supabase/migrations/`. Aplica las nuevas antes de desplegar.
- Última migración: `20261203000100_sprint3_backups_invoices.sql` (facturas con detalle, ajustes con motivo y respaldos lógicos).
- RLS activo en todas las tablas públicas.
- Operaciones críticas vía RPCs transaccionales con bloqueo `FOR UPDATE`.
- Respaldos lógicos en la tabla `backups`.

## Autenticación y seguridad

- Login por usuario, email o DNI con Supabase Auth.
- Contraseña mínima: 8 caracteres, mayúscula, número y carácter especial.
- Bloqueo temporal tras intentos fallidos.
- Cambio forzado de contraseña según vigencia configurada.
- Auditoría en `auditoria_sesion`.
- Las credenciales no se publican en el repositorio.

## Testing

```bash
PLAYWRIGHT_BASE_URL=https://fimaza.ruisu.tech \
E2E_ADMIN_EMAIL=... \
E2E_ADMIN_PASSWORD=... \
E2E_COLLAB_EMAIL=... \
E2E_COLLAB_PASSWORD=... \
npm run test:e2e
```

Cubre login, roles, módulos, ventas, compras, almacén, reportes, respaldos y persistencia en Supabase. Si faltan credenciales E2E, esos casos se omiten.

## Deploy web

1. Importar el repositorio en Vercel.
2. Configurar `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
3. Build: `npm run export:web` · Output: `dist`.
4. En Supabase Auth:
   - Site URL: `https://fimaza.ruisu.tech`
   - Redirect: `https://fimaza.ruisu.tech/reset-password`

## Backups

Workflow `.github/workflows/backup.yml`:

- Diario a las 03:00 UTC.
- `pg_dump` + cifrado GPG.
- Publicación como GitHub Release.
- Retención de 30 días.

Secrets: `SUPABASE_DB_URL`, `BACKUP_PASSPHRASE`.

El repositorio debe permanecer privado.

## Estructura

```text
app/              Rutas Expo (admin, colaborador, auth)
components/       Design system, gráficos y navegación
context/          Estado por dominio
lib/              Supabase, exportaciones, fechas, recibos
supabase/         Migraciones, Edge Functions y plantillas
e2e/              Pruebas Playwright
database/         Esquema SQL de referencia
```
