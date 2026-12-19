
import uuid
from django.core.paginator import Paginator
from django.db.models import Q
from rest_framework.views import APIView
from ..utils import ProposalOrdering
from rest_framework.throttling import ScopedRateThrottle
from ..permissions import IsBrand, IsCreator
from rest_framework.throttling import ScopedRateThrottle
from ..serializer import StartConversationSerializer, StartConvoFromProposalSerializer, StartConvoFromDealSerializer, CreateProposalSerializer, ProposalsBrandSerializer
from ..models import Profiles, Proposals, Deals, Conversations, Requests
from django.db import IntegrityError, transaction
from rest_framework.response import Response
from rest_framework import exceptions
from ..chat_service import start_conversation, save_chat_message, push_chat_message_live
from ..notification_service import NotificationService
from rest_framework import status

class StartConversationView(APIView):
    """
    the view for creating the chat or returning as it add orm to talk to db and make chnages

    also added rate limit to this api here we scope it to my view and apply throttle called chat begin
    """
    permission_classes=[IsBrand]
    throttle_classes=[ScopedRateThrottle]
    throttle_scope= "start_chat"

    def post(self, request):
        s = StartConversationSerializer(data=request.data)
        s.is_valid(raise_exception=True)

        try:
            creator = Profiles.objects.select_related("usersdata").get(usersdata_id=s.validated_data["creator_id"])
        except Profiles.DoesNotExist:
            raise exceptions.NotFound('creator not found')

        conv, _ = start_conversation(request.user, creator)
        return Response({"data": {"id": str(conv.id)}}, status=status.HTTP_200_OK)



class StartConvoFromProposalView(APIView):
    """
    check proposal_id against database to make sure the conversation started is valid and the proposal is valid and the brand is the owner of the proposal

    a brand can start a conversation with a creator only if the proposal is valid and the brand is the owner of the proposal

    a brand can fake a conversation with a creator if the proposal is not valid or the brand is not the owner of the proposal

    Without that ownership check, a brand could open chats through someone else's proposals
    """
    permission_classes=[IsBrand]
    throttle_classes=[ScopedRateThrottle]
    throttle_scope= "start_chat"

    def post(self, request):
        s = StartConvoFromProposalSerializer(data=request.data)
        s.is_valid(raise_exception=True)

        proposal_id = s.validated_data["proposal_id"]

        try:
            proposal = Proposals.objects.select_related('request', 'creator__usersdata').get(pk=proposal_id)
        except Proposals.DoesNotExist:
            raise exceptions.NotFound('proposal not found')

        # proposals have no brand field, the brand is the owner of the request the proposal was sent on
        if proposal.request.brand_id != request.user.id:
            raise exceptions.PermissionDenied('You do not have permission to start a conversation for this proposal')
        if proposal.creator is None:
            raise exceptions.ValidationError('Proposal does not have a valid creator')

        conv, _ = start_conversation(request.user, proposal.creator, proposal=proposal)
        return Response({"data": {"id": str(conv.id)}}, status=status.HTTP_200_OK)


class CreateProposalView(APIView):
    """
    a creator sends a proposal on a brand's open request

    the creator is always the logged in user (never taken from the body) so a creator cannot propose on behalf of someone else
    proposals are unique per (request, creator) so a second proposal on the same request is rejected
    """
    permission_classes = [IsCreator]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "proposal_create"

    def post(self, request):
        s = CreateProposalSerializer(data=request.data)
        s.is_valid(raise_exception=True)

        try:
            creator = Profiles.objects.get(usersdata=request.user)
        except Profiles.DoesNotExist:
            raise exceptions.NotFound('creator profile not found')

        try:
            brand_request = Requests.objects.get(pk=s.validated_data["request_id"])
        except Requests.DoesNotExist:
            raise exceptions.NotFound('request not found')

        if brand_request.status != 'open':
            raise exceptions.ValidationError({'detail': 'This request is no longer open'})

        # the unique (request, creator) constraint is the real guard, this also covers two clicks racing each other
        # atomic() so a failed insert doesn't leave the surrounding transaction broken
        try:
            with transaction.atomic():
                proposal = Proposals.objects.create(
                    request=brand_request,
                    creator=creator,
                    proposed_price=s.validated_data["proposed_price"],
                    delivery_days=s.validated_data["delivery_days"],
                )
                NotificationService.notify(
                    brand_request.brand_id, 'new_proposal', 'New proposal',
                    f'{request.user.username} sent a proposal on "{brand_request.title}"')
        except IntegrityError:
            raise exceptions.ValidationError({'detail': 'You already sent a proposal for this request'})

        return Response({"data": {"id": str(proposal.id), "request_id": str(brand_request.id), "status": proposal.status}}, status=status.HTTP_201_CREATED)


class AcceptProposalView(APIView):
    """
    Accept a proposal turn the proposal into a deal and attach an existing conversation to the deal if it exists.
    """
    permission_classes = [IsBrand]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "proposal_accept"

    def post(self, request, proposal_id):
        try:
            proposal = Proposals.objects.select_related('request', 'creator').get(pk=proposal_id)
        except Proposals.DoesNotExist:
            raise exceptions.NotFound('proposal not found')

        # proposals have no brand field, the brand is the owner of the request the proposal was sent on
        if proposal.request.brand_id != request.user.id:
            raise exceptions.PermissionDenied('You do not have permission to accept this proposal')
        if proposal.status != 'pending':
            raise exceptions.ValidationError({'detail': f'This proposal is already {proposal.status}'})

        # deal + proposal status + convo link succeed or fail together
        # Deals.proposal is one-to-one so two accepts racing each other hit IntegrityError instead of making two deals
        try:
            with transaction.atomic():
                # create deal from the proposal after acceptance from proposal to a deal
                deal = Deals.objects.create(
                    proposal=proposal,
                    creator=proposal.creator,
                    brand=request.user,
                    request=proposal.request,
                    agreed_price=proposal.proposed_price,
                    status='active'
                )

                # we update proposal to accepted
                proposal.status = 'accepted'
                proposal.save(update_fields=['status'])

                # check if a conversation already exists between the brand and creator
                conv = Conversations.objects.filter(brand=request.user, creator=proposal.creator).first()

                if conv:
                    # if a conversation exists we attach the deal to it
                    conv.deal = deal
                    conv.save(update_fields=['deal'])

                NotificationService.notify(
                    proposal.creator.usersdata_id, 'proposal_accepted', 'Proposal accepted',
                    f'{request.user.username} accepted your proposal on "{proposal.request.title}". The deal has started.')
        except IntegrityError:
            raise exceptions.ValidationError({'detail': 'This proposal has already been accepted'})

        return Response({"data": {"deal_id": str(deal.id), "conversation_id": str(conv.id) if conv else None}}, status=status.HTTP_200_OK)


class StartConvoFromDealView(APIView):
    """
    check deal_id against database to make sure the conversation started is valid and the deal is valid and the brand is the owner of the deal

    a brand can start a conversation with a creator only if the deal is valid and the brand is the owner of the deal

    a brand can fake a conversation with a creator if the deal is not valid or the brand is not the owner of the deal

    Without that ownership check, a brand could open chats through someone else's deals

    the creator on the deal can open the same chat too (a deal always has both parties, so it reuses the one chat)
    """
    permission_classes=[IsBrand | IsCreator]
    throttle_classes=[ScopedRateThrottle]
    throttle_scope= "start_chat"

    def post(self, request):
        s = StartConvoFromDealSerializer(data=request.data)
        s.is_valid(raise_exception=True)

        deal_id = s.validated_data["deal_id"]

        try:
            deal = Deals.objects.select_related('brand', 'creator').get(pk=deal_id)
        except Deals.DoesNotExist:
            raise exceptions.NotFound('deal not found')

        if deal.creator is None:
            raise exceptions.ValidationError('Deal does not have a valid creator')
        if request.user.id not in (deal.brand_id, deal.creator.usersdata_id):
            raise exceptions.PermissionDenied('You do not have permission to start a conversation for this deal')

        conv, _ = start_conversation(deal.brand, deal.creator, proposal=deal.proposal, deal=deal)
        return Response({"data": {"id": str(conv.id)}}, status=status.HTTP_200_OK)


class RejectProposalView(APIView):
    """ the brand that owns the request declines a pending proposal (the creator can still send to other requests) """
    permission_classes = [IsBrand]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "proposal_accept"

    def post(self, request, proposal_id):
        try:
            proposal = Proposals.objects.select_related('request', 'creator').get(pk=proposal_id)
        except Proposals.DoesNotExist:
            raise exceptions.NotFound('proposal not found')

        if proposal.request.brand_id != request.user.id:
            raise exceptions.PermissionDenied('You do not have permission to decline this proposal')

        # conditional update: two clicks (or decline racing accept) can't both win
        updated = Proposals.objects.filter(pk=proposal.pk, status='pending').update(status='rejected')
        if not updated:
            proposal.refresh_from_db(fields=['status'])
            raise exceptions.ValidationError({'detail': f'This proposal is already {proposal.status}'})

        NotificationService.notify(
            proposal.creator.usersdata_id, 'proposal_rejected', 'Proposal declined',
            f'{request.user.username} declined your proposal on "{proposal.request.title}"')
        return Response({"data": {"id": str(proposal.id), "status": "rejected"}}, status=status.HTTP_200_OK)


class BrandProposalListView(APIView):
    """
    every proposal on the brand's own requests, pending first then newest.
    optional filters: ?status=pending|accepted|rejected|withdrawn, ?request=<request uuid or exact title>,
    ?q=<text> (case-insensitive match on the creator's username or the request title, max 100 chars).
    without ?page the response is the full list {data}; with ?page (and optional ?page_size, default 10, max 50)
    it is one page {data, count, page, page_size, total_pages}. A page past the end returns the last page.
    """
    permission_classes = [IsBrand]
    DEFAULT_PAGE_SIZE = 10
    MAX_PAGE_SIZE = 50

    def get(self, request):
        queryset = ProposalOrdering.pending_first(Proposals.objects.filter(request__brand=request.user)
                    .select_related('request', 'creator__usersdata')
                    .prefetch_related('request__tags__tag'))
        status_filter = request.query_params.get('status')
        if status_filter:
            if status_filter not in dict(Proposals.STATUS_CHOICES):
                raise exceptions.ValidationError({'status': 'Unknown proposal status'})
            queryset = queryset.filter(status=status_filter)
        request_filter = request.query_params.get('request')
        if request_filter:
            queryset = queryset.filter(self._request_lookup(request_filter))
        search = (request.query_params.get('q') or '').strip()[:100]
        if search:
            queryset = queryset.filter(Q(creator__usersdata__username__icontains=search) | Q(request__title__icontains=search))

        if 'page' not in request.query_params:
            return Response({"data": ProposalsBrandSerializer(queryset, many=True).data}, status=status.HTTP_200_OK)

        page_number = self._positive_int(request.query_params, 'page', None)
        page_size = min(self._positive_int(request.query_params, 'page_size', self.DEFAULT_PAGE_SIZE), self.MAX_PAGE_SIZE)
        paginator = Paginator(queryset, page_size)
        page = paginator.get_page(page_number)  # clamps a page past the end to the last page
        return Response({
            "data": ProposalsBrandSerializer(page.object_list, many=True).data,
            "count": paginator.count,
            "page": page.number,
            "page_size": page_size,
            "total_pages": paginator.num_pages,
        }, status=status.HTTP_200_OK)

    @staticmethod
    def _request_lookup(value):
        # the dashboard links with the request id; older links used the title
        try:
            return Q(request_id=uuid.UUID(value))
        except ValueError:
            return Q(request__title=value)

    @staticmethod
    def _positive_int(params, name, default):
        raw = params.get(name)
        if raw in (None, '') and default is not None:
            return default
        try:
            value = int(raw)
        except (TypeError, ValueError):
            raise exceptions.ValidationError({name: 'Must be a positive whole number'})
        if value < 1:
            raise exceptions.ValidationError({name: 'Must be a positive whole number'})
        return value


class InviteCreatorView(APIView):
    """
    brand invites a creator to send a proposal on one of its OPEN requests.
    the invite is a normal chat message from the brand (same chat as "Message"), so it needs no new table:
    saved + notification like the websocket path, then pushed live if the channel layer is up.
    """
    permission_classes = [IsBrand]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "start_chat"

    def post(self, request, id):
        s = StartConversationSerializer(data=request.data)
        s.is_valid(raise_exception=True)

        try:
            brand_request = Requests.objects.get(pk=id, brand=request.user)
        except Requests.DoesNotExist:
            raise exceptions.NotFound('request not found')
        if brand_request.status != 'open':
            raise exceptions.ValidationError({'detail': 'You can only invite creators to an open request'})

        try:
            creator = Profiles.objects.select_related('usersdata').get(usersdata_id=s.validated_data['creator_id'])
        except Profiles.DoesNotExist:
            raise exceptions.NotFound('creator not found')
        if Proposals.objects.filter(request=brand_request, creator=creator).exists():
            raise exceptions.ValidationError({'detail': f'{creator.usersdata.username} already sent a proposal for this request'})

        text = (f'Hi {creator.usersdata.username}, we would like you to send a proposal for our request '
                f'"{brand_request.title}". You can find it on our brand page.')
        with transaction.atomic():
            conv, _ = start_conversation(request.user, creator)
            msg, notification = save_chat_message(conv, request.user, text, creator.usersdata_id)

        push_chat_message_live(conv, msg, notification, creator.usersdata_id)
        return Response({"data": {"conversation_id": str(conv.id)}}, status=status.HTTP_201_CREATED)
