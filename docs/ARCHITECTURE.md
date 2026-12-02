# Arquitectura

## Visión general

Monolito modular: un único backend Django con aplicaciones independientes por dominio y una SPA React
instalable (PWA). Se separan frontend, backend, base de datos, almacenamiento multimedia, procesamiento
asíncrono e integraciones externas.

```
                ┌──────────────────────────── Nginx ─────────────────────────────┐
Navegador/PWA ──┤ /            → SPA estática (React + Vite)                    │
                │ /api/*       → Gunicorn → Django REST (/api/v1)               │
                │ /media/*     → volumen local  (o Cloudflare R2 vía URL pública)│
                └────────────────────────────────────────────────────────────────┘
Django ── PostgreSQL (datos + libro financiero)
       ── Redis (caché, throttling, broker)
       ── Celery worker (notificaciones, push) / beat (renovaciones, conciliación)
       ── Mercado Pago API (checkout + consulta de pagos)   ◄── webhook firmado
```

## Backend (`backend/`)

| App | Responsabilidad |
|---|---|
| `core` | Utilidades transversales: permisos, paginación, validación de archivos, ubicación aproximada, detector de alcance, dashboards, salud, `seed_demo` |
| `accounts` | Usuario (login por correo), perfil, roles, solicitudes de verificación de alimentador, administración de usuarios |
| `animals` | Perfiles, galería, seguidores, mapa; `selectors.py` concentra las consultas con métricas |
| `social` | Publicaciones con foto/video, likes, comentarios, feed por cursor |
| `donations` | Donaciones y patrocinios recurrentes; `services.py` abre el checkout y genera renovaciones |
| `payments` | Pasarelas (`providers.py`), webhooks, idempotencia, conciliación; `services.apply_status` es la **única** vía para cambiar el estado de un pago |
| `transparency` | Libro de partida doble inmutable, asignaciones, desembolsos, métricas públicas |
| `food_logs` | Diario de alimentación, evidencias, gastos con comprobante |
| `notifications` | Notificaciones in-app y Web Push |
| `moderation` | Reportes, ocultamiento y restauración de contenido |
| `gamification` | Insignias |
| `audit` | Bitácora solo-inserción |

Convenciones: las vistas validan y delegan; la lógica de negocio vive en `services.py` (escrituras) y
`selectors.py` / `ledger.py` (lecturas). Las operaciones financieras usan `transaction.atomic` y
`select_for_update`. El dinero es siempre `Decimal`.

### Flujo de una donación

1. `POST /api/v1/donations/` con `Idempotency-Key` → crea `Donation(PENDING)` + `Payment(PENDING)` y pide
   un checkout a la pasarela configurada. **No toca el libro.**
2. El usuario paga en la pasarela (Mercado Pago o el sandbox interno).
3. La pasarela envía un webhook. Se verifica la firma, se registra el evento (único por `event_id`) y,
   para pasarelas reales, se **consulta el pago a la API** de la pasarela.
4. `apply_status` valida monto, moneda y referencia; aprueba el pago, marca la donación como pagada, crea
   los asientos del libro, activa/renueva la suscripción, notifica y evalúa insignias.
5. Celery beat concilia cada 15 min los pagos pendientes consultando la pasarela.

El frontend **nunca** confirma un pago: la página de resultado solo consulta el estado.

## Frontend (`frontend/`)

React + TypeScript + Vite, Tailwind CSS con tokens en variables CSS, componentes estilo shadcn/ui,
TanStack Query para datos del servidor, Zustand para la sesión (token de acceso solo en memoria),
React Hook Form + Zod para formularios, Recharts, React Leaflet y vite-plugin-pwa.

## Autenticación

- Access JWT (10 min) en memoria del navegador; nunca en `localStorage`.
- Refresh JWT (14 días) en cookie `HttpOnly; SameSite=Strict; Path=/api/v1/auth/`, con rotación y lista
  negra. Los endpoints de auth exigen además `X-Requested-With: XMLHttpRequest`.
- Cambiar la contraseña revoca todos los refresh emitidos.

## Decisiones

| Decisión | Motivo |
|---|---|
| Partida doble con asientos inmutables | Auditoría y conciliación; imposible «editar» dinero |
| Sandbox interno como pasarela por defecto | Permite el producto completo sin cobrar hasta que exista la entidad legal |
| Ubicación redondeada en el servidor | El frontend no puede filtrar lo que nunca se guardó |
| Celery en modo eager sin Redis | Desarrollo local en Windows sin Docker |
| SQLite local / PostgreSQL en Docker | Mismo código; `DATABASE_URL` decide |
