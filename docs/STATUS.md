# Estado real del proyecto

Actualizado: 2026-12-02 (MVP, fases 1–10).

| Fase | Estado | Notas |
|---|---|---|
| 1. Arquitectura y configuración | ✅ | Monolito modular, settings dev/test/prod, OpenAPI sin errores |
| 2. Autenticación y usuarios | ✅ | JWT con refresh HttpOnly rotativo, roles, verificación de alimentadores |
| 3. Animales y perfiles | ✅ | Explorador con filtros, perfil, galería, seguidores, ubicación aproximada |
| 4. Feed social | ✅ | Fotos/videos, likes, comentarios, compartir, reportes, cursor |
| 5. Donaciones y pagos | ✅ sandbox | Sandbox interno operativo; Mercado Pago probado solo con respuestas simuladas; Stripe preparado sin activar |
| 6. Diario de alimentación | ✅ | Evidencias y comprobante opcional que genera un gasto a revisar |
| 7. Transparencia | ✅ | Libro de partida doble inmutable, series mensuales, movimientos y evidencias |
| 8. Dashboards | ✅ | Patrocinador, alimentador y administración (7 pestañas) |
| 9. Mapa y notificaciones | ✅ | Leaflet/OSM; notificaciones in-app; Web Push solo si hay claves VAPID |
| 10. PWA, seguridad, despliegue | ✅ / ⚠️ | PWA y seguridad verificadas; Docker Compose **escrito pero no ejecutado** |

## Verificación

- Backend: `pytest` → **78 pruebas, todas pasan**; `ruff` sin hallazgos; `manage.py check` limpio.
- Frontend: `vitest` → **22 pruebas, todas pasan**; `tsc` y `vite build` sin errores (PWA generada).
- Navegador (local, backend 8010 + Vite 5180):
  - Registro → donación de $100 a un animal → pasarela de prueba → confirmación leída del servidor →
    insignia «Primera Huellita» en el panel.
  - Restauración de sesión tras recargar (cookie de refresh).
  - Panel de administración: 7 pestañas con datos; auditoría del libro «cuadrado».
  - Panel de alimentador: registro de una comida desde el formulario.
  - Transparencia con la serie de 6 meses terminando en el mes actual.
  - Móvil 375 px sin desbordes en inicio, feed, mapa, transparencia y legales.

## No verificado / pendiente

- `docker compose up` (Docker Desktop no estaba corriendo). Tampoco PostgreSQL/Redis/Celery reales.
- E2E Playwright (`frontend/e2e/flow.spec.ts`) escrito, no ejecutado.
- Formularios del alimentador con subida de archivos (alta de animal con mapa, publicación con fotos,
  gasto con comprobante) probados por API/pruebas automáticas, no enviados desde el navegador.
- Mercado Pago contra su sandbox real; Web Push real.
- ESLint en el frontend no configurado.
- Requisitos legales y fiscales de [COMPLIANCE.md](COMPLIANCE.md) antes de cobrar dinero real.

## Notas del entorno Windows

- La política de control de aplicaciones bloquea el binario nativo de Rollup; `frontend/package.json`
  usa `@rollup/wasm-node` mediante `overrides`.
- Si el puerto 8000 está ocupado: `VITE_API_PROXY=http://127.0.0.1:8010` para Vite y
  `FRONTEND_URL=http://localhost:5180` para el backend (los enlaces de la pasarela de prueba dependen de él).
