import uuid
from django.db import models
from django.contrib.auth.models import AbstractUser, AbstractBaseUser, PermissionsMixin
from .managers import customUserManager
from django.utils.translation import gettext_lazy as _
from django.contrib.postgres.functions import RandomUUID 
from django.db.models.functions import Lower


# Create your models here.    
# AbstractUser give more fields in the database table while AbstractBaseUser, PermissionsMixin gives less fields and permissonmixin lets us keep superuser
# When you define a ForeignKey in Django, it automatically creates the database column with an _id suffix. conversation instead of conversation_id
class customUsersData(AbstractBaseUser, PermissionsMixin):
    class Meta:
        db_table='usersdata'
        constraints = [
            # Wanjiku and wanjiku are the same person to a reader, so uniqueness ignores case
            models.UniqueConstraint(Lower('username'), name='unique_username_ci'),
        ]

    id =models.UUIDField(primary_key=True, default=RandomUUID(), editable=False)

    ROLE_CHOICES=(
        ('creator', 'Creator'),
        ('brand', 'Brand'),
        ('admin', 'Admin')
    )
    username=models.CharField(max_length=250, null=True, blank=True)
    email= models.EmailField(_('email address'),max_length=255, unique=True)
    role=models.CharField(max_length=10,choices=ROLE_CHOICES, default='creator' )
    objects= customUserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = []

    def __str__(self):
        return f'CustomUsersData={self.email}'


class Profiles(models.Model):
    id            = models.UUIDField(primary_key=True, db_default=RandomUUID(), editable=False)
    usersdata     = models.OneToOneField(customUsersData, on_delete=models.CASCADE, related_name='profile')
    avatar_url    = models.TextField(blank=True, null=True)
    bio           = models.TextField(blank=True, null=True)
    tiktok_url    = models.TextField(blank=True, null=True)
    instagram_url = models.TextField(blank=True, null=True)
    youtube_url   = models.TextField(blank=True, null=True)
    # Safaricom format 2547XXXXXXXX / 2541XXXXXXXX: where creator payouts (and brand refunds) are sent
    mpesa_phone   = models.CharField(max_length=12, blank=True, null=True)
    updated_at    = models.DateTimeField(auto_now=True)
    created_at    = models.DateTimeField(auto_now_add=True)
 
    class Meta:
        managed  = True
        db_table = 'profiles'
 
    def __str__(self):
        return f'Profile={self.usersdata.email}'
 
 
 
class Speciality(models.Model):
    id              = models.UUIDField(primary_key=True, db_default=RandomUUID(), editable=False)
    speciality_name = models.TextField(unique=True)
    created_at      = models.DateTimeField(auto_now_add=True)
 
    class Meta:
        managed  = True
        db_table = 'speciality'
 
    def __str__(self):
        return self.speciality_name
 
 
class ProfileSpeciality(models.Model):
    id          = models.UUIDField(primary_key=True, db_default=RandomUUID(), editable=False)
    profile     = models.ForeignKey(Profiles, on_delete=models.CASCADE, related_name='specialities')
    speciality  = models.ForeignKey(Speciality, on_delete=models.CASCADE, related_name='profiles')
    created_at  = models.DateTimeField(auto_now_add=True)
 
    class Meta:
        managed       = True
        db_table      = 'profile_speciality'
        unique_together = (('profile', 'speciality'),)
 
    def __str__(self):
        return f'{self.profile} — {self.speciality}'
 
 
 
class OfferTags(models.Model):
    id         = models.UUIDField(primary_key=True, db_default=RandomUUID(), editable=False)
    name       = models.TextField(unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
 
    class Meta:
        managed  = True
        db_table = 'offer_tags'
 
    def __str__(self):
        return self.name
 
 
 
class Offers(models.Model):
    STATUS_CHOICES = (
        ('active',   'Active'),
        ('paused',   'Paused'),
        ('archived', 'Archived'),
    )

    CONTENT_TYPE_CHOICES = (
        ('video',       'Video'),
        ('photography', 'Photography'),
        ('tutorial',    'Tutorial'),
        ('social',      'Social'),
        ('other',       'Other'),
    )
 
    id            = models.UUIDField(primary_key=True, db_default=RandomUUID(), editable=False)
    creator       = models.ForeignKey(Profiles, on_delete=models.CASCADE, related_name='offers')
    title         = models.CharField(max_length=255)
    description   = models.TextField(blank=True, null=True)
    amount        = models.DecimalField(max_digits=10, decimal_places=2)
    image_url     = models.TextField(blank=True, null=True) 
    delivery_days = models.SmallIntegerField()
    status        = models.CharField(max_length=20, choices=STATUS_CHOICES, default='active')
    content_type  = models.CharField(max_length=20, choices=CONTENT_TYPE_CHOICES, blank=True, null=True)
    created_at    = models.DateTimeField(auto_now_add=True)
 
    class Meta:
        managed  = True
        db_table = 'offers'
 
    def __str__(self):
        return self.title
 
 
class OfferTagJoin(models.Model):
    id         = models.UUIDField(primary_key=True, db_default=RandomUUID(), editable=False)
    offer      = models.ForeignKey(Offers, on_delete=models.CASCADE, related_name='tags')
    tag        = models.ForeignKey(OfferTags, on_delete=models.CASCADE, related_name='offers')
    created_at = models.DateTimeField(auto_now_add=True)
 
    class Meta:
        managed         = True
        db_table        = 'offer_tag_join'
        unique_together = (('offer', 'tag'),)
 

#  related_name='works' means from a profile you can do profile.works.all() to get all their works." 
class CreatorsWorks(models.Model):
    id            = models.UUIDField(primary_key=True, db_default=RandomUUID(), editable=False)
    creator       = models.ForeignKey(Profiles, on_delete=models.CASCADE, related_name='works')
    title         = models.CharField(max_length=255)
    description   = models.TextField(blank=True, null=True)
    platform      = models.CharField(max_length=50, blank=True, null=True)
    thumbnail_url = models.TextField(blank=True, null=True)
    created_at    = models.DateTimeField(auto_now_add=True)
 
    class Meta:
        managed  = True
        db_table = 'creators_works'
 
    def __str__(self):
        return self.title
 
#  "Which work this tag belongs to. If the work is deleted, this tag connection is deleted too. related_name='tags' 
# means you can do work.tags.all() to get all tags on a work."

# related_name='works' means from a tag you can do tag.works.all() to see all works using that tag."
class CreatorsWorkTags(models.Model):
    id           = models.UUIDField(primary_key=True, db_default=RandomUUID(), editable=False)
    creator_work = models.ForeignKey(CreatorsWorks, on_delete=models.CASCADE, related_name='tags')
    tag          = models.ForeignKey(OfferTags, on_delete=models.CASCADE, related_name='works')
    created_at   = models.DateTimeField(auto_now_add=True)
 
    class Meta:
        managed         = True
        db_table        = 'creators_work_tags'
        unique_together = (('creator_work', 'tag'),)
 
 

 
class Requests(models.Model):
    STATUS_CHOICES = (
        ('open',        'Open'),
        ('in_progress', 'In Progress'),
        ('closed',      'Closed'),
        ('cancelled',   'Cancelled'),
    )
 
    id           = models.UUIDField(primary_key=True, db_default=RandomUUID(), editable=False)
    brand        = models.ForeignKey(customUsersData, on_delete=models.CASCADE, related_name='requests')
    title        = models.CharField(max_length=255)
    description  = models.TextField(blank=True, null=True)
    amount       = models.DecimalField(max_digits=10, decimal_places=2, blank=True, null=True)
    # must match the request_platform enum in Postgres
    PLATFORM_CHOICES = (
        ('instagram', 'Instagram'),
        ('tiktok',    'TikTok'),
        ('youtube',   'YouTube'),
    )
    platform     = models.CharField(max_length=50, choices=PLATFORM_CHOICES, blank=True, null=True)
    deadline     = models.DateField(blank=True, null=True)
    status       = models.CharField(max_length=20, choices=STATUS_CHOICES, default='open')
    content_type = models.TextField(blank=True, null=True)
    created_at   = models.DateTimeField(auto_now_add=True)
    updated_at   = models.DateTimeField(auto_now=True)
 
    class Meta:
        managed  = True
        db_table = 'requests'
 
    def __str__(self):
        return self.title
 
 
class RequestTags(models.Model):
    id         = models.UUIDField(primary_key=True, db_default=RandomUUID(), editable=False)
    request    = models.ForeignKey(Requests, on_delete=models.CASCADE, related_name='tags')
    tag        = models.ForeignKey(OfferTags, on_delete=models.CASCADE, related_name='requests')
    created_at = models.DateTimeField(auto_now_add=True)
 
    class Meta:
        managed         = True
        db_table        = 'request_tags'
        unique_together = (('request', 'tag'),)
 

 
class Proposals(models.Model):
    STATUS_CHOICES = (
        ('pending',   'Pending'),
        ('accepted',  'Accepted'),
        ('rejected',  'Rejected'),
        ('withdrawn', 'Withdrawn'),
    )
 
    id             = models.UUIDField(primary_key=True, db_default=RandomUUID(), editable=False)
    request        = models.ForeignKey(Requests, on_delete=models.CASCADE, related_name='proposals')
    creator        = models.ForeignKey(Profiles, on_delete=models.CASCADE, related_name='proposals')
    delivery_days  = models.IntegerField()
    proposed_price = models.DecimalField(max_digits=10, decimal_places=2)
    status         = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending')
    created_at     = models.DateTimeField(auto_now_add=True)
 
    class Meta:
        managed         = True
        db_table        = 'proposals'
        unique_together = (('request', 'creator'),)
 
    def __str__(self):
        return f'Proposal by {self.creator} on {self.request}'
 

 
class Deals(models.Model):
    STATUS_CHOICES = (
        ('active',    'Active'),
        ('completed', 'Completed'),
        ('disputed',  'Disputed'),
        ('cancelled', 'Cancelled'),
    )
 
    id            = models.UUIDField(primary_key=True, db_default=RandomUUID(), editable=False)
    proposal      = models.OneToOneField(Proposals, on_delete=models.RESTRICT, related_name='deal')
    creator       = models.ForeignKey(Profiles, on_delete=models.RESTRICT, related_name='deals')
    brand         = models.ForeignKey(customUsersData, on_delete=models.RESTRICT, related_name='deals')
    request       = models.ForeignKey(Requests, on_delete=models.RESTRICT, related_name='deals')
    agreed_price  = models.DecimalField(max_digits=10, decimal_places=2)
    deadline      = models.DateTimeField(blank=True, null=True)
    status        = models.CharField(max_length=20, choices=STATUS_CHOICES, default='active')
    created_at    = models.DateTimeField(auto_now_add=True)
 
    class Meta:
        managed  = True
        db_table = 'deals'
 
    def __str__(self):
        return f'Deal={self.id} status={self.status}'


class DealDeliverable(models.Model):
    """
    proof of work a creator attaches to a deal: a link (a posted reel, a Drive folder...) or a file uploaded to
    MinIO (video/image/pdf). Brands see them on the deal; the first one moves the deal's progress to "delivered".
    """
    KIND_CHOICES = (
        ('link', 'Link'),
        ('file', 'File'),
    )

    id          = models.UUIDField(primary_key=True, db_default=RandomUUID(), editable=False)
    deal        = models.ForeignKey(Deals, on_delete=models.CASCADE, related_name='deliverables')
    kind        = models.CharField(max_length=10, choices=KIND_CHOICES)
    url         = models.URLField(max_length=1000)
    file_type   = models.CharField(max_length=100, blank=True, null=True)  # files only, checked against storage
    file_size   = models.BigIntegerField(blank=True, null=True)            # bytes, files only
    note        = models.CharField(max_length=500, blank=True, null=True)
    created_at  = models.DateTimeField(auto_now_add=True)

    class Meta:
        managed  = True
        db_table = 'deal_deliverables'
        ordering = ['-created_at']

    def __str__(self):
        return f'Deliverable={self.id} deal={self.deal_id} kind={self.kind}'


class Escrow(models.Model):
    """
    The locked box for one deal. Money sits in the platform's IntaSend account; this row is the
    ledger saying how much of it belongs to which deal and what state it is in.
    pending -> funded -> released | refunded  (only these moves are legal, see payments/escrow_service.py)
    """
    STATUS_CHOICES = (
        ('pending',  'Pending'),   # created, waiting for the brand's M-Pesa payment to be confirmed
        ('funded',   'Funded'),    # IntaSend webhook confirmed the money arrived
        ('released', 'Released'),  # creator paid (92%), platform kept the fee (8%)
        ('refunded', 'Refunded'),  # brand paid back in full
    )

    id                 = models.UUIDField(primary_key=True, db_default=RandomUUID(), editable=False)
    deal               = models.OneToOneField(Deals, on_delete=models.RESTRICT, related_name='escrow')
    # null in ledger mode (one platform wallet); kept so per-deal wallets can be switched on later
    intasend_wallet_id = models.CharField(max_length=64, blank=True, null=True)
    amount             = models.DecimalField(max_digits=10, decimal_places=2)
    fee                = models.DecimalField(max_digits=10, decimal_places=2)
    creator_amount     = models.DecimalField(max_digits=10, decimal_places=2)
    currency           = models.CharField(max_length=3, default='KES')
    status             = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending')
    brand_phone        = models.CharField(max_length=12, blank=True, null=True)  # phone that paid, used for refunds
    funded_at          = models.DateTimeField(blank=True, null=True)
    closed_at          = models.DateTimeField(blank=True, null=True)  # released or refunded
    created_at         = models.DateTimeField(auto_now_add=True)
    updated_at         = models.DateTimeField(auto_now=True)

    class Meta:
        managed  = True
        db_table = 'escrows'

    def __str__(self):
        return f'Escrow deal={self.deal_id} status={self.status}'


class Payment(models.Model):
    """ one row per money movement, with the raw IntaSend request/response kept for audits """
    KIND_CHOICES = (
        ('collection', 'Collection'),  # brand -> platform (STK push)
        ('payout',     'Payout'),      # platform -> creator (B2C)
        ('refund',     'Refund'),      # platform -> brand (B2C)
        ('fee',        'Fee'),         # platform's 8%, a ledger entry only: the money never leaves the account
    )
    STATUS_CHOICES = (
        ('pending',    'Pending'),
        ('processing', 'Processing'),
        ('completed',  'Completed'),
        ('failed',     'Failed'),
    )

    id                  = models.UUIDField(primary_key=True, db_default=RandomUUID(), editable=False)
    escrow              = models.ForeignKey(Escrow, on_delete=models.RESTRICT, related_name='payments')
    kind                = models.CharField(max_length=20, choices=KIND_CHOICES)
    amount              = models.DecimalField(max_digits=10, decimal_places=2)
    phone               = models.CharField(max_length=12, blank=True, null=True)
    intasend_invoice_id = models.CharField(max_length=64, blank=True, null=True, db_index=True)  # collections
    tracking_id         = models.CharField(max_length=64, blank=True, null=True, db_index=True)  # payouts/refunds
    status              = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending')
    # e.g. "payout:<escrow id>": the database refuses a second row with the same key, so a payout can never run twice
    idempotency_key     = models.CharField(max_length=120, unique=True)
    failed_reason       = models.TextField(blank=True, null=True)
    raw_response        = models.JSONField(default=dict, blank=True)
    created_at          = models.DateTimeField(auto_now_add=True)
    updated_at          = models.DateTimeField(auto_now=True)

    class Meta:
        managed  = True
        db_table = 'payments'
        ordering = ['-created_at']

    def __str__(self):
        return f'Payment {self.kind} {self.amount} status={self.status}'


class Dispute(models.Model):
    STATUS_CHOICES = (
        ('open',             'Open'),
        ('resolved_release', 'Resolved: paid creator'),
        ('resolved_refund',  'Resolved: refunded brand'),
    )

    id          = models.UUIDField(primary_key=True, db_default=RandomUUID(), editable=False)
    deal        = models.ForeignKey(Deals, on_delete=models.RESTRICT, related_name='disputes')
    opened_by   = models.ForeignKey(customUsersData, on_delete=models.RESTRICT, related_name='disputes_opened')
    reason      = models.TextField()
    status      = models.CharField(max_length=20, choices=STATUS_CHOICES, default='open')
    resolved_by = models.ForeignKey(customUsersData, on_delete=models.RESTRICT, null=True, blank=True, related_name='disputes_resolved')
    admin_note  = models.TextField(blank=True, null=True)
    created_at  = models.DateTimeField(auto_now_add=True)
    resolved_at = models.DateTimeField(blank=True, null=True)

    class Meta:
        managed  = True
        db_table = 'disputes'
        ordering = ['-created_at']
        constraints = [
            # a deal can have old resolved disputes, but only one open at a time
            models.UniqueConstraint(fields=['deal'], condition=models.Q(status='open'), name='one_open_dispute_per_deal'),
        ]

    def __str__(self):
        return f'Dispute deal={self.deal_id} status={self.status}'
 
 
 
class Conversations(models.Model):
    id         = models.UUIDField(primary_key=True, db_default=RandomUUID(), editable=False)
    creator    = models.ForeignKey(Profiles, on_delete=models.CASCADE, related_name='conversations')  # a creator can have many conversations creator+saf creator+nike
    brand      = models.ForeignKey(customUsersData, on_delete=models.CASCADE, related_name='conversations') # a brand can have many conv bbrand + john brand + mary
    deal       = models.ForeignKey(Deals, null=True, blank=True, on_delete=models.SET_NULL, related_name='conversations') # a deal is optional for conversation a convo can start withous a deal when we delete deal set here deal null dot delete convo
    proposal   = models.ForeignKey( Proposals, null=True, blank=True, on_delete=models.SET_NULL, related_name='conversations') # a proposal is optional for conversation a convo can start withous a proposal when we delete proposal set here proposal null dot delete convo
    created_at = models.DateTimeField(auto_now_add=True)
 
    class Meta:
        managed  = True
        db_table = 'conversations'
        constraints = [
            models.UniqueConstraint(fields=['brand', 'creator'], name='one_chat_per_brand_creator'),
        ] # keeps convo saf + creator one conversation when we click from deal incoming proposal open same convo
 
    def __str__(self):
        return f'Conversation for Deal={self.deal_id}'
 
 
class Messages(models.Model):
    id              = models.UUIDField(primary_key=True, db_default=RandomUUID(), editable=False)
    conversation    = models.ForeignKey(Conversations, on_delete=models.CASCADE, related_name='messages')
    sender          = models.ForeignKey(customUsersData, on_delete=models.CASCADE, related_name='messages')
    message         = models.TextField(blank=True, null=True)
    attachment_url  = models.TextField(blank=True, null=True)
    attachment_type = models.CharField(max_length=100, blank=True, null=True)
    attachment_size = models.BigIntegerField(blank=True, null=True)
    is_read         = models.BooleanField(default=False)
    created_at      = models.DateTimeField(auto_now_add=True)
 
    class Meta:
        managed  = True
        db_table = 'messages'
 
    def __str__(self):
        return f'Message={self.id} read={self.is_read}'
 

 
class Notifications(models.Model):
    TYPE_CHOICES = (
        ('new_proposal',      'New Proposal'),
        ('proposal_accepted', 'Proposal Accepted'),
        ('proposal_rejected', 'Proposal Rejected'),
        ('deal_started',      'Deal Started'),
        ('deal_completed',    'Deal Completed'),
        ('new_message',       'New Message'),
        ('new_offer',         'New Offer'),
        ('new_matched_request', 'New Matched Request'),
        ('payment_received',  'Payment Received'),
        ('deliverable_submitted', 'Deliverable Submitted'),
    )
 
    id         = models.UUIDField(primary_key=True, db_default=RandomUUID(), editable=False)
    conversation = models.ForeignKey(Conversations,on_delete=models.CASCADE,null=True, blank=True, related_name="notifications",)
    user       = models.ForeignKey(customUsersData, on_delete=models.CASCADE, related_name='notifications')
    title      = models.CharField(max_length=255)
    message    = models.TextField(blank=True, null=True)
    type       = models.CharField(max_length=30, choices=TYPE_CHOICES)
    is_read    = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
 
    class Meta:
        managed  = True
        db_table = 'notifications'
 
    def __str__(self):
        return f'Notification={self.title} user={self.user_id}'
 

 
class Contactus(models.Model):
    id         = models.UUIDField(primary_key=True, db_default=RandomUUID(), editable=False)
    username   = models.CharField(max_length=150)
    email      = models.CharField(max_length=255)
    topic      = models.CharField(max_length=100)
    message    = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
 
    class Meta:
        managed  = True
        db_table = 'contactus'
 
    def __str__(self):
        return f'ContactUs={self.username} topic={self.topic}'

class AIConversation(models.Model):
    """
    One conversation thread per user per context.
    A user can have multiple conversations — e.g. one for support,
    one for general questions, one for a specific deal context.
 
    """
 
    id         = models.UUIDField(primary_key=True, db_default=RandomUUID(), editable=False)
    user       = models.ForeignKey(customUsersData,on_delete=models.CASCADE,related_name='ai_conversations')
    is_active  = models.BooleanField(default=True)    
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
 
    class Meta:
        managed  = True
        db_table = 'ai_conversations'
        ordering = ['-updated_at']  
 
    def __str__(self):
        return f'AIConversation={self.id} user={self.user.email} context={self.context}'
 
 
class AIMessage(models.Model):
    """
    A single message turn inside an AIConversation.
    Every user message and every AI reply is stored as a row here.
    role = "user"  → message typed by the user
    role = "model" → reply from Gemini
    """
 
    ROLE_CHOICES = (
        ('user',  'User'),    
        ('model', 'Model'),   # reply from Gemini
    )
 
    id           = models.UUIDField(primary_key=True, db_default=RandomUUID(), editable=False)
    conversation = models.ForeignKey(AIConversation,on_delete=models.CASCADE,related_name='messages')
    role         = models.CharField(max_length=10, choices=ROLE_CHOICES)
    content      = models.TextField()
    # # token count returned by Gemini useful for monitoring API costs
    # token_count  = models.IntegerField(blank=True, null=True)
    created_at   = models.DateTimeField(auto_now_add=True)
 
    class Meta:
        managed  = True
        db_table = 'ai_messages'
        ordering = ['created_at']   # oldest first
 
    def __str__(self):
        return f'AIMessage={self.id} role={self.role} conversation={self.conversation_id}'
 

class NotificationPreference(models.Model):
    """
    per-user toggles from Settings > Notifications. No row = defaults (the same values the UI starts with).
    new_message is enforced by upsert_message_notification; new_matched_request, deal_status_update and
    payment_received by NotificationService. weekly_digest and product_updates are stored only (no email sender yet).
    """
    id                   = models.UUIDField(primary_key=True, db_default=RandomUUID(), editable=False)
    user                 = models.OneToOneField(customUsersData, on_delete=models.CASCADE, related_name='notification_preference')
    new_matched_request  = models.BooleanField(default=True)
    new_message          = models.BooleanField(default=True)
    deal_status_update   = models.BooleanField(default=True)
    payment_received     = models.BooleanField(default=False)
    weekly_digest        = models.BooleanField(default=False)
    product_updates      = models.BooleanField(default=False)
    created_at           = models.DateTimeField(auto_now_add=True)
    updated_at           = models.DateTimeField(auto_now=True)

    TOGGLE_FIELDS = ('new_matched_request', 'new_message', 'deal_status_update', 'payment_received', 'weekly_digest', 'product_updates')

    class Meta:
        managed  = True
        db_table = 'notification_preferences'

    def __str__(self):
        return f'NotificationPreference user={self.user_id}'

    @classmethod
    def wants(cls, user_id, field):
        """True when the user has not turned this notification off (no row = the field's default)."""
        value = cls.objects.filter(user_id=user_id).values_list(field, flat=True).first()
        return cls._meta.get_field(field).default if value is None else value
