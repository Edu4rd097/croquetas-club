# API REST v1

Base: `/api/v1/`. Documentación interactiva OpenAPI en `/api/docs/` (Swagger) y `/api/redoc/`;
esquema en `/api/schema/`.

Errores: `{"detail": "mensaje", "errors": {campo: [..]}}`. Dinero: cadenas decimales (`"150.00"`).
Paginación por página (`count/next/previous/results`), salvo el feed que usa cursor.

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| POST | `/auth/register/` · `/auth/login/` | público + `X-Requested-With` | Devuelve `access` y fija cookie refresh |
| POST | `/auth/refresh/` · `/auth/logout/` | cookie | Rotación / revocación |
| GET/PATCH | `/users/me/` · `/users/me/profile/` | sesión | Datos propios (el rol no es editable) |
| POST | `/users/me/password/` | sesión | Cambia contraseña y revoca sesiones |
| GET/POST | `/users/me/feeder-application/` | sesión | Solicitud para ser alimentador |
| GET | `/animals/` | público | Filtros `species, city, q, needs_sponsors, featured, ordering` |
| GET | `/animals/{slug}/` | público | Perfil completo |
| POST/PATCH/DELETE | `/animals/` · `/animals/{slug}/` | alimentador dueño / admin | Alta, edición, archivo |
| POST/DELETE | `/animals/{slug}/follow/` | sesión | Seguir |
| GET | `/animals/{slug}/followers/` | público | Conteo y seguidores públicos |
| POST/DELETE | `/animals/{slug}/photos/[id]/` | dueño | Galería |
| GET | `/animals/map/` · `/animals/cities/` · `/animals/mine/` | público / alimentador | Mapa aproximado, ciudades, mis animales |
| GET | `/feed/` · `/posts/` | público | `?animal=`, `?following=1`, `?species=` (cursor) |
| POST/DELETE | `/posts/` · `/posts/{id}/` | dueño | Publicar con hasta 4 fotos/videos |
| POST/DELETE | `/posts/{id}/like/` | sesión | Like |
| GET/POST | `/posts/{id}/comments/` | público / sesión | Comentarios |
| DELETE | `/comments/{id}/` | autor, dueño, admin | |
| GET | `/donations/config/` · `/donations/recent/` | público | Montos sugeridos, donaciones recientes anonimizadas |
| GET/POST | `/donations/` | sesión | Historial / iniciar donación (`Idempotency-Key` obligatorio) |
| GET | `/subscriptions/` · POST `/subscriptions/{id}/cancel/` | sesión | Patrocinios |
| GET | `/payments/{id}/` | dueño | Estado del pago |
| POST | `/payments/sandbox/{id}/complete/` | dueño + token firmado | Solo sandbox |
| POST | `/payments/webhooks/{mercadopago,simulated,stripe}/` | firma | Webhooks |
| GET/POST | `/food-logs/` | público / dueño | Diario (`?animal=`), evidencias y comprobante opcional |
| GET/POST | `/expenses/` · POST `/expenses/{id}/approve|reject/` | alimentador / admin | Gastos con comprobante |
| GET | `/transparency/` · `/transparency/animals/{slug}/` | público | Totales y series |
| GET | `/transparency/movements/` · `/transparency/evidence/` | público | Movimientos y evidencias |
| GET | `/notifications/` · `unread_count/` · POST `{id}/read/`, `read_all/` | sesión | |
| GET/POST/DELETE | `/notifications/push/config|subscription/` | sesión | Web Push |
| POST | `/reports/` | sesión | Reportar contenido |
| GET | `/dashboard/sponsor/` · `/dashboard/feeder/` · `/dashboard/admin/` | por rol | |
| * | `/admin/users/`, `/admin/verifications/`, `/admin/reports/`, `/admin/allocations/`, `/admin/disbursements/`, `/admin/audit-logs/`, `/admin/ledger-audit/` | admin | Administración |
| GET | `/health/` · `/stats/` | público | Salud y estadísticas reales |
