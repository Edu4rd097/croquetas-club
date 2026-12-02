"""Ubicación aproximada: nunca se almacena ni se expone la coordenada exacta de un animal."""

import hashlib
from decimal import ROUND_HALF_UP, Decimal

GRID = Decimal("0.01")  # ~1.1 km


def approximate(lat: float | Decimal, lng: float | Decimal, salt: str) -> tuple[Decimal, Decimal]:
    """Ajusta a una rejilla de ~1 km y desplaza de forma determinista dentro de la celda."""
    lat_d = Decimal(str(lat)).quantize(GRID, rounding=ROUND_HALF_UP)
    lng_d = Decimal(str(lng)).quantize(GRID, rounding=ROUND_HALF_UP)
    digest = hashlib.sha256(salt.encode()).digest()
    jitter_lat = Decimal(digest[0] % 7 - 3) / Decimal(1000)
    jitter_lng = Decimal(digest[1] % 7 - 3) / Decimal(1000)
    return (lat_d + jitter_lat).quantize(Decimal("0.001")), (lng_d + jitter_lng).quantize(Decimal("0.001"))
