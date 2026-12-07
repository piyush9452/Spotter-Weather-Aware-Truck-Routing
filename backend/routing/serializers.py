from datetime import timedelta

from django.utils import timezone
from rest_framework import serializers

from .models import Analysis, SavedRoute
from .services.analysis import ALLOWED_INTERVALS

MAX_DEPARTURE_DAYS_AHEAD = 7  # keeps departure + 48h + trip inside the 16-day forecast horizon


class PlaceSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=255)
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lon = serializers.FloatField(min_value=-180, max_value=180)


class AnalyzeRequestSerializer(serializers.Serializer):
    origin = PlaceSerializer()
    destination = PlaceSerializer()
    departure = serializers.DateTimeField(help_text="ISO-8601 with timezone offset")
    load_lbs = serializers.FloatField(min_value=0, max_value=200_000)
    interval_miles = serializers.ChoiceField(choices=ALLOWED_INTERVALS)

    def validate_departure(self, value):
        now = timezone.now()
        if value < now - timedelta(hours=1):
            raise serializers.ValidationError("Departure must be in the future (or within the last hour).")
        if value > now + timedelta(days=MAX_DEPARTURE_DAYS_AHEAD):
            raise serializers.ValidationError(
                f"Departure must be within {MAX_DEPARTURE_DAYS_AHEAD} days — forecasts beyond that are unreliable."
            )
        return value

    def validate(self, attrs):
        o, d = attrs["origin"], attrs["destination"]
        if abs(o["lat"] - d["lat"]) < 0.01 and abs(o["lon"] - d["lon"]) < 0.01:
            raise serializers.ValidationError({"destination": "Destination must differ from origin."})
        return attrs


class AnalysisListSerializer(serializers.ModelSerializer):
    saved = serializers.SerializerMethodField()

    class Meta:
        model = Analysis
        fields = [
            "id",
            "created_at",
            "origin_name",
            "destination_name",
            "departure_at",
            "load_lbs",
            "interval_miles",
            "recommended_route",
            "verdict",
            "summary",
            "saved",
        ]

    def get_saved(self, obj) -> bool:
        return obj.saved_routes.exists()


class SavedRouteSerializer(serializers.ModelSerializer):
    analysis = serializers.PrimaryKeyRelatedField(queryset=Analysis.objects.all())
    analysis_summary = serializers.SerializerMethodField()

    class Meta:
        model = SavedRoute
        fields = ["id", "created_at", "analysis", "route_id", "name", "notes", "analysis_summary"]
        read_only_fields = ["id", "created_at"]

    def validate_route_id(self, value):
        if value not in ("A", "B", "C"):
            raise serializers.ValidationError("route_id must be A, B or C.")
        return value

    def get_analysis_summary(self, obj) -> dict:
        a = obj.analysis
        route = next((r for r in a.summary.get("routes", []) if r["id"] == obj.route_id), None)
        return {
            "origin_name": a.origin_name,
            "destination_name": a.destination_name,
            "departure_at": a.departure_at,
            "load_lbs": a.load_lbs,
            "interval_miles": a.interval_miles,
            "recommended_route": a.recommended_route,
            "analyzed_at": a.created_at,
            "route": route,
        }
