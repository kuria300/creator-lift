
from rest_framework.views import APIView
from rest_framework.throttling import ScopedRateThrottle
from ..permissions import IsBrand, IsCreator
from rest_framework.throttling import ScopedRateThrottle
from ..serializer import StartConversationSerializer, StartConvoFromProposalSerializer, StartConvoFromDealSerializer, CreateProposalSerializer
from ..models import Profiles, Proposals, Deals, Conversations, Requests
from django.db import IntegrityError, transaction
from rest_framework.response import Response
from rest_framework import exceptions
from ..chat_service import start_conversation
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
        except IntegrityError:
            raise exceptions.ValidationError({'detail': 'This proposal has already been accepted'})

        return Response({"data": {"deal_id": str(deal.id), "conversation_id": str(conv.id) if conv else None}}, status=status.HTTP_200_OK)


class StartConvoFromDealView(APIView):
    """
    check deal_id against database to make sure the conversation started is valid and the deal is valid and the brand is the owner of the deal

    a brand can start a conversation with a creator only if the deal is valid and the brand is the owner of the deal

    a brand can fake a conversation with a creator if the deal is not valid or the brand is not the owner of the deal

    Without that ownership check, a brand could open chats through someone else's deals
    """
    permission_classes=[IsBrand]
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

        if deal.brand != request.user:
            raise exceptions.PermissionDenied('You do not have permission to start a conversation for this deal')
        if deal.creator is None:
            raise exceptions.ValidationError('Deal does not have a valid creator')

        conv, _ = start_conversation(request.user, deal.creator, proposal=deal.proposal, deal=deal)
        return Response({"data": {"id": str(conv.id)}}, status=status.HTTP_200_OK)

