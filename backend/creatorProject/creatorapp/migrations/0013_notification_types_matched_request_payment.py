# Two new notification types for Settings > Notifications: new_matched_request and payment_received.
#
# The real database stores notifications.type as a hand-made Postgres enum (notification_type), so the
# values must be added there too. Guarded like 0011: databases built only from migrations (the test DB)
# have a plain varchar column and no such enum. Postgres can't drop an enum value, so going back only
# restores the model choices.

from django.db import migrations, models

FORWARD = """
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'notification_type') THEN
        ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'new_matched_request';
        ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'payment_received';
    END IF;
END $$;
"""


class Migration(migrations.Migration):

    dependencies = [
        ('creatorapp', '0012_notificationpreference'),
    ]

    operations = [
        migrations.RunSQL(FORWARD, reverse_sql=migrations.RunSQL.noop),
        migrations.AlterField(
            model_name='notifications',
            name='type',
            field=models.CharField(choices=[('new_proposal', 'New Proposal'), ('proposal_accepted', 'Proposal Accepted'), ('proposal_rejected', 'Proposal Rejected'), ('deal_started', 'Deal Started'), ('deal_completed', 'Deal Completed'), ('new_message', 'New Message'), ('new_offer', 'New Offer'), ('new_matched_request', 'New Matched Request'), ('payment_received', 'Payment Received')], max_length=30),
        ),
    ]
