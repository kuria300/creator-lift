import logging

from django.core.exceptions import ImproperlyConfigured

from django.db.models import Count, Exists, OuterRef, Q, Sum
from rest_framework import exceptions
from rest_framework.response import Response
from rest_framework.views import APIView

from ..models import Conversations, Dispute, Escrow, Messages, Payment
from ..payments.escrow_service import EscrowService
from ..payments.intasend_service import IntaSendError
from ..permissions import IsAdmin
from ..serializer import (MessageSerializer, AdminDecisionSerializer, AdminEscrowSerializer, AdminPaymentSerializer, DisputeSerializer,
                          EscrowSerializer, ResolveDisputeSerializer)
from .payment_views import get_deal

logger = logging.getLogger(__name__)

ESCROW_STATUSES = {choice for choice, _ in Escrow.STATUS_CHOICES}
DISPUTE_STATUSES = {choice for choice, _ in Dispute.STATUS_CHOICES}


class AdminEscrowListView(APIView):
    """ every escrow plus the money totals for the admin dashboard. ?status=funded filters the list """
    permission_classes = [IsAdmin]

    def get(self, request):
        escrows = (Escrow.objects.select_related('deal__request', 'deal__brand', 'deal__creator__usersdata')
                   .annotate(has_open_dispute=Exists(Dispute.objects.filter(deal_id=OuterRef('deal_id'), status='open')))
                   .order_by('-created_at'))
        status_filter = request.query_params.get('status')
        if status_filter:
            if status_filter not in ESCROW_STATUSES:
                raise exceptions.ValidationError({'status': f'Must be one of {sorted(ESCROW_STATUSES)}'})
            escrows = escrows.filter(status=status_filter)

        totals = Escrow.objects.aggregate(
            locked=Sum('amount', filter=Q(status='funded')),
            released=Sum('creator_amount', filter=Q(status='released')),
            refunded=Sum('amount', filter=Q(status='refunded')),
            count=Count('id'),
            funded_count=Count('id', filter=Q(status='funded')),
        )
        totals['fees_earned'] = Payment.objects.filter(kind='fee', status='completed').aggregate(s=Sum('amount'))['s']
        totals['open_disputes'] = Dispute.objects.filter(status='open').count()
        totals['failed_payouts'] = Payment.objects.filter(kind__in=['payout', 'refund'], status='failed').count()
        totals = {k: (v if v is not None else 0) for k, v in totals.items()}

        return Response({'totals': totals, 'escrows': AdminEscrowSerializer(escrows, many=True).data})


class AdminReleaseView(APIView):
    """ force-pay the creator (also closes any open dispute as 'paid creator') """
    permission_classes = [IsAdmin]

    def post(self, request, id):
        s = AdminDecisionSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        escrow = EscrowService().release(get_deal(id), request.user, admin_note=s.validated_data.get('note'))
        escrow.refresh_from_db()
        return Response({'escrow': EscrowSerializer(escrow).data})


class AdminRefundView(APIView):
    """ send the brand's money back (B2C to the phone that paid) """
    permission_classes = [IsAdmin]

    def post(self, request, id):
        s = AdminDecisionSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        escrow = EscrowService().refund(get_deal(id), request.user, admin_note=s.validated_data.get('note'))
        escrow.refresh_from_db()
        return Response({'escrow': EscrowSerializer(escrow).data})


class AdminDisputeListView(APIView):
    """ ?status=open (default: all) """
    permission_classes = [IsAdmin]

    def get(self, request):
        disputes = Dispute.objects.select_related('deal__request', 'deal__brand', 'deal__creator__usersdata', 'opened_by', 'resolved_by')
        status_filter = request.query_params.get('status')
        if status_filter:
            if status_filter not in DISPUTE_STATUSES:
                raise exceptions.ValidationError({'status': f'Must be one of {sorted(DISPUTE_STATUSES)}'})
            disputes = disputes.filter(status=status_filter)
        return Response({'disputes': DisputeSerializer(disputes, many=True).data})


class AdminResolveDisputeView(APIView):
    permission_classes = [IsAdmin]

    def post(self, request, id):
        s = ResolveDisputeSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        try:
            dispute = Dispute.objects.select_related('deal__creator__usersdata', 'deal__brand').get(pk=id)
        except Dispute.DoesNotExist:
            raise exceptions.NotFound('dispute not found')
        dispute = EscrowService().resolve_dispute(dispute, request.user, s.validated_data['decision'], s.validated_data['note'])
        return Response({'dispute': DisputeSerializer(dispute).data})


class AdminPayoutListView(APIView):
    """ every payout/refund/fee row, fees earned, and the live IntaSend wallet balances """
    permission_classes = [IsAdmin]

    def get(self, request):
        payments = (Payment.objects.filter(kind__in=['payout', 'refund', 'fee'])
                    .select_related('escrow__deal__request').order_by('-created_at'))
        summary = {
            'fees_earned': Payment.objects.filter(kind='fee', status='completed').aggregate(s=Sum('amount'))['s'] or 0,
            'paid_out': Payment.objects.filter(kind='payout', status='completed').aggregate(s=Sum('amount'))['s'] or 0,
            'refunded': Payment.objects.filter(kind='refund', status='completed').aggregate(s=Sum('amount'))['s'] or 0,
        }

        # balances are a nice-to-have: if IntaSend is down or keys are missing the page still loads
        wallets, wallet_error = None, None
        try:
            wallets = EscrowService().gateway.wallet_balances()
        except (IntaSendError, ImproperlyConfigured) as exc:  # IntaSend down, or keys missing in .env
            logger.info('Wallet balances unavailable: %s', exc)
            wallet_error = 'IntaSend wallet balances are unavailable right now'

        return Response({'summary': summary, 'wallets': wallets, 'wallet_error': wallet_error,
                         'payments': AdminPaymentSerializer(payments, many=True).data})


class AdminConversationMessagesView(APIView):
    """ read-only view of a chat for an admin settling a dispute; admins can't post into it """
    permission_classes = [IsAdmin]

    def get(self, request, conversation_id):
        try:
            conversation = Conversations.objects.select_related('brand', 'creator__usersdata').get(pk=conversation_id)
        except Conversations.DoesNotExist:
            raise exceptions.NotFound('Conversation not found')

        messages = Messages.objects.filter(conversation=conversation).select_related('sender').order_by('created_at')
        return Response({'data': {
            'brand': conversation.brand.username,
            'creator': conversation.creator.usersdata.username,
            'messages': MessageSerializer(messages, many=True).data,
        }})
