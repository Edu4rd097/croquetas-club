"""Validación de archivos por contenido real, no solo por extensión."""

from django.conf import settings
from django.core.exceptions import ValidationError
from PIL import Image, UnidentifiedImageError

IMAGE_FORMATS = {"JPEG", "PNG", "WEBP"}
VIDEO_SIGNATURES = {
    "mp4": lambda h: h[4:8] == b"ftyp",
    "webm": lambda h: h[:4] == b"\x1a\x45\xdf\xa3",
}


def validate_image(file, max_bytes: int | None = None):
    max_bytes = max_bytes or settings.MAX_IMAGE_BYTES
    if file.size > max_bytes:
        raise ValidationError(f"La imagen supera {max_bytes // (1024 * 1024)} MB.")
    try:
        pos = file.tell()
        img = Image.open(file)
        img.verify()
        fmt = img.format
        file.seek(pos)
    except (UnidentifiedImageError, OSError, SyntaxError) as exc:
        raise ValidationError("El archivo no es una imagen válida.") from exc
    if fmt not in IMAGE_FORMATS:
        raise ValidationError("Formato de imagen no permitido. Usa JPG, PNG o WEBP.")
    return file


def detect_media_kind(file) -> str:
    """Devuelve IMAGE o VIDEO, o lanza ValidationError."""
    pos = file.tell()
    head = file.read(16)
    file.seek(pos)
    for check in VIDEO_SIGNATURES.values():
        if check(head):
            if file.size > settings.MAX_VIDEO_BYTES:
                raise ValidationError(f"El video supera {settings.MAX_VIDEO_BYTES // (1024 * 1024)} MB.")
            return "VIDEO"
    validate_image(file)
    return "IMAGE"


def validate_receipt(file):
    """Comprobantes: imagen o PDF."""
    if file.size > settings.MAX_RECEIPT_BYTES:
        raise ValidationError("El comprobante supera 10 MB.")
    pos = file.tell()
    head = file.read(5)
    file.seek(pos)
    if head == b"%PDF-":
        return file
    return validate_image(file, settings.MAX_RECEIPT_BYTES)
