from django.contrib import admin

from .models import Analysis, SavedRoute


@admin.register(Analysis)
class AnalysisAdmin(admin.ModelAdmin):
    list_display = ("origin_name", "destination_name", "departure_at", "load_lbs", "recommended_route", "verdict", "created_at")
    exclude = ("result",)


@admin.register(SavedRoute)
class SavedRouteAdmin(admin.ModelAdmin):
    list_display = ("name", "route_id", "analysis", "created_at")
