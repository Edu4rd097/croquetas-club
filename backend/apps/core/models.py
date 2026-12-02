import uuid
from pathlib import Path

from django.db import models
from django.utils.deconstruct import deconstructible


class TimeStamped(models.Model):
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


@deconstructible
class RandomUploadPath:
    """Nombres aleatorios: no se filtra el nombre original ni se permiten rutas arbitrarias."""

    def __init__(self, prefix: str):
        self.prefix = prefix

    def __call__(self, instance, filename):
        ext = Path(filename).suffix.lower()[:6] or ".bin"
        token = uuid.uuid4().hex
        return f"{self.prefix}/{token[:2]}/{token}{ext}"

    def __eq__(self, other):
        return isinstance(other, RandomUploadPath) and other.prefix == self.prefix


def upload_to(prefix: str) -> RandomUploadPath:
    return RandomUploadPath(prefix)
