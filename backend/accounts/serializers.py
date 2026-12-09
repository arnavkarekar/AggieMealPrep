"""Serialisers for the identity surface under ``/api/auth/``.

Identity only. The user's *profile* (name, units, goals) belongs to the tracker
app, so nothing here reaches into it -- a client that wants both makes two
calls and the two work-streams never have to agree on a combined shape.
"""

from rest_framework import serializers

from .models import FirebaseIdentity


class FirebaseIdentitySerializer(serializers.ModelSerializer):
    """What the server knows about the caller's Firebase account.

    Every field is read-only: Firebase owns all of it, and the only legitimate
    way to change any of it is to change it in Firebase and then re-read the
    user record (``POST /api/auth/providers/refresh``).
    """

    class Meta:
        model = FirebaseIdentity
        fields = [
            "uid",
            "email",
            "email_verified",
            "display_name",
            "photo_url",
            "providers",
            "created_at",
        ]
        read_only_fields = fields
