
from .models import Conversations
from rest_framework import exceptions

def start_conversation(brand, creator, deal=None, proposal=None):
    """
    this is the only door for creating a chat it first checks if creator and brand not brand or brand or vice versa
    every creation of a conversation or return passes here
    """
    if brand.role != "brand" or creator.usersdata.role != "creator":
        raise exceptions.ValidationError('Not acceptable participants')

    # one chat per brand+creator pair. A new deal/proposal re-points that same chat to it
    # (deal 1 -> deal 2 keeps the history). Proposal and deal move together so the chat never
    # shows deal 1 next to proposal 2. A plain "Message" click passes neither and changes nothing.
    defaults = {"proposal": proposal, "deal": deal} if (proposal or deal) else {}
    conv, created = Conversations.objects.update_or_create(
        brand=brand,
        creator=creator,
        defaults=defaults,
    )
    return conv, created


def save_chat_message(conv, sender, text, recipient_id):
    """
    save a plain text message from `sender` in `conv` + the recipient's unread notification.
    call inside transaction.atomic() and push with push_chat_message_live() after it commits.
    notification is None when the recipient muted message notifications.
    """
    # imported here: consumers import models/chat code, keep this module import-cycle free
    from .models import Messages
    from .consumers.NotificationConsumer import upsert_message_notification

    msg = Messages.objects.create(conversation=conv, sender=sender, message=text)
    notification = upsert_message_notification(conv.id, recipient_id)
    return msg, notification


def push_chat_message_live(conv, msg, notification, recipient_id):
    """best effort: the message is already saved, the recipient sees it on next load if Redis is down"""
    import logging
    from asgiref.sync import async_to_sync
    from channels.layers import get_channel_layer

    layer = get_channel_layer()
    if layer is None:
        return
    payload = {"id": str(msg.id), "sender": str(msg.sender_id), "message": msg.message, "attachment_url": None,
               "attachment_type": None, "attachment_size": None, "is_read": False, "created_at": msg.created_at.isoformat()}
    try:
        async_to_sync(layer.group_send)(f"user_{recipient_id}", {"type": "new_message", "conversation_id": str(conv.id), "message": payload})
        if notification and notification["created"]:
            async_to_sync(layer.group_send)(f"user_{recipient_id}_notifications", {"type": "new_notification", "notification": notification})
    except Exception:  # noqa: BLE001 - any channel-layer failure (Redis down) must not fail a saved message
        logging.getLogger(__name__).warning("message saved but live push failed for conversation %s", conv.id, exc_info=True)
