# 🐾 Croquetas Club

> «No puedes llevarlos a todos a casa. Pero puedes ayudar a llenarles el plato.»

Plataforma de microfilantropía para financiar **exclusivamente la alimentación** de perros y gatos en
situación de calle. Cada animal tiene un perfil con fotos, publicaciones y un diario de alimentación; las
personas lo siguen y patrocinan su comida, y todo el dinero se rastrea en un libro financiero público.

Croquetas Club **no** es refugio, casa de ayuda, asociación de rescate, centro de adopción ni clínica.

| Capa | Tecnología |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, componentes shadcn/ui, TanStack Query, Zustand, React Hook Form + Zod, Recharts, React Leaflet, vite-plugin-pwa |
| Backend | Python, Django 5.2 LTS, Django REST Framework, Simple JWT, drf-spectacular, Celery |
| Datos | PostgreSQL (SQLite en local), Redis, Cloudflare R2 |
| Infra | Docker Compose, Nginx, Gunicorn, Debian |

> **Pagos:** por defecto funciona con una **pasarela de prueba interna** que no mueve dinero real. La
> integración con Mercado Pago está implementada y probada con respuestas simuladas; no debe activarse
> hasta definir quién recibe los fondos ([docs/COMPLIANCE.md](docs/COMPLIANCE.md)).

## Puesta en marcha local (Windows, sin Docker)

Requisitos: Python 3.12+ y Node 20+.

```powershell
cd backend
py -3 -m venv .venv
.\.venv\Scripts\pip install -r requirements\dev.txt
.\.venv\Scripts\python manage.py migrate
.\.venv\Scripts\python manage.py seed_demo
.\.venv\Scripts\python manage.py runserver 127.0.0.1:8000
```

En otra terminal:

```powershell
cd frontend
npm install
npm run dev
```

Abre <http://localhost:5173>. Vite redirige `/api` y `/media` al backend. La API documentada está en
<http://127.0.0.1:8000/api/docs/>.

### Cuentas de demostración

`seed_demo` crea 10 perros, 10 gatos, 5 alimentadores, 20 patrocinadores, 30 publicaciones,
20 alimentaciones y 30 donaciones simuladas, **todo marcado como DEMO** (también las imágenes, que son
ilustraciones generadas). Contraseña local: `CroquetasDemo2026!` (o `DEMO_PASSWORD`).

| Rol | Correo |
|---|---|
| Administración | `admin@demo.croquetas.club` |
| Alimentador | `alimentador1@demo.croquetas.club` … `alimentador5@…` |
| Patrocinador | `patrocinador1@demo.croquetas.club` … `patrocinador20@…` |

## Docker

```bash
cp .env.example .env   # rellenar claves
docker compose up --build
```

Levanta PostgreSQL, Redis, API, worker y beat de Celery y Nginx con la SPA en <http://localhost:8080>.
Detalles en [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Pruebas

```powershell
cd backend; .\.venv\Scripts\python -m pytest
cd frontend; npm test; npm run build
cd frontend; npx playwright test      # E2E (requiere backend y frontend corriendo)
```

## Documentación

[Plan y alcance](docs/PLAN.md) · [Arquitectura](docs/ARCHITECTURE.md) · [Modelo de datos](docs/DATABASE.md) ·
[API](docs/API.md) · [Seguridad](docs/SECURITY.md) · [Despliegue](docs/DEPLOYMENT.md) ·
[Cumplimiento](docs/COMPLIANCE.md) · [Estado real](docs/STATUS.md)
