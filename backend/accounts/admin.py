from django.contrib import admin

from .models import FirebaseIdentity


@admin.register(FirebaseIdentity)
class FirebaseIdentityAdmin(admin.ModelAdmin):
    list_display = ("email", "uid", "display_name", "created_at", "last_seen_at")
    search_fields = ("uid", "email", "display_name")
    readonly_fields = ("created_at", "last_seen_at")
