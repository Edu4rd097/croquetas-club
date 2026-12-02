from rest_framework import serializers

from .models import Report


class ReportCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Report
        fields = ["id", "target_type", "target_id", "reason", "details", "status", "created_at"]
        read_only_fields = ["id", "status", "created_at"]


class AdminReportSerializer(serializers.ModelSerializer):
    reporter_name = serializers.CharField(source="reporter.display_name", default="Sistema", read_only=True)
    reason_label = serializers.CharField(source="get_reason_display", read_only=True)
    target_preview = serializers.SerializerMethodField()

    class Meta:
        model = Report
        fields = ["id", "target_type", "target_id", "reason", "reason_label", "details", "status", "created_at",
                  "reporter_name", "resolved_at", "target_preview"]

    def get_target_preview(self, obj):
        from .services import get_target

        try:
            t = get_target(obj.target_type, obj.target_id)
        except Exception:
            return None
        if obj.target_type == "ANIMAL":
            return {"text": f"{t.name}: {t.short_story}", "status": t.status, "link": f"/animales/{t.slug}"}
        if obj.target_type == "POST":
            return {"text": t.body[:200], "status": t.status, "link": f"/animales/{t.animal.slug}"}
        return {"text": t.body[:200], "status": t.status, "link": f"/animales/{t.post.animal.slug}"}
