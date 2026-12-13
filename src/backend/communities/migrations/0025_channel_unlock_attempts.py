from django.contrib.postgres.fields import ArrayField
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("communities", "0024_redact_legacy_chat_names")]

    operations = [
        migrations.AddField(
            model_name="channel",
            name="unlock_attempts",
            field=ArrayField(models.DateTimeField(), default=list, editable=False, size=10),
        ),
    ]
