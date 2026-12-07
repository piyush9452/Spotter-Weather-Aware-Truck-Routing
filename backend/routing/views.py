import logging

from django.db.models import Avg, Count, Q, Sum
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response

from .models import Analysis, SavedRoute
from .serializers import AnalysisListSerializer, AnalyzeRequestSerializer, SavedRouteSerializer
from .services import geocoding, weather
from .services.analysis import Place, run_analysis
from .services.risk import thresholds_table
from .services.routing import RoutingError
from .services.weather import WeatherError

log = logging.getLogger("routing")


def _error(message: str, http_status: int, **extra) -> Response:
    return Response({"detail": message, **extra}, status=http_status)


@api_view(["GET"])
def status_view(request):
    return Response({"api": "ok", "weather": weather.provider_status()})


@api_view(["GET"])
def thresholds_view(request):
    return Response(thresholds_table())


@api_view(["GET"])
def geocode_view(request):
    q = request.query_params.get("q", "")
    try:
        return Response({"results": geocoding.search(q)})
    except geocoding.GeocodingError as exc:
        return _error(str(exc), status.HTTP_503_SERVICE_UNAVAILABLE)


def _light_summary(result: dict) -> dict:
    rec = result["recommendations"][0]
    routes = []
    for r in result["routes"]:
        s = r["summaries"][0]
        routes.append(
            {
                "id": r["id"],
                "via": r["via"],
                "distance_miles": r["distance_miles"],
                "duration_hours": r["duration_hours"],
                "checkpoints": len(r["checkpoints"]),
                "severe_miles": s["severe_miles"],
                "high_miles": s["high_miles"],
                "avg_risk": s["avg_risk"],
                "max_risk": s["max_risk"],
                "max_wind": s["max_wind"],
                "max_rain": s["max_rain"],
                "max_snow": s["max_snow"],
            }
        )
    return {"routes": routes, "headline": rec["headline"]}


@api_view(["GET", "POST"])
def analyses_view(request):
    if request.method == "GET":
        qs = Analysis.objects.all().prefetch_related("saved_routes")
        q = request.query_params.get("q", "").strip()
        if q:
            qs = qs.filter(Q(origin_name__icontains=q) | Q(destination_name__icontains=q))
        try:
            limit = max(1, min(200, int(request.query_params.get("limit", 50))))
        except ValueError:
            limit = 50
        return Response({"count": qs.count(), "results": AnalysisListSerializer(qs[:limit], many=True).data})

    ser = AnalyzeRequestSerializer(data=request.data)
    ser.is_valid(raise_exception=True)
    d = ser.validated_data
    origin, destination = Place(**d["origin"]), Place(**d["destination"])
    try:
        result = run_analysis(origin, destination, d["departure"], d["load_lbs"], d["interval_miles"])
    except RoutingError as exc:
        return _error(str(exc), status.HTTP_422_UNPROCESSABLE_ENTITY, code="routing")
    except WeatherError as exc:
        return _error(str(exc), status.HTTP_502_BAD_GATEWAY, code="weather")
    except Exception:  # noqa: BLE001 — never leak a traceback to the client
        log.exception("route analysis failed")
        return _error("Route analysis failed unexpectedly. Please try again.", status.HTTP_500_INTERNAL_SERVER_ERROR)

    rec = result["recommendations"][0]
    analysis = Analysis.objects.create(
        origin_name=origin.name,
        origin_lat=origin.lat,
        origin_lon=origin.lon,
        destination_name=destination.name,
        destination_lat=destination.lat,
        destination_lon=destination.lon,
        departure_at=d["departure"],
        load_lbs=d["load_lbs"],
        interval_miles=d["interval_miles"],
        recommended_route=rec["route_id"],
        verdict=rec["verdict"],
        summary=_light_summary(result),
        result=result,
    )
    return Response(
        {"id": str(analysis.id), "created_at": analysis.created_at, **result},
        status=status.HTTP_201_CREATED,
    )


@api_view(["GET", "DELETE"])
def analysis_detail_view(request, pk):
    analysis = get_object_or_404(Analysis, pk=pk)
    if request.method == "DELETE":
        analysis.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
    return Response({"id": str(analysis.id), "created_at": analysis.created_at, **analysis.result})


@api_view(["GET", "POST"])
def saved_routes_view(request):
    if request.method == "GET":
        qs = SavedRoute.objects.select_related("analysis")
        return Response({"results": SavedRouteSerializer(qs, many=True).data})
    ser = SavedRouteSerializer(data=request.data)
    ser.is_valid(raise_exception=True)
    ser.save()
    return Response(ser.data, status=status.HTTP_201_CREATED)


@api_view(["PATCH", "DELETE"])
def saved_route_detail_view(request, pk):
    saved = get_object_or_404(SavedRoute, pk=pk)
    if request.method == "DELETE":
        saved.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
    ser = SavedRouteSerializer(saved, data=request.data, partial=True)
    ser.is_valid(raise_exception=True)
    ser.save()
    return Response(ser.data)


@api_view(["GET"])
def overview_view(request):
    qs = Analysis.objects.all()
    agg = qs.aggregate(total=Count("id"), avg_load=Avg("load_lbs"), total_load=Sum("load_lbs"))
    verdicts = {v["verdict"]: v["n"] for v in qs.values("verdict").annotate(n=Count("id"))}
    severe_avoided = 0.0
    miles_analyzed = 0.0
    for a in qs.only("summary", "recommended_route")[:500]:
        routes = a.summary.get("routes", [])
        if not routes:
            continue
        rec = next((r for r in routes if r["id"] == a.recommended_route), routes[0])
        worst = max(r["severe_miles"] for r in routes)
        severe_avoided += max(0.0, worst - rec["severe_miles"])
        miles_analyzed += sum(r["distance_miles"] for r in routes)
    recent = AnalysisListSerializer(qs.prefetch_related("saved_routes")[:6], many=True).data
    return Response(
        {
            "total_analyses": agg["total"],
            "saved_routes": SavedRoute.objects.count(),
            "avg_load_lbs": round(agg["avg_load"] or 0),
            "route_miles_analyzed": round(miles_analyzed),
            "severe_miles_avoided": round(severe_avoided, 1),
            "verdicts": verdicts,
            "recent": recent,
        }
    )
