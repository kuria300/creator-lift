"""
Escrow rules: who may move money, when, and how much. Views stay thin and call EscrowService.

Ledger mode: all deal money sits in one platform IntaSend account; Escrow + Payment rows say which
shillings belong to which deal.

The safety pattern used for every money move:
  1. inside transaction.atomic() lock the escrow row (select_for_update) so two clicks queue up
  2. check the move is legal (e.g. only `funded` can be released)
  3. write the Payment row with a unique idempotency_key and the new status, then commit
  4. only after the commit call IntaSend. If the call fails the Payment is marked failed for an
     admin to look at, but we never end up having sent money we didn't record.
"""
import logging
import re
import uuid
from datetime import timedelta
from decimal import Decimal, ROUND_HALF_UP

from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import exceptions

from ..models import Deals, Dispute, Escrow, Payment
from ..notification_service import NotificationService
from .intasend_service import (IntaSendError, IntaSendService, parse_collection_amount, parse_collection_state,
                               parse_payout_response, parse_payout_state, parse_stk_response)

logger = logging.getLogger(__name__)

# a second STK prompt within this window is refused: the first one is probably still on the brand's phone
STK_RETRY_WAIT = timedelta(minutes=2)


def split_amount(agreed_price: Decimal) -> tuple[Decimal, Decimal]:
    """ (platform fee, creator payout). Fee is rounded to the cent and the payout is what's left, so they always add up """
    fee = (agreed_price * settings.PLATFORM_FEE_RATE).quantize(Decimal('0.01'), ROUND_HALF_UP)
    return fee, agreed_price - fee


def normalize_phone(raw: str) -> str:
    """ 0712345678 / 712345678 / +254712345678 / 254712345678 -> 254712345678 (Safaricom 07xx and 01xx) """
    digits = re.sub(r'[\s\-+]', '', raw or '')
    if re.fullmatch(r'0[17][0-9]{8}', digits):
        digits = '254' + digits[1:]
    elif re.fullmatch(r'[17][0-9]{8}', digits):  # typed after a "+254" hint, without the leading 0
        digits = '254' + digits
    if not re.fullmatch(r'254[17][0-9]{8}', digits):
        raise exceptions.ValidationError({'phone': 'Enter a valid Safaricom number, e.g. 0712345678'})
    return digits


def _without_secret(data: dict) -> dict:
    """ the webhook challenge is a shared secret, never store it """
    return {k: v for k, v in (data or {}).items() if k != 'challenge'}


class PaymentsNotConfigured(exceptions.APIException):
    status_code = 503
    default_detail = 'M-Pesa payments are not set up on this server yet. Please try again later.'
    default_code = 'payments_not_configured'


class EscrowService:

    def __init__(self, gateway: IntaSendService | None = None):
        # gateway is passed in by tests (a mock); real code builds it lazily so a missing key only
        # breaks the endpoints that actually need IntaSend
        self._gateway = gateway

    @property
    def gateway(self) -> IntaSendService:
        if self._gateway is None:
            self._gateway = IntaSendService()
        return self._gateway

    # ---------- who is allowed ----------

    @staticmethod
    def check_party(deal: Deals, user, *, brand_only=False):
        is_brand = deal.brand_id == user.id
        is_creator = deal.creator.usersdata_id == user.id
        if brand_only and not is_brand:
            raise exceptions.PermissionDenied('Only the brand on this deal can do this')
        if not (is_brand or is_creator):
            raise exceptions.PermissionDenied('You are not part of this deal')

    # ---------- 1. brand funds the deal ----------

    def start_funding(self, deal: Deals, user, phone: str) -> tuple[Escrow, Payment]:
        self.check_party(deal, user, brand_only=True)
        phone = normalize_phone(phone)
        # build the IntaSend client BEFORE writing rows: missing keys used to 500 after the Payment was saved,
        # and that orphaned 'processing' row then blocked every retry for STK_RETRY_WAIT
        try:
            gateway = self.gateway
        except ImproperlyConfigured as exc:
            logger.error('IntaSend is not configured: %s', exc)
            raise PaymentsNotConfigured() from exc

        with transaction.atomic():
            deal = Deals.objects.select_for_update().get(pk=deal.pk)
            if deal.status != 'active':
                raise exceptions.ValidationError(f'This deal is {deal.status}, it can no longer be funded')

            fee, creator_amount = split_amount(deal.agreed_price)
            Escrow.objects.get_or_create(deal=deal, defaults={
                'amount': deal.agreed_price, 'fee': fee, 'creator_amount': creator_amount,
            })
            escrow = Escrow.objects.select_for_update().get(deal=deal)
            if escrow.status != 'pending':
                raise exceptions.ValidationError('This deal is already funded')

            recent = escrow.payments.filter(kind='collection', status__in=['pending', 'processing'],
                                            created_at__gte=timezone.now() - STK_RETRY_WAIT).exists()
            if recent:
                raise exceptions.ValidationError('A payment prompt was just sent. Check your phone or try again in 2 minutes.')

            escrow.brand_phone = phone
            escrow.save(update_fields=['brand_phone', 'updated_at'])
            # each attempt gets its own key: a failed or ignored prompt can be retried
            payment = Payment.objects.create(
                escrow=escrow, kind='collection', amount=escrow.amount, phone=phone,
                status='processing', idempotency_key=f'collection:{escrow.id}:{uuid.uuid4().hex}',
            )

        try:
            response = gateway.stk_push(phone=phone, amount=escrow.amount, api_ref=str(payment.id),
                                             narrative=f'Creator Lift deal {str(deal.id)[:8]}', email=user.email)
            payment.intasend_invoice_id = parse_stk_response(response)
            payment.raw_response = {'stk_push': response}
        except IntaSendError as exc:
            payment.status = 'failed'
            payment.failed_reason = str(exc)
            payment.raw_response = {'stk_push_error': str(exc)}
        payment.save()
        return escrow, payment

    # ---------- 2. IntaSend tells us what happened ----------

    def apply_collection_update(self, data: dict) -> Payment | None:
        invoice_id, status, reason = parse_collection_state(data)
        api_ref = (data.get('invoice') or data).get('api_ref')
        lookup = Q(intasend_invoice_id=invoice_id) if invoice_id else Q(pk__in=[])
        if api_ref:
            try:
                lookup |= Q(pk=uuid.UUID(str(api_ref)))
            except ValueError:
                pass

        with transaction.atomic():
            payment = Payment.objects.select_for_update().filter(lookup, kind='collection').first()
            if payment is None:
                logger.warning('Collection update for unknown invoice %s', invoice_id)
                return None
            # idempotent: a final state never changes again, a repeated event is a no-op
            if payment.status in ('completed', 'failed') or status == 'processing':
                return payment

            events = payment.raw_response.get('events', [])
            payment.raw_response = {**payment.raw_response, 'events': [*events, _without_secret(data)]}
            payment.intasend_invoice_id = payment.intasend_invoice_id or invoice_id

            if status == 'failed':
                payment.status = 'failed'
                payment.failed_reason = reason or 'Payment was not completed'
                payment.save()
                return payment

            escrow = Escrow.objects.select_for_update().get(pk=payment.escrow_id)
            paid = parse_collection_amount(data)
            if paid is not None and paid < escrow.amount:
                payment.status = 'failed'
                payment.failed_reason = f'Paid {paid} but the deal needs {escrow.amount}'
            elif escrow.status != 'pending':
                # two prompts both got paid: keep the record, an admin must send the extra back
                payment.status = 'completed'
                payment.failed_reason = 'Duplicate payment: escrow was already funded, refund this manually'
                logger.error('Duplicate collection %s on escrow %s', payment.id, escrow.id)
            else:
                payment.status = 'completed'
                escrow.status = 'funded'
                escrow.funded_at = timezone.now()
                escrow.save(update_fields=['status', 'funded_at', 'updated_at'])
                EscrowNotifications.funded(escrow)
            payment.save()
            return payment

    def apply_payout_update(self, data: dict) -> Payment | None:
        tracking_id, status, reason = parse_payout_state(data)
        if not tracking_id:
            return None
        with transaction.atomic():
            payment = Payment.objects.select_for_update().filter(tracking_id=tracking_id, kind__in=['payout', 'refund']).first()
            if payment is None:
                logger.warning('Payout update for unknown tracking id %s', tracking_id)
                return None
            if payment.status in ('completed', 'failed') or status == 'processing':
                return payment
            events = payment.raw_response.get('events', [])
            payment.raw_response = {**payment.raw_response, 'events': [*events, _without_secret(data)]}
            payment.status = status
            payment.failed_reason = reason
            payment.save()
            if status == 'completed':
                EscrowNotifications.money_received(payment)
            return payment

    def refresh_pending(self, escrow: Escrow) -> None:
        """
        Ask IntaSend (server to server) about collections still waiting. Webhooks can't reach a
        laptop, and they can be late, so the status poll uses this as a backup. Still never trusts the browser.
        """
        pending = escrow.payments.filter(kind='collection', status='processing').exclude(intasend_invoice_id=None)
        for payment in pending:
            try:
                self.apply_collection_update(self.gateway.collection_status(payment.intasend_invoice_id))
            except IntaSendError as exc:
                logger.info('Status check failed for %s: %s', payment.id, exc)

    # ---------- 3. releasing or refunding ----------

    def approve(self, deal: Deals, user) -> Escrow:
        """ the brand is happy with the work: pay the creator """
        self.check_party(deal, user, brand_only=True)
        return self.release(deal, user)

    def release(self, deal: Deals, actor, *, admin_note: str | None = None) -> Escrow:
        is_admin = actor.role == 'admin'
        with transaction.atomic():
            escrow = self._locked_escrow(deal)
            if escrow.status != 'funded':
                raise exceptions.ValidationError(f'Only a funded escrow can be released (this one is {escrow.status})')
            self._close_disputes(deal, actor, is_admin, 'resolved_release', admin_note)

            phone = deal.creator.mpesa_phone
            if not phone:
                raise exceptions.ValidationError('The creator has not added an M-Pesa number to their profile yet')

            payout = self._create_payment(escrow, 'payout', escrow.creator_amount, phone, f'payout:{escrow.id}')
            # the 8% never leaves our account, this row is the ledger entry that says it is ours now
            self._create_payment(escrow, 'fee', escrow.fee, None, f'fee:{escrow.id}', status='completed')
            self._close(escrow, 'released', deal_status='completed')
            EscrowNotifications.released(deal, decided_by_admin=is_admin)

        self._send(payout, name=deal.creator.usersdata.username or 'Creator',
                   narrative=f'Creator Lift payout deal {str(deal.id)[:8]}')
        return escrow

    def refund(self, deal: Deals, actor, *, admin_note: str | None = None) -> Escrow:
        if actor.role != 'admin':
            raise exceptions.PermissionDenied('Only an admin can refund a deal')
        with transaction.atomic():
            escrow = self._locked_escrow(deal)
            if escrow.status != 'funded':
                raise exceptions.ValidationError(f'Only a funded escrow can be refunded (this one is {escrow.status})')
            if not escrow.brand_phone:
                raise exceptions.ValidationError('No brand phone recorded for this escrow')
            self._close_disputes(deal, actor, True, 'resolved_refund', admin_note)
            # the brand gets everything back; IntaSend's charges come out of the platform (owner's decision)
            refund = self._create_payment(escrow, 'refund', escrow.amount, escrow.brand_phone, f'refund:{escrow.id}')
            self._close(escrow, 'refunded', deal_status='cancelled')

        self._send(refund, name=deal.brand.username or 'Brand', narrative=f'Creator Lift refund deal {str(deal.id)[:8]}')
        return escrow

    # ---------- 4. disputes ----------

    def open_dispute(self, deal: Deals, user, reason: str) -> Dispute:
        self.check_party(deal, user)
        with transaction.atomic():
            escrow = self._locked_escrow(deal)
            if escrow.status != 'funded':
                raise exceptions.ValidationError('Only a funded deal can be disputed')
            try:
                with transaction.atomic():
                    dispute = Dispute.objects.create(deal=deal, opened_by=user, reason=reason)
            except IntegrityError:
                raise exceptions.ValidationError('This deal already has an open dispute')
            Deals.objects.filter(pk=deal.pk).update(status='disputed')
        return dispute

    def resolve_dispute(self, dispute: Dispute, admin, decision: str, note: str) -> Dispute:
        if dispute.status != 'open':
            raise exceptions.ValidationError('This dispute is already resolved')
        if decision == 'release':
            self.release(dispute.deal, admin, admin_note=note)
        elif decision == 'refund':
            self.refund(dispute.deal, admin, admin_note=note)
        else:
            raise exceptions.ValidationError({'decision': 'Must be release or refund'})
        dispute.refresh_from_db()
        return dispute

    # ---------- helpers ----------

    @staticmethod
    def _locked_escrow(deal: Deals) -> Escrow:
        try:
            return Escrow.objects.select_for_update().get(deal=deal)
        except Escrow.DoesNotExist:
            raise exceptions.ValidationError('This deal has not been funded yet')

    @staticmethod
    def _close_disputes(deal, actor, is_admin, resolution, note):
        open_disputes = Dispute.objects.select_for_update().filter(deal=deal, status='open')
        if not open_disputes.exists():
            return
        # while a dispute is open only an admin decides where the money goes
        if not is_admin:
            raise exceptions.ValidationError('This deal has an open dispute. An admin will decide.')
        open_disputes.update(status=resolution, resolved_by=actor, admin_note=note, resolved_at=timezone.now())

    @staticmethod
    def _create_payment(escrow, kind, amount, phone, key, status='processing') -> Payment:
        try:
            with transaction.atomic():
                return Payment.objects.create(escrow=escrow, kind=kind, amount=amount, phone=phone,
                                              idempotency_key=key, status=status)
        except IntegrityError:
            # the unique key is the last line of defence against paying twice
            raise exceptions.ValidationError(f'A {kind} for this deal already exists')

    @staticmethod
    def _close(escrow, status, *, deal_status):
        escrow.status = status
        escrow.closed_at = timezone.now()
        escrow.save(update_fields=['status', 'closed_at', 'updated_at'])
        Deals.objects.filter(pk=escrow.deal_id).update(status=deal_status)

    def _send(self, payment: Payment, *, name: str, narrative: str) -> None:
        try:
            response = self.gateway.send_mpesa(phone=payment.phone, amount=payment.amount, name=name, narrative=narrative)
            payment.tracking_id = parse_payout_response(response)
            payment.raw_response = {'send_money': response}
        except IntaSendError as exc:
            # money state is already committed; a failed send shows up in the admin payouts list
            payment.status = 'failed'
            payment.failed_reason = str(exc)
            payment.raw_response = {'send_money_error': str(exc)}
        payment.save()


class EscrowNotifications:
    """ the escrow events that land in someone's bell (each respects that user's Settings > Notifications toggles) """

    @staticmethod
    def _deal_with_parties(deal_id):
        return Deals.objects.select_related('creator', 'request', 'brand').get(pk=deal_id)

    @classmethod
    def funded(cls, escrow):
        deal = cls._deal_with_parties(escrow.deal_id)
        NotificationService.notify(
            deal.creator.usersdata_id, 'deal_started', 'Deal funded',
            f'{deal.brand.username} funded "{deal.request.title}". The money is locked in escrow, you can start the work.')

    @staticmethod
    def released(deal, *, decided_by_admin):
        title = deal.request.title
        NotificationService.notify(
            deal.creator.usersdata_id, 'deal_completed', 'Deal completed',
            f'"{title}" was approved. Your payout is on its way to M-Pesa.')
        if decided_by_admin:
            NotificationService.notify(
                deal.brand_id, 'deal_completed', 'Dispute resolved',
                f'An admin released the payment for "{title}" to the creator.')

    @classmethod
    def money_received(cls, payment):
        """ a payout reached the creator, or a refund reached the brand """
        deal = cls._deal_with_parties(Escrow.objects.values_list('deal_id', flat=True).get(pk=payment.escrow_id))
        receiver = deal.creator.usersdata_id if payment.kind == 'payout' else deal.brand_id
        what = 'payout' if payment.kind == 'payout' else 'refund'
        NotificationService.notify(
            receiver, 'payment_received', 'Payment received',
            f'Your {what} of KES {payment.amount:,.0f} for "{deal.request.title}" was sent to M-Pesa.')
