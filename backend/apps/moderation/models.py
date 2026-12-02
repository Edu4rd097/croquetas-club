from django.conf import settings
from django.db import models

from apps.core.models import TimeStamped


class Report(TimeStamped):
    class Target(models.TextChoices):
        POST = "POST", "Publicación"
        COMMENT = "COMMENT", "Comentario"
        ANIMAL = "ANIMAL", "Perfil de animal"

    class Reason(models.TextChoices):
        OUT_OF_SCOPE = "OUT_OF_SCOPE", "Pide dinero para algo que no es alimentación"
        FRAUD = "FRAUD", "Posible fraude"
        ABUSE = "ABUSE", "Maltrato o contenido violento"
        SPAM = "SPAM", "Spam"
        OFFENSIVE = "OFFENSIVE", "Ofensivo"
        PRIVACY = "PRIVACY", "Revela datos personales o ubicación exacta"
        OTHER = "OTHER", "Otro"

    class Status(models.TextChoices):
        OPEN = "OPEN", "Abierto"
        ACTIONED = "ACTIONED", "Contenido ocultado"
        DISMISSED = "DISMISSED", "Descartado"

    reporter = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                 related_name="reports", help_text="Vacío = marcado automáticamente por el sistema.")
    target_type = models.CharField(max_length=7, choices=Target.choices)
    target_id = models.PositiveBigIntegerField()
    reason = models.CharField(max_length=12, choices=Reason.choices)
    details = models.CharField(max_length=500, blank=True)
    status = models.CharField(max_length=9, choices=Status.choices, default=Status.OPEN, db_index=True)
    resolved_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                    related_name="+")
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["reporter", "target_type", "target_id"], condition=models.Q(status="OPEN"),
                name="one_open_report_per_user_target",
            )
        ]
