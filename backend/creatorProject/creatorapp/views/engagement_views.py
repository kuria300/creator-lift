from django.db import transaction
from rest_framework import exceptions, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from ..chat_service import start_conversation, save_chat_message, push_chat_message_live
from ..models import Offers, CreatorsWorks, NotificationPreference
from ..permissions import IsBrand, IsCreator
from ..serializer import OfferEnquirySerializer, CreatorWorkSerializer, NotificationPreferenceSerializer


class OfferEnquireView(APIView):
    """
    brand clicks "Apply Today" on a creator's offer.
    An offer is not a request+proposal, so no deal is created: the brand gets the brand<->creator chat
    (opened or reused) with a message naming the offer, and the creator gets the usual message notification.
    """
    permission_classes = [IsBrand]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "start_chat"

    def post(self, request, id):
        s = OfferEnquirySerializer(data=request.data)
        s.is_valid(raise_exception=True)

        try:
            offer = Offers.objects.select_related('creator__usersdata').get(pk=id)
        except Offers.DoesNotExist:
            raise exceptions.NotFound('offer not found')
        if offer.status != 'active':
            raise exceptions.ValidationError({'detail': 'This offer is no longer available'})

        creator = offer.creator
        text = self.build_message(creator.usersdata.username, offer, s.validated_data.get('note', ''))
        with transaction.atomic():
            conv, _ = start_conversation(request.user, creator)
            msg, notification = save_chat_message(conv, request.user, text, creator.usersdata_id)

        push_chat_message_live(conv, msg, notification, creator.usersdata_id)
        return Response({"data": {"conversation_id": str(conv.id)}}, status=status.HTTP_201_CREATED)

    @staticmethod
    def build_message(username, offer, note):
        days = f"{offer.delivery_days} day{'s' if offer.delivery_days != 1 else ''}"
        text = f'Hi {username or "there"}, we\'re interested in your offer "{offer.title}" (KES {offer.amount:,.0f}, {days}).'
        return f"{text} {note}" if note else text


class MyWorksView(APIView):
    """the logged-in creator's full portfolio (the creator dashboard only returns the latest 5)"""
    permission_classes = [IsCreator]

    def get(self, request):
        works = (CreatorsWorks.objects.filter(creator__usersdata=request.user)
                 .prefetch_related('tags__tag').order_by('-created_at'))
        return Response({'works': CreatorWorkSerializer(works, many=True).data}, status=status.HTTP_200_OK)


class NotificationPreferenceView(APIView):
    """GET/PATCH the user's notification toggles. No row yet = defaults; the first PATCH creates it."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        pref = NotificationPreference.objects.filter(user=request.user).first() or NotificationPreference(user=request.user)
        return Response({'preferences': NotificationPreferenceSerializer(pref).data}, status=status.HTTP_200_OK)

    def patch(self, request):
        if not hasattr(request.data, 'keys'):
            raise exceptions.ValidationError({'detail': 'Send a JSON object of toggles'})
        # reject typos instead of silently ignoring them (the serializer would drop unknown keys)
        unknown = set(request.data.keys()) - set(NotificationPreference.TOGGLE_FIELDS)
        if unknown:
            raise exceptions.ValidationError({'detail': f'Unknown preference(s): {", ".join(sorted(unknown))}'})

        with transaction.atomic():
            pref, _ = NotificationPreference.objects.select_for_update().get_or_create(user=request.user)
            s = NotificationPreferenceSerializer(pref, data=request.data, partial=True)
            s.is_valid(raise_exception=True)
            s.save()
        return Response({'preferences': s.data}, status=status.HTTP_200_OK)
