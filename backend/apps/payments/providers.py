"""Pasarelas de pago. Ninguna confía en datos del navegador: el estado final siempre se obtiene de un
webhook con firma verificada y, para pasarelas reales, de una consulta directa a su API."""

import hashlib
import hmac
import json
from dataclasses import dataclass
from decimal import Decimal

import requests
from django.conf import settings
from django.core import signing

from .models import Payment, Provider


class ProviderError(Exception):
    pass


class InvalidSignature(Exception):
    pass


@dataclass
class ProviderStatus:
    status: str  # Payment.Status
    provider_payment_id: str
    detail: str = ""
    amount: Decimal | None = None
    currency: str | None = None
    external_reference: str | None = None


@dataclass
class WebhookNotice:
    event_id: str
    event_type: str
    provider_payment_id: str | None = None
    payment_pk: int | None = None
    trusted_status: ProviderStatus | None = None  # solo el sandbox firmado lo incluye


class BaseProvider:
    code: str

    def create_checkout(self, payment: Payment) -> tuple[str, str]:
        raise NotImplementedError

    def fetch_status(self, provider_payment_id: str) -> ProviderStatus:
        raise NotImplementedError

    def parse_webhook(self, request) -> WebhookNotice:
        raise NotImplementedError


# --------------------------------------------------------------------------- sandbox

class SimulatedProvider(BaseProvider):
    """Sandbox interno para demo y desarrollo. No mueve dinero real. Su «pasarela» es una página del
    frontend; el resultado vuelve como un webhook firmado con HMAC, igual que una pasarela externa."""

    code = Provider.SIMULATED

    def create_checkout(self, payment):
        token = signing.dumps({"p": payment.pk}, salt="sandbox-checkout")
        return f"sandbox-{payment.pk}", f"{settings.FRONTEND_URL}/checkout/sandbox/{payment.pk}?t={token}"

    @staticmethod
    def sign(body: bytes) -> str:
        return hmac.new(settings.SIMULATED_WEBHOOK_SECRET.encode(), body, hashlib.sha256).hexdigest()

    def build_event(self, payment, outcome: str) -> tuple[bytes, str]:
        status = Payment.Status.APPROVED if outcome == "approve" else Payment.Status.REJECTED
        body = json.dumps({
            "id": f"sim-evt-{payment.pk}-{outcome}",
            "type": "payment.updated",
            "payment_pk": payment.pk,
            "provider_payment_id": f"sim-{payment.pk}",
            "status": status,
            "amount": str(payment.amount),
            "currency": payment.currency,
        }, separators=(",", ":")).encode()
        return body, self.sign(body)

    def parse_webhook(self, request):
        signature = request.headers.get("X-Sandbox-Signature", "")
        if not hmac.compare_digest(self.sign(request.body), signature):
            raise InvalidSignature()
        data = json.loads(request.body)
        return WebhookNotice(
            event_id=data["id"],
            event_type=data.get("type", ""),
            provider_payment_id=data["provider_payment_id"],
            payment_pk=int(data["payment_pk"]),
            trusted_status=ProviderStatus(
                status=data["status"], provider_payment_id=data["provider_payment_id"],
                amount=Decimal(data["amount"]), currency=data["currency"], external_reference=str(data["payment_pk"]),
            ),
        )

    def fetch_status(self, provider_payment_id):
        raise ProviderError("El sandbox no admite consultas; el estado llega por webhook firmado.")


# --------------------------------------------------------------------------- Mercado Pago

MP_STATUS = {
    "approved": Payment.Status.APPROVED,
    "authorized": Payment.Status.PENDING,
    "pending": Payment.Status.PENDING,
    "in_process": Payment.Status.PENDING,
    "in_mediation": Payment.Status.PENDING,
    "rejected": Payment.Status.REJECTED,
    "cancelled": Payment.Status.CANCELLED,
    "refunded": Payment.Status.REFUNDED,
    "charged_back": Payment.Status.REFUNDED,
}


class MercadoPagoProvider(BaseProvider):
    code = Provider.MERCADOPAGO
    timeout = 15

    def _headers(self, idempotency_key=None):
        h = {"Authorization": f"Bearer {settings.MERCADOPAGO_ACCESS_TOKEN}", "Content-Type": "application/json"}
        if idempotency_key:
            h["X-Idempotency-Key"] = idempotency_key
        return h

    def create_checkout(self, payment):
        donation = payment.donation
        body = {
            "items": [{
                "id": f"donation-{donation.pk}",
                "title": f"Alimentación: {donation.target_label}"[:250],
                "quantity": 1,
                "currency_id": payment.currency,
                "unit_price": float(payment.amount),  # la API lo exige numérico; el monto se verifica al volver
            }],
            "external_reference": str(payment.pk),
            "notification_url": f"{settings.PUBLIC_API_URL}/api/v1/payments/webhooks/mercadopago/",
            "back_urls": {
                "success": f"{settings.FRONTEND_URL}/checkout/resultado/{payment.pk}",
                "failure": f"{settings.FRONTEND_URL}/checkout/resultado/{payment.pk}",
                "pending": f"{settings.FRONTEND_URL}/checkout/resultado/{payment.pk}",
            },
            "auto_return": "approved",
            "statement_descriptor": "CROQUETASCLUB",
        }
        try:
            r = requests.post(f"{settings.MERCADOPAGO_API_URL}/checkout/preferences", json=body,
                              headers=self._headers(f"pref-{payment.pk}-{payment.idempotency_key}"),
                              timeout=self.timeout)
            r.raise_for_status()
        except requests.RequestException as exc:
            raise ProviderError("No se pudo crear el checkout en Mercado Pago.") from exc
        data = r.json()
        sandbox = settings.MERCADOPAGO_ACCESS_TOKEN.startswith("TEST-")
        url = data.get("sandbox_init_point") if sandbox else data.get("init_point")
        return data["id"], url or data.get("init_point", "")

    def fetch_status(self, provider_payment_id):
        try:
            r = requests.get(f"{settings.MERCADOPAGO_API_URL}/v1/payments/{provider_payment_id}",
                             headers=self._headers(), timeout=self.timeout)
            r.raise_for_status()
        except requests.RequestException as exc:
            raise ProviderError("No se pudo consultar el pago en Mercado Pago.") from exc
        data = r.json()
        return ProviderStatus(
            status=MP_STATUS.get(data.get("status"), Payment.Status.PENDING),
            provider_payment_id=str(data["id"]),
            detail=data.get("status_detail", "") or "",
            amount=Decimal(str(data.get("transaction_amount"))),
            currency=data.get("currency_id"),
            external_reference=data.get("external_reference"),
        )

    def search_by_reference(self, external_reference: str) -> ProviderStatus | None:
        try:
            r = requests.get(f"{settings.MERCADOPAGO_API_URL}/v1/payments/search",
                             params={"external_reference": external_reference, "sort": "date_created",
                                     "criteria": "desc"},
                             headers=self._headers(), timeout=self.timeout)
            r.raise_for_status()
        except requests.RequestException as exc:
            raise ProviderError("No se pudo buscar el pago en Mercado Pago.") from exc
        results = r.json().get("results") or []
        return self.fetch_status(str(results[0]["id"])) if results else None

    def parse_webhook(self, request):
        """Verifica x-signature según la documentación de Mercado Pago:
        manifest = id:{data.id};request-id:{x-request-id};ts:{ts};  HMAC-SHA256 con la clave secreta."""
        data_id = request.GET.get("data.id") or request.GET.get("id") or ""
        try:
            body = json.loads(request.body or b"{}")
        except ValueError:
            body = {}
        data_id = data_id or str((body.get("data") or {}).get("id", ""))
        if data_id.isalnum():
            data_id = data_id.lower()
        parts = dict(
            p.strip().split("=", 1) for p in request.headers.get("x-signature", "").split(",") if "=" in p
        )
        ts, v1 = parts.get("ts", ""), parts.get("v1", "")
        request_id = request.headers.get("x-request-id", "")
        manifest = f"id:{data_id};request-id:{request_id};ts:{ts};"
        expected = hmac.new(settings.MERCADOPAGO_WEBHOOK_SECRET.encode(), manifest.encode(), hashlib.sha256).hexdigest()
        if not (settings.MERCADOPAGO_WEBHOOK_SECRET and v1 and hmac.compare_digest(expected, v1)):
            raise InvalidSignature()
        event_type = body.get("type") or request.GET.get("type") or request.GET.get("topic") or ""
        event_id = str(body.get("id") or f"{event_type}-{data_id}-{ts}")
        return WebhookNotice(event_id=event_id, event_type=event_type, provider_payment_id=data_id or None)


# --------------------------------------------------------------------------- Stripe (preparado)

class StripeProvider(BaseProvider):
    """Interfaz preparada. Se activará cuando exista la entidad legal y la cuenta de Stripe México."""

    code = Provider.STRIPE

    def create_checkout(self, payment):
        raise ProviderError("Stripe está preparado pero no activado en esta instalación.")

    def fetch_status(self, provider_payment_id):
        raise ProviderError("Stripe no está activado.")

    def parse_webhook(self, request):
        raise InvalidSignature()


PROVIDERS = {
    Provider.SIMULATED: SimulatedProvider,
    Provider.MERCADOPAGO: MercadoPagoProvider,
    Provider.STRIPE: StripeProvider,
}


def get_provider(code: str | None = None) -> BaseProvider:
    code = code or settings.PAYMENTS_PROVIDER
    if code == Provider.SIMULATED and not settings.SIMULATED_PAYMENTS_ENABLED:
        raise ProviderError("Los pagos de prueba están deshabilitados en este entorno.")
    try:
        return PROVIDERS[code]()
    except KeyError as exc:
        raise ProviderError(f"Pasarela desconocida: {code}") from exc
