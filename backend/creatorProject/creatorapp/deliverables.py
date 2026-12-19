"""
Deal deliverables + deal progress.

Progress is never typed in by anyone: it is worked out from things that really happened, so a brand can trust it.
  Agreed (proposal accepted) -> Funded (money locked in escrow) -> Delivered (first deliverable) -> Approved & paid
"""
import logging
import uuid

import boto3
from botocore.exceptions import ClientError
from django.conf import settings
from django.db import transaction
from rest_framework import exceptions

from .models import DealDeliverable, Deals
from .notification_service import NotificationService

logger = logging.getLogger(__name__)


class DealProgress:
    STEPS = (
        ('agreed', 'Agreed'),
        ('funded', 'Funded'),
        ('delivered', 'Work delivered'),
        ('completed', 'Approved & paid'),
    )

    @classmethod
    def for_deal(cls, deal, deliverables_count):
        escrow = getattr(deal, 'escrow', None)
        completed = deal.status == 'completed'
        done = {
            'agreed': True,  # a deal only exists once the brand accepted the proposal
            'funded': completed or (escrow is not None and escrow.status in ('funded', 'released')),
            'delivered': completed or deliverables_count > 0,
            'completed': completed,
        }
        steps = [{'key': key, 'label': label, 'done': done[key]} for key, label in cls.STEPS]
        return {
            'percent': round(100 * sum(s['done'] for s in steps) / len(steps)),
            'steps': steps,
            'cancelled': deal.status == 'cancelled',
        }


class DeliverableStorage:
    """ MinIO, same presign -> browser PUT -> server check flow as chat attachments """
    ALLOWED = {
        'mp4': 'video/mp4',
        'mov': 'video/quicktime',
        'webm': 'video/webm',
        'jpg': 'image/jpeg',
        'jpeg': 'image/jpeg',
        'png': 'image/png',
        'webp': 'image/webp',
        'pdf': 'application/pdf',
    }
    MAX_SIZE = 200 * 1024 * 1024  # reels are big; 200 MB

    @staticmethod
    def _client():
        return boto3.client('s3', endpoint_url=settings.MINIO_SIGN_URL, aws_access_key_id=settings.MINIO_ACCESS_KEY,
                            aws_secret_access_key=settings.MINIO_SECRET_ACCESS_KEY, region_name='us-east-1')

    @staticmethod
    def key_prefix(deal, user):
        return f'deliverables/{deal.id}/{user.id}/'

    @classmethod
    def presign(cls, deal, user, file_ext):
        ext = str(file_ext or '').lower().lstrip('.')
        content_type = cls.ALLOWED.get(ext)
        if not content_type:
            raise exceptions.ValidationError({'file_ext': 'Only mp4, mov, webm, jpg, png, webp and pdf files are allowed'})
        key = f'{cls.key_prefix(deal, user)}{uuid.uuid4().hex}.{ext}'
        url = cls._client().generate_presigned_url(
            'put_object', Params={'Bucket': settings.MINIO_BUCKET, 'Key': key, 'ContentType': content_type}, ExpiresIn=900)
        return {
            'presigned_url': url.replace(settings.MINIO_SIGN_URL, settings.MINIO_PUBLIC_URL, 1),
            'content_type': content_type,
            'key': key,
        }

    @staticmethod
    def key_from_url(url):
        prefix = f'{settings.MINIO_PUBLIC_URL}/{settings.MINIO_BUCKET}/'
        return url[len(prefix):] if url.startswith(prefix) else None

    @classmethod
    def remove(cls, key):
        try:
            cls._client().delete_object(Bucket=settings.MINIO_BUCKET, Key=key)
        except Exception:
            logger.warning('Could not delete deliverable file %s from storage', key, exc_info=True)

    @classmethod
    def verify(cls, deal, user, key):
        """ the file must be this creator's upload for this deal, really exist, and be an allowed type/size """
        if not key.startswith(cls.key_prefix(deal, user)):
            raise exceptions.PermissionDenied('That file was not uploaded for this deal')
        client = cls._client()
        try:
            head = client.head_object(Bucket=settings.MINIO_BUCKET, Key=key)
        except ClientError:
            raise exceptions.ValidationError({'key': 'File not found in storage. Upload it first.'})
        if head['ContentType'] not in cls.ALLOWED.values() or head['ContentLength'] > cls.MAX_SIZE:
            client.delete_object(Bucket=settings.MINIO_BUCKET, Key=key)
            raise exceptions.ValidationError({'key': 'File must be a video, image or pdf of at most 200 MB'})
        return {
            'url': f'{settings.MINIO_PUBLIC_URL}/{settings.MINIO_BUCKET}/{key}',
            'file_type': head['ContentType'],
            'file_size': head['ContentLength'],
        }


class DeliverableService:
    MAX_PER_DEAL = 20

    @staticmethod
    def deal_for(deal_id, user):
        """ the deal, if this user is its brand, its creator, or an admin """
        try:
            deal = Deals.objects.select_related('creator', 'request', 'brand', 'escrow').get(pk=deal_id)
        except Deals.DoesNotExist:
            raise exceptions.NotFound('deal not found')
        if user.role != 'admin' and user.id not in (deal.brand_id, deal.creator.usersdata_id):
            raise exceptions.PermissionDenied('You are not part of this deal')
        return deal

    @staticmethod
    def check_can_submit(deal, user):
        if user.id != deal.creator.usersdata_id:
            raise exceptions.PermissionDenied('Only the creator on this deal can add deliverables')
        if deal.status != 'active':
            raise exceptions.ValidationError(f'This deal is {deal.status}, deliverables can no longer be added')

    @classmethod
    def submit(cls, deal, user, *, kind, note=None, url=None, key=None):
        cls.check_can_submit(deal, user)
        if kind == 'file':
            stored = DeliverableStorage.verify(deal, user, key)
        else:
            stored = {'url': url, 'file_type': None, 'file_size': None}

        with transaction.atomic():
            # lock the deal row so two quick submits can't both pass the limit check
            Deals.objects.select_for_update().filter(pk=deal.pk).first()
            if DealDeliverable.objects.filter(deal=deal).count() >= cls.MAX_PER_DEAL:
                raise exceptions.ValidationError(f'A deal can have at most {cls.MAX_PER_DEAL} deliverables')
            deliverable = DealDeliverable.objects.create(deal=deal, kind=kind, note=note or None, **stored)
            NotificationService.notify(
                deal.brand_id, 'deliverable_submitted', 'New deliverable',
                f'{user.username} added work to "{deal.request.title}". Review it on your deals page.')
        return deliverable

    @classmethod
    def delete(cls, deal, user, deliverable_id):
        """ the creator removes a mistaken deliverable while the deal is still active (the stored file goes too) """
        cls.check_can_submit(deal, user)
        try:
            deliverable = DealDeliverable.objects.get(pk=deliverable_id, deal=deal)
        except DealDeliverable.DoesNotExist:
            raise exceptions.NotFound('deliverable not found')
        key = DeliverableStorage.key_from_url(deliverable.url) if deliverable.kind == 'file' else None
        deliverable.delete()
        if key:
            # after the commit, best effort: a leftover object costs storage but never shows up anywhere
            transaction.on_commit(lambda: DeliverableStorage.remove(key))
