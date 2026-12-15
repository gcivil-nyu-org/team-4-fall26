import django.core.validators
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("spots", "0015_reviewreply")]

    operations = [
        migrations.AddField(
            model_name="studyspot",
            name="availability",
            field=models.CharField(
                blank=True,
                choices=[
                    ("plenty", "Plenty of seats"),
                    ("limited", "Limited seats"),
                    ("full", "Usually full"),
                ],
                help_text="How much seating is usually free, as the owner describes it. A standing description rather than a live count. Null when the owner has not said.",
                max_length=7,
                null=True,
            ),
        ),
        migrations.AddField(
            model_name="studyspot",
            name="description",
            field=models.TextField(
                blank=True,
                help_text="The owner's own description of the listing. Null when none is given.",
                max_length=2000,
                null=True,
            ),
        ),
        migrations.AddField(
            model_name="studyspot",
            name="time_limit_minutes",
            field=models.SmallIntegerField(
                blank=True,
                help_text="How long a visitor may stay, in minutes. Null when the owner sets no limit or has not said; the two are deliberately not told apart.",
                null=True,
                validators=[
                    django.core.validators.MinValueValidator(1),
                    django.core.validators.MaxValueValidator(1440),
                ],
            ),
        ),
        migrations.AddConstraint(
            model_name="studyspot",
            constraint=models.CheckConstraint(
                condition=models.Q(
                    ("time_limit_minutes__gte", 1), ("time_limit_minutes__lte", 1440)
                ),
                name="spots_time_limit_range",
            ),
        ),
        migrations.AddConstraint(
            model_name="studyspot",
            constraint=models.CheckConstraint(
                condition=models.Q(("availability__in", ["plenty", "limited", "full"])),
                name="spots_availability_known",
            ),
        ),
    ]
