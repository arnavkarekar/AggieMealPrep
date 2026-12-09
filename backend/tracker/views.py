"""Everything under ``/api/me/``.

One rule runs through the whole module: **the queryset is filtered to
``request.user`` before an id from the URL is ever looked at.** A request for
``/api/me/entries/4219/`` does not ask "does entry 4219 belong to me", it asks
"is there an entry 4219 among mine" — so the answer to someone else's row is a
404, not a 403, and the API never confirms that the row exists at all.

Mutating views carry ``throttle_scope = 'write'`` so a looping client, or an
offline queue flushing a hundred backed-up meals, cannot hammer the database.
Reads that sit on the same view as a write share the scope; at 240/min that is
invisible to a human and still a ceiling.

Profile and Strategy are created on demand rather than by a signal: a user can
exist (they signed in) before they have onboarded, and ``_profile_for`` is the
one place that decides what an un-onboarded account looks like.
"""

from __future__ import annotations

from datetime import date as date_cls
from datetime import datetime, timedelta

from django.db import transaction
from rest_framework import generics, status
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import (
    CustomFood,
    LogDay,
    LogEntry,
    Profile,
    Strategy,
    StrategyAdjustment,
    WeighIn,
    kg_from_lb,
)
from .serializers import (
    BootstrapSerializer,
    CustomFoodSerializer,
    LogDaySerializer,
    LogEntrySerializer,
    ProfileSerializer,
    StrategyAdjustmentSerializer,
    StrategySerializer,
    WeighInSerializer,
)
from .services import rollups
from .services.strategy import adapt_expenditure, plan_for

#: Widest range a single day-list request may ask for. The log screen shows a
#: month; anything beyond a quarter is an export, not a screen.
MAX_RANGE_DAYS = 120


def _profile_for(user) -> Profile:
    profile, _ = Profile.objects.get_or_create(user=user)
    return profile


def _strategy_for(user) -> Strategy:
    strategy, _ = Strategy.objects.get_or_create(user=user)
    return strategy


def _parse_date(raw: str | None, field: str) -> date_cls | None:
    if not raw:
        return None
    try:
        return datetime.strptime(raw, "%Y-%m-%d").date()
    except ValueError:
        raise ValidationError({field: ["Use YYYY-MM-DD."]})


def _range_from_query(request, local_today: date_cls) -> tuple[date_cls, date_cls]:
    end = _parse_date(request.query_params.get("to"), "to") or local_today
    start = _parse_date(request.query_params.get("from"), "from") or end - timedelta(days=29)
    if start > end:
        raise ValidationError({"from": ["Start date is after the end date."]})
    if (end - start).days + 1 > MAX_RANGE_DAYS:
        raise ValidationError({"from": [f"Ask for at most {MAX_RANGE_DAYS} days at a time."]})
    return start, end


class MeViewMixin:
    """Shared user plumbing. Profile is loaded once per request, not per field."""

    @property
    def profile(self) -> Profile:
        if not hasattr(self, "_profile"):
            self._profile = _profile_for(self.request.user)
        return self._profile

    @property
    def local_today(self) -> date_cls:
        return self.profile.local_today()

    def get_serializer_context(self) -> dict:
        context = super().get_serializer_context()
        context["local_today"] = self.local_today
        return context


# --------------------------------------------------------------------------
# Profile
# --------------------------------------------------------------------------


class ProfileView(MeViewMixin, generics.RetrieveUpdateAPIView):
    """GET/PATCH the signed-in user's profile."""

    serializer_class = ProfileSerializer
    throttle_scope = "write"
    http_method_names = ["get", "patch", "head", "options"]

    def get_object(self) -> Profile:
        return self.profile


# --------------------------------------------------------------------------
# Strategy
# --------------------------------------------------------------------------


class StrategyView(MeViewMixin, generics.RetrieveUpdateAPIView):
    """GET/PUT the three inputs to the calorie plan."""

    serializer_class = StrategySerializer
    throttle_scope = "write"
    http_method_names = ["get", "put", "patch", "head", "options"]

    def get_object(self) -> Strategy:
        return _strategy_for(self.request.user)


class StrategyPlanView(MeViewMixin, APIView):
    """GET the derived plan: target, macros and the labels the UI renders."""

    def get(self, request):
        strategy = _strategy_for(request.user)
        return Response(
            {"config": StrategySerializer(strategy).data, "plan": plan_for(strategy).as_dict()}
        )


class StrategyAdaptView(MeViewMixin, APIView):
    """POST to re-fit expenditure from logged weight and logged intake.

    Always 200, even when it declines: "we did not have the data" is a result
    the Strategy screen shows, not an error the client has to handle.
    """

    throttle_scope = "write"

    def post(self, request):
        strategy = _strategy_for(request.user)
        result = adapt_expenditure(
            request.user,
            strategy,
            today=self.local_today,
            force=bool(request.data.get("force")),
        )
        return Response(
            {
                "applied": result.applied,
                "reason": result.reason,
                "note": result.note,
                "previousExpenditure": result.previous_expenditure,
                "newExpenditure": result.new_expenditure,
                "observedExpenditure": result.observed_expenditure,
                "trendLbPerWeek": result.trend_lb_per_week,
                "meanIntake": result.mean_intake,
                "weighInCount": result.weigh_in_count,
                "intakeDayCount": result.intake_day_count,
                "windowStart": result.window_start.isoformat(),
                "windowEnd": result.window_end.isoformat(),
                "config": StrategySerializer(strategy).data,
                "plan": plan_for(strategy).as_dict(),
            }
        )


class StrategyAdjustmentListView(MeViewMixin, generics.ListAPIView):
    """GET the audit trail of every adaptation run, applied or not."""

    serializer_class = StrategyAdjustmentSerializer

    def get_queryset(self):
        return StrategyAdjustment.objects.filter(user=self.request.user)


# --------------------------------------------------------------------------
# Food log
# --------------------------------------------------------------------------


class LogDayListView(MeViewMixin, APIView):
    """GET a date range of logged days, newest first.

    Unpaginated on purpose: the range is capped at ``MAX_RANGE_DAYS`` and the
    log screen wants the whole window at once to render its day headers.
    """

    def get(self, request):
        start, end = _range_from_query(request, self.local_today)
        days = (
            LogDay.objects.filter(user=request.user, date__gte=start, date__lte=end)
            .prefetch_related("entries")
            .order_by("-date")
        )
        serializer = LogDaySerializer(
            days, many=True, context={"local_today": self.local_today}
        )
        return Response({"from": start.isoformat(), "to": end.isoformat(), "days": serializer.data})


class LogDayDetailView(MeViewMixin, APIView):
    """GET/PATCH/DELETE one day. The day is addressed by its date."""

    throttle_scope = "write"

    def _day(self, request, date: date_cls, create: bool = False) -> LogDay:
        if create:
            day, _ = LogDay.objects.get_or_create(user=request.user, date=date)
            return day
        day = (
            LogDay.objects.filter(user=request.user, date=date)
            .prefetch_related("entries")
            .first()
        )
        if day is None:
            raise NotFound("Nothing logged on that date.")
        return day

    def get(self, request, date: str):
        parsed = _parse_date(date, "date")
        day = self._day(request, parsed)
        return Response(
            LogDaySerializer(day, context={"local_today": self.local_today}).data
        )

    def patch(self, request, date: str):
        parsed = _parse_date(date, "date")
        day = self._day(request, parsed, create=True)
        serializer = LogDaySerializer(
            day, data=request.data, partial=True, context={"local_today": self.local_today}
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request, date: str):
        parsed = _parse_date(date, "date")
        day = self._day(request, parsed)
        day.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class LogEntryListCreateView(MeViewMixin, APIView):
    """GET a day's entries, or POST a new one.

    The day row is created on demand: the client logs *a meal on a date* and
    should not have to make a container first — one fewer round trip to fail
    halfway through on a dining-hall basement connection.

    A POST carrying a ``clientId`` the day already holds returns the existing
    entry with 200 instead of creating a second one. That is what makes the
    offline queue safe to replay: a flush that was cut off after the server
    committed but before the client saw the response does the right thing on
    retry rather than double-logging lunch.
    """

    throttle_scope = "write"

    def get(self, request, date: str):
        parsed = _parse_date(date, "date")
        entries = LogEntry.objects.filter(day__user=request.user, day__date=parsed)
        return Response(LogEntrySerializer(entries, many=True).data)

    def post(self, request, date: str):
        parsed = _parse_date(date, "date")
        if parsed > self.local_today + timedelta(days=1):
            raise ValidationError({"date": ["That date is in the future."]})

        serializer = LogEntrySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        client_id = (serializer.validated_data.get("client_id") or "").strip()

        with transaction.atomic():
            day, _ = LogDay.objects.get_or_create(user=request.user, date=parsed)
            if client_id:
                existing = LogEntry.objects.filter(day=day, client_id=client_id).first()
                if existing is not None:
                    return Response(LogEntrySerializer(existing).data, status=status.HTTP_200_OK)
            entry = serializer.save(day=day)
        return Response(LogEntrySerializer(entry).data, status=status.HTTP_201_CREATED)


class LogEntryDetailView(MeViewMixin, generics.RetrieveUpdateDestroyAPIView):
    """GET/PATCH/DELETE one entry, by its server id."""

    serializer_class = LogEntrySerializer
    throttle_scope = "write"
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def get_queryset(self):
        return LogEntry.objects.filter(day__user=self.request.user)


# --------------------------------------------------------------------------
# Custom foods
# --------------------------------------------------------------------------


class CustomFoodListCreateView(MeViewMixin, generics.ListCreateAPIView):
    """GET the user's saved foods (paginated, ``?q=`` filters by name) or POST one."""

    serializer_class = CustomFoodSerializer
    throttle_scope = "write"

    def get_queryset(self):
        queryset = CustomFood.objects.filter(user=self.request.user)
        query = (self.request.query_params.get("q") or "").strip()
        if query:
            queryset = queryset.filter(name__icontains=query)
        return queryset

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        client_id = (serializer.validated_data.get("client_id") or "").strip()
        if client_id:
            existing = CustomFood.objects.filter(user=request.user, client_id=client_id).first()
            if existing is not None:
                return Response(self.get_serializer(existing).data, status=status.HTTP_200_OK)
        serializer.save(user=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class CustomFoodDetailView(MeViewMixin, generics.RetrieveUpdateDestroyAPIView):
    serializer_class = CustomFoodSerializer
    throttle_scope = "write"
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def get_queryset(self):
        return CustomFood.objects.filter(user=self.request.user)


# --------------------------------------------------------------------------
# Weigh-ins
# --------------------------------------------------------------------------


class WeighInListCreateView(MeViewMixin, APIView):
    """GET a window of weigh-ins, or POST one.

    POST is an upsert on the date: standing on the scale twice in a morning
    should correct the reading, not add a second data point that the trend fit
    then double-counts. The user's ``currentWeightLb`` is kept in step here,
    because every screen that shows a weight reads it from the profile.
    """

    throttle_scope = "write"

    def get(self, request):
        start, end = _range_from_query(request, self.local_today)
        rows = WeighIn.objects.filter(user=request.user, date__gte=start, date__lte=end)
        return Response(WeighInSerializer(rows, many=True).data)

    def post(self, request):
        serializer = WeighInSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        # The serializer maps `weightLb` onto the model's imperial *property*,
        # so validated_data carries pounds; the column is kilograms.
        with transaction.atomic():
            row, created = WeighIn.objects.update_or_create(
                user=request.user,
                date=data["date"],
                defaults={
                    "weight_kg": kg_from_lb(data["weight_lb"]),
                    "note": data.get("note", ""),
                },
            )

            profile = self.profile
            latest = WeighIn.objects.filter(user=request.user).order_by("-date").first()
            if latest and latest.date >= row.date:
                profile.current_weight_kg = latest.weight_kg
                profile.save(update_fields=["current_weight_kg", "updated_at"])
        return Response(
            WeighInSerializer(row).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class WeighInDetailView(MeViewMixin, APIView):
    """DELETE the reading for one date."""

    throttle_scope = "write"

    def delete(self, request, date: str):
        parsed = _parse_date(date, "date")
        deleted, _ = WeighIn.objects.filter(user=request.user, date=parsed).delete()
        if not deleted:
            raise NotFound("No weigh-in on that date.")
        return Response(status=status.HTTP_204_NO_CONTENT)


# --------------------------------------------------------------------------
# Dashboard and bootstrap
# --------------------------------------------------------------------------


class SummaryView(MeViewMixin, APIView):
    """GET everything the dashboard renders, in one request.

    The dashboard used to need five calls; on a phone with 200 ms of latency
    that is a second of staggered skeletons. Every number here is computed from
    the same ``date``, so the rings, the spend and the streak can never
    disagree about which day they describe.
    """

    def get(self, request):
        local_today = self.local_today
        date = _parse_date(request.query_params.get("date"), "date") or local_today
        strategy = _strategy_for(request.user)
        plan = plan_for(strategy)

        totals = rollups.day_totals(request.user, date)
        week_start = date - timedelta(days=6)
        day = (
            LogDay.objects.filter(user=request.user, date=date)
            .prefetch_related("entries")
            .first()
        )

        return Response(
            {
                "date": date.isoformat(),
                "isToday": date == local_today,
                "timezone": self.profile.timezone,
                "totals": totals,
                "progress": rollups.macro_progress(totals, plan),
                "spend": {
                    "day": totals["spend"],
                    "week": rollups.spend_window(request.user, week_start, date),
                },
                "config": StrategySerializer(strategy).data,
                "plan": plan.as_dict(),
                "streak": rollups.logging_streak(request.user, local_today),
                "day": (
                    LogDaySerializer(day, context={"local_today": local_today}).data
                    if day
                    else None
                ),
                "weightTrend": rollups.weight_trend(request.user, date, 14),
                "weightSeries": {
                    "7D": rollups.weight_series(request.user, date, 7),
                    "14D": rollups.weight_series(request.user, date, 14),
                    "30D": rollups.weight_series(request.user, date, 30),
                },
                "profile": ProfileSerializer(self.profile).data,
            }
        )


class BootstrapView(MeViewMixin, APIView):
    """POST once per new account: create the profile and strategy together.

    Idempotent. Both halves are partial updates onto rows fetched with
    ``get_or_create``, so the onboarding screen can retry this freely — which
    it will, since the call lands the moment a student finishes a six-step form
    on campus wifi.
    """

    throttle_scope = "write"

    def post(self, request):
        payload = BootstrapSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data

        with transaction.atomic():
            profile = _profile_for(request.user)
            strategy = _strategy_for(request.user)

            if data.get("profile"):
                profile_serializer = ProfileSerializer(profile, data=request.data["profile"], partial=True)
                profile_serializer.is_valid(raise_exception=True)
                profile = profile_serializer.save()
            if data.get("strategy"):
                strategy_serializer = StrategySerializer(
                    strategy, data=request.data["strategy"], partial=True
                )
                strategy_serializer.is_valid(raise_exception=True)
                strategy = strategy_serializer.save()
            if data.get("completeOnboarding", True) and not profile.onboarding_completed:
                profile.onboarding_completed = True
                profile.save(update_fields=["onboarding_completed", "updated_at"])

        return Response(
            {
                "profile": ProfileSerializer(profile).data,
                "config": StrategySerializer(strategy).data,
                "plan": plan_for(strategy).as_dict(),
            },
            status=status.HTTP_200_OK,
        )
