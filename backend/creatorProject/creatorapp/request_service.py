""" what happens to a brand's request after it is posted (today: cancelling it) """
from django.db import transaction
from rest_framework import exceptions

from .models import Deals, Proposals, Requests
from .notification_service import NotificationService


class RequestCancellation:
    CANCELLABLE = ('open', 'in_progress')

    @classmethod
    def cancel(cls, request_id, brand):
        with transaction.atomic():
            try:
                brand_request = Requests.objects.select_for_update().get(pk=request_id)
            except Requests.DoesNotExist:
                raise exceptions.NotFound('request not found')
            if brand_request.brand_id != brand.id:
                raise exceptions.PermissionDenied('You can only cancel your own requests')
            if brand_request.status not in cls.CANCELLABLE:
                raise exceptions.ValidationError(f'This request is already {brand_request.status.replace("_", " ")}')
            # money or work may be in flight on a live deal: that deal has to finish (or be refunded) first
            if Deals.objects.filter(request=brand_request, status__in=('active', 'disputed')).exists():
                raise exceptions.ValidationError('This request has an active deal. Finish or cancel the deal first.')

            brand_request.status = 'cancelled'
            brand_request.save(update_fields=['status'])

            # creators still waiting on an answer get a clear "no" instead of a proposal that hangs forever
            pending = Proposals.objects.filter(request=brand_request, status='pending')
            creator_user_ids = list(pending.values_list('creator__usersdata_id', flat=True))
            declined = pending.update(status='rejected')
            NotificationService.notify_many(
                creator_user_ids, 'proposal_rejected', 'Request cancelled',
                f'{brand.username} cancelled "{brand_request.title}", so your proposal was closed.')
        return brand_request, declined
