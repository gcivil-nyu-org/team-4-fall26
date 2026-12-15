from django.contrib.sessions.backends.db import SessionStore
from django.db import migrations, models
from django.utils import timezone


def record_active_guest_owners(apps, schema_editor):
    Community = apps.get_model("communities", "Community")
    Session = apps.get_model("sessions", "Session")
    db = schema_editor.connection.alias
    store = SessionStore()
    communities = Community.objects.using(db).filter(owner__isnull=True)
    if not communities.exists():
        return

    # Historical ownership was granted by the server-side session. Recover only
    # owners we can verify from those sessions.
    owners = {}
    sessions = 0
    for data in (
        Session.objects.using(db)
        .filter(expire_date__gt=timezone.now())
        .values_list("session_data", flat=True)
        .iterator()
    ):
        sessions += 1
        session = store.decode(data)
        guest_id = session.get("community_guest_id")
        if isinstance(guest_id, str) and 0 < len(guest_id) <= 32:
            for community_id in session.get("guest_communities", []):
                owners[community_id] = guest_id

    records = list(communities.filter(pk__in=owners))
    for community in records:
        community.guest_owner_id = owners[community.pk]
    Community.objects.using(db).bulk_update(records, ["guest_owner_id"], batch_size=500)
    # SessionBase.decode returns {} for a session signed with an earlier
    # SECRET_KEY, so a rotated key recovers nothing without failing. Report the
    # counts so a migrate run shows how much of the backfill actually landed.
    print(
        f"\n  Recovered {len(records)} of {communities.count()} guest community owners "
        f"from {sessions} active sessions."
    )


class Migration(migrations.Migration):
    dependencies = [
        ("communities", "0022_presence"),
        ("sessions", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="community",
            name="guest_owner_id",
            field=models.CharField(blank=True, editable=False, max_length=32),
        ),
        migrations.RunPython(record_active_guest_owners, migrations.RunPython.noop),
    ]
