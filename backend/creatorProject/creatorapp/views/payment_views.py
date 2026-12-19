import hmac
import logging

from django.conf import settings
from rest_framework import exceptions, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from django.db.models import Exists, OuterRef, Sum

from ..models import Deals, Dispute, Escrow, Payment
from ..payments.escrow_service import EscrowService, split_amount
from ..permissions import IsBrand
from ..serializer import DisputeSerializer, EscrowSerializer, FundDealSerializer, OpenDisputeSerializer

logger = logging.getLogger(__name__)


def get_deal(deal_id) -> Deals:
    try:
        return Deals.objects.select_related('creator__usersdata', 'brand', 'request').get(pk=deal_id)
    except Deals.DoesNotExist:
        raise exceptions.NotFound('deal not found')


class FundDealView(APIView):
    """
    brand pays for the deal: we record a pending escrow and send an M-Pesa prompt to the brand's phone.
    The escrow only becomes `funded` when IntaSend confirms (webhook or server-side status check), never
    because the browser says so.
    """
    permission_classes = [IsBrand]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'payment_fund'

    def post(self, request, id):
        s = FundDealSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        escrow, payment = EscrowService().start_funding(get_deal(id), request.user, s.validated_data['phone'])
        if payment.status == 'failed':
            raise exceptions.APIException('Could not send the M-Pesa prompt. Please try again.')
        return Response({'escrow': EscrowSerializer(escrow).data,
                         'message': 'Check your phone and enter your M-Pesa PIN'}, status=status.HTTP_202_ACCEPTED)


class PaymentStatusView(APIView):
    """ brand or creator of the deal: current escrow state, polled by the brand's waiting screen """
    permission_classes = [IsAuthenticated]

    def get(self, request, id):
        deal = get_deal(id)
        service = EscrowService()
        service.check_party(deal, request.user)

        escrow = Escrow.objects.filter(deal=deal).first()
        if escrow is None:
            fee, creator_amount = split_amount(deal.agreed_price)
            return Response({'escrow': None, 'deal_status': deal.status,
                             'preview': {'amount': deal.agreed_price, 'fee': fee, 'creator_amount': creator_amount}})

        if escrow.status == 'pending':
            service.refresh_pending(escrow)
            escrow.refresh_from_db()

        dispute = deal.disputes.filter(status='open').first()
        return Response({'escrow': EscrowSerializer(escrow).data, 'deal_status': Deals.objects.get(pk=deal.pk).status,
                         'open_dispute': DisputeSerializer(dispute).data if dispute else None})


class ApproveDealView(APIView):
    """ brand approves the delivered work: 92% goes to the creator, 8% stays with the platform """
    permission_classes = [IsBrand]

    def post(self, request, id):
        escrow = EscrowService().approve(get_deal(id), request.user)
        escrow.refresh_from_db()
        return Response({'escrow': EscrowSerializer(escrow).data, 'message': 'Payment released to the creator'})


class OpenDisputeView(APIView):
    """ brand or creator flags a problem; the money stays locked until an admin decides """
    permission_classes = [IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'dispute_open'

    def post(self, request, id):
        s = OpenDisputeSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        dispute = EscrowService().open_dispute(get_deal(id), request.user, s.validated_data['reason'])
        return Response({'dispute': DisputeSerializer(dispute).data}, status=status.HTTP_201_CREATED)


class IntaSendWebhookView(APIView):
    """
    IntaSend calls this when a payment or payout changes. No login (IntaSend has no account here),
    so the shared `challenge` secret set in the IntaSend dashboard is what proves the call is real.
    APIView.as_view() is already csrf_exempt, and with no authentication classes CSRF is never checked.
    Safe to receive twice: the service ignores events for payments already in a final state.
    """
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        expected = settings.INTASEND_WEBHOOK_CHALLENGE
        if not expected:
            logger.error('INTASEND_WEBHOOK_CHALLENGE is not set, refusing webhook')
            return Response({'error': 'webhook not configured'}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        data = request.data if isinstance(request.data, dict) else {}
        # constant-time compare so the secret can't be guessed from response timing
        if not hmac.compare_digest(str(data.get('challenge') or ''), expected):
            return Response({'error': 'invalid challenge'}, status=status.HTTP_403_FORBIDDEN)

        service = EscrowService()
        if data.get('tracking_id'):
            service.apply_payout_update(data)
        elif data.get('invoice_id') or data.get('invoice'):
            service.apply_collection_update(data)
        else:
            logger.warning('Unrecognised IntaSend webhook keys: %s', sorted(data.keys()))

        # always 200 for a valid call, otherwise IntaSend keeps retrying events we chose to ignore
        return Response({'received': True})


class MyPaymentsView(APIView):
    """
    data for the Payments page of the logged-in brand or creator:
    stats cards, every deal with its escrow state, and their money movements
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        if user.role == 'brand':
            deals = Deals.objects.filter(brand=user)
            payment_kinds = ['collection', 'refund']
        elif user.role == 'creator':
            deals = Deals.objects.filter(creator__usersdata=user)
            payment_kinds = ['payout']
        else:
            raise exceptions.PermissionDenied('Only brands and creators have payments')

        deals = (deals.select_related('request', 'brand', 'creator__usersdata', 'escrow')
                 .annotate(has_open_dispute=Exists(Dispute.objects.filter(deal_id=OuterRef('pk'), status='open')))
                 .order_by('-created_at'))
        payments = (Payment.objects.filter(escrow__deal__in=deals, kind__in=payment_kinds)
                    .select_related('escrow__deal__request').order_by('-created_at'))

        escrows = Escrow.objects.filter(deal__in=deals)
        if user.role == 'brand':
            stats = {
                'total_funded': escrows.exclude(status='pending').aggregate(s=Sum('amount'))['s'],
                'held': escrows.filter(status='funded').aggregate(s=Sum('amount'))['s'],
                'released': escrows.filter(status='released').aggregate(s=Sum('amount'))['s'],
            }
        else:
            stats = {
                'in_escrow': escrows.filter(status='funded').aggregate(s=Sum('creator_amount'))['s'],
                'paid_out': payments.filter(status='completed').aggregate(s=Sum('amount'))['s'],
                'pending_payout': payments.filter(status='processing').aggregate(s=Sum('amount'))['s'],
            }
        stats = {k: v or 0 for k, v in stats.items()}

        profile = getattr(user, 'profile', None)
        return Response({
            'role': user.role,
            'fee_rate': settings.PLATFORM_FEE_RATE,
            'mpesa_phone': profile.mpesa_phone if profile else None,
            'stats': stats,
            'deals': [self.deal_row(d) for d in deals],
            'transactions': [self.payment_row(p) for p in payments],
        })

    @staticmethod
    def deal_row(deal):
        escrow = getattr(deal, 'escrow', None)
        fee, creator_amount = split_amount(deal.agreed_price)
        return {
            'deal_id': deal.id,
            'title': deal.request.title,
            'brand_username': deal.brand.username,
            'creator_username': deal.creator.usersdata.username,
            'amount': deal.agreed_price,
            'fee': escrow.fee if escrow else fee,
            'creator_amount': escrow.creator_amount if escrow else creator_amount,
            'deadline': deal.deadline,
            'deal_status': deal.status,
            'escrow_status': escrow.status if escrow else None,
            'funded_at': escrow.funded_at if escrow else None,
            'closed_at': escrow.closed_at if escrow else None,
            'has_open_dispute': deal.has_open_dispute,
        }

    @staticmethod
    def payment_row(payment):
        return {
            'id': payment.id,
            'kind': payment.kind,
            'deal_id': payment.escrow.deal_id,
            'deal_title': payment.escrow.deal.request.title,
            'amount': payment.amount,
            'status': payment.status,
            'failed_reason': payment.failed_reason,
            'created_at': payment.created_at,
        }
