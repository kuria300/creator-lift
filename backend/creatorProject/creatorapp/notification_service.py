"""
Event notifications (everything except chat messages, which chat_service/upsert_message_notification handle).

Each type belongs to one Settings > Notifications toggle. A user who switched that toggle off gets no row.
Rows are written in the caller's transaction; the live push to the bell waits for the commit,
so a rolled-back action never shows up in someone's bell.
"""
import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import transaction

from .models import NotificationPreference, Notifications

logger = logging.getLogger(__name__)


class NotificationService:
    # notification type -> the NotificationPreference toggle that controls it
    TOGGLE_FOR_TYPE = {
        'new_matched_request': 'new_matched_request',
        'new_proposal':        'deal_status_update',
        'proposal_accepted':   'deal_status_update',
        'proposal_rejected':   'deal_status_update',
        'deal_started':        'deal_status_update',
        'deal_completed':      'deal_status_update',
        'payment_received':    'payment_received',
        'deliverable_submitted': 'deal_status_update',
    }

    @classmethod
    def notify(cls, user_id, type_, title, message):
        """ one notification for one user; returns the row, or None when the user turned that toggle off """
        rows = cls.notify_many([user_id], type_, title, message)
        return rows[0] if rows else None

    @classmethod
    def notify_many(cls, user_ids, type_, title, message):
        """ the same notification for many users in one insert (e.g. every creator matching a new request) """
        toggle = cls.TOGGLE_FOR_TYPE[type_]
        wanted = cls._users_who_want(set(user_ids), toggle)
        if not wanted:
            return []
        rows = Notifications.objects.bulk_create([
            Notifications(user_id=uid, type=type_, title=title, message=message) for uid in wanted
        ])
        payloads = [cls._payload(row) for row in rows]
        transaction.on_commit(lambda: cls._push(payloads))
        return rows

    @staticmethod
    def _users_who_want(user_ids, toggle):
        """ users with a saved preference use it; users who never saved get the toggle's default """
        saved = dict(NotificationPreference.objects.filter(user_id__in=user_ids).values_list('user_id', toggle))
        default = NotificationPreference._meta.get_field(toggle).default
        return [uid for uid in user_ids if saved.get(uid, default)]

    @staticmethod
    def _payload(row):
        return {
            'id': str(row.id),
            'user_id': str(row.user_id),
            'type': row.type,
            'title': row.title,
            'message': row.message,
            'is_read': row.is_read,
            'conversation_id': str(row.conversation_id) if row.conversation_id else None,
            'created_at': row.created_at.isoformat() if row.created_at else None,
            'created': True,
        }

    @staticmethod
    def _push(payloads):
        # best effort: the row is saved either way and the bell refetches when it opens
        layer = get_channel_layer()
        if layer is None:
            return
        for payload in payloads:
            try:
                async_to_sync(layer.group_send)(f"user_{payload['user_id']}_notifications",
                                                {'type': 'new_notification', 'notification': payload})
            except Exception:
                logger.warning('Live notification push failed for %s', payload['id'], exc_info=True)
