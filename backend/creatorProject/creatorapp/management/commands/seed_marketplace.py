# Seeds requests, offers, proposals and deals for the users ALREADY in the database (no users are created).
# Safe to run more than once: every row is looked up by its natural key first (get_or_create), so a second run adds nothing.
#
#   uv run python manage.py seed_marketplace
#
# Needs at least one brand and one creator, each with a profile (creators need one for offers/proposals).

from datetime import timedelta
from decimal import Decimal

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from ...models import Deals, OfferTagJoin, Offers, Profiles, Proposals, Requests, RequestTags, customUsersData
from ...utils import get_or_create_tags

# brand requests: status + deadline offset (days from today).
# Values come from the model choices, which match the database enums since migration 0011.
REQUESTS = [
    {'key': 'laptop', 'title': 'Laptop unboxing & first impressions video', 'platform': 'tiktok', 'amount': '25000', 'content_type': 'video', 'status': 'open', 'deadline': 14,
     'description': 'A 45–60s TikTok unboxing our new student laptop: setup, battery life and a quick coding demo. One revision included.', 'tags': ['tech', 'unboxing', 'video']},
    {'key': 'bootcamp', 'title': 'Back-to-school coding bootcamp promo', 'platform': 'instagram', 'amount': '30000', 'content_type': 'social', 'status': 'open', 'deadline': 21,
     'description': 'Instagram reel + 3 stories promoting our January coding bootcamp to students aged 18–25.', 'tags': ['education', 'tech', 'students']},
    {'key': 'smarthome', 'title': 'Product photography for our smart home kit', 'platform': 'instagram', 'amount': '18000', 'content_type': 'photography', 'status': 'open', 'deadline': 10,
     'description': '12 edited lifestyle photos of the smart plug + bulb kit in a real Nairobi apartment. Full usage rights.', 'tags': ['photography', 'product', 'lifestyle']},
    {'key': 'stem', 'title': 'STEM science experiment tutorial series', 'platform': 'youtube', 'amount': '45000', 'content_type': 'tutorial', 'status': 'open', 'deadline': 30,
     'description': 'Three 5-minute YouTube tutorials showing simple science experiments kids can do at home with our kit.', 'tags': ['education', 'science', 'tutorial']},
    {'key': 'foodapp', 'title': 'Food delivery app launch reels', 'platform': 'tiktok', 'amount': '20000', 'content_type': 'video', 'status': 'open', 'deadline': 12,
     'description': 'Two funny TikTok reels ordering lunch through our app. Show the order tracking screen at least once.', 'tags': ['food', 'tech', 'comedy']},
    {'key': 'powerbank', 'title': 'Travel vlog featuring our power bank', 'platform': 'youtube', 'amount': '35000', 'content_type': 'video', 'status': 'in_progress', 'deadline': 9,
     'description': 'Weekend travel vlog where the power bank keeps your gear charged. Natural integration, 60–90s of screen time.', 'tags': ['travel', 'tech', 'video']},
    {'key': 'headset', 'title': 'Gaming headset review', 'platform': 'youtube', 'amount': '28000', 'content_type': 'video', 'status': 'in_progress', 'deadline': 6,
     'description': 'Honest review of our wireless gaming headset during a live session: mic quality, comfort, latency.', 'tags': ['gaming', 'review', 'tech']},
    {'key': 'holiday', 'title': 'Holiday campaign photo set', 'platform': 'instagram', 'amount': '22000', 'content_type': 'photography', 'status': 'closed', 'deadline': -5,
     'description': 'Festive product photos of our gadgets as gifts. 10 edited photos delivered.', 'tags': ['photography', 'holiday', 'product']},
    {'key': 'fitness', 'title': 'Fitness tracker 30-day challenge', 'platform': 'tiktok', 'amount': '26000', 'content_type': 'video', 'status': 'cancelled', 'deadline': -2,
     'description': 'Daily TikTok check-ins using our fitness tracker for 30 days. Campaign cancelled before kickoff.', 'tags': ['fitness', 'tech']},
]

# creator offers, keyed by which creator (index in the creators list, ordered by signup)
OFFERS = [
    (0, {'title': '30s food review TikTok', 'amount': '5000', 'delivery_days': 3, 'content_type': 'video', 'status': 'active',
         'description': 'I try your dish or snack on camera and give an honest, funny 30-second review. Posted on my TikTok.', 'tags': ['food', 'review', 'tiktok']}),
    (0, {'title': 'Gameplay highlight reel with your brand', 'amount': '12000', 'delivery_days': 5, 'content_type': 'video', 'status': 'active',
         'description': 'A 60s highlight reel from my streams with your product or logo worked into the edit.', 'tags': ['gaming', 'video']}),
    (0, {'title': 'Comedy skit product placement', 'amount': '8000', 'delivery_days': 4, 'content_type': 'social', 'status': 'active',
         'description': 'Short comedy skit where your product is part of the joke. Script shared for approval first.', 'tags': ['comedy', 'entertainment']}),
    (0, {'title': 'Home workout tutorial featuring your product', 'amount': '9500', 'delivery_days': 6, 'content_type': 'tutorial', 'status': 'paused',
         'description': '10-minute follow-along workout using your gear or drink. Paused while I finish current bookings.', 'tags': ['fitness', 'tutorial']}),
    (1, {'title': 'Lifestyle product photo set (10 edited photos)', 'amount': '7500', 'delivery_days': 4, 'content_type': 'photography', 'status': 'active',
         'description': 'Ten natural-light lifestyle photos of your product, edited and delivered in full resolution.', 'tags': ['photography', 'lifestyle', 'product']}),
    (1, {'title': 'Travel reel at a Kenyan destination', 'amount': '15000', 'delivery_days': 7, 'content_type': 'video', 'status': 'active',
         'description': 'A cinematic 45s reel from Diani, Naivasha or Nanyuki featuring your product on the trip.', 'tags': ['travel', 'video']}),
    (1, {'title': 'Restaurant food photography', 'amount': '6000', 'delivery_days': 3, 'content_type': 'photography', 'status': 'active',
         'description': 'Menu and social-ready food photos at your restaurant, 15 edited shots.', 'tags': ['food', 'photography']}),
    (1, {'title': 'Instagram carousel lifestyle story', 'amount': '4500', 'delivery_days': 2, 'content_type': 'social', 'status': 'paused',
         'description': 'A 5-slide carousel telling a day-in-my-life story with your product.', 'tags': ['lifestyle', 'social']}),
]

# proposals: (request key, creator index, price, days, status). 'accepted' ones get a deal below.
PROPOSALS = [
    ('laptop', 0, '24000', 5, 'pending'),
    ('laptop', 1, '26000', 6, 'pending'),
    ('smarthome', 1, '17500', 4, 'pending'),
    ('foodapp', 0, '19000', 4, 'pending'),
    ('stem', 1, '45000', 14, 'rejected'),
    ('powerbank', 1, '33000', 8, 'accepted'),
    ('headset', 0, '28000', 5, 'accepted'),
    ('headset', 1, '30000', 6, 'rejected'),
    ('holiday', 1, '22000', 5, 'accepted'),
]

# deals: request key -> deal status (from the accepted proposal; agreed price = proposed price)
DEALS = {'powerbank': 'active', 'headset': 'active', 'holiday': 'completed'}


class Command(BaseCommand):
    help = 'Seed requests, offers, proposals and deals for the existing brand and creator accounts'

    def handle(self, *args, **options):
        brand = customUsersData.objects.filter(role='brand', profile__isnull=False).order_by('email').first()
        creators = list(Profiles.objects.filter(usersdata__role='creator').select_related('usersdata').order_by('created_at'))
        if brand is None or not creators:
            raise CommandError('Needs at least one brand and one creator with a profile. No users are created by this command.')

        self.stdout.write(f'Brand: {brand.username} | creators: {", ".join(c.usersdata.username or c.usersdata.email for c in creators)}')
        today = timezone.localdate()
        counts = {'requests': 0, 'offers': 0, 'proposals': 0, 'deals': 0}

        with transaction.atomic():
            requests = {}
            for row in REQUESTS:
                req, created = Requests.objects.get_or_create(brand=brand, title=row['title'], defaults={
                    'description': row['description'], 'amount': Decimal(row['amount']), 'platform': row['platform'],
                    'deadline': today + timedelta(days=row['deadline']), 'status': row['status'], 'content_type': row['content_type'],
                })
                counts['requests'] += created
                for tag in get_or_create_tags(row['tags']):
                    RequestTags.objects.get_or_create(request=req, tag=tag)
                requests[row['key']] = req

            for creator_index, row in OFFERS:
                # with only one creator, every offer goes to that creator
                creator = creators[creator_index % len(creators)]
                offer, created = Offers.objects.get_or_create(creator=creator, title=row['title'], defaults={
                    'description': row['description'], 'amount': Decimal(row['amount']), 'delivery_days': row['delivery_days'],
                    'content_type': row['content_type'], 'status': row['status'],
                })
                counts['offers'] += created
                for tag in get_or_create_tags(row['tags']):
                    OfferTagJoin.objects.get_or_create(offer=offer, tag=tag)

            accepted = {}
            for key, creator_index, price, days, status in PROPOSALS:
                creator = creators[creator_index % len(creators)]
                proposal, created = Proposals.objects.get_or_create(request=requests[key], creator=creator, defaults={
                    'proposed_price': Decimal(price), 'delivery_days': days, 'status': status,
                })
                counts['proposals'] += created
                if proposal.status == 'accepted':
                    accepted[key] = proposal

            for key, deal_status in DEALS.items():
                proposal = accepted.get(key)
                if proposal is None:
                    continue
                req = requests[key]
                _, created = Deals.objects.get_or_create(proposal=proposal, defaults={
                    'creator': proposal.creator, 'brand': brand, 'request': req, 'agreed_price': proposal.proposed_price,
                    'deadline': timezone.now() + timedelta(days=(req.deadline - today).days), 'status': deal_status,
                })
                counts['deals'] += created

        self.stdout.write(self.style.SUCCESS('Created ' + ', '.join(f'{n} {k}' for k, n in counts.items())))
