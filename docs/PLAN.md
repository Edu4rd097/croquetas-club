# Croquetas Club — Análisis, alcance del MVP y plan

> «No puedes llevarlos a todos a casa. Pero puedes ayudar a llenarles el plato.»

## 1. Análisis de la especificación

Croquetas Club es una **red social de microfilantropía**: cada perro o gato en situación de calle tiene un
perfil con fotos, historias y un diario de alimentación. Las personas lo siguen y financian **solo su
comida**. El diferenciador del producto no es la red social (eso existe), sino la **transparencia
financiera verificable**: distinguir en todo momento entre dinero recaudado, asignado, desembolsado y
gastado con evidencia.

Restricción de dominio que atraviesa todo el sistema: **solo alimentación**. Nada de campañas médicas,
cirugías, rescates, adopciones ni alojamiento. Esto se aplica en tres capas:

1. El modelo no tiene ningún concepto de «campaña»: el destino del dinero es siempre `alimentación` de un
   animal o del fondo general de alimentación.
2. Los textos de animales y publicaciones pasan por un detector de alcance que marca para moderación los
   que hablan de cirugías, tratamientos, adopciones, etc.
3. Los términos y la política de donaciones lo establecen por escrito.

## 2. Alcance del MVP (lo que se entrega ahora)

| Módulo | Incluido en el MVP |
|---|---|
| Landing | Hero, CTA, destacados, cómo funciona, últimas publicaciones, transparencia, estadísticas reales, testimonios (marcados como demo), FAQ |
| Cuentas | Registro, login JWT (access en memoria + refresh HttpOnly rotativo), roles SPONSOR/FEEDER/ADMIN, solicitud de verificación de alimentador |
| Animales | Explorador con filtros, perfil completo, galería, seguidores, mapa con ubicación aproximada |
| Feed | Fotos y videos, likes, comentarios, compartir (Web Share / copiar enlace), seguir, reportar, paginación por cursor |
| Donaciones | Única, personalizada, semanal, mensual, a un animal o al fondo general; montos sugeridos $20–$250 MXN |
| Pagos | Proveedor **simulado** (sandbox interno) + Mercado Pago (Checkout Pro + webhook firmado) + interfaz preparada para Stripe; idempotencia, conciliación y estados |
| Libro financiero | Asientos inmutables; asignación del fondo general, desembolsos a alimentadores, gastos con comprobante revisados por admin |
| Diario de alimentación | Registro con fotos/videos/comprobante, historial cronológico |
| Transparencia | Totales globales y por animal, movimientos, evidencias |
| Dashboards | Patrocinador, alimentador y administrador |
| Notificaciones | In-app + Web Push opcional (si hay claves VAPID) |
| Gamificación | 5 insignias otorgadas automáticamente |
| PWA | Manifest, service worker, instalación, pantalla offline, aviso de actualización; checkout bloqueado sin conexión |
| Demo | 10 perros, 10 gatos, 5 alimentadores, 20 patrocinadores, 30 publicaciones, 20 alimentaciones, 30 donaciones simuladas, todo marcado `is_demo` y visible como «DEMO» |

**Fuera del MVP** (preparado, no activado): cobro real (requiere definir la entidad legal receptora),
Stripe operativo, CFDI/facturación, KYC automatizado de alimentadores, app nativa.

## 3. Arquitectura (resumen)

Monolito modular. Ver [ARCHITECTURE.md](ARCHITECTURE.md).

```
React PWA (Vite) ──HTTPS──> Nginx ──> Gunicorn/Django REST (/api/v1)
                                   │        ├── PostgreSQL (datos + libro)
                                   │        ├── Redis (caché, throttling, broker)
                                   │        └── Celery worker/beat (notificaciones, renovaciones, conciliación)
                                   └──> Cloudflare R2 (multimedia, URLs públicas solo de contenido público)
Mercado Pago ──webhook firmado──> /api/v1/payments/webhooks/mercadopago/
```

## 4. Riesgos principales

| # | Riesgo | Mitigación |
|---|---|---|
| R1 | **Legal/fiscal**: recibir donativos sin entidad definida; anunciar deducibilidad | Pagos reales desactivados por defecto (`PAYMENTS_PROVIDER=simulated`); textos legales sin deducibilidad; checklist en `COMPLIANCE.md` |
| R2 | **Fraude de alimentadores** (animales inexistentes, gastos inflados) | Verificación por admin antes de publicar animales; los fondos solo se desembolsan por acción de admin; los gastos requieren comprobante y aprobación; auditoría |
| R3 | **Manipulación de fondos** | El frontend nunca confirma pagos; solo webhooks verificados + consulta al proveedor; libro inmutable (sin update/delete), transacciones atómicas, `Decimal` |
| R4 | **Pagos duplicados** | `Idempotency-Key` por usuario, `event_id` único por webhook, transición de estado con `select_for_update` |
| R5 | **Exponer la ubicación real** de animales (maltrato) | Solo se guardan coordenadas redondeadas a ~1 km con desplazamiento determinista; nunca la exacta |
| R6 | **Desvío del alcance** (campañas médicas) | Sin modelo de campañas; detector de alcance que envía a moderación |
| R7 | IDOR / edición de animales ajenos | Permisos por objeto en todas las vistas; pruebas específicas |
| R8 | Contenido inapropiado | Reportes, moderación y ocultamiento por admin |
| R9 | Datos demo confundidos con reales | Bandera `is_demo` en modelos y etiqueta «DEMO» en la UI |

## 5. Plan de trabajo

| Fase | Contenido | Estado |
|---|---|---|
| 1 | Arquitectura, repositorio, configuración, Docker | ✅ |
| 2 | Autenticación y usuarios | ✅ |
| 3 | Animales y perfiles | ✅ |
| 4 | Feed social | ✅ |
| 5 | Donaciones y pagos | ✅ (sandbox) |
| 6 | Diario de alimentación | ✅ |
| 7 | Transparencia | ✅ |
| 8 | Dashboards | ✅ |
| 9 | Mapa y notificaciones | ✅ |
| 10 | PWA, seguridad y despliegue | ✅ (despliegue documentado, no ejecutado) |

El estado real y verificado se mantiene en [STATUS.md](STATUS.md).
