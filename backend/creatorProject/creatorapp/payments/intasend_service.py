"""
The only file that talks to IntaSend. Views and escrow logic call IntaSendService, never the SDK.

Why a wrapper: one place to read keys, force sandbox, add timeouts, and turn SDK errors into one
exception type. Tests mock this class, so no test ever touches the network.

UNVERIFIED: the response/webhook field names parsed below (invoice.invoice_id, state, tracking_id,
status, status_code...) come from IntaSend's public API as we understand it; their docs pages could
not be fetched when this was written. Confirm them with one sandbox run and fix only parse_* below.
"""
import logging
from decimal import Decimal

import requests
from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from intasend import Collect, Transfer, Wallet
from intasend.client import get_service_url
from intasend.exceptions import IntaSendBadRequest, IntaSendNotAllowed, IntaSendServerError, IntaSendUnauthorized

logger = logging.getLogger(__name__)

SDK_ERRORS = (IntaSendBadRequest, IntaSendNotAllowed, IntaSendServerError, IntaSendUnauthorized, requests.RequestException)


class IntaSendError(Exception):
    """ any failure talking to IntaSend; the message is safe to log, not to show raw to users """


class _TimeoutMixin:
    """ the SDK calls requests without a timeout, so a slow IntaSend would hang our worker forever """

    def send_request(self, request_type, service_endpoint, payload, noauth=False):
        url = get_service_url(service_endpoint, self.test)
        resp = requests.request(request_type, url, json=payload, headers=self.get_headers(noauth),
                                timeout=settings.INTASEND_TIMEOUT_SECONDS)
        if resp.status_code == 400:
            raise IntaSendBadRequest(resp.text)
        if resp.status_code == 401:
            raise IntaSendUnauthorized(resp.text)
        if resp.status_code == 403:
            raise IntaSendNotAllowed(resp.text)
        if resp.status_code >= 500:
            raise IntaSendServerError(resp.text)
        return resp.json()


class _Collect(_TimeoutMixin, Collect):
    pass


class _Transfer(_TimeoutMixin, Transfer):
    pass


class _Wallet(_TimeoutMixin, Wallet):
    pass


# IntaSend wants plain numbers in JSON; Decimal is not JSON serialisable
def _to_number(amount: Decimal) -> float:
    return float(amount)


class IntaSendService:

    def __init__(self):
        if not settings.INTASEND_SECRET_KEY or not settings.INTASEND_PUBLISHABLE_KEY:
            raise ImproperlyConfigured('INTASEND_SECRET_KEY and INTASEND_PUBLISHABLE_KEY must be set in .env')
        # live money needs two separate switches, see settings.py
        if not settings.INTASEND_TEST and not settings.INTASEND_ALLOW_LIVE:
            raise ImproperlyConfigured('INTASEND_TEST=False needs INTASEND_ALLOW_LIVE=True as well (real money)')

        kwargs = {
            'token': settings.INTASEND_SECRET_KEY,
            'publishable_key': settings.INTASEND_PUBLISHABLE_KEY,
            'test': settings.INTASEND_TEST,
        }
        self.collect = _Collect(**kwargs)
        self.transfer = _Transfer(**kwargs)
        self.wallets = _Wallet(**kwargs)
        self.wallet_id = settings.INTASEND_ESCROW_WALLET_ID

    def _call(self, action, fn, *args, **kwargs):
        try:
            return fn(*args, **kwargs)
        except SDK_ERRORS as exc:
            logger.warning('IntaSend %s failed: %s', action, exc)
            raise IntaSendError(f'IntaSend {action} failed: {exc}') from exc

    # brand -> platform: M-Pesa prompt on the brand's phone
    def stk_push(self, *, phone: str, amount: Decimal, api_ref: str, narrative: str, email: str | None = None) -> dict:
        return self._call('stk_push', self.collect.mpesa_stk_push, phone_number=phone, amount=_to_number(amount),
                          narrative=narrative, currency='KES', api_ref=api_ref, email=email, wallet_id=self.wallet_id)

    def collection_status(self, invoice_id: str) -> dict:
        return self._call('collection_status', self.collect.status, invoice_id=invoice_id)

    # platform -> one phone (creator payout or brand refund). requires_approval="NO": our own approve/
    # admin step already happened, a second manual approval in the IntaSend dashboard would stall payouts
    def send_mpesa(self, *, phone: str, amount: Decimal, name: str, narrative: str) -> dict:
        transactions = [{'name': name, 'account': phone, 'amount': _to_number(amount), 'narrative': narrative}]
        return self._call('send_mpesa', self.transfer.mpesa, currency='KES', transactions=transactions,
                          requires_approval='NO', callback_url=settings.INTASEND_CALLBACK_URL, wallet_id=self.wallet_id)

    def payout_status(self, tracking_id: str) -> dict:
        return self._call('payout_status', self.transfer.status, tracking_id=tracking_id)

    def wallet_balances(self) -> dict:
        return self._call('wallet_balances', self.wallets.retrieve)


# ---- parsing IntaSend's JSON (UNVERIFIED field names, see module docstring) ----

COLLECTION_DONE = {'COMPLETE', 'COMPLETED'}
COLLECTION_FAILED = {'FAILED', 'CANCELLED', 'CANCELED'}


def parse_stk_response(data: dict) -> str | None:
    """ invoice id from an STK push response """
    invoice = data.get('invoice') or {}
    return invoice.get('invoice_id') or data.get('invoice_id')


def parse_collection_state(data: dict) -> tuple[str | None, str, str | None]:
    """ (invoice_id, our status, failed_reason) from a collection webhook or status response """
    invoice = data.get('invoice') or data
    state = str(invoice.get('state') or '').upper()
    if state in COLLECTION_DONE:
        status = 'completed'
    elif state in COLLECTION_FAILED:
        status = 'failed'
    else:
        status = 'processing'
    return invoice.get('invoice_id'), status, invoice.get('failed_reason')


def parse_collection_amount(data: dict) -> Decimal | None:
    invoice = data.get('invoice') or data
    value = invoice.get('value')
    return Decimal(str(value)) if value not in (None, '') else None


def parse_payout_response(data: dict) -> str | None:
    """ tracking id from a send-money response """
    return data.get('tracking_id')


def parse_payout_state(data: dict) -> tuple[str | None, str, str | None]:
    """ (tracking_id, our status, failed_reason) from a payout webhook or status response """
    overall = str(data.get('status') or '').lower()
    code = str(data.get('status_code') or '').upper()
    tx_statuses = {str(t.get('status') or '').lower() for t in data.get('transactions') or []}

    if 'failed' in overall or 'failed' in tx_statuses or code.startswith('BF'):
        return data.get('tracking_id'), 'failed', data.get('status') or 'Payout failed'
    if overall in {'completed', 'successful'} or code == 'BC100' or tx_statuses == {'successful'}:
        return data.get('tracking_id'), 'completed', None
    return data.get('tracking_id'), 'processing', None
