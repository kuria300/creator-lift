from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from ..deliverables import DealProgress, DeliverableService, DeliverableStorage
from ..models import DealDeliverable
from ..serializer import CreateDeliverableSerializer, DeliverableSerializer


class DealDeliverablesView(APIView):
    """
    GET  api/deals/<id>/deliverables/  the deal's deliverables + progress (brand, creator or admin)
    POST api/deals/<id>/deliverables/  the creator adds a link or an uploaded file (deal must be active)
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, deal_id):
        deal = DeliverableService.deal_for(deal_id, request.user)
        items = DealDeliverable.objects.filter(deal=deal)
        return Response({
            'data': DeliverableSerializer(items, many=True).data,
            'progress': DealProgress.for_deal(deal, items.count()),
            'can_submit': deal.status == 'active' and request.user.id == deal.creator.usersdata_id,
        })

    def post(self, request, deal_id):
        deal = DeliverableService.deal_for(deal_id, request.user)
        s = CreateDeliverableSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        deliverable = DeliverableService.submit(deal, request.user, **s.validated_data)
        return Response({
            'data': DeliverableSerializer(deliverable).data,
            'progress': DealProgress.for_deal(deal, DealDeliverable.objects.filter(deal=deal).count()),
        }, status=status.HTTP_201_CREATED)


class DeliverablePresignView(APIView):
    """ POST api/deals/<id>/deliverables/presign/ {file_ext} -> a 15-minute upload URL for the deal's creator """
    permission_classes = [IsAuthenticated]

    def post(self, request, deal_id):
        deal = DeliverableService.deal_for(deal_id, request.user)
        DeliverableService.check_can_submit(deal, request.user)
        return Response(DeliverableStorage.presign(deal, request.user, request.data.get('file_ext')))


class DealDeliverableDetailView(APIView):
    """ DELETE api/deals/<deal_id>/deliverables/<id>/  the deal's creator removes one (active deals only) """
    permission_classes = [IsAuthenticated]

    def delete(self, request, deal_id, deliverable_id):
        deal = DeliverableService.deal_for(deal_id, request.user)
        DeliverableService.delete(deal, request.user, deliverable_id)
        remaining = DealDeliverable.objects.filter(deal=deal).count()
        return Response({'progress': DealProgress.for_deal(deal, remaining), 'deliverables_count': remaining})

