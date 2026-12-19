from django.shortcuts import render
from rest_framework.views import APIView
from ..utils import ProposalOrdering
from rest_framework.response import Response
from rest_framework import exceptions
from rest_framework import status
from django.conf import settings
from ..serializer import CreateRequestSerializer, BrandSerializer, RequestSerializer, CreatorListSerializers, DealBrandSerializer, OffersBrandSerializer, RequestsBrandSerializer, ProposalsBrandSerializer, ProfileBrandSerializer
from rest_framework.permissions import AllowAny, IsAuthenticated
from creatorapp.authentication.authentication import JWTAuthentication
from ..models import CreatorsWorks, Offers, Requests, RequestTags, Profiles, Deals, customUsersData, ProfileSpeciality as PS, Speciality, Proposals
from ..permissions import IsBrand
from ..utils import get_or_create_tags
from ..notification_service import NotificationService
from ..request_service import RequestCancellation
from django.db import transaction
from django.contrib.auth import get_user_model
from django.db.models import Count, Q, Sum, Avg

User= get_user_model()
authentication= JWTAuthentication()

# how many items each brand dashboard section shows; the full lists live on their own pages
DASHBOARD_SECTION_LIMIT = 5


class BrandCreatorMatches:
    """
    the ONE place that ranks creators for a brand (dashboard section + /api/creators/matched/),
    so the two can't drift. matching_tags = specialities the creator shares with the brand.
    """

    def __init__(self, brand_profile):
        self.brand_profile = brand_profile
        self.brand_tags = list(brand_profile.specialities.values_list('speciality_id', flat=True))

    def queryset(self):
        return (Profiles.objects.exclude(id=self.brand_profile.id).filter(usersdata__role='creator')
                .annotate(matching_tags=Count('specialities', filter=Q(specialities__speciality_id__in=self.brand_tags), distinct=True))
                .filter(matching_tags__gt=0)  # a "match" shares at least one speciality; 0% creators aren't listed
                .select_related('usersdata').prefetch_related('specialities__speciality')
                .order_by('-matching_tags', '-created_at', 'id'))  # id breaks ties so the dashboard's top 5 == the page's first 5

    def serialize(self, creators):
        return ProfileBrandSerializer(creators, many=True, context={'total_brand_tags': len(self.brand_tags)}).data


class BrandDashView(APIView):
    def get(self, request):
        try:
            profile = Profiles.objects.get(usersdata=request.user)

            matcher = BrandCreatorMatches(profile)

            deal_stats = Deals.objects.filter(brand=profile.usersdata).aggregate(
                total_deals=Count('id'),
                active_deals=Count('id', filter=Q(status='active')),
                completed_deals=Count('id', filter=Q(status='completed')),
                cancelled_deals=Count('id', filter=Q(status ='cancelled')),
                total_spent=Sum('agreed_price', filter=Q(status__in=['active', 'completed'])),
            )

            deal_stats['total_spent'] = deal_stats['total_spent'] if deal_stats['total_spent'] is not None else 0

            # django filter, exclude, all return queryset so we pass to serializer to convert to python list of dicts then response() converts to json
            # many=True tells the serializer:I'm giving you multiple model instances, not just one.
            # odrder by mewsest to oldest
            requests_queryset = Requests.objects.filter(brand=profile.usersdata).select_related('brand').prefetch_related('tags__tag').annotate(
              num_proposals=Count('proposals')  # all proposals, same as api/request/brand
            ).order_by('-created_at')
            works = list(requests_queryset[:DASHBOARD_SECTION_LIMIT])

            # proposals the brand received = proposals on the brand's own requests
            proposals_queryset = ProposalOrdering.pending_first(
                Proposals.objects.filter(request__brand=request.user).select_related('request', 'creator__usersdata').prefetch_related('request__tags__tag'))
            offers=list(proposals_queryset[:DASHBOARD_SECTION_LIMIT])

            creators_queryset = matcher.queryset()
            reqs=list(creators_queryset[:DASHBOARD_SECTION_LIMIT])

            # real totals for the welcome line; the lists above are capped so their length is not the count
            summary = {
                'matches': creators_queryset.filter(matching_tags__gt=0).count(),
                'pending_proposals': proposals_queryset.filter(status='pending').count(),
            }


            #serialization    
            return Response({
                'stats': deal_stats,
                'summary': summary,
                'works': RequestsBrandSerializer(works, many=True).data,
                'offers': ProposalsBrandSerializer(offers, many=True).data,
                'requests': matcher.serialize(reqs),
                # full list sizes, so the frontend knows when to show "View more"
                'works_total': requests_queryset.count(),
                'proposals_total': proposals_queryset.count(),
                'matches_total': creators_queryset.count(),
            })

        except Profiles.DoesNotExist:
            return Response({'error':'Profile not found'}, status=404)
        except Exception as e:
            return Response({'error': str(e)}, status=400)


class MatchedCreatorsView(APIView):
    """ every creator ranked for the signed-in brand (same ranking as the dashboard's "Creators matched" section) """
    permission_classes = [IsBrand]

    def get(self, request):
        try:
            profile = Profiles.objects.get(usersdata=request.user)
        except Profiles.DoesNotExist:
            raise exceptions.NotFound('Profile not found')
        matcher = BrandCreatorMatches(profile)
        return Response({'creators': matcher.serialize(matcher.queryset())}, status=status.HTTP_200_OK)


class BrandDealView(APIView):
    def get(self, request):
        try:
            profile= Profiles.objects.get(usersdata=request.user)

            deals = Deals.objects.filter(brand=request.user).select_related('request', 'creator__usersdata', 'escrow').prefetch_related('request__tags__tag').annotate(deliverables_count=Count('deliverables')).order_by('-created_at')
            
            # django passes one deal at a time when many-True
            return Response({'Deals': DealBrandSerializer(deals, many=True).data}, status=200)
        except Profiles.DoesNotExist:
            return Response({'error': 'Profile not found'}, status=404)
        except Exception as e:
            return Response({'error': str(e)}, status=400)

class OffersBrandView(APIView):
    def get(self,request):
        try:
            profile = Profiles.objects.get(usersdata=request.user)
            offers = Offers.objects.filter(creator=profile).select_related('creator__usersdata').prefetch_related('tags__tag').order_by('-created_at')

            return Response({'offers': OffersBrandSerializer(offers, many=True).data}, status=200)
        except Profiles.DoesNotExist:
            return Response({'error': 'Profile not found'}, status=404)
        except Exception as e:
            return Response({'error': str(e)}, status=400)


class CreatorBrandView(APIView):
    def get(self,request):

        brand_profile= Profiles.objects.get(usersdata=request.user)
        # this is the list of all ids of the tags that brand has
        # values_list returns a list of tuples, flat=True flattens it to a list of values instead of tuples example: [(1,), (2,), (3,)] → [1, 2, 3]
        brand_tags = list( 
            brand_profile.specialities.values_list('speciality_id', flat=True)
        )

        total_brand_count = len(brand_tags)
        try:
            creators = customUsersData.objects.filter(role='creator').select_related('profile').prefetch_related('profile__specialities__speciality').annotate(
                num_deals_done =Count('deals', filter=Q(deals__status='completed')),
                matching_tags=Count('profile__specialities', filter=Q(profile__specialities__speciality_id__in=brand_tags), distinct=True )
            ) .order_by('-profile__created_at')

            # ref_tag_count this passes context to serializer thus it gets reused by all creators many=trus 1/4 2/4 3/4
            serializer = CreatorListSerializers(
                creators,
                many=True,
                context={'ref_tag_count': total_brand_count}
            )

            return Response({'creators': serializer.data}, status=status.HTTP_200_OK)
        except customUsersData.DoesNotExist:
            return Response({'error':'creatos not found'}, status=404)


class BrandDetailView(APIView):
    def get(self, request, id):
        try:
            # id is the brand's user id (same id /api/brands sends to the cards)
            # profile__isnull=False so a brand without a profile is a 404 instead of crashing the serializer
            brand = customUsersData.objects.filter(role='brand', profile__isnull=False).select_related('profile').prefetch_related('profile__specialities__speciality').annotate(
                active_deals=Count('deals', filter=Q(deals__status='active'))
            ).get(id=id)

            deal_stats = Deals.objects.filter(brand=brand).aggregate(
                total_deals=Count('id'),
                completed_deals=Count('id', filter=Q(status='completed')),
            )

            open_requests = Requests.objects.filter(brand=brand, status='open').select_related('brand').prefetch_related('tags__tag').order_by('-created_at')

            request_stats = open_requests.aggregate(open_requests=Count('id'), avg_budget=Avg('amount'))
            deal_stats.update(request_stats)
            deal_stats['avg_budget'] = deal_stats['avg_budget'] if deal_stats['avg_budget'] is not None else 0

            # match score = share of the brand's specialities the viewing creator also has (same formula as ProfileBrandSerializer.match_percent)
            match_percent = None
            if request.user.role == 'creator':
                brand_tags = {ps.speciality_id for ps in brand.profile.specialities.all()}
                creator_tags = set(PS.objects.filter(profile__usersdata=request.user).values_list('speciality_id', flat=True))
                match_percent = round(len(brand_tags & creator_tags) / len(brand_tags) * 100) if brand_tags else 0

            # requests the logged in creator already proposed on, so the page can show "Proposed" instead of the button
            proposed_request_ids = Proposals.objects.filter(creator__usersdata=request.user, request__brand=brand).values_list('request_id', flat=True)

            return Response({
                'brand': BrandSerializer(brand).data,
                'stats': deal_stats,
                'requests': RequestSerializer(open_requests, many=True).data,
                'proposed_request_ids': list(proposed_request_ids),
                'match_percent': match_percent,
            }, status=200)

        except customUsersData.DoesNotExist:
            return Response({'error': 'Brand not found'}, status=404)
        except Exception as e:
            return Response({'error': str(e)}, status=400)


class BrandRequestView(APIView):
    """ a brand posts a new request (brief) that creators can send proposals on """
    permission_classes = [IsBrand]

    def get(self, request):
        """ the brand's own requests, newest first; optional ?status=open|in_progress|closed|cancelled """
        queryset = (Requests.objects.filter(brand=request.user)
                    .annotate(num_proposals=Count('proposals'))
                    .prefetch_related('tags__tag').order_by('-created_at'))
        status_filter = request.query_params.get('status')
        if status_filter:
            if status_filter not in dict(Requests.STATUS_CHOICES):
                raise exceptions.ValidationError({'status': 'Unknown request status'})
            queryset = queryset.filter(status=status_filter)
        return Response({'requests': RequestsBrandSerializer(queryset, many=True).data})

    def post(self, request):
        serializer = CreateRequestSerializer(data=request.data)
        # 400s go through custom_exception_handler: {success: false, error: "<first message>", details: {field: [...]}}
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data

        # request + its tags are saved together or not at all
        with transaction.atomic():
            brand_request = Requests.objects.create(
                brand=request.user,
                title=data['title'],
                description=data.get('description') or None,
                amount=data['amount'],
                platform=data.get('platform') or None,
                deadline=data.get('deadline'),
                content_type=data.get('content_type') or None,
            )
            RequestTags.objects.bulk_create([RequestTags(request=brand_request, tag=tag) for tag in get_or_create_tags(data.get('tags', []))])

            # creators who share a speciality with this brand (the same rule as the brand's matched creators list)
            brand_profile = Profiles.objects.filter(usersdata=request.user).first()
            if brand_profile:
                creator_user_ids = BrandCreatorMatches(brand_profile).queryset().values_list('usersdata_id', flat=True)
                NotificationService.notify_many(
                    list(creator_user_ids), 'new_matched_request', 'New matched request',
                    f'{request.user.username} posted "{brand_request.title}", which matches your specialities')

        # same shape as the dashboard's request list (RequestsBrandSerializer needs num_proposals annotated)
        brand_request = Requests.objects.annotate(num_proposals=Count('proposals')).prefetch_related('tags__tag').get(pk=brand_request.pk)
        return Response({'request': RequestsBrandSerializer(brand_request).data}, status=status.HTTP_201_CREATED)


class CancelBrandRequestView(APIView):
    """ POST api/request/<id>/cancel/  the owning brand cancels an open request; pending proposals are declined """
    permission_classes = [IsBrand]

    def post(self, request, id):
        brand_request, declined = RequestCancellation.cancel(id, request.user)
        return Response({'data': {'id': str(brand_request.id), 'status': brand_request.status, 'declined_proposals': declined}})

