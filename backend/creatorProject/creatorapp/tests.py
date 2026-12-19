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
from .models import customUsersData, Profiles, Speciality, ProfileSpeciality, Requests, Proposals, Deals, Conversations, Offers, OfferTags, Messages, Notifications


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


class MyConversationsAvatarTests(BrandTestData):
    """ the chat list sends the other person's profile picture, or null when there is none """

    def test_each_side_gets_the_other_persons_avatar(self):
        Conversations.objects.create(brand=self.brand, creator=self.creator_profile)
        self.creator_profile.avatar_url = 'https://cdn.test/creator.png'
        self.creator_profile.save()

        self.login(self.brand)
        res = self.client.get('/api/conversations/mine/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['data'][0]['other_avatar_url'], 'https://cdn.test/creator.png')

        # the brand in this fixture may or may not have a profile row: either way the field is present
        self.login(self.creator_profile.usersdata)
        res = self.client.get('/api/conversations/mine/')
        self.assertEqual(res.status_code, 200)
        self.assertIn('other_avatar_url', res.data['data'][0])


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

    def test_creator_dashboard_lists_only_matched_requests_once(self):
        # creator now shares Tech AND Food with the brand: its requests must still appear once each
        ProfileSpeciality.objects.create(profile=self.creator_profile, speciality=self.food)
        stranger = customUsersData.objects.create_user('stranger@test.com', 'brand', username='Stranger')
        stranger_profile = Profiles.objects.create(usersdata=stranger)
        ProfileSpeciality.objects.create(profile=stranger_profile, speciality=Speciality.objects.create(speciality_name='Gaming'))
        Requests.objects.create(brand=stranger, title='Unmatched', amount=Decimal('100.00'), status='open')

        self.login(self.creator)
        res = self.client.get('/api/dashboard/creator')
        titles = [r['title'] for r in res.data['requests']]
        self.assertEqual(sorted(titles), ['Launch video', 'Second video'])
        self.assertEqual(res.data['summary']['matches'], 2)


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
        self.assertIn('newPassword', res.data['details'])

    def test_mismatched_confirmation_is_rejected(self):
        res = self.client.post(self.url, self.payload(confirmNewPassword='Different#123'), format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('confirmNewPassword', res.data['details'])


@patch('creatorapp.views.auth_views.verify_turnstile', return_value=True)
class RegisterPasswordRulesTests(APITestCase):
    url = '/api/register'

    def payload(self, password):
        return {'email': 'new@test.com', 'username': 'newuser1', 'role': 'creator', 'password': password, 'turnstile_token': 'ok'}

    def test_weak_password_is_rejected(self, _turnstile):
        res = self.client.post(self.url, self.payload('abcdef'), format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('password', res.data['details'])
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
        self.assertIn('image_url', res.data['details'])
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
            self.assertIn(field, res.data['details'])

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
            'platform': 'instagram', 'deadline': '2099-01-31', 'content_type': 'photography', 'tags': ['Fashion'],
        }
        data.update(overrides)
        return data

    def test_platform_must_be_one_the_database_accepts(self):
        # the real database column is an enum (instagram/tiktok/youtube): anything else must be a 400, not a crash
        self.login(self.brand)
        for bad in ['Instagram', 'facebook']:
            res = self.client.post(self.url, self.payload(title=f'Bad platform {bad}', platform=bad), format='json')
            self.assertEqual(res.status_code, 400, bad)
        self.assertEqual(self.client.post(self.url, self.payload(title='No platform', platform=''), format='json').status_code, 201)
        self.assertIsNone(Requests.objects.get(title='No platform').platform)

    def test_brand_creates_open_request(self):
        self.login(self.brand)

        res = self.client.post(self.url, self.payload(), format='json')

        self.assertEqual(res.status_code, 201)
        created = Requests.objects.get(title='Back to school campaign')
        self.assertEqual(created.brand, self.brand)
        self.assertEqual(created.status, 'open')
        self.assertEqual(res.data['request']['tags'], ['Fashion'])
        self.assertEqual(res.data['request']['num_proposals'], 0)
        self.assertEqual(res.data['request']['platform'], 'instagram')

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
        self.assertIn('deadline', res.data['details'])

    def test_creator_cannot_post_request(self):
        self.login(self.creator)
        res = self.client.post(self.url, self.payload(), format='json')
        self.assertEqual(res.status_code, 403)


# ---------------- escrow (IntaSend is always mocked: no test touches the network) ----------------
from unittest.mock import MagicMock  # noqa: E402

from .models import Escrow, Payment, Dispute  # noqa: E402
from .payments.escrow_service import split_amount, normalize_phone  # noqa: E402
from .payments.intasend_service import IntaSendError  # noqa: E402

CHALLENGE = 'test-challenge'


class FeeMathsTests(APITestCase):

    def test_round_numbers(self):
        self.assertEqual(split_amount(Decimal('1000.00')), (Decimal('80.00'), Decimal('920.00')))

    def test_fee_rounds_half_up_and_parts_always_add_up(self):
        for price, fee in [(Decimal('999.99'), Decimal('80.00')), (Decimal('333.33'), Decimal('26.67')), (Decimal('0.06'), Decimal('0.00'))]:
            got_fee, payout = split_amount(price)
            self.assertEqual(got_fee, fee)
            self.assertEqual(got_fee + payout, price)

    def test_phone_formats(self):
        for raw in ['0712345678', '+254712345678', '254712345678', '0712 345 678']:
            self.assertEqual(normalize_phone(raw), '254712345678')
        self.assertEqual(normalize_phone('0110000000'), '254110000000')
        for bad in ['12345', '0812345678', '', '2547123456789']:
            with self.assertRaises(Exception):
                normalize_phone(bad)


@override_settings(CACHES=LOCMEM_CACHE, INTASEND_WEBHOOK_CHALLENGE=CHALLENGE)
class EscrowTestData(BrandTestData):

    def setUp(self):
        super().setUp()
        cache.clear()
        self.creator_profile.mpesa_phone = '254700000001'
        self.creator_profile.save()
        proposal = Proposals.objects.create(request=self.open_request, creator=self.creator_profile, delivery_days=4,
                                            proposed_price=Decimal('1000.00'), status='accepted')
        self.deal = Deals.objects.create(proposal=proposal, creator=self.creator_profile, brand=self.brand,
                                         request=self.open_request, agreed_price=Decimal('1000.00'), status='active')
        self.admin = customUsersData.objects.create_user('admin@test.com', 'admin', username='Admin')
        self.other_brand = customUsersData.objects.create_user('other-brand@test.com', 'brand', username='OtherBrand')

        # one fake IntaSend for the whole test; EscrowService builds IntaSendService() lazily
        self.gateway = MagicMock()
        self.gateway.stk_push.return_value = {'invoice': {'invoice_id': 'INV1', 'state': 'PENDING'}}
        self.gateway.send_mpesa.return_value = {'tracking_id': 'TRK1', 'status': 'Processing'}
        patcher = patch('creatorapp.payments.escrow_service.IntaSendService', return_value=self.gateway)
        patcher.start()
        self.addCleanup(patcher.stop)

    def url(self, action):
        return f'/api/deals/{self.deal.id}/{action}/'

    def fund(self):
        self.login(self.brand)
        return self.client.post(self.url('fund'), {'phone': '0711111111'}, format='json')

    def webhook(self, body):
        self.client.cookies.clear()
        return self.client.post('/api/payments/intasend/webhook/', body, format='json')

    def funded(self):
        self.fund()
        self.webhook({'invoice_id': 'INV1', 'state': 'COMPLETE', 'value': '1000.00', 'challenge': CHALLENGE})
        return Escrow.objects.get(deal=self.deal)


class FundDealTests(EscrowTestData):

    def test_brand_funds_and_gets_stk_prompt(self):
        res = self.fund()
        self.assertEqual(res.status_code, 202)
        escrow = Escrow.objects.get(deal=self.deal)
        self.assertEqual((escrow.status, escrow.amount, escrow.fee, escrow.creator_amount, escrow.brand_phone),
                         ('pending', Decimal('1000.00'), Decimal('80.00'), Decimal('920.00'), '254711111111'))
        payment = escrow.payments.get(kind='collection')
        self.assertEqual((payment.status, payment.intasend_invoice_id), ('processing', 'INV1'))
        kwargs = self.gateway.stk_push.call_args.kwargs
        self.assertEqual((kwargs['phone'], kwargs['amount']), ('254711111111', Decimal('1000.00')))

    def test_other_brand_and_creator_cannot_fund(self):
        self.login(self.other_brand)
        self.assertEqual(self.client.post(self.url('fund'), {'phone': '0711111111'}, format='json').status_code, 403)
        self.login(self.creator)
        self.assertEqual(self.client.post(self.url('fund'), {'phone': '0711111111'}, format='json').status_code, 403)
        self.assertFalse(Escrow.objects.exists())

    def test_second_prompt_within_two_minutes_is_refused(self):
        self.fund()
        self.assertEqual(self.fund().status_code, 400)
        self.assertEqual(self.gateway.stk_push.call_count, 1)

    def test_bad_phone_rejected(self):
        self.login(self.brand)
        self.assertEqual(self.client.post(self.url('fund'), {'phone': '123'}, format='json').status_code, 400)

    def test_intasend_down_marks_attempt_failed(self):
        self.gateway.stk_push.side_effect = IntaSendError('boom')
        self.assertEqual(self.fund().status_code, 500)
        self.assertEqual(Payment.objects.get(kind='collection').status, 'failed')
        # a failed attempt doesn't block an immediate retry
        self.gateway.stk_push.side_effect = None
        self.assertEqual(self.fund().status_code, 202)


class WebhookTests(EscrowTestData):

    def test_wrong_or_missing_challenge_is_rejected(self):
        self.fund()
        res = self.webhook({'invoice_id': 'INV1', 'state': 'COMPLETE', 'challenge': 'nope'})
        self.assertEqual(res.status_code, 403)
        self.assertEqual(Escrow.objects.get(deal=self.deal).status, 'pending')

    @override_settings(INTASEND_WEBHOOK_CHALLENGE=None)
    def test_unconfigured_secret_refuses_everything(self):
        self.assertEqual(self.webhook({'invoice_id': 'INV1', 'state': 'COMPLETE', 'challenge': ''}).status_code, 503)

    def test_complete_event_funds_escrow_once(self):
        escrow = self.funded()
        self.assertEqual(escrow.status, 'funded')
        self.assertIsNotNone(escrow.funded_at)
        payment = escrow.payments.get(kind='collection')
        self.assertNotIn('challenge', payment.raw_response['events'][0])

        # the same event again changes nothing
        res = self.webhook({'invoice_id': 'INV1', 'state': 'COMPLETE', 'value': '1000.00', 'challenge': CHALLENGE})
        self.assertEqual(res.status_code, 200)
        payment.refresh_from_db()
        self.assertEqual(len(payment.raw_response['events']), 1)

    def test_short_payment_does_not_fund(self):
        self.fund()
        self.webhook({'invoice_id': 'INV1', 'state': 'COMPLETE', 'value': '10.00', 'challenge': CHALLENGE})
        self.assertEqual(Escrow.objects.get(deal=self.deal).status, 'pending')
        self.assertEqual(Payment.objects.get(kind='collection').status, 'failed')

    def test_failed_event(self):
        self.fund()
        self.webhook({'invoice_id': 'INV1', 'state': 'FAILED', 'failed_reason': 'Cancelled by user', 'challenge': CHALLENGE})
        payment = Payment.objects.get(kind='collection')
        self.assertEqual((payment.status, payment.failed_reason), ('failed', 'Cancelled by user'))

    def test_status_poll_asks_intasend_server_side(self):
        self.fund()
        self.gateway.collection_status.return_value = {'invoice': {'invoice_id': 'INV1', 'state': 'COMPLETE', 'value': 1000}}
        res = self.client.get(self.url('payment-status'))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['escrow']['status'], 'funded')

    def test_status_preview_before_funding_and_outsider_blocked(self):
        self.login(self.creator)
        res = self.client.get(self.url('payment-status'))
        self.assertEqual(res.data['preview']['creator_amount'], Decimal('920.00'))
        self.login(self.other_brand)
        self.assertEqual(self.client.get(self.url('payment-status')).status_code, 403)


class ApproveReleaseTests(EscrowTestData):

    def test_cannot_approve_unfunded(self):
        self.fund()
        self.assertEqual(self.client.post(self.url('approve')).status_code, 400)
        self.gateway.send_mpesa.assert_not_called()

    def test_approve_pays_92_percent_and_books_fee(self):
        self.funded()
        self.login(self.brand)
        res = self.client.post(self.url('approve'))
        self.assertEqual(res.status_code, 200)
        escrow = Escrow.objects.get(deal=self.deal)
        self.assertEqual(escrow.status, 'released')
        payout = escrow.payments.get(kind='payout')
        self.assertEqual((payout.amount, payout.phone, payout.tracking_id), (Decimal('920.00'), '254700000001', 'TRK1'))
        self.assertEqual(escrow.payments.get(kind='fee').amount, Decimal('80.00'))
        self.deal.refresh_from_db()
        self.assertEqual(self.deal.status, 'completed')
        self.assertEqual(self.gateway.send_mpesa.call_args.kwargs['amount'], Decimal('920.00'))

    def test_double_release_pays_once(self):
        self.funded()
        self.login(self.brand)
        self.client.post(self.url('approve'))
        self.assertEqual(self.client.post(self.url('approve')).status_code, 400)
        self.login(self.admin)
        self.assertEqual(self.client.post(f'/api/admin/deals/{self.deal.id}/release/').status_code, 400)
        self.assertEqual(self.gateway.send_mpesa.call_count, 1)
        self.assertEqual(Payment.objects.filter(kind='payout').count(), 1)

    def test_other_brand_cannot_approve(self):
        self.funded()
        self.login(self.other_brand)
        self.assertEqual(self.client.post(self.url('approve')).status_code, 403)
        self.assertEqual(Escrow.objects.get(deal=self.deal).status, 'funded')

    def test_missing_creator_phone_rolls_back(self):
        self.funded()
        self.creator_profile.mpesa_phone = None
        self.creator_profile.save()
        self.login(self.brand)
        self.assertEqual(self.client.post(self.url('approve')).status_code, 400)
        self.assertEqual(Escrow.objects.get(deal=self.deal).status, 'funded')
        self.assertFalse(Payment.objects.filter(kind__in=['payout', 'fee']).exists())

    def test_failed_send_is_recorded_for_admin(self):
        self.funded()
        self.gateway.send_mpesa.side_effect = IntaSendError('B2C down')
        self.login(self.brand)
        self.client.post(self.url('approve'))
        payout = Payment.objects.get(kind='payout')
        self.assertEqual(payout.status, 'failed')
        self.login(self.admin)
        self.assertEqual(self.client.get('/api/admin/escrows/').data['totals']['failed_payouts'], 1)

    def test_payout_webhook_completes_and_is_idempotent(self):
        self.funded()
        self.login(self.brand)
        self.client.post(self.url('approve'))
        body = {'tracking_id': 'TRK1', 'status': 'Completed', 'status_code': 'BC100', 'challenge': CHALLENGE}
        self.webhook(body)
        self.webhook({**body, 'status': 'Failed', 'status_code': 'BF102'})  # a late contradicting event is ignored
        self.assertEqual(Payment.objects.get(kind='payout').status, 'completed')


class DisputeTests(EscrowTestData):

    def test_creator_opens_dispute_and_brand_can_no_longer_approve(self):
        self.funded()
        self.login(self.creator)
        res = self.client.post(self.url('dispute'), {'reason': 'Brand stopped replying after delivery'}, format='json')
        self.assertEqual(res.status_code, 201)
        self.deal.refresh_from_db()
        self.assertEqual(self.deal.status, 'disputed')
        self.assertEqual(self.client.post(self.url('dispute'), {'reason': 'Second dispute attempt here'}, format='json').status_code, 400)
        self.login(self.brand)
        self.assertEqual(self.client.post(self.url('approve')).status_code, 400)

    def test_outsider_and_unfunded_cannot_dispute(self):
        self.login(self.other_brand)
        self.assertEqual(self.client.post(self.url('dispute'), {'reason': 'Not my deal at all'}, format='json').status_code, 403)
        self.login(self.brand)
        self.assertEqual(self.client.post(self.url('dispute'), {'reason': 'Nothing funded yet'}, format='json').status_code, 400)

    def test_admin_refund_resolves_dispute(self):
        self.funded()
        self.login(self.brand)
        self.client.post(self.url('dispute'), {'reason': 'Creator never delivered the videos'}, format='json')
        dispute = Dispute.objects.get()
        self.login(self.admin)
        res = self.client.post(f'/api/admin/disputes/{dispute.id}/resolve/', {'decision': 'refund', 'note': 'No delivery shown in chat'}, format='json')
        self.assertEqual(res.status_code, 200)
        dispute.refresh_from_db()
        self.assertEqual((dispute.status, dispute.resolved_by, dispute.admin_note), ('resolved_refund', self.admin, 'No delivery shown in chat'))
        refund = Payment.objects.get(kind='refund')
        self.assertEqual((refund.amount, refund.phone), (Decimal('1000.00'), '254711111111'))
        self.assertEqual(Escrow.objects.get(deal=self.deal).status, 'refunded')
        self.deal.refresh_from_db()
        self.assertEqual(self.deal.status, 'cancelled')
        # refunded money can't then be released
        self.assertEqual(self.client.post(f'/api/admin/deals/{self.deal.id}/release/').status_code, 400)

    def test_admin_release_resolves_dispute(self):
        self.funded()
        self.login(self.creator)
        self.client.post(self.url('dispute'), {'reason': 'Work delivered, no approval'}, format='json')
        self.login(self.admin)
        res = self.client.post(f'/api/admin/disputes/{Dispute.objects.get().id}/resolve/', {'decision': 'release', 'note': 'Delivery confirmed in chat'}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(Dispute.objects.get().status, 'resolved_release')
        self.assertEqual(Payment.objects.get(kind='payout').amount, Decimal('920.00'))


class AdminAccessTests(EscrowTestData):

    def test_non_admins_are_blocked_everywhere(self):
        urls = ['/api/admin/escrows/', '/api/admin/disputes/', '/api/admin/payouts/']
        for user in (self.brand, self.creator):
            self.login(user)
            for u in urls:
                self.assertEqual(self.client.get(u).status_code, 403, u)
            self.assertEqual(self.client.post(f'/api/admin/deals/{self.deal.id}/refund/').status_code, 403)

    def test_totals_and_filters(self):
        self.funded()
        self.login(self.admin)
        res = self.client.get('/api/admin/escrows/?status=funded')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['totals']['locked'], Decimal('1000.00'))
        self.assertEqual(len(res.data['escrows']), 1)
        self.assertEqual(self.client.get('/api/admin/escrows/?status=bogus').status_code, 400)

    def test_payouts_page_survives_intasend_outage(self):
        self.gateway.wallet_balances.side_effect = IntaSendError('down')
        self.login(self.admin)
        res = self.client.get('/api/admin/payouts/')
        self.assertEqual(res.status_code, 200)
        self.assertIsNotNone(res.data['wallet_error'])


class EscrowInProfileAndDealListTests(EscrowTestData):

    def test_creator_saves_mpesa_number_normalised(self):
        self.login(self.creator)
        res = self.client.patch('/api/profile/update', {'mpesa_phone': '0722 000 111'}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['profile']['mpesa_phone'], '254722000111')

    def test_bad_number_saves_nothing(self):
        self.login(self.creator)
        res = self.client.patch('/api/profile/update', {'mpesa_phone': '999', 'bio': 'changed bio'}, format='json')
        self.assertEqual(res.status_code, 400)
        self.creator_profile.refresh_from_db()
        self.assertNotEqual(self.creator_profile.bio, 'changed bio')
        self.assertEqual(self.creator_profile.mpesa_phone, '254700000001')

    def test_deal_lists_show_escrow_status(self):
        self.login(self.brand)
        res = self.client.get('/api/deal/brand')
        self.assertEqual(res.status_code, 200, res.data)
        self.assertIsNone(res.data['Deals'][0]['escrow_status'])
        self.funded()
        self.login(self.brand)  # the webhook helper clears cookies
        self.assertEqual(self.client.get('/api/deal/brand').data['Deals'][0]['escrow_status'], 'funded')
        self.login(self.creator)
        self.assertEqual(self.client.get('/api/deal/creator').data['Deals'][0]['escrow_status'], 'funded')


class MyPaymentsTests(EscrowTestData):

    def test_brand_sees_own_deals_stats_and_collections(self):
        self.funded()
        self.login(self.brand)
        res = self.client.get('/api/payments/mine/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['stats']['held'], Decimal('1000.00'))
        self.assertEqual(res.data['deals'][0]['escrow_status'], 'funded')
        self.assertEqual([t['kind'] for t in res.data['transactions']], ['collection'])

    def test_creator_sees_payouts_only_and_other_brand_sees_nothing(self):
        self.funded()
        self.login(self.brand)
        self.client.post(self.url('approve'))
        self.login(self.creator)
        res = self.client.get('/api/payments/mine/')
        self.assertEqual([t['kind'] for t in res.data['transactions']], ['payout'])
        self.assertEqual(res.data['stats']['pending_payout'], Decimal('920.00'))
        self.assertEqual(res.data['mpesa_phone'], '254700000001')
        self.login(self.other_brand)
        self.assertEqual(self.client.get('/api/payments/mine/').data['deals'], [])

    def test_admin_has_no_personal_payments(self):
        self.login(self.admin)
        self.assertEqual(self.client.get('/api/payments/mine/').status_code, 403)



class FundDealPhoneFormatTests(EscrowTestData):
    """ regression: "Fund via M-PESA says invalid" """

    def post_phone(self, raw):
        self.login(self.brand)
        return self.client.post(self.url('fund'), {'phone': raw}, format='json')

    def test_accepted_formats_reach_intasend_normalised(self):
        cases = {'0712345678': '254712345678', '0712 345 678': '254712345678', '0712-345-678': '254712345678',
                 '+254712345678': '254712345678', '+254 712 345 678': '254712345678', '254712345678': '254712345678',
                 '712345678': '254712345678', '0112345678': '254112345678', '112345678': '254112345678'}
        for raw, expected in cases.items():
            with self.subTest(raw=raw):
                Payment.objects.all().delete()  # skip the 2-minute retry guard between cases
                res = self.post_phone(raw)
                self.assertEqual(res.status_code, 202, res.content)
                self.assertEqual(self.gateway.stk_push.call_args.kwargs['phone'], expected)

    def test_rejected_formats_say_why(self):
        for raw in ['', '12345', '0812345678', '071234567', '07123456789', '2547123456789', '+1712345678', '07l2345678']:
            with self.subTest(raw=raw):
                res = self.post_phone(raw)
                self.assertEqual(res.status_code, 400)
                self.assertIn('phone', res.json()['details'])
                # the top-level error carries the real reason, not a generic "Invalid input."
                self.assertTrue(res.json()['error'].startswith('Phone: '), res.json()['error'])
        self.gateway.stk_push.assert_not_called()
        self.assertFalse(Payment.objects.exists())

    @override_settings(INTASEND_SECRET_KEY=None, INTASEND_PUBLISHABLE_KEY=None)
    def test_missing_intasend_keys_is_503_and_leaves_no_payment_blocking_retries(self):
        patch.stopall()  # use the real IntaSendService so its config check runs (it raises before any network)
        for _ in range(2):
            res = self.post_phone('0712345678')
            self.assertEqual(res.status_code, 503)
            self.assertIn('not set up', res.json()['error'])
        self.assertFalse(Payment.objects.exists())


class RejectProposalViewTests(BrandTestData):

    def setUp(self):
        super().setUp()
        self.proposal = Proposals.objects.create(request=self.open_request, creator=self.creator_profile, delivery_days=4, proposed_price=Decimal('750.00'))
        self.url = f'/api/proposals/{self.proposal.id}/reject/'

    def test_brand_declines_pending_proposal(self):
        self.login(self.brand)
        res = self.client.post(self.url, format='json')
        self.assertEqual(res.status_code, 200)
        self.proposal.refresh_from_db()
        self.assertEqual(self.proposal.status, 'rejected')
        self.assertFalse(Deals.objects.filter(proposal=self.proposal).exists())

    def test_cannot_decline_twice_or_after_accept(self):
        self.login(self.brand)
        self.client.post(self.url, format='json')
        res = self.client.post(self.url, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.data['error'], 'This proposal is already rejected')

    def test_other_brand_and_creator_cannot_decline(self):
        other = customUsersData.objects.create_user('other@test.com', 'brand', username='Other')
        self.login(other)
        self.assertEqual(self.client.post(self.url, format='json').status_code, 403)
        self.login(self.creator)
        self.assertEqual(self.client.post(self.url, format='json').status_code, 403)
        self.proposal.refresh_from_db()
        self.assertEqual(self.proposal.status, 'pending')


class BrandProposalListViewTests(BrandTestData):

    def setUp(self):
        super().setUp()
        second = Requests.objects.get(title='Second video')
        Proposals.objects.create(request=self.open_request, creator=self.creator_profile, delivery_days=4, proposed_price=Decimal('750.00'))
        Proposals.objects.create(request=second, creator=self.creator_profile, delivery_days=2, proposed_price=Decimal('500.00'), status='rejected')

    def test_lists_all_and_filters_by_status(self):
        self.login(self.brand)
        self.assertEqual(len(self.client.get('/api/proposals/brand/').data['data']), 2)
        pending = self.client.get('/api/proposals/brand/?status=pending').data['data']
        self.assertEqual([p['title'] for p in pending], ['Launch video'])
        self.assertEqual(self.client.get('/api/proposals/brand/?status=bogus').status_code, 400)

    def test_other_brand_sees_none_and_creator_blocked(self):
        other = customUsersData.objects.create_user('other@test.com', 'brand', username='Other')
        self.login(other)
        self.assertEqual(self.client.get('/api/proposals/brand/').data['data'], [])
        self.login(self.creator)
        self.assertEqual(self.client.get('/api/proposals/brand/').status_code, 403)


class BrandProposalPagingTests(BrandTestData):
    """ ?page / ?page_size / ?request on GET api/proposals/brand/ """

    URL = '/api/proposals/brand/'

    def setUp(self):
        super().setUp()
        self.second = Requests.objects.get(title='Second video')
        # 12 proposals: 5 rejected on Launch video, then 7 pending on Second video (all pending must lead)
        for i in range(5):
            creator = customUsersData.objects.create_user(f'r{i}@test.com', 'creator', username=f'R{i}')
            Proposals.objects.create(request=self.open_request, creator=Profiles.objects.create(usersdata=creator),
                                     delivery_days=2, proposed_price=Decimal('10.00'), status='rejected')
        for i in range(7):
            creator = customUsersData.objects.create_user(f'p{i}@test.com', 'creator', username=f'P{i}')
            Proposals.objects.create(request=self.second, creator=Profiles.objects.create(usersdata=creator),
                                     delivery_days=2, proposed_price=Decimal('10.00'))
        self.login(self.brand)

    def test_without_page_keeps_the_old_shape(self):
        res = self.client.get(self.URL)
        self.assertEqual(set(res.data.keys()), {'data'})
        self.assertEqual(len(res.data['data']), 12)

    def test_pages_with_meta_and_pending_first(self):
        first = self.client.get(self.URL, {'page': 1, 'page_size': 5}).data
        self.assertEqual((first['count'], first['page'], first['page_size'], first['total_pages']), (12, 1, 5, 3))
        self.assertEqual([p['status'] for p in first['data']], ['pending'] * 5)
        second = self.client.get(self.URL, {'page': 2, 'page_size': 5}).data
        self.assertEqual([p['status'] for p in second['data']], ['pending', 'pending', 'rejected', 'rejected', 'rejected'])
        last = self.client.get(self.URL, {'page': 3, 'page_size': 5}).data
        self.assertEqual(len(last['data']), 2)
        ids = [p['id'] for page in (first, second, last) for p in page['data']]
        self.assertEqual(len(set(ids)), 12)

    def test_default_and_max_page_size(self):
        self.assertEqual(self.client.get(self.URL, {'page': 1}).data['page_size'], 10)
        big = self.client.get(self.URL, {'page': 1, 'page_size': 500}).data
        self.assertEqual((big['page_size'], len(big['data']), big['total_pages']), (50, 12, 1))

    def test_page_past_the_end_returns_last_page(self):
        res = self.client.get(self.URL, {'page': 99, 'page_size': 5})
        self.assertEqual(res.status_code, 200)
        self.assertEqual((res.data['page'], len(res.data['data'])), (3, 2))

    def test_invalid_page_values_are_400(self):
        for params in ({'page': 0}, {'page': -1}, {'page': 'abc'}, {'page': ''}, {'page': 1, 'page_size': 0}, {'page': 1, 'page_size': 'x'}):
            self.assertEqual(self.client.get(self.URL, params).status_code, 400, params)

    def test_empty_list_has_one_page(self):
        other = customUsersData.objects.create_user('other@test.com', 'brand', username='Other')
        self.login(other)
        res = self.client.get(self.URL, {'page': 1}).data
        self.assertEqual((res['data'], res['count'], res['page'], res['total_pages']), ([], 0, 1, 1))

    def test_request_filter_by_id_or_title_with_status_and_paging(self):
        by_id = self.client.get(self.URL, {'request': str(self.open_request.id)}).data['data']
        self.assertEqual((len(by_id), {p['title'] for p in by_id}), (5, {'Launch video'}))
        by_title = self.client.get(self.URL, {'request': 'Second video'}).data['data']
        self.assertEqual(len(by_title), 7)
        paged = self.client.get(self.URL, {'request': str(self.second.id), 'status': 'pending', 'page': 2, 'page_size': 5}).data
        self.assertEqual((paged['count'], len(paged['data'])), (7, 2))
        self.assertEqual(self.client.get(self.URL, {'request': str(self.open_request.id), 'status': 'pending'}).data['data'], [])

    def test_request_filter_cannot_reach_another_brands_request(self):
        other = customUsersData.objects.create_user('other@test.com', 'brand', username='Other')
        self.login(other)
        res = self.client.get(self.URL, {'request': str(self.second.id), 'page': 1}).data
        self.assertEqual((res['data'], res['count']), ([], 0))

    def test_creator_blocked_from_paged_list(self):
        self.login(self.creator)
        self.assertEqual(self.client.get(self.URL, {'page': 1}).status_code, 403)


class DealChatAndAdminChatTests(EscrowTestData):

    def test_creator_on_deal_opens_same_chat_as_brand(self):
        self.login(self.creator)
        res = self.client.post('/api/conversations/from-deal/', {'deal_id': str(self.deal.id)}, format='json')
        self.assertEqual(res.status_code, 200)
        self.login(self.brand)
        again = self.client.post('/api/conversations/from-deal/', {'deal_id': str(self.deal.id)}, format='json')
        self.assertEqual(again.data['data']['id'], res.data['data']['id'])
        self.assertEqual(Conversations.objects.get(pk=res.data['data']['id']).deal, self.deal)

    def test_outsider_cannot_open_deal_chat(self):
        outsider = customUsersData.objects.create_user('c2@test.com', 'creator', username='C2')
        Profiles.objects.create(usersdata=outsider)
        self.login(outsider)
        self.assertEqual(self.client.post('/api/conversations/from-deal/', {'deal_id': str(self.deal.id)}, format='json').status_code, 403)
        self.login(self.other_brand)
        self.assertEqual(self.client.post('/api/conversations/from-deal/', {'deal_id': str(self.deal.id)}, format='json').status_code, 403)

    def test_admin_reads_chat_read_only_and_others_blocked(self):
        conv = Conversations.objects.create(brand=self.brand, creator=self.creator_profile, deal=self.deal)
        Messages.objects.create(conversation=conv, sender=self.creator, message='Delivered the video')
        url = f'/api/admin/conversations/{conv.id}/messages/'
        self.login(self.admin)
        res = self.client.get(url)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['data']['creator'], 'Test Creator')
        self.assertEqual([m['message'] for m in res.data['data']['messages']], ['Delivered the video'])
        self.assertEqual(self.client.post(url, {'message': 'hi'}, format='json').status_code, 405)
        for user in (self.brand, self.creator):
            self.login(user)
            self.assertEqual(self.client.get(url).status_code, 403)


@override_settings(CHANNEL_LAYERS={'default': {'BACKEND': 'channels.layers.InMemoryChannelLayer'}})
class InviteCreatorViewTests(BrandTestData):

    def url(self, req):
        return f'/api/requests/{req.id}/invite/'

    def test_invite_saves_chat_message_and_notification(self):
        self.login(self.brand)
        res = self.client.post(self.url(self.open_request), {'creator_id': str(self.creator.id)}, format='json')
        self.assertEqual(res.status_code, 201)
        conv = Conversations.objects.get(pk=res.data['data']['conversation_id'])
        self.assertEqual((conv.brand, conv.creator), (self.brand, self.creator_profile))
        msg = Messages.objects.get(conversation=conv)
        self.assertEqual(msg.sender, self.brand)
        self.assertIn('"Launch video"', msg.message)
        self.assertTrue(Notifications.objects.filter(user=self.creator, conversation=conv, is_read=False).exists())

    def test_rules(self):
        self.login(self.brand)
        body = {'creator_id': str(self.creator.id)}
        self.assertEqual(self.client.post(self.url(self.closed_request), body, format='json').status_code, 400)
        Proposals.objects.create(request=self.open_request, creator=self.creator_profile, delivery_days=4, proposed_price=Decimal('750.00'))
        self.assertEqual(self.client.post(self.url(self.open_request), body, format='json').status_code, 400)
        other = customUsersData.objects.create_user('other@test.com', 'brand', username='Other')
        self.login(other)
        self.assertEqual(self.client.post(self.url(self.open_request), body, format='json').status_code, 404)
        self.login(self.creator)
        self.assertEqual(self.client.post(self.url(self.open_request), body, format='json').status_code, 403)
        self.assertFalse(Messages.objects.exists())


class BrandRequestListTests(BrandTestData):

    def test_brand_lists_own_requests_filtered(self):
        self.login(self.brand)
        res = self.client.get('/api/request/brand?status=open')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(sorted(r['title'] for r in res.data['requests']), ['Launch video', 'Second video'])
        self.assertEqual(len(self.client.get('/api/request/brand').data['requests']), 3)
        self.assertEqual(self.client.get('/api/request/brand?status=bogus').status_code, 400)
        self.login(self.creator)
        self.assertEqual(self.client.get('/api/request/brand').status_code, 403)


class BrandRequestErrorShapeTests(BrandTestData):
    """ POST api/request/brand 400s use the standard {success, error, details} shape from custom_exception_handler """
    url = '/api/request/brand'

    def test_missing_amount_uses_standard_error_shape(self):
        self.login(self.brand)
        res = self.client.post(self.url, {'title': 'No amount'}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIs(res.data['success'], False)
        self.assertIsInstance(res.data['error'], str)
        self.assertEqual(res.data['error'], 'Amount: This field is required.')
        self.assertIn('amount', res.data['details'])
        self.assertFalse(Requests.objects.filter(title='No amount').exists())


class MatchedCreatorsViewTests(BrandTestData):
    """ GET api/creators/matched/: brand only, ranked by shared specialities, ranking based on the caller's own tags """

    url = '/api/creators/matched/'

    def setUp(self):
        super().setUp()
        # creator shares Tech + Food (100%), half shares Food (50%), loner shares nothing (0%)
        ProfileSpeciality.objects.create(profile=self.creator_profile, speciality=self.tech)
        ProfileSpeciality.objects.create(profile=self.creator_profile, speciality=self.food)
        half = customUsersData.objects.create_user('half@test.com', 'creator', username='Half Match')
        ProfileSpeciality.objects.create(profile=Profiles.objects.create(usersdata=half), speciality=self.food)
        loner = customUsersData.objects.create_user('loner2@test.com', 'creator', username='Loner')
        Profiles.objects.create(usersdata=loner)

    def test_ranked_by_match(self):
        self.login(self.brand)
        res = self.client.get(self.url)
        self.assertEqual(res.status_code, 200)
        rows = [(c['username_profile'], c['match_percent']) for c in res.data['creators']]
        # Loner shares no speciality, so it isn't a match and isn't listed
        self.assertEqual(rows, [('Test Creator', 100), ('Half Match', 50)])

    def test_brand_sees_only_its_own_matches(self):
        other = customUsersData.objects.create_user('otherbrand@test.com', 'brand', username='Other Brand')
        ProfileSpeciality.objects.create(profile=Profiles.objects.create(usersdata=other), speciality=self.food)
        self.login(other)
        res = self.client.get(self.url)
        self.assertEqual(res.status_code, 200)
        names = [c['username_profile'] for c in res.data['creators']]
        # ranked by the other brand's single tag (Food): both Food creators at 100%, no brands listed
        self.assertEqual(len(names), 2)
        self.assertNotIn('Loner', names)
        self.assertEqual({c['match_percent'] for c in res.data['creators']}, {100})
        self.assertNotIn('Test Brand', names)

    def test_brand_only(self):
        self.assertIn(self.client.get(self.url).status_code, (401, 403))
        self.login(self.creator)
        self.assertEqual(self.client.get(self.url).status_code, 403)

    def test_dashboard_uses_same_ranking_and_caps_sections(self):
        for i in range(6):
            u = customUsersData.objects.create_user(f'extra{i}@test.com', 'creator', username=f'Extra {i}')
            ProfileSpeciality.objects.create(profile=Profiles.objects.create(usersdata=u), speciality=self.food)
            Requests.objects.create(brand=self.brand, title=f'Extra request {i}', amount=Decimal('10.00'), status='open')
            Proposals.objects.create(request=self.open_request, creator=Profiles.objects.get(usersdata=u), delivery_days=2, proposed_price=Decimal('10.00'))
        self.login(self.brand)
        dash = self.client.get('/api/dashboard/brand').data
        full = self.client.get(self.url).data['creators']
        self.assertEqual(dash['requests'], full[:5])
        self.assertEqual((len(dash['works']), len(dash['offers']), len(dash['requests'])), (5, 5, 5))
        self.assertEqual((dash['works_total'], dash['proposals_total'], dash['matches_total']), (9, 6, len(full)))
        self.assertEqual(len(full), 8)  # 2 original matches + 6 extras sharing Food; Loner (0%) excluded


from datetime import timedelta  # noqa: E402 - used by the classes below
from .models import NotificationPreference, CreatorsWorks, CreatorsWorkTags, OfferTags  # noqa: E402


class OfferEnquireViewTests(BrandTestData):
    """ POST api/offers/<id>/enquire/: brand messages the creator about an offer (no deal is created) """

    def setUp(self):
        super().setUp()
        cache.clear()  # start_chat throttle
        self.offer = Offers.objects.create(creator=self.creator_profile, title='60s TikTok review', amount=Decimal('1500.00'),
                                           delivery_days=3, status='active', content_type='video')
        self.url = f'/api/offers/{self.offer.id}/enquire/'

    def test_brand_enquiry_opens_chat_with_message_and_notification(self):
        self.login(self.brand)
        res = self.client.post(self.url, {'note': 'Can you start Monday?'}, format='json')
        self.assertEqual(res.status_code, 201)
        conv = Conversations.objects.get(brand=self.brand, creator=self.creator_profile)
        self.assertEqual(res.data['data']['conversation_id'], str(conv.id))
        msg = Messages.objects.get(conversation=conv)
        self.assertEqual(msg.sender, self.brand)
        self.assertEqual(msg.message, 'Hi Test Creator, we\'re interested in your offer "60s TikTok review" (KES 1,500, 3 days). Can you start Monday?')
        self.assertTrue(Notifications.objects.filter(user=self.creator, conversation=conv, type='new_message', is_read=False).exists())
        self.assertFalse(Deals.objects.exists())

    def test_reuses_existing_chat_and_note_is_optional(self):
        conv = Conversations.objects.create(brand=self.brand, creator=self.creator_profile)
        self.login(self.brand)
        res = self.client.post(self.url, {}, format='json')
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data['data']['conversation_id'], str(conv.id))
        self.assertEqual(Conversations.objects.count(), 1)
        self.assertTrue(Messages.objects.get(conversation=conv).message.endswith('(KES 1,500, 3 days).'))

    def test_inactive_offer_rejected(self):
        self.offer.status = 'paused'
        self.offer.save()
        self.login(self.brand)
        self.assertEqual(self.client.post(self.url, {}, format='json').status_code, 400)
        self.assertFalse(Messages.objects.exists())

    def test_unknown_offer_404(self):
        self.login(self.brand)
        self.assertEqual(self.client.post(f'/api/offers/{uuid.uuid4()}/enquire/', {}, format='json').status_code, 404)

    def test_note_too_long_rejected(self):
        self.login(self.brand)
        self.assertEqual(self.client.post(self.url, {'note': 'x' * 501}, format='json').status_code, 400)

    def test_brand_only(self):
        self.assertIn(self.client.post(self.url, {}, format='json').status_code, (401, 403))
        self.login(self.creator)
        self.assertEqual(self.client.post(self.url, {}, format='json').status_code, 403)

    def test_muted_creator_gets_message_but_no_notification(self):
        NotificationPreference.objects.create(user=self.creator, new_message=False)
        self.login(self.brand)
        self.assertEqual(self.client.post(self.url, {}, format='json').status_code, 201)
        self.assertEqual(Messages.objects.count(), 1)
        self.assertFalse(Notifications.objects.filter(user=self.creator).exists())


class MyWorksViewTests(BrandTestData):
    """ GET api/works/mine/: the creator's full portfolio """

    url = '/api/works/mine/'

    def test_creator_sees_only_own_works_newest_first_with_tags(self):
        other = Profiles.objects.create(usersdata=customUsersData.objects.create_user('c2@test.com', 'creator', username='C2'))
        CreatorsWorks.objects.create(creator=other, title='Not mine')
        old = CreatorsWorks.objects.create(creator=self.creator_profile, title='Old work', platform='TikTok')
        new = CreatorsWorks.objects.create(creator=self.creator_profile, title='New work', platform='Instagram')
        CreatorsWorks.objects.filter(pk=old.pk).update(created_at=new.created_at - timedelta(days=1))
        CreatorsWorkTags.objects.create(creator_work=new, tag=OfferTags.objects.create(name='beauty'))
        self.login(self.creator)
        res = self.client.get(self.url)
        self.assertEqual(res.status_code, 200)
        self.assertEqual([w['title'] for w in res.data['works']], ['New work', 'Old work'])
        self.assertEqual(res.data['works'][0]['tags'], ['beauty'])

    def test_empty_portfolio(self):
        self.login(self.creator)
        self.assertEqual(self.client.get(self.url).data, {'works': []})

    def test_creator_only(self):
        self.assertIn(self.client.get(self.url).status_code, (401, 403))
        self.login(self.brand)
        self.assertEqual(self.client.get(self.url).status_code, 403)


class NotificationPreferenceViewTests(BrandTestData):
    """ GET/PATCH api/notifications/preferences/ """

    url = '/api/notifications/preferences/'
    defaults = {'new_matched_request': True, 'new_message': True, 'deal_status_update': True,
                'payment_received': False, 'weekly_digest': False, 'product_updates': False}

    def test_defaults_without_row(self):
        self.login(self.creator)
        res = self.client.get(self.url)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['preferences'], self.defaults)
        self.assertFalse(NotificationPreference.objects.exists())

    def test_patch_creates_then_updates_own_row(self):
        self.login(self.brand)
        res = self.client.patch(self.url, {'new_message': False}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['preferences'], {**self.defaults, 'new_message': False})
        res = self.client.patch(self.url, {'weekly_digest': True}, format='json')
        self.assertEqual(res.data['preferences'], {**self.defaults, 'new_message': False, 'weekly_digest': True})
        self.assertEqual(NotificationPreference.objects.get().user, self.brand)
        self.login(self.creator)
        self.assertEqual(self.client.get(self.url).data['preferences'], self.defaults)

    def test_rejects_unknown_and_non_boolean(self):
        self.login(self.creator)
        self.assertEqual(self.client.patch(self.url, {'sms': True}, format='json').status_code, 400)
        self.assertEqual(self.client.patch(self.url, {'new_message': 'maybe'}, format='json').status_code, 400)
        self.assertEqual(self.client.patch(self.url, [True], format='json').status_code, 400)
        self.assertFalse(NotificationPreference.objects.exists())

    def test_requires_login(self):
        self.assertIn(self.client.get(self.url).status_code, (401, 403))
        self.assertIn(self.client.patch(self.url, {'new_message': False}, format='json').status_code, (401, 403))


class ConversationListDealLinkTests(BrandTestData):
    """ api/conversations/mine/ additive fields used by the chat '...' menu """

    def test_includes_deal_and_brand_ids(self):
        Conversations.objects.create(brand=self.brand, creator=self.creator_profile)
        self.login(self.creator)
        row = self.client.get('/api/conversations/mine/').data['data'][0]
        self.assertEqual((row['deal_id'], row['brand_id']), (None, str(self.brand.id)))


class DashboardRequestProposalCountTests(BrandTestData):

    def test_dashboard_counts_all_proposals_like_request_list(self):
        other = customUsersData.objects.create_user('c3@test.com', 'creator', username='C3')
        Proposals.objects.create(request=self.open_request, creator=self.creator_profile, delivery_days=2, proposed_price=Decimal('10.00'))
        Proposals.objects.create(request=self.open_request, creator=Profiles.objects.create(usersdata=other), delivery_days=2,
                                 proposed_price=Decimal('10.00'), status='rejected')
        self.login(self.brand)
        dash = {w['title']: w['num_proposals'] for w in self.client.get('/api/dashboard/brand').data['works']}
        listed = {r['title']: r['num_proposals'] for r in self.client.get('/api/request/brand').data['requests']}
        self.assertEqual(dash['Launch video'], 2)
        self.assertEqual(listed['Launch video'], 2)


class ProposalsPendingFirstTests(BrandTestData):

    def test_pending_first_on_dashboard_and_full_list(self):
        newer = customUsersData.objects.create_user('c4@test.com', 'creator', username='C4')
        # older pending, newer rejected: pending must still come first
        Proposals.objects.create(request=self.open_request, creator=self.creator_profile, delivery_days=2, proposed_price=Decimal('10.00'))
        Proposals.objects.create(request=self.open_request, creator=Profiles.objects.create(usersdata=newer), delivery_days=2,
                                 proposed_price=Decimal('10.00'), status='rejected')
        self.login(self.brand)
        self.assertEqual([p['status'] for p in self.client.get('/api/proposals/brand/').data['data']], ['pending', 'rejected'])
        self.assertEqual([p['status'] for p in self.client.get('/api/dashboard/brand').data['offers']], ['pending', 'rejected'])


class BrandProposalSearchTests(BrandTestData):

    def setUp(self):
        super().setUp()
        second = Requests.objects.get(title='Second video')
        other = customUsersData.objects.create_user('c5@test.com', 'creator', username='Zara Films')
        Proposals.objects.create(request=self.open_request, creator=self.creator_profile, delivery_days=2, proposed_price=Decimal('10.00'))
        Proposals.objects.create(request=second, creator=Profiles.objects.create(usersdata=other), delivery_days=2, proposed_price=Decimal('10.00'))

    def search(self, q, **extra):
        return self.client.get('/api/proposals/brand/', {'q': q, 'page': 1, **extra}).data

    def test_matches_creator_or_request_title_case_insensitive(self):
        self.login(self.brand)
        self.assertEqual([p['username'] for p in self.search('zara')['data']], ['Zara Films'])
        self.assertEqual([p['title'] for p in self.search('LAUNCH')['data']], ['Launch video'])
        self.assertEqual(self.search('video')['count'], 2)
        self.assertEqual(self.search('  ')['count'], 2)  # blank search = no filter

    def test_no_match_still_returns_paging_info(self):
        self.login(self.brand)
        res = self.search('nothing-like-this')
        self.assertEqual((res['data'], res['count'], res['page'], res['total_pages']), ([], 0, 1, 1))

    def test_search_combines_with_status_and_stays_in_own_brand(self):
        self.login(self.brand)
        self.assertEqual(self.search('zara', status='rejected')['count'], 0)
        other_brand = customUsersData.objects.create_user('ob@test.com', 'brand', username='OB')
        self.login(other_brand)
        self.assertEqual(self.search('zara')['count'], 0)


class BrandDealCreatorNameTests(EscrowTestData):

    def test_brand_deal_list_names_the_creator(self):
        self.login(self.brand)
        res = self.client.get('/api/deal/brand')
        self.assertEqual(res.status_code, 200)
        deal = res.data['Deals'][0]
        self.assertEqual(deal['creator_username'], 'Test Creator')
        self.assertEqual(deal['brand_username'], 'Test Brand')  # unchanged


class EventNotificationTests(EscrowTestData):
    """ Settings > Notifications toggles drive real notifications (proposals, deals, payments, matched requests) """

    def types_for(self, user):
        return list(Notifications.objects.filter(user=user).order_by('created_at').values_list('type', flat=True))

    def test_proposal_flow_notifies_the_other_party(self):
        second = Requests.objects.get(title='Second video')
        self.login(self.creator)
        res = self.client.post('/api/proposals/', {'request_id': str(second.id), 'proposed_price': '900.00', 'delivery_days': 3}, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(self.types_for(self.brand), ['new_proposal'])

        self.login(self.brand)
        self.assertEqual(self.client.post(f"/api/proposals/{res.data['data']['id']}/reject/").status_code, 200)
        self.assertEqual(self.types_for(self.creator), ['proposal_rejected'])

    def test_accepting_a_proposal_notifies_the_creator(self):
        proposal = Proposals.objects.create(request=Requests.objects.get(title='Second video'), creator=self.creator_profile,
                                            delivery_days=2, proposed_price=Decimal('500.00'))
        self.login(self.brand)
        self.assertEqual(self.client.post(f'/api/proposals/{proposal.id}/accept/').status_code, 200)
        note = Notifications.objects.get(user=self.creator)
        self.assertEqual(note.type, 'proposal_accepted')
        self.assertIn('Second video', note.message)

    def test_toggle_off_means_no_notification(self):
        NotificationPreference.objects.create(user=self.creator, deal_status_update=False)
        proposal = Proposals.objects.create(request=Requests.objects.get(title='Second video'), creator=self.creator_profile,
                                            delivery_days=2, proposed_price=Decimal('500.00'))
        self.login(self.brand)
        self.client.post(f'/api/proposals/{proposal.id}/reject/')
        self.assertEqual(self.types_for(self.creator), [])

    def test_escrow_funded_released_and_paid_out(self):
        self.funded()
        self.assertEqual(self.types_for(self.creator), ['deal_started'])
        self.login(self.brand)
        self.client.post(self.url('approve'))
        self.assertEqual(self.types_for(self.creator), ['deal_started', 'deal_completed'])
        # payment_received is off by default; once on, the completed payout lands in the bell
        NotificationPreference.objects.create(user=self.creator, payment_received=True)
        self.webhook({'tracking_id': 'TRK1', 'status': 'Completed', 'status_code': 'BC100', 'challenge': CHALLENGE})
        self.assertEqual(self.types_for(self.creator)[-1], 'payment_received')
        self.assertIn('KES 920', Notifications.objects.get(user=self.creator, type='payment_received').message)
        self.assertEqual(self.types_for(self.brand), [])  # the brand did the approving itself

    def test_new_request_notifies_only_matching_creators(self):
        ProfileSpeciality.objects.create(profile=self.creator_profile, speciality=self.tech)  # shares Tech with the brand
        outsider = customUsersData.objects.create_user('outsider@test.com', 'creator', username='Outsider')
        outsider_profile = Profiles.objects.create(usersdata=outsider)
        ProfileSpeciality.objects.create(profile=outsider_profile, speciality=Speciality.objects.create(speciality_name='Gaming'))
        self.login(self.brand)
        res = self.client.post('/api/request/brand', {'title': 'New gadget', 'amount': '5000.00', 'platform': 'tiktok', 'tags': ['Tech']}, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(self.types_for(self.creator), ['new_matched_request'])
        self.assertEqual(self.types_for(outsider), [])

    def test_list_count_and_mark_read(self):
        a = Notifications.objects.create(user=self.creator, type='deal_started', title='A', message='a')
        Notifications.objects.create(user=self.creator, type='new_message', title='B', message='b')
        Notifications.objects.create(user=self.brand, type='new_proposal', title='C', message='c')
        self.login(self.creator)
        res = self.client.get('/api/notifications/')
        self.assertEqual(res.data['unread'], 2)
        self.assertEqual(len(res.data['data']), 2)  # never another user's
        self.assertEqual(self.client.get('/api/notifications/unread-count/').data['count'], 2)  # counts every type now

        self.assertEqual(self.client.post('/api/notifications/read/', {'ids': [str(a.id)]}, format='json').data['unread'], 1)
        self.assertEqual(self.client.post('/api/notifications/read/', {'ids': 'x'}, format='json').status_code, 400)
        self.assertEqual(self.client.post('/api/notifications/read/', {}, format='json').data['unread'], 0)
        self.assertEqual(Notifications.objects.filter(user=self.brand, is_read=False).count(), 1)  # untouched


from .models import DealDeliverable  # noqa: E402


@override_settings(MINIO_SIGN_URL='http://minio:9000', MINIO_PUBLIC_URL='http://localhost:9000', MINIO_BUCKET='bucket',
                   MINIO_ACCESS_KEY='k', MINIO_SECRET_ACCESS_KEY='s')
class DealDeliverableTests(EscrowTestData):
    """ creators attach links/files to a deal; progress follows real events: agreed -> funded -> delivered -> paid """

    def setUp(self):
        super().setUp()
        self.s3 = MagicMock()
        self.s3.generate_presigned_url.return_value = 'http://minio:9000/bucket/x?sig=1'
        patcher = patch('creatorapp.deliverables.boto3.client', return_value=self.s3)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.list_url = f'/api/deals/{self.deal.id}/deliverables/'

    def add_link(self, url='https://instagram.com/reel/abc', **extra):
        self.login(self.creator)
        return self.client.post(self.list_url, {'kind': 'link', 'url': url, **extra}, format='json')

    def progress(self, user):
        self.login(user)
        return self.client.get(self.list_url).data['progress']

    def test_progress_moves_with_real_events(self):
        self.assertEqual(self.progress(self.brand)['percent'], 25)            # agreed
        self.funded()
        self.assertEqual(self.progress(self.brand)['percent'], 50)            # money locked
        self.assertEqual(self.add_link(note='Final cut').status_code, 201)
        self.assertEqual(self.progress(self.brand)['percent'], 75)            # work delivered
        self.login(self.brand)
        self.client.post(self.url('approve'))
        self.assertEqual(self.progress(self.creator)['percent'], 100)         # approved & paid

    def test_deal_lists_include_progress_and_count(self):
        self.add_link()
        for user, url in ((self.creator, '/api/deal/creator'), (self.brand, '/api/deal/brand')):
            self.login(user)
            deal = self.client.get(url).data['Deals'][0]
            self.assertEqual(deal['deliverables_count'], 1)
            self.assertEqual(deal['progress']['percent'], 50)  # agreed + delivered, not funded yet

    def test_only_the_deals_creator_can_add_and_only_parties_can_see(self):
        self.login(self.brand)
        self.assertEqual(self.client.post(self.list_url, {'kind': 'link', 'url': 'https://x.com/a'}, format='json').status_code, 403)
        outsider = customUsersData.objects.create_user('out@test.com', 'creator', username='Out')
        self.login(outsider)
        self.assertEqual(self.client.get(self.list_url).status_code, 403)
        self.login(self.admin)
        self.assertEqual(self.client.get(self.list_url).status_code, 200)

    def test_link_validation_and_closed_deals(self):
        self.assertEqual(self.add_link(url='javascript:alert(1)').status_code, 400)
        self.assertEqual(self.add_link(url='ftp://files.test/a.mp4').status_code, 400)
        self.login(self.creator)
        self.assertEqual(self.client.post(self.list_url, {'kind': 'link'}, format='json').status_code, 400)
        Deals.objects.filter(pk=self.deal.pk).update(status='completed')
        res = self.add_link()
        self.assertEqual(res.status_code, 400)
        self.assertIn('completed', res.data['error'])

    def test_brand_is_notified(self):
        self.add_link()
        self.assertEqual(list(Notifications.objects.filter(user=self.brand).values_list('type', flat=True)), ['deliverable_submitted'])

    def test_file_upload_is_checked_against_storage(self):
        self.login(self.creator)
        self.assertEqual(self.client.post(f'{self.list_url}presign/', {'file_ext': 'exe'}, format='json').status_code, 400)
        res = self.client.post(f'{self.list_url}presign/', {'file_ext': 'mp4'}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.data['presigned_url'].startswith('http://localhost:9000'))
        key = res.data['key']

        # someone else's key is refused
        bad = self.client.post(self.list_url, {'kind': 'file', 'key': f'deliverables/{self.deal.id}/{self.brand.id}/x.mp4'}, format='json')
        self.assertEqual(bad.status_code, 403)

        # too big -> deleted and refused
        self.s3.head_object.return_value = {'ContentType': 'video/mp4', 'ContentLength': 300 * 1024 * 1024}
        self.assertEqual(self.client.post(self.list_url, {'kind': 'file', 'key': key}, format='json').status_code, 400)
        self.s3.delete_object.assert_called_once()

        self.s3.head_object.return_value = {'ContentType': 'video/mp4', 'ContentLength': 5 * 1024 * 1024}
        ok = self.client.post(self.list_url, {'kind': 'file', 'key': key, 'note': 'Reel v1'}, format='json')
        self.assertEqual(ok.status_code, 201, ok.data)
        self.assertEqual(ok.data['data']['url'], f'http://localhost:9000/bucket/{key}')
        self.assertEqual(ok.data['data']['file_size'], 5 * 1024 * 1024)

    def test_creator_deletes_a_deliverable_and_its_file(self):
        self.login(self.creator)
        key = self.client.post(f'{self.list_url}presign/', {'file_ext': 'mp4'}, format='json').data['key']
        self.s3.head_object.return_value = {'ContentType': 'video/mp4', 'ContentLength': 1024}
        item = self.client.post(self.list_url, {'kind': 'file', 'key': key}, format='json').data['data']
        detail = f"{self.list_url}{item['id']}/"

        self.login(self.brand)
        self.assertEqual(self.client.delete(detail).status_code, 403)  # only the creator

        self.login(self.creator)
        with self.captureOnCommitCallbacks(execute=True):
            res = self.client.delete(detail)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['deliverables_count'], 0)
        self.assertEqual(res.data['progress']['percent'], 25)
        self.s3.delete_object.assert_called_once_with(Bucket='bucket', Key=key)
        self.assertEqual(self.client.delete(detail).status_code, 404)

    def test_cannot_delete_after_the_deal_closed(self):
        self.add_link()
        item = DealDeliverable.objects.get(deal=self.deal)
        Deals.objects.filter(pk=self.deal.pk).update(status='completed')
        self.assertEqual(self.client.delete(f'{self.list_url}{item.id}/').status_code, 400)
        self.assertTrue(DealDeliverable.objects.filter(pk=item.pk).exists())

    def test_limit_per_deal(self):
        DealDeliverable.objects.bulk_create([DealDeliverable(deal=self.deal, kind='link', url=f'https://x.com/{i}') for i in range(20)])
        self.assertEqual(self.add_link().status_code, 400)


class CancelBrandRequestTests(BrandTestData):

    def url(self, req):
        return f'/api/request/{req.id}/cancel/'

    def test_cancel_declines_pending_proposals_and_notifies(self):
        second = Requests.objects.get(title='Second video')
        proposal = Proposals.objects.create(request=second, creator=self.creator_profile, delivery_days=2, proposed_price=Decimal('500.00'))
        self.login(self.brand)
        res = self.client.post(self.url(second))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['data'], {'id': str(second.id), 'status': 'cancelled', 'declined_proposals': 1})
        proposal.refresh_from_db()
        self.assertEqual(proposal.status, 'rejected')
        self.assertEqual(Notifications.objects.get(user=self.creator).title, 'Request cancelled')
        self.assertEqual(self.client.post(self.url(second)).data['error'], 'This request is already cancelled')

    def test_only_the_owner_and_not_with_a_live_deal(self):
        other = customUsersData.objects.create_user('o@test.com', 'brand', username='O')
        self.login(other)
        self.assertEqual(self.client.post(self.url(self.open_request)).status_code, 403)
        self.login(self.creator)
        self.assertEqual(self.client.post(self.url(self.open_request)).status_code, 403)

        proposal = Proposals.objects.create(request=self.open_request, creator=self.creator_profile, delivery_days=2,
                                            proposed_price=Decimal('500.00'), status='accepted')
        Deals.objects.create(proposal=proposal, creator=self.creator_profile, brand=self.brand, request=self.open_request,
                             agreed_price=Decimal('500.00'), status='active')
        self.login(self.brand)
        res = self.client.post(self.url(self.open_request))
        self.assertEqual(res.status_code, 400)
        self.assertIn('active deal', res.data['error'])
        self.open_request.refresh_from_db()
        self.assertEqual(self.open_request.status, 'open')
        self.assertEqual(self.client.post(self.url(self.closed_request)).status_code, 400)



@override_settings(SUPPORT_EMAIL='support@test.local')
@patch('creatorapp.views.contact_views.verify_turnstile', return_value=True)
class ContactViewTests(APITestCase):
    url = '/api/contact'
    body = {'name': 'Wanjiru', 'email': 'wanjiru@example.com', 'topic': 'Payments and escrow',
            'message': 'When does my escrow payout arrive?', 'turnstile_token': 't'}

    def setUp(self):
        cache.clear()  # throttle counts live in the cache

    def test_sends_email_to_support_with_reply_to_sender(self, _turnstile):
        res = self.client.post(self.url, self.body, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ['support@test.local'])
        self.assertEqual(mail.outbox[0].reply_to, ['wanjiru@example.com'])
        self.assertIn('When does my escrow payout arrive?', mail.outbox[0].body)

    def test_rejects_unknown_topic_and_short_message(self, _turnstile):
        res = self.client.post(self.url, {**self.body, 'topic': 'Spam', 'message': 'hi'}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(len(mail.outbox), 0)

    def test_failed_verification_sends_nothing(self, turnstile):
        turnstile.return_value = False
        res = self.client.post(self.url, self.body, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(len(mail.outbox), 0)


@override_settings(GUEST_CHAT_LIMIT=2, GUEST_CHAT_IP_LIMIT=25, GUEST_CHAT_GLOBAL_LIMIT=2000, TRUSTED_IP_HEADER='HTTP_X_REAL_IP')
@patch('creatorapp.views.api_view.verify_turnstile', return_value=True)
@patch('creatorapp.views.api_view.agent.handle_guest_message', return_value='Creator Lift connects creators and brands.')
class GuestChatViewTests(APITestCase):
    url = '/api/chat/guest'

    def setUp(self):
        cache.clear()  # counts and history live in the cache

    def send(self, client=None, message='Hi', ip='41.90.0.1'):
        return (client or self.client).post(self.url, {'message': message, 'turnstile_token': 't'}, format='json', HTTP_X_REAL_IP=ip)

    def test_two_free_replies_per_browser_then_limit(self, reply, _ts):
        first, second, third = self.send(), self.send(), self.send()
        self.assertEqual((first.status_code, first.data['remaining']), (200, 1))
        self.assertEqual((second.status_code, second.data['remaining']), (200, 0))
        self.assertEqual(third.status_code, 429)
        self.assertTrue(third.data['limit_reached'])
        self.assertEqual(reply.call_count, 2)  # the blocked message never reaches the LLM

    def test_cookie_is_signed_and_httponly(self, _reply, _ts):
        cookie = self.send().cookies['guest_id']
        self.assertTrue(cookie['httponly'])
        self.assertIn(':', cookie.value)  # value:signature

    def test_browsers_on_one_ip_get_their_own_limit_and_history(self, reply, _ts):
        wanjiku, otieno = self.client_class(), self.client_class()
        self.send(wanjiku, 'Where is my M-Pesa payment?')
        self.send(wanjiku, 'It was KES 5,000')
        self.assertEqual(self.send(wanjiku).status_code, 429)

        res = self.send(otieno, 'What is Creator Lift?')  # same IP, new browser
        self.assertEqual(res.status_code, 200)
        self.assertEqual(reply.call_args.args[1], [])  # none of Wanjiku's messages reach Otieno's prompt

    def test_forged_cookie_is_treated_as_a_new_browser(self, reply, _ts):
        self.send(); self.send()
        self.client.cookies['guest_id'] = 'someone-elses-id'  # unsigned / hand-edited
        self.assertEqual(self.send().status_code, 200)
        self.assertEqual(reply.call_args.args[1], [])

    @override_settings(GUEST_CHAT_IP_LIMIT=3)
    def test_ip_backup_limit_catches_cookie_clearing(self, _reply, _ts):
        for _ in range(3):
            self.assertEqual(self.send(self.client_class()).status_code, 200)  # fresh browser each time
        self.assertEqual(self.send(self.client_class()).status_code, 429)
        self.assertEqual(self.send(self.client_class(), ip='41.90.0.2').status_code, 200)  # other networks unaffected

    def test_ip_comes_from_trusted_header_not_x_forwarded_for(self, _reply, _ts):
        with override_settings(GUEST_CHAT_IP_LIMIT=1):
            self.send(self.client_class())
            spoofed = self.client_class().post(self.url, {'message': 'Hi', 'turnstile_token': 't'}, format='json',
                                               HTTP_X_REAL_IP='41.90.0.1', HTTP_X_FORWARDED_FOR='1.2.3.4')
            self.assertEqual(spoofed.status_code, 429)

    @override_settings(GUEST_CHAT_GLOBAL_LIMIT=2)
    def test_global_daily_cap(self, _reply, _ts):
        self.send(self.client_class(), ip='1.1.1.1')
        self.send(self.client_class(), ip='2.2.2.2')
        self.assertEqual(self.send(self.client_class(), ip='3.3.3.3').status_code, 429)

    def test_turnstile_checked_before_counting(self, reply, turnstile):
        turnstile.return_value = False
        self.assertEqual(self.send().status_code, 400)
        reply.assert_not_called()
        turnstile.return_value = True
        self.assertEqual(self.send().data['remaining'], 1)  # the failed attempt didn't use a message

    def test_failed_reply_does_not_use_a_message(self, reply, _ts):
        reply.side_effect = RuntimeError('llm down')
        self.assertEqual(self.send().status_code, 503)
        reply.side_effect = None
        self.assertEqual(self.send().data['remaining'], 1)

    def test_rejects_empty_and_long_messages(self, _reply, _ts):
        self.assertEqual(self.send(message='').status_code, 400)
        self.assertEqual(self.send(message='x' * 501).status_code, 400)


from asgiref.sync import async_to_sync  # noqa: E402
from django.test import TransactionTestCase  # noqa: E402
from channels.security.websocket import AllowedHostsOriginValidator  # noqa: E402
from .chat.middleware import JWTAuthMiddleware  # noqa: E402
from .authentication.helper import set_auth_cookie  # noqa: E402
from rest_framework.response import Response  # noqa: E402


class _ScopeSpy:
    """ inner ASGI app that records the scope the middleware hands on """
    def __init__(self):
        self.scope = None

    async def __call__(self, scope, receive, send):
        self.scope = scope


# TransactionTestCase: the middleware looks the user up from another thread (database_sync_to_async)
class WebsocketCookieAuthTests(TransactionTestCase):

    def setUp(self):
        self.user = customUsersData.objects.create_user('ws@test.com', 'creator', username='WS User')
        self.token = JWTAuthentication.create_token(self.user)

    def connect(self, headers, query=b''):
        spy = _ScopeSpy()
        scope = {'type': 'websocket', 'path': '/ws/chat/', 'headers': headers, 'query_string': query}
        async_to_sync(JWTAuthMiddleware(spy))(scope, None, None)
        return spy.scope

    def test_user_comes_from_the_access_token_cookie(self):
        scope = self.connect([(b'cookie', f'theme=dark; access_token={self.token}'.encode())])
        self.assertEqual(scope['user'].pk, self.user.pk)
        self.assertGreater(scope['token_exp'], 0)

    def test_token_in_the_url_is_ignored(self):
        scope = self.connect([], query=f'token={self.token}'.encode())
        self.assertFalse(scope['user'].is_authenticated)

    def test_bad_or_missing_cookie_is_anonymous(self):
        self.assertFalse(self.connect([(b'cookie', b'access_token=not-a-jwt')])['user'].is_authenticated)
        self.assertFalse(self.connect([])['user'].is_authenticated)


class AuthCookieAndOriginTests(APITestCase):

    def test_auth_cookie_is_httponly(self):
        res = Response()
        set_auth_cookie(res, 'tok')
        cookie = res.cookies['access_token']
        self.assertTrue(cookie['httponly'])
        self.assertEqual(cookie['samesite'], 'Lax')

    @override_settings(ALLOWED_HOSTS=['localhost'])
    def test_socket_from_another_site_is_rejected(self):
        sent, reached = [], []

        async def inner(scope, receive, send):
            reached.append(scope)

        async def send(message):
            sent.append(message)

        def make_receive():
            # a real client connects once, then disconnects after being refused
            messages = iter([{'type': 'websocket.connect'}, {'type': 'websocket.disconnect', 'code': 1000}])

            async def receive():
                return next(messages)
            return receive

        app = AllowedHostsOriginValidator(inner)
        handshake = lambda origin: {'type': 'websocket', 'path': '/ws/chat/', 'headers': [(b'origin', origin)]}  # noqa: E731

        async_to_sync(app)(handshake(b'https://evil.example'), make_receive(), send)
        self.assertEqual(reached, [])
        self.assertEqual(sent[0]['type'], 'websocket.close')

        async_to_sync(app)(handshake(b'http://localhost:5173'), make_receive(), send)
        self.assertEqual(len(reached), 1)  # our own frontend gets through


from django.db import IntegrityError as _IntegrityError, transaction  # noqa: E402
from .usernames import Usernames  # noqa: E402


class UniqueUsernameTests(APITestCase):

    def setUp(self):
        cache.clear()
        self.existing = customUsersData.objects.create_user('wanjiku@test.com', 'creator', username='WanjikuK27')

    def test_availability_endpoint(self):
        url = '/api/username/available'
        self.assertEqual(self.client.get(url, {'username': 'wanjikuk27'}).data, {'available': False, 'reason': 'taken'})  # any case
        self.assertEqual(self.client.get(url, {'username': '9bad'}).data, {'available': False, 'reason': 'invalid'})
        self.assertEqual(self.client.get(url, {'username': 'OtienoO11'}).data, {'available': True, 'reason': None})

    def test_database_rejects_same_name_in_other_case(self):
        with self.assertRaises(_IntegrityError), transaction.atomic():
            customUsersData.objects.create_user('other@test.com', 'brand', username='WANJIKUK27')

    def test_make_available_builds_valid_free_names(self):
        self.assertEqual(Usernames.make_available('Otieno Omondi'), 'OtienoOmondi')
        taken_twice = Usernames.make_available('Wanjiku K27')  # cleans to WanjikuK27, which is taken
        self.assertTrue(taken_twice.startswith('WanjikuK27') and Usernames.is_valid(taken_twice))
        self.assertNotEqual(taken_twice.lower(), 'wanjikuk27')
        for raw in ('9 Lives', 'Jo', '', 'A Very Long Display Name Here', 'émile zola'):
            name = Usernames.make_available(raw)
            self.assertTrue(Usernames.is_valid(name), (raw, name))
            self.assertFalse(Usernames.is_taken(name, exclude_pk=None) and name.lower() == 'wanjikuk27')

    @patch('creatorapp.views.auth_views.verify_turnstile', return_value=True)
    def test_register_rejects_taken_username(self, _ts):
        res = self.client.post('/api/register', {
            'email': 'new@test.com', 'password': 'Str0ng!Passw0rd', 'role': 'creator', 'username': 'wanjikuK27', 'turnstile_token': 't',
        }, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('taken', str(res.data))

    def test_profile_update_rejects_someone_elses_username(self):
        me = customUsersData.objects.create_user('me@test.com', 'creator', username='MyName01')
        Profiles.objects.create(usersdata=me)
        self.client.cookies['access_token'] = JWTAuthentication.create_token(me)
        res = self.client.patch('/api/profile/update', {'username': 'wanjikuk27'}, format='json')
        self.assertEqual(res.status_code, 400)
        me.refresh_from_db()
        self.assertEqual(me.username, 'MyName01')
        # keeping your own name (any case) is fine
        self.assertNotEqual(self.client.patch('/api/profile/update', {'username': 'MyName01'}, format='json').status_code, 400)


from django.test import TestCase  # noqa: E402
from .ai.services.agent import AIagent  # noqa: E402
from .ai.services.prompts import get_role_context  # noqa: E402


class RoleTailoredAssistantTests(TestCase):
    """ the signed-in assistant adds a per-role guide to whichever prompt it picks """

    def setUp(self):
        self.llm = MagicMock()
        self.llm.generate.return_value = "ok"
        self.agent = AIagent(llm=self.llm)
        cache.clear()

    def _prompt_sent(self, user, message="hello", new=True):
        conversation_id = None
        if not new:
            conversation_id = self.agent.handle_message("first", sender_id=user.id)["conversation_id"]
        result = self.agent.handle_message(message, sender_id=user.id, conversation_id=conversation_id)
        self.assertTrue(result["success"], result)
        return self.llm.generate.call_args[0][0]

    def test_brand_gets_brand_guide(self):
        brand = customUsersData.objects.create_user('rb@test.com', 'brand', username='rb')
        prompt = self._prompt_sent(brand, new=False)
        self.assertIn("The signed-in user is a BRAND", prompt)
        self.assertIn("Approve & Release", prompt)
        self.assertNotIn("The signed-in user is a CREATOR", prompt)

    def test_creator_gets_creator_guide_even_on_support_prompt(self):
        creator = customUsersData.objects.create_user('rc@test.com', 'creator', username='rc')
        prompt = self._prompt_sent(creator, message="I have a billing problem", new=False)
        self.assertIn("support assistant", prompt)
        self.assertIn("The signed-in user is a CREATOR", prompt)
        self.assertIn("Report a problem", prompt)

    def test_onboarding_prompt_is_tailored_too(self):
        creator = customUsersData.objects.create_user('ro@test.com', 'creator', username='ro')
        prompt = self._prompt_sent(creator, new=True)
        self.assertIn("never used the assistant before", prompt)
        self.assertIn("The signed-in user is a CREATOR", prompt)
        self.assertIn("never open with a greeting", prompt)

    def test_new_chat_after_the_first_is_not_onboarding(self):
        creator = customUsersData.objects.create_user('rn@test.com', 'creator', username='rn')
        self._prompt_sent(creator, new=True)              # first ever chat: onboarding
        prompt = self._prompt_sent(creator, new=True)     # user pressed New chat
        self.assertNotIn("never used the assistant before", prompt)
        self.assertIn("never open with a greeting", prompt)

    def test_unknown_role_adds_nothing(self):
        self.assertEqual(get_role_context(None), "")
        self.assertEqual(get_role_context("someone"), "")

    def test_admin_gets_admin_guide(self):
        admin = customUsersData.objects.create_user('ra@test.com', 'admin', username='ra')
        prompt = self._prompt_sent(admin, new=False)
        self.assertIn("The signed-in user is an ADMIN", prompt)
        self.assertIn("Refund brand", prompt)
        self.assertNotIn("The signed-in user is a BRAND", prompt)

    def test_unknown_tool_is_fed_back_instead_of_crashing(self):
        # Gemini asks for a tool that doesn't exist; the agent must still reply (was a 502)
        brand = customUsersData.objects.create_user('rt@test.com', 'brand', username='rt')
        self.llm.generate.side_effect = ['{"tool_call": true, "tool": "list_users", "params": {}}', "I can't list users."]
        result = self.agent.handle_message("list users", sender_id=brand.id)
        self.assertTrue(result["success"], result)
        self.assertEqual(result["reply"], "I can't list users.")
        self.assertIn("There is no tool called 'list_users'", self.llm.generate.call_args[0][0])


from .ai.services.tools import AssistantTools  # noqa: E402


class AssistantToolsTests(TestCase):
    """ the assistant's data tools: right data, scoped to the signed-in user, JSON-safe """

    def setUp(self):
        self.brand = customUsersData.objects.create_user('tb@test.com', 'brand', username='Acme')
        Profiles.objects.create(usersdata=self.brand, bio='Shoes')
        self.other_brand = customUsersData.objects.create_user('tb2@test.com', 'brand', username='Other')
        Profiles.objects.create(usersdata=self.other_brand)
        self.creator = customUsersData.objects.create_user('tc@test.com', 'creator', username='Ann')
        self.creator_profile = Profiles.objects.create(usersdata=self.creator)
        self.admin = customUsersData.objects.create_user('tadm@test.com', 'admin', username='Boss')

        self.request = Requests.objects.create(brand=self.brand, title='Shoe launch', amount=Decimal('1000.00'), platform='tiktok', status='open')
        proposal = Proposals.objects.create(request=self.request, creator=self.creator_profile, delivery_days=3, proposed_price=Decimal('1000.00'))
        self.deal = Deals.objects.create(proposal=proposal, creator=self.creator_profile, brand=self.brand,
                                         request=self.request, agreed_price=Decimal('1000.00'))
        Escrow.objects.create(deal=self.deal, amount=Decimal('1000.00'), fee=Decimal('80.00'),
                              creator_amount=Decimal('920.00'), status='funded')
        Dispute.objects.create(deal=self.deal, opened_by=self.brand, reason='Late video')
        Offers.objects.create(creator=self.creator_profile, title='Unboxing reel', amount=Decimal('1500.00'),
                              delivery_days=2, status='active', content_type='video')

    def test_search_brands_returns_public_fields_only(self):
        brands = AssistantTools(self.creator).run('search_brands', {'keyword': 'acm'})['brands']
        self.assertEqual([b['username'] for b in brands], ['Acme'])
        self.assertNotIn('email', brands[0])

    def test_deals_payments_and_disputes_are_scoped_to_the_user(self):
        mine = AssistantTools(self.brand)
        self.assertEqual(mine.run('my_deals', {})['deals'][0]['escrow_status'], 'funded')
        self.assertEqual(mine.run('payment_summary', {})['held_in_escrow'], 'KES 1,000.00')
        self.assertEqual(len(mine.run('my_disputes', {})['disputes']), 1)

        stranger = AssistantTools(self.other_brand)
        self.assertEqual(stranger.run('my_deals', {})['deals'], [])
        self.assertEqual(stranger.run('payment_summary', {})['held_in_escrow'], 'KES 0.00')
        self.assertEqual(stranger.run('my_disputes', {})['disputes'], [])

    def test_creator_and_admin_summaries(self):
        self.assertEqual(AssistantTools(self.creator).run('payment_summary', {})['held_for_you'], 'KES 920.00')
        admin = AssistantTools(self.admin).run('payment_summary', {})
        self.assertEqual(admin['open_disputes'], 1)
        self.assertEqual(len(AssistantTools(self.admin).run('my_deals', {})['deals']), 1)

    def test_requests_offers_and_limits(self):
        self.assertEqual(AssistantTools(self.creator).run('open_requests', {})['requests'][0]['title'], 'Shoe launch')
        self.assertEqual(AssistantTools(self.other_brand).run('open_requests', {})['requests'], [])  # not their request
        offers = AssistantTools(self.brand).run('browse_offers', {'max_price': '2000', 'limit': '999'})['offers']
        self.assertEqual(offers[0]['price'], 'KES 1,500.00')
        self.assertEqual(AssistantTools(self.brand)._limit({'limit': 999}), AssistantTools.MAX_LIMIT)

    def test_lists_stop_at_six_and_flag_more(self):
        for i in range(8):
            Offers.objects.create(creator=self.creator_profile, title=f'Reel {i}', amount=Decimal('100.00'),
                                  delivery_days=1, status='active', content_type='video')
        result = AssistantTools(self.brand).run('browse_offers', {})
        self.assertEqual(len(result['offers']), 6)
        self.assertIn('top 6 of 9', result['more_available'])
        self.assertIn('Offers page', result['more_available'])
        # 1 offer, no flag
        self.assertNotIn('more_available', AssistantTools(self.brand).run('browse_offers', {'keyword': 'Unboxing'}))

    def test_bad_params_become_an_error_message(self):
        result = AssistantTools(self.brand).run('browse_offers', {'max_price': 'cheap'})
        self.assertIn('browse_offers failed', result['error'])

    def test_fenced_tool_json_is_still_run(self):
        llm = MagicMock()
        llm.generate.side_effect = ['```json\n{"tool_call": true, "tool": "my_deals", "params": {}}\n```', 'You have 1 deal.']
        result = AIagent(llm=llm).handle_message('my deals?', sender_id=self.brand.id)
        self.assertEqual(result['reply'], 'You have 1 deal.')
        self.assertIn('Shoe launch', llm.generate.call_args[0][0])
