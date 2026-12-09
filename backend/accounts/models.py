from django.conf import settings
from django.db import models


class FirebaseIdentity(models.Model):
    """Links a Firebase uid to the Django user the API stores rows against.

    Identity lives in Firebase (email/password, Google, Apple); authorisation and
    data live here. One row per uid, created the first time a verified token
    arrives, so a sign-in never needs a separate "register" round trip.
    """

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="firebase_identity",
    )
    uid = models.CharField(max_length=128, unique=True, db_index=True)
    email = models.EmailField(blank=True)
    email_verified = models.BooleanField(default=False)
    display_name = models.CharField(max_length=200, blank=True)
    photo_url = models.URLField(blank=True, max_length=500)
    #: Comma-free list of Firebase sign-in providers seen for this uid,
    #: e.g. ["password", "google.com", "apple.com"].
    providers = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    last_seen_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = "Firebase identities"

    def __str__(self) -> str:
        return f"{self.email or self.uid}"
