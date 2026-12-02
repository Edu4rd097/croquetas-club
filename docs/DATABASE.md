# Modelo de datos

Todas las cantidades monetarias son `DecimalField(max_digits=12, decimal_places=2)` en MXN.
Todas las entidades de contenido tienen `is_demo` para distinguir datos de demostración.

## Diagrama de relaciones

```
User 1─1 UserProfile
User 1─* Verification            (solicitudes de alimentador; revisadas por ADMIN)
User(FEEDER) 1─* Animal
Animal 1─* AnimalPhoto
Animal *─* User  via AnimalFollower (unique user+animal)
Animal 1─* Post 1─* PostMedia
Post 1─* Comment        Post *─* User via Like (unique)
User 1─* Donation *─0..1 Animal (null = fondo general)
Donation 1─1 Payment             Payment 1─* PaymentWebhookEvent (por provider_payment_id)
User 1─* Subscription *─0..1 Animal ;  Subscription 1─* Donation (cada periodo)
FinancialLedgerEntry *─0..1 Animal / Donation / AnimalAllocation / Disbursement / Expense
AnimalAllocation   (fondo general → animal, por ADMIN)
Disbursement       (fondos del animal → alimentador, por ADMIN)
Animal 1─* FoodLog 1─* FoodEvidence
FoodLog 0..1─1 Expense 1─* Receipt
User 1─* Notification ; User 1─* PushSubscription
Badge 1─* UserBadge *─1 User
Report → (post | comment | animal) ; AuditLog → actor + objeto
```

## Entidades

| Entidad | Campos clave | Restricciones |
|---|---|---|
| **User** | email (login), role `SPONSOR/FEEDER/ADMIN`, display_name | email único; el rol nunca es editable por el propio usuario |
| **UserProfile** | bio, avatar, city, preferencias de notificación | 1–1 con User |
| **Verification** | user, status `PENDING/APPROVED/REJECTED`, motivo, zona, reviewed_by | una pendiente por usuario; aprobar convierte en FEEDER verificado |
| **Animal** | slug, name, species `DOG/CAT`, sex, approx_age, personality, story, short_story, city, area, approx_lat/lng, cover, feeder, monthly_goal, status | slug único; lat/lng redondeadas; solo el feeder dueño o admin edita |
| **AnimalPhoto** | animal, image, caption, order | imágenes validadas |
| **AnimalFollower** | user, animal | único (user, animal) |
| **Post** | animal, author, body, status `PUBLISHED/HIDDEN` | autor debe ser feeder del animal |
| **PostMedia** | post, file, kind `IMAGE/VIDEO` | máx. 4 por post |
| **Comment** | post, author, body, status | |
| **Like** | post, user | único (post, user) |
| **Donation** | donor, animal?, amount, kind `ONE_TIME/CUSTOM/RECURRING`, status, subscription? | amount ≥ 10 y ≤ 10 000 |
| **Subscription** | user, animal?, amount, interval `WEEKLY/MONTHLY`, status, current_period_end | |
| **Payment** | donation (1–1), provider, provider_payment_id, idempotency_key, status, amount, checkout_url | (user, idempotency_key) único; (provider, provider_payment_id) único |
| **PaymentWebhookEvent** | provider, event_id, payload, signature_valid, processed, result | (provider, event_id) único → idempotencia |
| **FinancialLedgerEntry** | entry_type, account `GENERAL_FUND/ANIMAL/FEEDER/EXPENSES`, direction `CREDIT/DEBIT`, amount, animal?, feeder?, referencias | **inmutable**: `save()` de actualización y `delete()` lanzan error |
| **AnimalAllocation** | animal, amount, created_by, memo | amount ≤ saldo del fondo general |
| **Disbursement** | animal, feeder, amount, created_by, memo | amount ≤ saldo disponible del animal |
| **FoodLog** | animal, author, fed_at, food_type, quantity, unit, cost, notes | |
| **FoodEvidence** | food_log, file, kind | |
| **Expense** | feeder, animal, food_log?, amount, description, status `SUBMITTED/APPROVED/REJECTED` | aprobado ≤ desembolsado pendiente de justificar |
| **Receipt** | expense, file | obligatorio al menos 1 |
| **Notification** | user, kind, title, body, link, read_at | |
| **Badge / UserBadge** | code, name, threshold / user, badge | único (user, badge) |
| **Report** | reporter, target_type, target_id, reason, status | |
| **AuditLog** | actor, action, object_type, object_id, metadata, ip | solo inserción |

## Libro financiero

Cada movimiento genera dos asientos (crédito en una cuenta, débito en otra), por lo que la suma de todas
las cuentas siempre es cero y el libro se puede conciliar.

| Evento | Débito | Crédito |
|---|---|---|
| Donación pagada a animal | EXTERNAL | ANIMAL(animal) |
| Donación pagada al fondo general | EXTERNAL | GENERAL_FUND |
| Asignación | GENERAL_FUND | ANIMAL(animal) |
| Desembolso | ANIMAL(animal) | FEEDER(feeder, animal) |
| Gasto aprobado | FEEDER(feeder, animal) | EXPENSES(animal) |
| Reembolso | ANIMAL / GENERAL_FUND | EXTERNAL |

Métricas de transparencia:

- **Recaudado** = créditos desde EXTERNAL.
- **Asignado** = saldo acreditado a animales (donación directa + asignaciones).
- **Desembolsado** = créditos a FEEDER.
- **Gastos documentados** = créditos a EXPENSES.
- **Saldo en plataforma** = saldo GENERAL_FUND + saldos ANIMAL.
- **Pendiente de comprobar** = saldos FEEDER (desembolsado sin gasto aprobado).
