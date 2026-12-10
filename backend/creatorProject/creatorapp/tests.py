import uuid
from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth.tokens import default_token_generator
from django.core import mail
from django.core.cache import cache
from django.test import override_settings
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode

from rest_framework.test import APITestCase

from creatorapp.authentication.authentication import JWTAuthentication
from .models import customUsersData, Profiles, Speciality, ProfileSpeciality, Requests, Proposals, Deals, Conversations, Offers, OfferTags


class BrandTestData(APITestCase):
    """ shared users/profiles/requests for the brand detail and proposal tests """

    def setUp(self):
        self.brand = customUsersData.objects.create_user('brand@test.com', 'brand', username='Test Brand')
        self.brand_profile = Profiles.objects.create(usersdata=self.brand, bio='We sell things', avatar_url='https://img.test/brand.png')
        self.tech = Speciality.objects.create(speciality_name='Tech')
        self.food = Speciality.objects.create(speciality_name='Food')
        ProfileSpeciality.objects.create(profile=self.brand_profile, speciality=self.tech)
        ProfileSpeciality.objects.create(profile=self.brand_profile, speciality=self.food)

        self.creator = customUsersData.objects.create_user('creator@test.com', 'creator', username='Test Creator')
        self.creator_profile = Profiles.objects.create(usersdata=self.creator)

        self.open_request = Requests.objects.create(brand=self.brand, title='Launch video', amount=Decimal('1000.00'), platform='tiktok', status='open')
        Requests.objects.create(brand=self.brand, title='Second video', amount=Decimal('3000.00'), status='open')
        self.closed_request = Requests.objects.create(brand=self.brand, title='Old campaign', amount=Decimal('9999.00'), status='closed')

    def login(self, user):
        # auth reads the JWT from the access_token cookie, not a header
        self.client.cookies['access_token'] = JWTAuthentication.create_token(user)


class BrandDetailViewTests(BrandTestData):

    def url(self, id):
        return f'/api/brands/{id}'

    def test_returns_brand_profile_open_requests_and_stats(self):
        proposal = Proposals.objects.create(request=self.closed_request, creator=self.creator_profile, delivery_days=3, proposed_price=Decimal('500.00'))
        Deals.objects.create(proposal=proposal, creator=self.creator_profile, brand=self.brand, request=self.closed_request, agreed_price=Decimal('500.00'), status='completed')
        self.login(self.creator)

        res = self.client.get(self.url(self.brand.id))

        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['brand']['username'], 'Test Brand')
        self.assertEqual(sorted(res.data['brand']['speciality_tags']), ['Food', 'Tech'])
        # closed requests are not listed and not counted
        self.assertEqual({r['title'] for r in res.data['requests']}, {'Launch video', 'Second video'})
        self.assertEqual(res.data['stats']['open_requests'], 2)
        self.assertEqual(Decimal(res.data['stats']['avg_budget']), Decimal('2000'))
        self.assertEqual(res.data['stats']['total_deals'], 1)
        self.assertEqual(res.data['stats']['completed_deals'], 1)
        self.assertEqual(res.data['proposed_request_ids'], [self.closed_request.id])

    def test_brand_with_no_requests_or_deals_has_zero_stats(self):
        Requests.objects.all().delete()
        self.login(self.creator)

        res = self.client.get(self.url(self.brand.id))

        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['requests'], [])
        self.assertEqual(res.data['stats']['avg_budget'], 0)
        self.assertEqual(res.data['stats']['total_deals'], 0)

    def test_unknown_id_is_404(self):
        self.login(self.creator)
        res = self.client.get(self.url(uuid.uuid4()))
        self.assertEqual(res.status_code, 404)

    def test_creator_id_is_404(self):
        self.login(self.creator)
        res = self.client.get(self.url(self.creator.id))
        self.assertEqual(res.status_code, 404)

    def test_brand_without_profile_is_404(self):
        no_profile = customUsersData.objects.create_user('noprofile@test.com', 'brand')
        self.login(self.creator)
        res = self.client.get(self.url(no_profile.id))
        self.assertEqual(res.status_code, 404)

    def test_requires_login(self):
        res = self.client.get(self.url(self.brand.id))
        self.assertIn(res.status_code, (401, 403))


class CreateProposalViewTests(BrandTestData):
    url = '/api/proposals/'

    def payload(self, request_id, **overrides):
        data = {'request_id': str(request_id), 'proposed_price': '800.00', 'delivery_days': 5}
        data.update(overrides)
        return data

    def test_creator_can_propose_on_open_request(self):
        self.login(self.creator)

        res = self.client.post(self.url, self.payload(self.open_request.id), format='json')

        self.assertEqual(res.status_code, 201)
        proposal = Proposals.objects.get(request=self.open_request, creator=self.creator_profile)
        self.assertEqual(proposal.status, 'pending')
        self.assertEqual(proposal.proposed_price, Decimal('800.00'))
        self.assertEqual(res.data['data']['id'], str(proposal.id))

    def test_second_proposal_on_same_request_is_rejected(self):
        self.login(self.creator)
        self.client.post(self.url, self.payload(self.open_request.id), format='json')

        res = self.client.post(self.url, self.payload(self.open_request.id), format='json')

        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.data['error'], 'You already sent a proposal for this request')
        self.assertEqual(Proposals.objects.filter(request=self.open_request).count(), 1)

    def test_closed_request_is_rejected(self):
        self.login(self.creator)
        res = self.client.post(self.url, self.payload(self.closed_request.id), format='json')
        self.assertEqual(res.status_code, 400)
        self.assertFalse(Proposals.objects.exists())

    def test_unknown_request_is_404(self):
        self.login(self.creator)
        res = self.client.post(self.url, self.payload(uuid.uuid4()), format='json')
        self.assertEqual(res.status_code, 404)

    def test_invalid_price_and_days_are_rejected(self):
        self.login(self.creator)
        res = self.client.post(self.url, self.payload(self.open_request.id, proposed_price='0', delivery_days=0), format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('proposed_price', res.data['details'])
        self.assertIn('delivery_days', res.data['details'])

    def test_brand_cannot_send_proposal(self):
        self.login(self.brand)
        res = self.client.post(self.url, self.payload(self.open_request.id), format='json')
        self.assertEqual(res.status_code, 403)

    def test_requires_login(self):
        res = self.client.post(self.url, self.payload(self.open_request.id), format='json')
        self.assertIn(res.status_code, (401, 403))


class BrandDetailMatchScoreTests(BrandTestData):

    def test_creator_gets_share_of_brand_tags_they_have(self):
        ProfileSpeciality.objects.create(profile=self.creator_profile, speciality=self.tech)
        self.login(self.creator)
        res = self.client.get(f'/api/brands/{self.brand.id}')
        self.assertEqual(res.data['match_percent'], 50)

    def test_creator_with_no_shared_tags_is_zero(self):
        self.login(self.creator)
        res = self.client.get(f'/api/brands/{self.brand.id}')
        self.assertEqual(res.data['match_percent'], 0)

    def test_brand_viewer_gets_no_score(self):
        self.login(self.brand)
        res = self.client.get(f'/api/brands/{self.brand.id}')
        self.assertIsNone(res.data['match_percent'])


class AcceptProposalViewTests(BrandTestData):

    def setUp(self):
        super().setUp()
        self.proposal = Proposals.objects.create(request=self.open_request, creator=self.creator_profile, delivery_days=4, proposed_price=Decimal('750.00'))

    def url(self, id):
        return f'/api/proposals/{id}/accept/'

    def test_brand_accepts_proposal_and_deal_is_created(self):
        conv = Conversations.objects.create(brand=self.brand, creator=self.creator_profile, proposal=self.proposal)
        self.login(self.brand)

        res = self.client.post(self.url(self.proposal.id), format='json')

        self.assertEqual(res.status_code, 200)
        deal = Deals.objects.get(proposal=self.proposal)
        self.assertEqual(deal.brand, self.brand)
        self.assertEqual(deal.creator, self.creator_profile)
        self.assertEqual(deal.request, self.open_request)
        self.assertEqual(deal.agreed_price, Decimal('750.00'))
        self.assertEqual(deal.status, 'active')
        self.proposal.refresh_from_db()
        self.assertEqual(self.proposal.status, 'accepted')
        conv.refresh_from_db()
        self.assertEqual(conv.deal, deal)
        self.assertEqual(res.data['data'], {'deal_id': str(deal.id), 'conversation_id': str(conv.id)})

    def test_accept_without_conversation_returns_null_conversation(self):
        self.login(self.brand)
        res = self.client.post(self.url(self.proposal.id), format='json')
        self.assertEqual(res.status_code, 200)
        self.assertIsNone(res.data['data']['conversation_id'])

    def test_accepting_twice_is_rejected(self):
        self.login(self.brand)
        self.client.post(self.url(self.proposal.id), format='json')
        res = self.client.post(self.url(self.proposal.id), format='json')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(Deals.objects.count(), 1)

    def test_other_brand_cannot_accept(self):
        other = customUsersData.objects.create_user('other@test.com', 'brand')
        self.login(other)
        res = self.client.post(self.url(self.proposal.id), format='json')
        self.assertEqual(res.status_code, 403)
        self.assertFalse(Deals.objects.exists())

    def test_creator_cannot_accept(self):
        self.login(self.creator)
        res = self.client.post(self.url(self.proposal.id), format='json')
        self.assertEqual(res.status_code, 403)

    def test_unknown_proposal_is_404(self):
        self.login(self.brand)
        res = self.client.post(self.url(uuid.uuid4()), format='json')
        self.assertEqual(res.status_code, 404)


class StartConvoFromProposalViewTests(BrandTestData):

    def test_brand_starts_conversation_from_proposal_on_its_request(self):
        proposal = Proposals.objects.create(request=self.open_request, creator=self.creator_profile, delivery_days=4, proposed_price=Decimal('750.00'))
        self.login(self.brand)

        res = self.client.post('/api/conversations/from-proposal/', {'proposal_id': str(proposal.id)}, format='json')

        self.assertEqual(res.status_code, 200)
        conv = Conversations.objects.get(brand=self.brand, creator=self.creator_profile)
        self.assertEqual(conv.proposal, proposal)

    def test_other_brand_is_forbidden(self):
        proposal = Proposals.objects.create(request=self.open_request, creator=self.creator_profile, delivery_days=4, proposed_price=Decimal('750.00'))
        self.login(customUsersData.objects.create_user('other@test.com', 'brand'))
        res = self.client.post('/api/conversations/from-proposal/', {'proposal_id': str(proposal.id)}, format='json')
        self.assertEqual(res.status_code, 403)


class StartConversationRepointTests(BrandTestData):
    """ one chat per brand+creator: a new deal re-points the same chat, a plain Message click changes nothing """

    def make_deal(self, request):
        proposal = Proposals.objects.create(request=request, creator=self.creator_profile, delivery_days=4, proposed_price=Decimal('750.00'), status='accepted')
        return Deals.objects.create(proposal=proposal, creator=self.creator_profile, brand=self.brand, request=request, agreed_price=Decimal('750.00'), status='active')

    def test_second_deal_reuses_chat_and_points_it_at_the_new_deal(self):
        self.login(self.brand)
        deal1 = self.make_deal(self.open_request)
        first = self.client.post('/api/conversations/from-deal/', {'deal_id': str(deal1.id)}, format='json')

        second_request = Requests.objects.get(title='Second video')
        deal2 = self.make_deal(second_request)
        second = self.client.post('/api/conversations/from-deal/', {'deal_id': str(deal2.id)}, format='json')

        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(first.data['data']['id'], second.data['data']['id'])
        conv = Conversations.objects.get(brand=self.brand, creator=self.creator_profile)
        self.assertEqual(conv.deal, deal2)
        self.assertEqual(conv.proposal, deal2.proposal)

    def test_plain_message_click_keeps_existing_deal(self):
        self.login(self.brand)
        deal = self.make_deal(self.open_request)
        self.client.post('/api/conversations/from-deal/', {'deal_id': str(deal.id)}, format='json')

        res = self.client.post('/api/conversations/', {'creator_id': str(self.creator.id)}, format='json')

        self.assertEqual(res.status_code, 200)
        conv = Conversations.objects.get(brand=self.brand, creator=self.creator_profile)
        self.assertEqual(conv.deal, deal)


class DashboardSummaryTests(BrandTestData):
    """ welcome-line counts: matches share a speciality, pending counts only pending proposals """

    def setUp(self):
        super().setUp()
        # creator shares Tech with the brand; a second creator shares nothing
        ProfileSpeciality.objects.create(profile=self.creator_profile, speciality=self.tech)
        loner = customUsersData.objects.create_user('loner@test.com', 'creator', username='Loner')
        Profiles.objects.create(usersdata=loner)
        Proposals.objects.create(request=self.open_request, creator=self.creator_profile, delivery_days=3, proposed_price=Decimal('500.00'))
        second = Requests.objects.get(title='Second video')
        Proposals.objects.create(request=second, creator=self.creator_profile, delivery_days=3, proposed_price=Decimal('500.00'), status='rejected')

    def test_brand_summary(self):
        self.login(self.brand)
        res = self.client.get('/api/dashboard/brand')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['summary'], {'matches': 1, 'pending_proposals': 1})

    def test_creator_summary(self):
        self.login(self.creator)
        res = self.client.get('/api/dashboard/creator')
        self.assertEqual(res.status_code, 200)
        # two open requests from a brand that shares Tech; the closed one is excluded
        self.assertEqual(res.data['summary'], {'matches': 2, 'pending_proposals': 1})


class BrandDashViewProposalsTests(BrandTestData):

    def test_dashboard_lists_proposals_received_on_brand_requests(self):
        Proposals.objects.create(request=self.open_request, creator=self.creator_profile, delivery_days=4, proposed_price=Decimal('750.00'))
        self.login(self.brand)

        res = self.client.get('/api/dashboard/brand')

        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(res.data['offers']), 1)
        offer = res.data['offers'][0]
        self.assertEqual(offer['title'], 'Launch video')
        self.assertEqual(offer['username'], 'Test Creator')
        # requests use the fixed 'platform' field
        self.assertIn('platform', res.data['works'][0])


# in-memory cache so throttle counters never touch the real Redis, and turnstile is mocked (no call to Cloudflare)
LOCMEM_CACHE = {
    'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache', 'LOCATION': 'tests-default'},
    'sessions': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache', 'LOCATION': 'tests-sessions'},
}
STRONG_PASSWORD = 'NewPass#2026'


@override_settings(CACHES=LOCMEM_CACHE, FRONTEND_URL='http://frontend.test')
@patch('creatorapp.views.auth_views.verify_turnstile', return_value=True)
class ForgotPasswordViewTests(APITestCase):
    url = '/api/password/forgot'

    def setUp(self):
        cache.clear()
        self.user = customUsersData.objects.create_user('reset@test.com', 'creator', password='OldPass#2025', username='Resetter')

    def test_known_email_gets_reset_link(self, _turnstile):
        res = self.client.post(self.url, {'email': 'Reset@Test.com', 'turnstile_token': 'ok'}, format='json')

        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ['reset@test.com'])
        uid = urlsafe_base64_encode(force_bytes(self.user.pk))
        self.assertIn(f'http://frontend.test/reset-password/{uid}/', mail.outbox[0].body)

    def test_unknown_email_gets_same_response_and_no_mail(self, _turnstile):
        known = self.client.post(self.url, {'email': 'reset@test.com', 'turnstile_token': 'ok'}, format='json')
        unknown = self.client.post(self.url, {'email': 'nobody@test.com', 'turnstile_token': 'ok'}, format='json')

        self.assertEqual(unknown.status_code, 200)
        self.assertEqual(unknown.data, known.data)
        self.assertEqual(len(mail.outbox), 1)

    def test_invalid_email_is_400(self, _turnstile):
        res = self.client.post(self.url, {'email': 'not-an-email', 'turnstile_token': 'ok'}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_failed_turnstile_is_400(self, turnstile):
        turnstile.return_value = False
        res = self.client.post(self.url, {'email': 'reset@test.com'}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(len(mail.outbox), 0)

    def test_throttled_after_five_requests(self, _turnstile):
        for _ in range(5):
            self.client.post(self.url, {'email': 'nobody@test.com', 'turnstile_token': 'ok'}, format='json')
        res = self.client.post(self.url, {'email': 'nobody@test.com', 'turnstile_token': 'ok'}, format='json')
        self.assertEqual(res.status_code, 429)


class ResetPasswordViewTests(APITestCase):
    url = '/api/password/reset'

    def setUp(self):
        self.user = customUsersData.objects.create_user('reset@test.com', 'creator', password='OldPass#2025')
        self.uid = urlsafe_base64_encode(force_bytes(self.user.pk))
        self.token = default_token_generator.make_token(self.user)

    def payload(self, **overrides):
        data = {'uid': self.uid, 'token': self.token, 'newPassword': STRONG_PASSWORD, 'confirmNewPassword': STRONG_PASSWORD}
        data.update(overrides)
        return data

    def test_valid_link_sets_new_password(self):
        res = self.client.post(self.url, self.payload(), format='json')

        self.assertEqual(res.status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(STRONG_PASSWORD))

    def test_link_cannot_be_used_twice(self):
        self.client.post(self.url, self.payload(), format='json')
        res = self.client.post(self.url, self.payload(newPassword='Other#Pass99', confirmNewPassword='Other#Pass99'), format='json')
        self.assertEqual(res.status_code, 400)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(STRONG_PASSWORD))

    def test_bad_token_is_400(self):
        res = self.client.post(self.url, self.payload(token='bad-token'), format='json')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.data['error'], 'This reset link is invalid or has expired')

    def test_garbage_uid_is_400(self):
        for uid in ['@@@', urlsafe_base64_encode(b'not-a-uuid'), urlsafe_base64_encode(force_bytes(uuid.uuid4()))]:
            res = self.client.post(self.url, self.payload(uid=uid), format='json')
            self.assertEqual(res.status_code, 400, uid)

    def test_weak_password_is_rejected(self):
        res = self.client.post(self.url, self.payload(newPassword='weakpass', confirmNewPassword='weakpass'), format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('newPassword', res.data['error'])

    def test_mismatched_confirmation_is_rejected(self):
        res = self.client.post(self.url, self.payload(confirmNewPassword='Different#123'), format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('confirmNewPassword', res.data['error'])


@patch('creatorapp.views.auth_views.verify_turnstile', return_value=True)
class RegisterPasswordRulesTests(APITestCase):
    url = '/api/register'

    def payload(self, password):
        return {'email': 'new@test.com', 'username': 'newuser1', 'role': 'creator', 'password': password, 'turnstile_token': 'ok'}

    def test_weak_password_is_rejected(self, _turnstile):
        res = self.client.post(self.url, self.payload('abcdef'), format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('password', res.data['error'])
        self.assertFalse(customUsersData.objects.filter(email='new@test.com').exists())

    def test_strong_password_registers(self, _turnstile):
        res = self.client.post(self.url, self.payload(STRONG_PASSWORD), format='json')
        self.assertEqual(res.status_code, 201)
        self.assertTrue(customUsersData.objects.get(email='new@test.com').check_password(STRONG_PASSWORD))


@override_settings(MINIO_PUBLIC_URL='http://minio.test', MINIO_BUCKET='media')
class CreateOfferViewTests(BrandTestData):
    url = '/api/offers/creator'

    def payload(self, **overrides):
        data = {
            'title': 'TikTok launch video', 'description': '30s vertical video', 'amount': '5000.00',
            'delivery_days': 3, 'content_type': 'video', 'tags': ['UGC', ' Tech ', 'ugc'],
            'image_url': 'http://minio.test/media/image/abc.png',
        }
        data.update(overrides)
        return data

    def test_creator_creates_offer_with_tags_and_image(self):
        OfferTags.objects.create(name='Tech')
        self.login(self.creator)

        res = self.client.post(self.url, self.payload(), format='json')

        self.assertEqual(res.status_code, 201)
        offer = Offers.objects.get(creator=self.creator_profile)
        self.assertEqual(offer.title, 'TikTok launch video')
        self.assertEqual(offer.content_type, 'video')
        self.assertEqual(offer.image_url, 'http://minio.test/media/image/abc.png')
        # "ugc" is a duplicate of "UGC", and the existing "Tech" tag is reused instead of creating another
        self.assertEqual(sorted(res.data['offer']['tags']), ['Tech', 'UGC'])
        self.assertEqual(OfferTags.objects.filter(name__iexact='tech').count(), 1)
        self.assertEqual(res.data['offer']['creator_username'], 'Test Creator')
        self.assertEqual(res.data['offer']['content_type'], 'video')

    def test_new_offer_shows_in_creator_list(self):
        self.login(self.creator)
        self.client.post(self.url, self.payload(), format='json')
        res = self.client.get(self.url)
        self.assertEqual([o['title'] for o in res.data['offers']], ['TikTok launch video'])

    def test_image_from_another_host_is_rejected(self):
        self.login(self.creator)
        res = self.client.post(self.url, self.payload(image_url='https://evil.test/x.png'), format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('image_url', res.data['error'])
        self.assertFalse(Offers.objects.exists())

    def test_offer_without_image_or_tags(self):
        self.login(self.creator)
        res = self.client.post(self.url, self.payload(image_url='', tags=[]), format='json')
        self.assertEqual(res.status_code, 201)
        self.assertIsNone(Offers.objects.get().image_url)

    def test_invalid_fields_are_rejected(self):
        self.login(self.creator)
        res = self.client.post(self.url, self.payload(title='', amount='0', delivery_days=0, content_type='dance', tags=['a'] * 6), format='json')
        self.assertEqual(res.status_code, 400)
        for field in ['title', 'amount', 'delivery_days', 'content_type', 'tags']:
            self.assertIn(field, res.data['error'])

    def test_brand_cannot_create_offer(self):
        self.login(self.brand)
        res = self.client.post(self.url, self.payload(), format='json')
        self.assertEqual(res.status_code, 403)

    def test_brand_can_still_list(self):
        self.login(self.brand)
        res = self.client.get(self.url)
        self.assertEqual(res.status_code, 200)


class CreateBrandRequestViewTests(BrandTestData):
    url = '/api/request/brand'

    def payload(self, **overrides):
        data = {
            'title': 'Back to school campaign', 'description': 'Show our bags', 'amount': '20000.00',
            'platform': 'Instagram', 'deadline': '2099-01-31', 'content_type': 'photography', 'tags': ['Fashion'],
        }
        data.update(overrides)
        return data

    def test_brand_creates_open_request(self):
        self.login(self.brand)

        res = self.client.post(self.url, self.payload(), format='json')

        self.assertEqual(res.status_code, 201)
        created = Requests.objects.get(title='Back to school campaign')
        self.assertEqual(created.brand, self.brand)
        self.assertEqual(created.status, 'open')
        self.assertEqual(res.data['request']['tags'], ['Fashion'])
        self.assertEqual(res.data['request']['num_proposals'], 0)
        self.assertEqual(res.data['request']['platform'], 'Instagram')

    def test_new_request_shows_on_brand_detail(self):
        self.login(self.brand)
        self.client.post(self.url, self.payload(), format='json')
        self.login(self.creator)
        res = self.client.get(f'/api/brands/{self.brand.id}')
        self.assertIn('Back to school campaign', [r['title'] for r in res.data['requests']])

    def test_optional_fields_can_be_left_out(self):
        self.login(self.brand)
        res = self.client.post(self.url, {'title': 'Simple brief', 'amount': '1000'}, format='json')
        self.assertEqual(res.status_code, 201)

    def test_past_deadline_is_rejected(self):
        self.login(self.brand)
        res = self.client.post(self.url, self.payload(deadline='2000-01-01'), format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('deadline', res.data['error'])

    def test_creator_cannot_post_request(self):
        self.login(self.creator)
        res = self.client.post(self.url, self.payload(), format='json')
        self.assertEqual(res.status_code, 403)
