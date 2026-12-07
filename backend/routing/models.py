import uuid

from django.db import models


class Analysis(models.Model):
    """One run of the route analysis. Stored in full so it can be reopened from Trip History."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    origin_name = models.CharField(max_length=255)
    origin_lat = models.FloatField()
    origin_lon = models.FloatField()
    destination_name = models.CharField(max_length=255)
    destination_lat = models.FloatField()
    destination_lon = models.FloatField()
    departure_at = models.DateTimeField()
    load_lbs = models.FloatField()
    interval_miles = models.PositiveSmallIntegerField()

    recommended_route = models.CharField(max_length=1)
    verdict = models.CharField(max_length=16)
    # Lightweight per-route metrics at departure time (offset 0) for list views.
    summary = models.JSONField()
    result = models.JSONField()

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.origin_name} → {self.destination_name} ({self.created_at:%Y-%m-%d %H:%M})"


class SavedRoute(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    analysis = models.ForeignKey(Analysis, on_delete=models.CASCADE, related_name="saved_routes")
    route_id = models.CharField(max_length=1)
    name = models.CharField(max_length=120)
    notes = models.TextField(blank=True, default="")

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return self.name
