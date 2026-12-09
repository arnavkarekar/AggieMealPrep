"""Admin, for support and for eyeballing the adaptation's output.

Read-mostly by design: these are a user's own records, and the useful thing to
do with them in admin is look at why a target came out the way it did. The
adjustment log is fully read-only — rewriting an audit row defeats its purpose.
"""

from django.contrib import admin

from .models import CustomFood, LogDay, LogEntry, Profile, Strategy, StrategyAdjustment, WeighIn


@admin.register(Profile)
class ProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "full_name", "units", "timezone", "onboarding_completed", "updated_at")
    list_filter = ("units", "activity_level", "onboarding_completed")
    search_fields = ("user__username", "user__email", "full_name", "username")
    autocomplete_fields = ("user",)


@admin.register(Strategy)
class StrategyAdmin(admin.ModelAdmin):
    list_display = ("user", "goal", "rate", "expenditure", "last_adapted_at")
    list_filter = ("goal",)
    search_fields = ("user__username", "user__email")
    autocomplete_fields = ("user",)


@admin.register(StrategyAdjustment)
class StrategyAdjustmentAdmin(admin.ModelAdmin):
    list_display = (
        "user",
        "created_at",
        "applied",
        "reason",
        "previous_expenditure",
        "new_expenditure",
        "trend_lb_per_week",
    )
    list_filter = ("applied", "reason")
    search_fields = ("user__username", "user__email")
    date_hierarchy = "created_at"

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False


class LogEntryInline(admin.TabularInline):
    model = LogEntry
    extra = 0
    fields = ("name", "kcal", "protein", "fat", "carbs", "price", "accent", "logged_at")


@admin.register(LogDay)
class LogDayAdmin(admin.ModelAdmin):
    list_display = ("date", "user", "entry_count")
    list_filter = ("date",)
    search_fields = ("user__username", "user__email")
    date_hierarchy = "date"
    inlines = [LogEntryInline]
    autocomplete_fields = ("user",)

    @admin.display(description="entries")
    def entry_count(self, obj: LogDay) -> int:
        return obj.entries.count()


@admin.register(CustomFood)
class CustomFoodAdmin(admin.ModelAdmin):
    list_display = ("name", "user", "kcal", "protein", "fat", "carbs", "price")
    search_fields = ("name", "user__username", "user__email")
    autocomplete_fields = ("user",)


@admin.register(WeighIn)
class WeighInAdmin(admin.ModelAdmin):
    list_display = ("date", "user", "weight_kg")
    date_hierarchy = "date"
    search_fields = ("user__username", "user__email")
    autocomplete_fields = ("user",)
