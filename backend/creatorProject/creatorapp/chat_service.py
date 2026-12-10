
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
