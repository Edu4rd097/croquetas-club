# Seguridad

Referencia: OWASP ASVS 4.0 nivel 2 como objetivo. Cada control indica dónde vive y qué prueba lo cubre.

| Área | Control | Implementación | Prueba |
|---|---|---|---|
| Autenticación | Contraseñas ≥ 10, validadores de Django, PBKDF2 | `settings.AUTH_PASSWORD_VALIDATORS` | `test_register_requires_terms_and_strong_password` |
| Sesión | Access 10 min en memoria; refresh HttpOnly/Strict con rotación y lista negra | `accounts/views.py` | `test_login_refresh_rotation_and_logout` |
| CSRF | Refresh solo en cookie `SameSite=Strict` + cabecera `X-Requested-With` obligatoria; el resto usa `Authorization: Bearer` | `_require_guard_header` | `test_auth_endpoints_require_guard_header` |
| Revocación | Cambio de contraseña invalida todos los refresh | `PasswordChangeView` | `test_password_change_revokes_sessions` |
| Autorización | RBAC (SPONSOR/FEEDER verificado/ADMIN) y permisos por objeto (`Animal.can_manage`) | `core/permissions.py` | `test_feeder_cannot_edit_or_archive_others_animal`, `test_admin_endpoints_reject_non_admin` |
| IDOR | Querysets filtrados por propietario (pagos, notificaciones, suscripciones, gastos) | vistas | `test_cannot_complete_someone_elses_payment_or_read_it`, `test_notifications_are_private` |
| Escalada | El rol nunca se acepta del cliente | serializers | `test_cannot_escalate_role_at_registration`, `test_me_cannot_change_role` |
| Pagos | Webhook con HMAC; consulta a la pasarela; validación de monto/moneda/referencia; idempotencia por clave y por evento | `payments/` | `test_forged_webhook_rejected`, `test_signed_webhook_with_wrong_amount_is_ignored`, `test_mercadopago_flow_*` |
| Integridad financiera | Libro inmutable, partida doble, saldos validados con bloqueo de fila | `transparency/` | `test_entries_are_immutable`, `test_double_entry_always_balances` |
| Archivos | Tipo por contenido (Pillow / firma de video / PDF), tamaño máximo, nombre aleatorio, CSP `sandbox` en `/media/` | `core/validators.py`, Nginx | `test_gallery_upload_validates_content`, `test_rejects_non_media_upload` |
| Inyección | Solo ORM; el único SQL directo (backdating de datos demo) usa parámetros | — | — |
| XSS | React escapa por defecto; API con CSP `default-src 'none'`; SPA con CSP estricta en Nginx | middleware, Nginx | `test_security_headers` |
| Rate limiting | DRF throttles por ámbito + `limit_req` en Nginx | settings, Nginx | — |
| Caché | Respuestas autenticadas `no-store`; el service worker no cachea `/api` | middleware, PWA | `test_authenticated_responses_not_cacheable` |
| Privacidad | Ubicación redondeada a ~1 km con desplazamiento; donaciones públicas anonimizadas; opción de patrocinio anónimo | `core/geo.py` | `test_feeder_creates_with_approximate_location_only`, `test_map_exposes_only_approximate_fields` |
| Auditoría | `AuditLog` solo-inserción sin secretos | `audit/` | `test_audit_log_written_for_sensitive_actions` |
| Secretos | Solo variables de entorno; `prod.py` falla sin `DJANGO_SECRET_KEY` fuerte; `.env` en `.gitignore` | settings | — |
| Transporte | HTTPS, HSTS, `SECURE_PROXY_SSL_HEADER` en producción | `prod.py`, Nginx | — |
| Respaldos | `pg_dump` diario cifrado y copia externa | `infrastructure/scripts/backup.sh` | — |

## Pendiente antes de producción real

- Pentest externo y revisión del flujo de Mercado Pago con cuenta de producción.
- MFA para administradores (TOTP).
- Escaneo antivirus de archivos subidos (ClamAV) si se abren las subidas a más usuarios.
- Monitoreo y alertas (Sentry, uptime) y rotación de claves documentada.
