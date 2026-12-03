# Reglas simples (patrocinador → alimentador → moderador → admin) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Simplificar Croquetas Club al flujo «dona → alimenta con evidencia → moderador verifica → admin reembolsa», con la historia de cada animalito como página pública central.

**Architecture:** Se modifica el monolito Django existente (no se rehace). Se agrega el rol MODERATOR y la habilidad `feeder_verified` independiente del rol; `FoodLog` gana estado de verificación y ubicación aproximada; el reembolso al pagarse registra un asiento `REIMBURSEMENT` en el libro inmutable. Se eliminan las apps `social` y `gamification`. El frontend React se ajusta a 4 secciones públicas y 4 paneles.

**Tech Stack:** Django 5.2 + DRF + pytest (backend), React 18 + TS + TanStack Query + RHF/Zod + Vitest (frontend).

**Spec:** `docs/superpowers/specs/2026-12-02-reglas-simples-design.md`

## Global Constraints

- Dinero siempre `Decimal`, 2 decimales; nunca float.
- El libro (`FinancialLedgerEntry`) es inmutable: solo se agregan asientos, nunca se editan ni borran.
- Nunca guardar coordenadas exactas: toda lat/lng pasa por `apps.core.geo.approximate(lat, lng, salt)` antes de guardarse (3 decimales).
- Textos de UI en español de México. Datos demo marcados `is_demo=True`.
- R2: fecha de compra del ticket ≤ hoy y ≥ hoy − 30 días.
- R3: suma de tickets APPROVED + PAID de un animal por mes de `purchased_on` ≤ `animal.monthly_goal`.
- R4: quien revisa una comida/ticket ≠ autor; quien paga ≠ `expense.feeder`.
- R1: el pago sale de la bolsa del animal; el faltante, del fondo general vía `ledger.allocate`; si no alcanza, error 400.
- Se reinicia la base de datos (solo hay demo): borrar `backend/db.sqlite3`, `migrate`, `seed_demo`. Las migraciones existentes de apps que se quedan se conservan; se agregan nuevas.
- Comandos: backend `cd backend; .\.venv\Scripts\python -m pytest`; frontend `cd frontend; npm test; npm run build`.

## Review Focus

1. Moderador o admin que también alimenta intenta verificar su propia comida → 403 (cubierto en Task 3).
2. Admin único que alimenta intenta pagarse su reembolso → 400 con mensaje claro «otro administrador debe pagarlo» (Task 4).
3. Pago cuando bolsa del animal + fondo general no alcanzan → 400 y ningún asiento creado (Task 4).
4. Comida sin foto/video o sin lugar → 400; el público nunca ve comidas PENDING ni REJECTED (Task 3).
5. Usuario sin sesión o patrocinador abre `/panel/moderador` → pantalla «no disponible», no error (Task 7).

---

### Task 1: Quitar feed social, insignias y donación semanal

**Files:**
- Delete: `backend/apps/social/`, `backend/apps/gamification/`
- Modify: `backend/config/settings/base.py` (INSTALLED_APPS), `backend/config/urls.py` (routes posts, comments, feed), `backend/apps/animals/views.py:14,135`, `backend/apps/payments/services.py:105-113`, `backend/apps/core/views.py:24-25` (+ uso en dashboards), `backend/apps/moderation/services.py:26`, `backend/apps/moderation/models.py` (Target), `backend/apps/core/management/commands/seed_demo.py`, `backend/apps/core/tests/test_core.py:88`, `backend/apps/payments/tests/test_payments.py:12`, `backend/apps/donations/models.py:16`
- Create: migraciones `donations` (AlterField choices) y `moderation` (Target)
- Test: `backend/apps/donations/tests/test_frequency.py`

**Interfaces:**
- Produces: `Report.Target` = `ANIMAL`, `FOOD_LOG` (label «Registro de comida»). `Donation/Subscription` frecuencias: `ONCE`, `MONTHLY`.

- [ ] **Step 1: Write the failing tests**

```python
def test_weekly_frequency_rejected(as_user, sponsor, animal):
    r = as_user(sponsor).post("/api/v1/donations/", {"animal": animal.slug, "amount": "50", "frequency": "WEEKLY"},
                              format="json", HTTP_IDEMPOTENCY_KEY="k-weekly")
    assert r.status_code == 400

def test_social_routes_gone(api):
    assert api.get("/api/v1/feed/").status_code == 404
    assert api.get("/api/v1/posts/").status_code == 404
```
(Ajustar el payload a los nombres reales de `DonationCreateSerializer`.)

- [ ] **Step 2: Run** `python -m pytest apps/donations/tests/test_frequency.py -v` → FAIL.
- [ ] **Step 3:** Borrar las dos apps y todas sus referencias (lista de archivos arriba; `grep -rn "social\|gamification\|evaluate_badges\|WEEKLY" backend frontend/src` debe quedar sin resultados de código). En `moderation/services.get_target` soportar solo ANIMAL y FOOD_LOG. Quitar `WEEKLY` y su cálculo en `donations/services.renew_due`. Generar migraciones con `makemigrations donations moderation`.
- [ ] **Step 4: Run** `python -m pytest` → todo PASS (borrar `apps/social/tests` junto con la app; ajustar pruebas de pagos que esperaban insignias quitando esas aserciones).
- [ ] **Step 5: Commit** `git commit -m "refactor: quita feed social, insignias y donación semanal"`

---

### Task 2: Rol Moderador y habilidad de alimentar

**Files:**
- Modify: `backend/apps/accounts/models.py` (Role, propiedades), `backend/apps/accounts/services.py:12-64`, `backend/apps/accounts/views.py` (permisos de verificaciones), `backend/apps/accounts/serializers.py` (exponer `can_feed`, `is_moderator`), `backend/apps/core/permissions.py`, `backend/apps/animals/models.py:62-65`, `backend/apps/moderation/views.py` (AdminReportViewSet → IsModerator), `backend/config/urls.py`
- Create: migración `accounts` (Role choices)
- Test: `backend/apps/accounts/tests/test_roles.py`

**Interfaces:**
- Produces:
  - `Role.MODERATOR = "MODERATOR", "Moderador"`.
  - `User.is_moderator -> bool` (role ∈ {MODERATOR, ADMIN}); `User.can_feed -> bool` (`feeder_verified and is_active`, cualquier rol). `is_verified_feeder` se elimina y sus usos pasan a `can_feed`.
  - `apps.core.permissions.IsModerator` (autenticado y `is_moderator`); `IsVerifiedFeeder` usa `can_feed or is_platform_admin`.
  - `Animal.can_manage(user)`: `user.is_platform_admin or (user.can_feed and feeder_id == user.pk)`.
  - Rutas renombradas: `moderation/verifications` (antes `admin/verifications`) y `moderation/reports` (antes `admin/reports`), ambas `IsModerator`. `admin/users` sigue `IsAdmin`.
  - `GET /users/me/` incluye `can_feed` e `is_moderator`.

- [ ] **Step 1: Write the failing tests**

```python
def test_moderator_reviews_feeder_application(as_user, moderator, sponsor):
    ...  # sponsor envía solicitud; moderator la aprueba → 200; sponsor.refresh → role FEEDER, can_feed True

def test_application_keeps_staff_role(as_user, moderator, admin_user):
    ...  # admin_user envía solicitud y moderator la aprueba → role sigue ADMIN, can_feed True

def test_sponsor_and_feeder_cannot_moderate(as_user, sponsor, feeder):
    for u in (sponsor, feeder):
        assert as_user(u).get("/api/v1/moderation/verifications/").status_code == 403

def test_moderator_cannot_change_roles(as_user, moderator, sponsor):
    assert as_user(moderator).patch(f"/api/v1/admin/users/{sponsor.pk}/", {"role": "ADMIN"}, format="json").status_code == 403

def test_admin_can_name_moderator_without_losing_feeding(as_user, admin_user, feeder):
    r = as_user(admin_user).patch(f"/api/v1/admin/users/{feeder.pk}/", {"role": "MODERATOR"}, format="json")
    assert r.status_code == 200
    feeder.refresh_from_db(); assert feeder.role == "MODERATOR" and feeder.can_feed
```
Agregar fixture `moderator` en `backend/conftest.py` (role MODERATOR, `feeder_verified=False`).

- [ ] **Step 2: Run** `python -m pytest apps/accounts -v` → FAIL.
- [ ] **Step 3:** Implementar lo de Interfaces. `review_feeder_application`: `feeder_verified=True`; `role=FEEDER` solo si era SPONSOR. `admin_update_user`: ya no limpia `feeder_verified` al cambiar rol; `is_staff = role == ADMIN`. `submit_feeder_application` notifica a moderadores y admins.
- [ ] **Step 4: Run** `python -m pytest` → PASS (actualizar rutas viejas en pruebas existentes).
- [ ] **Step 5: Commit** `git commit -m "feat: rol moderador y habilidad de alimentar independiente del rol"`

---

### Task 3: Comida con evidencia, lugar y verificación

**Files:**
- Modify: `backend/apps/food_logs/models.py`, `serializers.py`, `views.py`; `backend/apps/moderation/services.py` (auto_flag de notas); `backend/config/urls.py`
- Create: migración `food_logs`; `backend/apps/food_logs/services.py`
- Test: `backend/apps/food_logs/tests/test_verification.py`

**Interfaces:**
- Consumes: `IsModerator`, `User.can_feed`, `Animal.can_manage` (Task 2); `Report.Target.FOOD_LOG` (Task 1).
- Produces:
  - `FoodLog.Status`: `PENDING` «En revisión», `VERIFIED` «Verificada», `REJECTED` «Rechazada». Campos nuevos: `status` (default PENDING, index), `reviewed_by` (FK null), `reviewed_at`, `review_notes` (300), `approx_lat`, `approx_lng` (Decimal 7,3, obligatorios), `place_label` (CharField 120, obligatorio).
  - `Expense.Status` agrega `PAID` «Pagado»; campos `paid_by` (FK null), `paid_at`, `payment_reference` (CharField 120). `Expense.feeder` = autor de la comida. `Expense.food_log` pasa a obligatorio (OneToOne, PROTECT).
  - `services.verify_food_log(log, *, reviewer, ticket_decision: Literal["approve","reject"] | None, notes: str) -> FoodLog`
  - `services.reject_food_log(log, *, reviewer, notes: str) -> FoodLog` (si tiene ticket, lo rechaza también)
  - `services.attach_receipt(log, *, user, file, amount: Decimal, purchased_on: date, vendor: str) -> Expense`
  - `services.month_committed(animal, month: date) -> Decimal` (suma APPROVED+PAID cuyo `purchased_on` cae en ese mes)
  - API:
    - `POST /food-logs/` (multipart): `animal`, `fed_at`, `food_type`, `quantity`, `unit`, `notes`, `files[]` (≥1, ≤4), `lat`, `lng`, `place_label`, opcional `receipt` + `cost` + `purchased_on` + `vendor`.
    - `GET /food-logs/?animal=`: público ve solo VERIFIED; el autor ve también los suyos; moderador ve todo. `?status=` filtra (solo moderador o propios).
    - `POST /food-logs/{id}/verify/` `{ticket: "approve"|"reject"?, notes}` — IsModerator.
    - `POST /food-logs/{id}/reject/` `{notes}` (notes obligatorio) — IsModerator.
    - `POST /food-logs/{id}/receipt/` multipart — solo autor, solo si PENDING y sin ticket.
    - Se eliminan `ExpenseViewSet.create`, `approve`, `reject`. `GET /expenses/` queda (propios; moderador/admin todos), con filtro `status`.

- [ ] **Step 1: Write the failing tests**

```python
def test_create_requires_media_and_place(as_user, feeder, animal): ...           # sin files → 400; sin lat → 400
def test_coordinates_are_approximated(as_user, feeder, animal): ...              # lat 25.6866123 → guardado con 3 decimales ≠ exacto
def test_public_sees_only_verified(api, as_user, feeder, moderator, animal): ... # PENDING invisible para anónimo; visible tras verify
def test_moderator_verifies_and_approves_ticket(as_user, feeder, moderator, animal): ...  # expense.status APPROVED
def test_verify_meal_but_reject_ticket(as_user, feeder, moderator, animal): ...  # log VERIFIED, expense REJECTED
def test_reject_requires_notes(as_user, moderator, food_log): ...                # sin notes → 400
def test_cannot_review_own_meal(as_user, moderator_who_feeds, own_log): ...      # 403 (R4)
def test_ticket_older_than_30_days_rejected(as_user, feeder, animal): ...        # purchased_on hoy-31 → 400 (R2)
def test_ticket_in_future_rejected(as_user, feeder, animal): ...                 # 400 (R2)
def test_monthly_goal_blocks_ticket_approval(as_user, feeder, moderator, animal): ...  # goal 600; aprobado 550; nuevo 100 → verify con ticket approve → 400 y nada cambia (R3)
def test_attach_receipt_later(as_user, feeder, animal): ...                      # PENDING sin ticket → 201; segunda vez → 400
def test_out_of_scope_notes_flagged(as_user, feeder, animal): ...                # notes «cirugía» → Report FOOD_LOG abierto
def test_sponsor_cannot_verify(as_user, sponsor, food_log): ...                  # 403
```
Fixtures nuevas en `conftest.py`: `moderator_who_feeds` (MODERATOR, `feeder_verified=True`, dueño de un animal), `food_log` (PENDING con 1 evidencia).

- [ ] **Step 2: Run** `python -m pytest apps/food_logs -v` → FAIL.
- [ ] **Step 3:** Implementar modelos, migración, servicios y vistas según Interfaces. Toda la lógica de reglas vive en `services.py`; las vistas solo validan formato y llaman servicios dentro de `transaction.atomic()` con `select_for_update`. Notificar a seguidores del animal solo al verificar; notificar al autor al verificar/rechazar. `audit()` en cada transición.
- [ ] **Step 4: Run** `python -m pytest` → PASS (borrar `test_food_log_with_receipt_and_expense_approval`, `test_expense_above_disbursed_cannot_be_approved` y `test_expense_requires_receipt` de `transparency/tests/test_ledger.py`; sus casos quedan cubiertos aquí y en Task 4).
- [ ] **Step 5: Commit** `git commit -m "feat: comidas con evidencia, lugar y verificación por moderador"`

---

### Task 4: Pago de reembolsos y cuentas claras

**Files:**
- Modify: `backend/apps/transparency/models.py` (EntryType, FK), `ledger.py`, `views.py`; `backend/config/urls.py`
- Create: migración `transparency`; `backend/apps/transparency/tests/test_reimbursements.py`
- Test: también reescribir `backend/apps/transparency/tests/test_ledger.py`

**Interfaces:**
- Consumes: `Expense.Status.PAID`, campos de pago (Task 3).
- Produces:
  - `EntryType.REIMBURSEMENT = "REIMBURSEMENT", "Comida pagada"` (max_length de `entry_type` a 13). Label de `ALLOCATION` pasa a «Apoyo del fondo general».
  - `ledger.pay_reimbursement(expense, *, actor, reference: str) -> Expense`: valida `status == APPROVED`, `actor != expense.feeder` (mensaje: «Otro administrador debe pagar tu reembolso.»), fondos (R1). Si falta, llama `allocate(animal, faltante, actor, memo="Completa reembolso #id")`; luego `_post(REIMBURSEMENT, debit ANIMAL, credit EXPENSES, expense=..., feeder=expense.feeder)`; marca PAID. Todo atómico.
  - `ledger.summary(animal=None) -> dict` con llaves exactas: `raised`, `refunded`, `fund_support`, `received` (= raised − refunded + fund_support; en global = raised − refunded), `spent` (créditos REIMBURSEMENT), `available` (animal: `balance(ANIMAL, animal)`; global: general + animales), `general_fund_balance` (solo global, si no `None`).
  - Se eliminan `disburse`, `record_expense`, `Disbursement` vistas/serializers/rutas `admin/allocations` y `admin/disbursements`. El modelo `Disbursement` y los tipos viejos se conservan por inmutabilidad.
  - API: `GET /admin/reimbursements/?status=APPROVED|PAID` y `POST /admin/reimbursements/{expense_id}/pay/ {reference}` — IsAdmin.
  - `monthly_series` devuelve por mes `{"month", "raised", "spent"}`.
  - `TransparencyView` y `AnimalTransparencyView` usan las llaves nuevas; `AnimalTransparencyView.timeline` = comidas VERIFIED (con evidencia, lugar y `paid_amount` si su ticket está PAID).

- [ ] **Step 1: Write the failing tests**

```python
def test_pay_from_animal_bag(...):          # bolsa 300, ticket 120 → PAID; summary(animal): received 300, spent 120, available 180
def test_shortfall_from_general_fund(...):  # bolsa 50, fondo 200, ticket 120 → PAID; summary(animal): fund_support 70, received 120, spent 120, available 0; general_fund_balance 130
def test_insufficient_funds(...):           # bolsa 50, fondo 20, ticket 120 → 400; ningún asiento nuevo; status APPROVED
def test_cannot_pay_self(...):              # admin que alimenta, su ticket → 400 con «Otro administrador»
def test_only_approved_can_be_paid(...):    # SUBMITTED → 400; PAID → 400
def test_moderator_cannot_pay(...):         # 403
def test_received_minus_spent_equals_available(...):  # invariante en animal tras varios pagos
def test_ledger_still_balanced(...):        # /admin/ledger-audit/ balanced True
```
Mantener `test_entries_are_immutable`, `test_donation_cannot_be_credited_twice`, `test_public_transparency` (actualizado a llaves nuevas) y `test_monthly_series_ends_in_current_month`.

- [ ] **Step 2: Run** `python -m pytest apps/transparency -v` → FAIL.
- [ ] **Step 3:** Implementar según Interfaces. Notificar al alimentador «Te pagamos $X por la comida de {animal}».
- [ ] **Step 4: Run** `python -m pytest; python manage.py spectacular --validate --fail-on-warn --file NUL` → PASS, 0 errores.
- [ ] **Step 5: Commit** `git commit -m "feat: pago de reembolsos con apoyo del fondo general"`

---

### Task 5: Paneles por rol (API) y datos demo

**Files:**
- Modify: `backend/apps/core/views.py`, `backend/config/urls.py`, `backend/apps/core/management/commands/seed_demo.py`, `backend/apps/core/tests/test_core.py`

**Interfaces:**
- Consumes: Tasks 2–4.
- Produces:
  - `GET /dashboard/sponsor/` → `{total_donated, animals: [...], recent_meals: [comidas VERIFIED de animales que apoya, 10]}`.
  - `GET /dashboard/feeder/` (requiere `can_feed`) → `{animals, meals: {pending, verified, rejected}, reimbursements: {submitted, approved, paid, rejected, owed_total}}`.
  - `GET /dashboard/moderator/` (IsModerator) → `{pending_meals, pending_applications, open_reports}` (conteos).
  - `GET /dashboard/admin/` → `{to_pay_count, to_pay_total, users_by_role, summary}`.
  - `seed_demo`: además de lo actual (sin posts/insignias), `moderador1@demo.croquetas.club` (MODERATOR); `alimentador1` también recibe `feeder_verified`; 20 comidas: 12 VERIFIED, 5 PENDING, 3 REJECTED; 8 tickets: 3 PAID (vía `pay_reimbursement`), 3 APPROVED, 2 SUBMITTED. Comidas con `approx_lat/lng` cerca de su animal y `place_label` (colonia).

- [ ] **Step 1: Write the failing tests** — `test_moderator_dashboard_counts`, `test_feeder_dashboard_requires_can_feed` (sponsor → 403), `test_seed_demo_creates_all_states` (correr `call_command("seed_demo")` y comprobar conteos de estados y que `ledger-audit` está balanceado).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4: Run** `python -m pytest; ruff check .; python manage.py check` → limpio. Luego reiniciar BD: borrar `db.sqlite3`, `migrate`, `seed_demo` sin errores.
- [ ] **Step 5: Commit** `git commit -m "feat: paneles por rol y datos demo del nuevo flujo"`

---

### Task 6: Frontend público — navegación, historia del animalito, transparencia

**Files:**
- Delete: `frontend/src/pages/FeedPage.tsx`, `frontend/src/components/PostCard.tsx`, `frontend/src/features/feed/`
- Modify: `frontend/src/app/router.tsx` (`/feed` → redirect `/explorar`), layout/nav (Inicio · Animalitos · Mapa · Transparencia), `frontend/src/types/api.ts`, `frontend/src/services/index.ts`, `frontend/src/pages/AnimalPage.tsx`, `frontend/src/components/food.tsx`, `frontend/src/components/finance.tsx`, `frontend/src/pages/TransparencyPage.tsx`, `frontend/src/pages/HelpPage.tsx` + `features/donations/schema.ts` (sin semanal), `frontend/src/pages/LandingPage.tsx` (explicar los 4 pasos en lenguaje simple), `frontend/src/components/ReportDialog.tsx` (targets ANIMAL/FOOD_LOG)
- Test: `frontend/src/components/finance.test.tsx`, actualizar `features/donations/schema.test.ts`

**Interfaces:**
- Consumes: llaves de `summary` (Task 4): `received`, `spent`, `available`, `fund_support`; `timeline` de `/transparency/animals/{slug}/`.
- Produces: `<MoneySummary received spent available fundSupport? />` en `finance.tsx`; `<MealTimeline items />` en `food.tsx` (fecha, qué comió, evidencia foto/video, mini mapa Leaflet del lugar aproximado, monto pagado si hay).

- [ ] **Step 1: Write the failing tests** — `MoneySummary` muestra «Recibido $450.00 · Usado en comida $320.00 · Disponible $130.00»; con `fundSupport="70.00"` muestra «incluye $70.00 del fondo general»; esquema de donación rechaza `WEEKLY`.
- [ ] **Step 2: Run** `npm test` → FAIL.
- [ ] **Step 3:** Implementar. La página del animal: cabecera, `MoneySummary`, meta del mes, botón «Apoyar a {nombre}», `MealTimeline`. Sin pestaña de publicaciones.
- [ ] **Step 4: Run** `npm test; npm run build` → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(web): navegación simple e historia de comidas por animalito"`

---

### Task 7: Frontend paneles — alimentador, moderador, admin, patrocinador

**Files:**
- Create: `frontend/src/pages/moderator/ModeratorDashboardPage.tsx`
- Modify: `frontend/src/app/router.tsx` + `guards.tsx` (`RequireModerator`; `RequireFeeder` usa `can_feed`), `frontend/src/pages/feeder/FeederDashboardPage.tsx`, `frontend/src/pages/feeder/forms.tsx`, `frontend/src/pages/admin/AdminDashboardPage.tsx`, `frontend/src/pages/SponsorDashboardPage.tsx`, menú de usuario (enlaces según `is_moderator`, `can_feed`, rol)
- Test: `frontend/src/pages/feeder/forms.test.ts` (esquema Zod), `frontend/src/app/guards.test.tsx`

**Interfaces:**
- Consumes: endpoints de Tasks 2–5.
- Produces: rutas `/panel/alimentador`, `/panel/moderador`, `/panel/admin`, `/panel/patrocinador`.
  - Alimentador: botón grande «Registrar comida» (form: animalito, fotos/videos obligatorios, `LocationPicker` obligatorio precargado con la zona del animal + `place_label`, qué comió, ticket opcional con monto y fecha); lista «Mis comidas» con estado y motivo; «Mis reembolsos» con estado y total por cobrar; «Agregar ticket» en comidas PENDING sin ticket.
  - Moderador: cola con 3 pestañas — Comidas (evidencia, lugar, ticket al lado, aviso si rebasa meta; botones Verificar · Verificar y rechazar ticket · Rechazar con motivo), Solicitudes de alimentador, Reportes.
  - Admin: pestañas Reembolsos por pagar (monto, alimentador, animal, campo referencia, botón Marcar pagado; muestra el error del servidor), Usuarios (cambiar rol y `can_feed`), Moderación (enlace al panel de moderador), Transparencia/Auditoría. Se quitan Asignaciones y Desembolsos.
  - Patrocinador: total donado, animalitos que apoyo, últimas comidas verificadas.

- [ ] **Step 1: Write the failing tests** — esquema de «Registrar comida» exige ≥1 archivo, lat/lng y `place_label`, y exige monto y fecha si hay ticket; `RequireModerator` muestra «Esta sección no está disponible para tu cuenta» a un patrocinador.
- [ ] **Step 2: Run** `npm test` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4: Run** `npm test; npm run build` → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(web): paneles de alimentador, moderador, admin y patrocinador"`

---

### Task 8: Verificación en navegador y documentación

**Files:**
- Modify: `README.md` (roles en 4 líneas y cuentas demo incluyendo moderador), `docs/STATUS.md`, `docs/API.md`, `docs/DATABASE.md`, `frontend/e2e/flow.spec.ts` (flujo nuevo)

- [ ] **Step 1:** Con backend (8010) y frontend (5180) corriendo y BD resembrada, recorrer en el navegador: alimentador1 registra comida con foto, lugar y ticket → moderador1 la verifica → admin paga con referencia → la comida aparece en la página pública del animal y el resumen cuadra (Recibido − Usado = Disponible). Probar Review Focus 1, 2 y 5 desde la UI.
- [ ] **Step 2:** Actualizar docs con lo verificado y lo no verificado.
- [ ] **Step 3: Run** suite completa backend + frontend → PASS.
- [ ] **Step 4: Commit** `git commit -m "docs: reglas simples, cuentas demo y estado verificado"`
