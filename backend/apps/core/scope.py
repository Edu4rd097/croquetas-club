"""Detector de alcance: la plataforma financia exclusivamente alimentación."""

import re
import unicodedata

OUT_OF_SCOPE_TERMS = [
    "cirugia", "operacion", "operar", "tratamiento", "quimioterapia", "veterinari", "medicamento",
    "esterilizacion", "adopcion", "adoptar", "en adopcion", "refugio", "albergue", "rescate urgente",
    "hospital", "consulta medica", "vacunas", "transfusion", "hogar temporal",
]


def _normalize(text: str) -> str:
    text = unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"\s+", " ", text)


def out_of_scope_terms(*texts: str) -> list[str]:
    body = " ".join(_normalize(t) for t in texts)
    return sorted({term for term in OUT_OF_SCOPE_TERMS if term in body})
