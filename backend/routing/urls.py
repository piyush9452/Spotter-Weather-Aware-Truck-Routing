from django.urls import path

from . import views

urlpatterns = [
    path("status", views.status_view),
    path("meta/thresholds", views.thresholds_view),
    path("geocode", views.geocode_view),
    path("overview", views.overview_view),
    path("analyses", views.analyses_view),
    path("analyses/<uuid:pk>", views.analysis_detail_view),
    path("saved-routes", views.saved_routes_view),
    path("saved-routes/<uuid:pk>", views.saved_route_detail_view),
]
