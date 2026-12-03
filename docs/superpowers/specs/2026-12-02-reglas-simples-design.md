# Croquetas Club — reglas de negocio simplificadas

Fecha: 2026-12-02 · Estado: borrador para aprobación

## Intención

El dueño del proyecto no entendía la página ni los roles del MVP: había demasiados conceptos (feed social,
insignias, asignaciones, desembolsos, gastos separados de las comidas) y el administrador hacía todo.
La idea original es simple y este rediseño vuelve a ella:

> Un patrocinador dona dinero. Un alimentador da de comer a perritos y gatitos de la calle y lo demuestra
> con foto o video y el lugar. Un moderador valida que sea real. La web muestra, de forma simple, que el
> dinero se usó en comida.

Éxito = cualquier persona entiende en 10 segundos, en la página de un animalito, cuánto dinero entró,
cuánto se usó y en qué comidas (con foto y lugar).

## Roles

| Rol | Hace | No puede |
|---|---|---|
| Patrocinador | Donar (una vez o mensual) a un animalito o al fondo general; ver a quién apoya | Nada operativo |
| Alimentador | Dar de alta sus animalitos; registrar comidas con foto/video, lugar y ticket opcional; ver el estado de sus reembolsos | Validar o pagar nada |
| Moderador (nuevo) | Verificar o rechazar comidas y tickets; aprobar solicitudes de alimentador; resolver reportes de contenido | Mover dinero ni cambiar roles |
| Administrador | Todo lo del moderador, más pagar reembolsos, gestionar usuarios y roles, ver auditoría | — |

**Un moderador o administrador también puede ser alimentador** (decisión del dueño). Técnicamente, «poder
alimentar» es una habilidad aparte del rol (`feeder_verified`), que se obtiene con la misma solicitud. Por R4,
sus comidas y tickets los verifica otra persona y su reembolso lo paga otro administrador; si solo hay un
administrador y él alimenta, hace falta un segundo administrador para pagarle.

Cualquiera que se registra es patrocinador. Para ser alimentador se envía una solicitud que valida un
moderador. Los moderadores los nombra el administrador.

## Flujo del dinero (modelo de reembolso, elegido por el dueño)

Inspirado en los gastos de Open Collective: quien gasta sube el comprobante, alguien lo revisa y luego se paga.

1. **Donación.** Entra a la bolsa del animalito (o al fondo general). Sin cambios respecto al MVP.
2. **Comida registrada.** El alimentador publica: animalito, una o más fotos/videos (obligatorio), lugar,
   qué comió y, si compró algo, el ticket con su monto. Queda **pendiente**.
3. **Verificación.** El moderador la marca **verificada** o **rechazada** (con motivo). Si trae ticket,
   al verificar la comida también aprueba el ticket; puede rechazar solo el ticket y verificar la comida.
4. **Pago.** El administrador ve los reembolsos aprobados, transfiere por fuera de la plataforma, captura la
   referencia y lo marca **pagado**. En ese momento el libro registra la salida de dinero.
5. **Público.** Solo las comidas verificadas aparecen en la web, con su foto, lugar y monto usado.

Estados:
- Comida: `PENDIENTE → VERIFICADA | RECHAZADA`
- Ticket (reembolso): `EN REVISIÓN → APROBADO → PAGADO`, o `EN REVISIÓN → RECHAZADO`

## Reglas internas (no se explican al usuario, solo se aplican)

- **R1.** Un reembolso se paga primero de la bolsa del animalito; si no alcanza, el resto sale del fondo
  general. Si entre los dos no alcanza, no se puede marcar como pagado. *(Decisión del diseñador.)*
- **R2.** El ticket debe tener fecha de compra de los últimos 30 días y no ser futura.
- **R3.** La suma de tickets aprobados de un animalito en un mes no puede pasar su meta mensual; el moderador
  ve un aviso y no puede aprobar por encima.
- **R4.** Nadie valida ni paga lo propio: un moderador o admin no puede revisar una comida que él registró.
- **R5.** Solo se muestra la ubicación aproximada (~1 km), como en el MVP. Nunca se guarda la exacta.
- **R6.** Los textos que pidan dinero para cirugía, adopción o rescate se marcan para moderación (ya existe).

Precisiones (decisiones del diseñador tras la revisión):

- **Cuentas del animalito.** Si el fondo general cubre parte de un reembolso, primero se registra un apoyo
  del fondo general a la bolsa del animalito y luego el reembolso. Así siempre se cumple
  `Recibido (donaciones + apoyo del fondo) − Usado = Disponible`, y la página lo muestra en una línea aparte:
  «incluye $X del fondo general».
- **R3:** el mes es el de la fecha de compra; cuentan los tickets aprobados y pagados. Si un ticket pasa la
  meta, el moderador puede verificar la comida y rechazar solo el ticket.
- **Tickets:** solo existen ligados a una comida (se puede agregar el ticket mientras la comida esté
  pendiente). Se reembolsa a quien registró la comida. Se elimina el alta de gastos sueltos.
- **Pagos:** un admin puede aprobar y pagar el mismo ticket (equipos pequeños), pero nadie se paga a sí mismo.
- **Lugar:** obligatorio en cada comida; el formulario lo precarga con la zona del animalito y se puede mover
  en el mapa.
- **Reportes:** se pueden reportar animalitos y comidas; R6 revisa sus textos.
- **Datos:** como solo hay datos demo, la base se reinicia y se vuelve a sembrar; no hay migración de datos
  ni ruta de conciliación para los asientos antiguos.

Se descartaron, para mantenerlo simple: tope menor para alimentadores nuevos y el traspaso automático de
bolsas inactivas al fondo general.

## Qué ve cada quien

- **Página del animalito = su historia.** Arriba: «Recibido $X · Usado en comida $Y · Disponible $Z» y meta del
  mes. Abajo: línea de tiempo de comidas verificadas (fecha, qué comió, foto/video, lugar en mini mapa, monto
  si hubo ticket pagado). Botón «Apoyar a {nombre}».
- **Navegación pública:** Inicio · Animalitos · Mapa · Transparencia. Se quita «Feed».
- **Panel del patrocinador:** mis donaciones, animalitos que apoyo y sus últimas comidas verificadas.
- **Panel del alimentador:** mis animalitos, botón grande «Registrar comida», mis comidas con su estado y
  mis reembolsos (en revisión / aprobado / pagado / rechazado con motivo).
- **Panel del moderador:** una cola: comidas pendientes (con su ticket al lado), solicitudes de alimentador
  y reportes.
- **Panel del administrador:** reembolsos por pagar, usuarios y roles, transparencia y auditoría del libro.
- **Transparencia:** recaudado, pagado en comida, disponible, comidas verificadas del mes, serie mensual.

## Cambios técnicos (para quien construye)

Se simplifica la app existente; no se rehace.

- `accounts.Role`: agregar `MODERATOR`. Permiso nuevo `IsModerator` (moderador o admin). Las solicitudes de
  alimentador y los reportes pasan a `IsModerator`.
- `FoodLog`: agregar `status`, `reviewed_by`, `reviewed_at`, `review_notes`, y ubicación aproximada
  (`lat`, `lng` aproximados con `core.geo`, `place_label`). Exigir al menos una evidencia al crear.
- `Expense`: agregar estado `PAID` y campos `paid_by`, `paid_at`, `payment_reference`. Lo aprueba el
  moderador (R2, R3, R4); lo paga el admin (R1).
- Libro: nuevo tipo `REIMBURSEMENT` que mueve de `ANIMAL` (y, si falta, `GENERAL_FUND`) a `EXPENSES` al
  marcar pagado. `summary()` expone `raised`, `spent` (reembolsos pagados) y `available`. Los tipos
  `ALLOCATION`, `DISBURSEMENT` y `EXPENSE` dejan de usarse; sus endpoints y pestañas se eliminan.
  Las entradas ya existentes no se borran (el libro es inmutable).
- Se eliminan las apps `social` y `gamification` (modelos, rutas, UI, pruebas) y la frecuencia semanal de
  donación. Al ser un MVP sin datos reales, sus tablas se eliminan con migración.
- `seed_demo`: agregar `moderador1@demo.croquetas.club`; comidas en los tres estados; tickets aprobados y
  pagados para que la transparencia tenga datos.
- Pruebas: actualizar las afectadas y agregar las de R1–R4, flujo comida→verificación→pago y permisos por rol.
- Documentación: README (roles y cuentas), STATUS, API, DATABASE.

## Fuera de alcance (siguiente fase)

Fotos y videos reales de licencia libre para el demo y un avatar de perrito tipo vtuber. Se trabajan
después de aprobar y construir estas reglas.
