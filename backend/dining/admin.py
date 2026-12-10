from django.contrib import admin

from .models import (
    CuratedFood,
    CuratedMenuEntry,
    DiningLocation,
    MenuItem,
    MenuPublication,
    NutritionEstimate,
)


class MenuItemInline(admin.TabularInline):
    model = MenuItem
    extra = 0
    fields = ("period", "station", "name", "portion", "calories", "protein_g", "fat_g", "carbs_g")
    show_change_link = True


@admin.register(DiningLocation)
class DiningLocationAdmin(admin.ModelAdmin):
    list_display = ("name", "area", "kind", "listed_for_menus", "status_label")
    list_filter = ("kind", "area", "listed_for_menus")
    search_fields = ("name", "slug", "external_id")


@admin.register(MenuPublication)
class MenuPublicationAdmin(admin.ModelAdmin):
    list_display = ("date", "location", "quality", "fetched_at")
    list_filter = ("quality", "date")
    search_fields = ("location__name",)
    inlines = [MenuItemInline]


@admin.register(MenuItem)
class MenuItemAdmin(admin.ModelAdmin):
    list_display = ("name", "period", "station", "calories", "protein_g", "publication")
    list_filter = ("period",)
    search_fields = ("name", "station", "publication__location__name")


@admin.register(CuratedFood)
class CuratedFoodAdmin(admin.ModelAdmin):
    list_display = (
        "name",
        "location",
        "category",
        "station",
        "calories",
        "protein_g",
        "macro_source",
        "macro_confidence",
        "price",
        "price_basis",
        "on_menu",
    )
    # macro_source first: "which of these numbers did we make up" is the
    # question this table gets opened for.
    list_filter = ("macro_source", "macro_confidence", "category", "allergen_confidence", "on_menu")
    search_fields = ("name", "normalized_name", "location__name")
    readonly_fields = ("id", "merge_key", "normalized_name", "search_text", "curated_at")


@admin.register(NutritionEstimate)
class NutritionEstimateAdmin(admin.ModelAdmin):
    list_display = ("food", "method", "confidence", "assumed_serving_grams")
    list_filter = ("method", "confidence")
    search_fields = ("food__name",)


@admin.register(CuratedMenuEntry)
class CuratedMenuEntryAdmin(admin.ModelAdmin):
    list_display = ("date", "food", "period", "station")
    list_filter = ("date", "period")
    search_fields = ("food__name",)
