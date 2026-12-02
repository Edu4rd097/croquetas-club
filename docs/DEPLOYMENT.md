# Despliegue (Debian + Docker Compose)

> Estado: la configuración está escrita pero **no se ha ejecutado** en este equipo (Docker Desktop no
> estaba corriendo durante el desarrollo). Ver [STATUS.md](STATUS.md).

## 1. Servidor

Debian 12, 2 vCPU / 4 GB RAM mínimo. Instalar Docker Engine + plugin compose, `ufw` (22, 80, 443) y
`unattended-upgrades`.

## 2. Configuración

```bash
git clone <repo> /opt/croquetas-club && cd /opt/croquetas-club
cp .env.example .env
python3 -c "import secrets;print(secrets.token_urlsafe(64))"   # DJANGO_SECRET_KEY y JWT_SIGNING_KEY
nano .env      # dominio en DJANGO_ALLOWED_HOSTS, CSRF_TRUSTED_ORIGINS, FRONTEND_URL, PUBLIC_API_URL
docker compose up -d --build
docker compose exec backend python manage.py createsuperuser
```

## 3. HTTPS

Opción A: Cloudflare delante (proxy naranja, SSL «Full (strict)» con certificado de origen montado en
Nginx). Opción B: certbot en el host y Nginx escuchando en 443. En ambos casos activar la línea HSTS de
`infrastructure/nginx/nginx.conf` y `SECURE_SSL_REDIRECT=true`.

## 4. Cloudflare R2

Crear bucket y token con permiso de escritura solo sobre ese bucket; rellenar `R2_*`. Con `R2_PUBLIC_DOMAIN`
los archivos se sirven por un dominio propio. Sin estas variables se usa el volumen `media`.

## 5. Pagos

Mantener `PAYMENTS_PROVIDER=simulated` hasta cumplir [COMPLIANCE.md](COMPLIANCE.md). Para Mercado Pago:
crear aplicación, configurar la URL de notificaciones `https://<dominio>/api/v1/payments/webhooks/mercadopago/`,
copiar la clave secreta de webhooks en `MERCADOPAGO_WEBHOOK_SECRET` y usar credenciales `TEST-` primero.
En producción `SIMULATED_PAYMENTS_ENABLED` es `false` por defecto.

## 6. Operación

- Respaldos: `infrastructure/scripts/backup.sh` en cron diario; probar restauración mensual con `pg_restore`.
- Actualizar: `git pull && docker compose up -d --build` (las migraciones corren al iniciar `backend`).
- Integridad del libro: `GET /api/v1/admin/ledger-audit/` debe reportar `balanced: true`.
- Logs: `docker compose logs -f backend worker beat web`.
