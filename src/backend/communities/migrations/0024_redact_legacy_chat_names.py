from django.db import migrations


def redact_legacy_chat_names(apps, schema_editor):
    db = schema_editor.connection.alias
    for model, columns in (
        ("Message", ("author_name",)),
        ("DirectMessage", ("author_name",)),
        ("DirectConversation", ("first_name", "second_name")),
        ("ConversationParticipant", ("name",)),
        ("RoomMemberState", ("name",)),
    ):
        rows = apps.get_model("communities", model).objects.using(db)
        for column in columns:
            # The same rule as public_account_name: no chosen or generated
            # name can contain "|", so any name that does is a provider subject.
            rows.filter(**{f"{column}__contains": "|"}).update(**{column: "Member"})


class Migration(migrations.Migration):
    dependencies = [("communities", "0023_community_guest_owner_id")]

    operations = [
        migrations.RunPython(redact_legacy_chat_names, migrations.RunPython.noop),
    ]
