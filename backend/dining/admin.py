from django.contrib import admin

from .models import DiningLocation, MenuItem, MenuPublication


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
