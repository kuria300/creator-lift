import re
from rest_framework import serializers
from django.conf import settings
from django.utils import timezone
from .models import Proposals, customUsersData, CreatorsWorks, Offers, Requests, Deals, AIConversation, AIMessage, Profiles, ProfileSpeciality, Messages, Conversations, Escrow, Payment, Dispute, NotificationPreference, DealDeliverable
from django.contrib.auth.password_validation import validate_password
from django.db import IntegrityError
from .usernames import Usernames

# same rules as strongPassword in the frontend (utilities/PassSchema.js), then Django's built-in validators
def validate_strong_password(value):
    rules = [
        (len(value) >= 8, "Password must be at least 8 characters"),
        (re.search(r'[A-Z]', value), "Must include at least one uppercase letter"),
        (re.search(r'[a-z]', value), "Must include at least one lowercase letter"),
        (re.search(r'[0-9]', value), "Must include at least one number"),
        (re.search(r'[^A-Za-z0-9]', value), "Must include at least one special character"),
    ]
    for passed, message in rules:
        if not passed:
            raise serializers.ValidationError(message)
    validate_password(value)
    return value


class Userserializer(serializers.ModelSerializer):
    # avatar lives on Profiles, not on the user row, so it must be a read-only method field
    avatar_url = serializers.SerializerMethodField()

    class Meta:
        model= customUsersData
        fields=('id', 'email','username','role','password', 'avatar_url')
        extra_kwargs={
            'password': {'write_only': True}
        }

    def get_avatar_url(self, obj):
        profile = getattr(obj, "profile", None)  
        return profile.avatar_url if profile else None
    
    def validate_password(self, value):
        return validate_strong_password(value)

    def validate_username(self, value):
        pattern = r'^[a-zA-Z][a-zA-Z0-9_]{4,14}$'

        if not re.fullmatch(pattern, value):
            raise serializers.ValidationError(
                "Username must start with a letter and be 5–15 characters long. "
            )
        if Usernames.is_taken(value, exclude_pk=getattr(self.instance, 'pk', None)):
            raise serializers.ValidationError("That username is taken. Try another.")
        return value


    def create(self,validated_data):
        # when serializer.save() is called this method will be called
        try:
            user=customUsersData.objects.create_user(**validated_data)
        except IntegrityError:
            # two signups racing for the same name: the DB constraint decides, the loser gets a normal 400
            raise serializers.ValidationError({'username': ["That username is taken. Try another."]})
        return user
    
class Goggleserializer(serializers.ModelSerializer):
    class Meta:
        model = customUsersData
        fields = ("id", "email", "username", "role")
        read_only_fields = ('id',)

    def validate_username(self, value):
        pattern = r'^[a-zA-Z][a-zA-Z0-9_]{4,14}$'

        if not re.fullmatch(pattern, value):
            raise serializers.ValidationError(
                "Username must start with a letter and be 5–15 characters long. "
            )
        if Usernames.is_taken(value, exclude_pk=getattr(self.instance, 'pk', None)):
            raise serializers.ValidationError("That username is taken. Try another.")
        return value 
    def create(self, validated_data):
        return customUsersData.objects.create_user(**validated_data)

class CreatorWorkSerializer(serializers.ModelSerializer):
    tags= serializers.SerializerMethodField()

    class Meta:
        model = CreatorsWorks
        fields = ['id', 'title', 'description', 'platform', 'thumbnail_url', 'tags']

    def get_tags(self, obj):
        # perfoms sql join to get also tags object  so i can access name at same time no tag_id only then fetch name time consuming (select_related)
        # obj represents a sigle creator work, tags-represent all tags related to a creator work, select_related('tag')- represent connection to actual table offertags
        return [t.tag.name for t in obj.tags.all()]
    
class OfferSerializer(serializers.ModelSerializer):
    tags = serializers.SerializerMethodField()

    class Meta:
        model  = Offers
        fields = ['id', 'title','description', 'amount', 'delivery_days', 'status', 'tags']

    def get_tags(self, obj):
        return [ot.tag.name for ot in obj.tags.all()]
    
class RequestSerializer(serializers.ModelSerializer):
    tags = serializers.SerializerMethodField()
    brand = serializers.SerializerMethodField()

    class Meta:
        model= Requests
        fields = ['id', 'title', 'description', 'amount', 'platform', 'deadline', 'status', 'tags', 'brand']

    def get_tags(self, obj):
        # .all() reuses the view's prefetch_related('tags__tag'); select_related here would ignore it and query per request
        return [ rt.tag.name for rt in obj.tags.all()]

    def get_brand(self, obj):
        return obj.brand.username
        

class DealProgressFields(serializers.Serializer):
    """ adds deliverables_count + progress to a deal serializer (views annotate deliverables_count to save a query per deal) """
    deliverables_count = serializers.SerializerMethodField()
    progress = serializers.SerializerMethodField()

    @staticmethod
    def _count(obj):
        count = getattr(obj, 'deliverables_count', None)
        return obj.deliverables.count() if count is None else count

    def get_deliverables_count(self, obj):
        return self._count(obj)

    def get_progress(self, obj):
        from .deliverables import DealProgress
        return DealProgress.for_deal(obj, self._count(obj))


class DeliverableSerializer(serializers.ModelSerializer):
    class Meta:
        model = DealDeliverable
        fields = ['id', 'kind', 'url', 'file_type', 'file_size', 'note', 'created_at']


class CreateDeliverableSerializer(serializers.Serializer):
    """ kind=link needs url (http/https); kind=file needs the storage key from the presign step """
    kind = serializers.ChoiceField(choices=DealDeliverable.KIND_CHOICES)
    url = serializers.URLField(max_length=1000, required=False)
    key = serializers.CharField(max_length=300, required=False)
    note = serializers.CharField(max_length=500, required=False, allow_blank=True)

    def validate(self, data):
        if data['kind'] == 'link':
            url = data.get('url')
            if not url:
                raise serializers.ValidationError({'url': 'Add the link to your work'})
            if not url.lower().startswith(('http://', 'https://')):
                raise serializers.ValidationError({'url': 'Links must start with http:// or https://'})
        elif not data.get('key'):
            raise serializers.ValidationError({'key': 'Upload the file first'})
        return data


class DealSerializer(DealProgressFields, serializers.ModelSerializer):
    brand= serializers.SerializerMethodField()
    title=serializers.SerializerMethodField()
    description=serializers.SerializerMethodField()
    platform=serializers.SerializerMethodField()

    class Meta:
        model=Deals
        fields=['id', 'agreed_price', 'deadline', 'status', 'brand', 'title', 'description', 'platform', 'escrow_status', 'deliverables_count', 'progress' ]

    escrow_status = serializers.SerializerMethodField()

    def get_escrow_status(self, obj):
        # None = brand hasn't paid yet; select_related('escrow') in the view avoids one query per deal
        escrow = getattr(obj, 'escrow', None)
        return escrow.status if escrow else None

    #  obj is one single Deal instance Django passes each row to the serializer one at a time when many=True.
    # brand comes from one deal. brand the FK then usermane to get username from customuserdata
    def get_brand(self, obj):
        return obj.brand.username
    def get_title(self, obj):
        return obj.request.title
    def get_description(self, obj):
        return obj.request.description
    def get_platform(self, obj):
        return obj.request.platform
    

class CreatorOfferSerializer(serializers.ModelSerializer):
    tags = serializers.SerializerMethodField()
    creator_username= serializers.SerializerMethodField()

    class Meta:
        model=Offers
        fields =['id', 'title', 'description', 'amount', 'delivery_days', 'status', 'content_type', 'image_url', 'tags', 'creator_username']

    def get_tags(self, obj):
        return [ot.tag.name for ot in obj.tags.all()] 
    
    def get_creator_username(self, obj):
        return obj.creator.usersdata.username 

class AIMessageSerializer(serializers.ModelSerializer):
    
    class Meta:
        model  = AIMessage
        fields = ['id', 'role', 'content', 'created_at']


class AIConversationSerializer(serializers.ModelSerializer):

    user_id= serializers.SerializerMethodField()
    # read-only=true this field will be ignored during validation and save operations. 
    messages= AIMessageSerializer(many=True, read_only=True)
    

    class Meta:
        model=AIConversation
        fields=['id', 'user_id','is_active', 'created_at', 'messages' ]

    def get_user_id(self, obj):
        return obj.user.id

class ProfileCreatorSerializer(serializers.ModelSerializer):

    username_profile = serializers.SerializerMethodField()
    email_profile = serializers.SerializerMethodField()
    speciality_data = serializers.SerializerMethodField()

    class Meta:
        model=Profiles
        fields=['id', 'bio','avatar_url' ,'tiktok_url', 'instagram_url', 'youtube_url', 'mpesa_phone', 'speciality_data','username_profile', 'email_profile']


    def get_speciality_data(self, obj):
        return [ps.speciality.speciality_name for ps in obj.specialities.select_related('speciality').all()]

    def get_username_profile(self, obj):
        return obj.usersdata.username
    
    def get_email_profile(self, obj):
        return obj.usersdata.email
    

class PasswordChangeSerializer(serializers.Serializer):
    currentPassword = serializers.CharField(write_only=True)
    newPassword = serializers.CharField(write_only=True, min_length=8)
    confirmNewPassword = serializers.CharField(write_only=True)

    def validate_newPassword(self, value):
        # runs Django's builtin password strength rules too
        return validate_strong_password(value)

    def validate(self, data):
        if data['newPassword'] != data['confirmNewPassword']:
            raise serializers.ValidationError({"confirmNewPassword": "Passwords do not match"})

        return data


# ---- create offer (creator) / create request (brand): input only, the owner always comes from request.user

CONTENT_TYPE_CHOICES = Offers.CONTENT_TYPE_CHOICES


def clean_tag_names(value):
    """ trim, drop empty ones and drop duplicates ignoring case ("UGC" and "ugc" are one tag) """
    cleaned, seen = [], set()
    for name in value:
        name = name.strip()
        if name and name.lower() not in seen:
            seen.add(name.lower())
            cleaned.append(name)
    return cleaned


def validate_uploaded_image_url(value):
    """ only accept images uploaded through our own presign flow, never an arbitrary url """
    if value and not value.startswith(f"{settings.MINIO_PUBLIC_URL}/{settings.MINIO_BUCKET}/"):
        raise serializers.ValidationError("Image must be uploaded through Creator Lift")
    return value


class CreateOfferSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=255)
    description = serializers.CharField(max_length=2000, required=False, allow_blank=True)
    amount = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=1)
    delivery_days = serializers.IntegerField(min_value=1, max_value=365)  # SmallIntegerField in the model
    content_type = serializers.ChoiceField(choices=CONTENT_TYPE_CHOICES)
    image_url = serializers.CharField(required=False, allow_blank=True)
    tags = serializers.ListField(child=serializers.CharField(max_length=30), required=False, max_length=5)

    def validate_image_url(self, value):
        return validate_uploaded_image_url(value)

    def validate_tags(self, value):
        return clean_tag_names(value)


class CreateRequestSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=255)
    description = serializers.CharField(max_length=2000, required=False, allow_blank=True)
    amount = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=1)
    # the database enum only accepts these, so reject anything else with a 400 instead of a database error
    platform = serializers.ChoiceField(choices=Requests.PLATFORM_CHOICES, required=False, allow_blank=True)
    deadline = serializers.DateField(required=False, allow_null=True)
    content_type = serializers.ChoiceField(choices=CONTENT_TYPE_CHOICES, required=False, allow_blank=True)
    tags = serializers.ListField(child=serializers.CharField(max_length=30), required=False, max_length=5)

    def validate_deadline(self, value):
        if value and value < timezone.localdate():
            raise serializers.ValidationError("Deadline can't be in the past")
        return value

    def validate_tags(self, value):
        return clean_tag_names(value)


class ForgotPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField()


# public contact form, the topics match the select on the frontend Contact page
class ContactSerializer(serializers.Serializer):
    TOPICS = ('General question', 'Creator account', 'Brand account', 'Payments and escrow', 'Report a problem', 'Partnerships')
    name    = serializers.CharField(max_length=100, trim_whitespace=True)
    email   = serializers.EmailField()
    topic   = serializers.ChoiceField(choices=TOPICS)
    message = serializers.CharField(min_length=10, max_length=3000, trim_whitespace=True)


# uid + token come from the emailed link, the user never types them
class ResetPasswordSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    newPassword = serializers.CharField(write_only=True)
    confirmNewPassword = serializers.CharField(write_only=True)

    def validate_newPassword(self, value):
        return validate_strong_password(value)

    def validate(self, data):
        if data['newPassword'] != data['confirmNewPassword']:
            raise serializers.ValidationError({"confirmNewPassword": "Passwords do not match"})

        return data
    

class BrandSerializer(serializers.ModelSerializer):
    brand_avatarUrl= serializers.SerializerMethodField()
    bio = serializers.SerializerMethodField()
    speciality_tags = serializers.SerializerMethodField()
    active_deals= serializers.IntegerField(read_only=True) # only accepted when serializing an existing data never accepted as input


    class Meta:
        model=customUsersData
        fields =['id', 'username', 'brand_avatarUrl','bio', 'speciality_tags', 'active_deals']

    def get_brand_avatarUrl(self, obj):
        return obj.profile.avatar_url 

    def get_bio(self, obj):
        return obj.profile.bio
    def get_speciality_tags(self, obj):
        return [ps.speciality.speciality_name for ps in obj.profile.specialities.all()]







# brands

class RequestsBrandSerializer(serializers.ModelSerializer):
    tags = serializers.SerializerMethodField()
    num_proposals = serializers.IntegerField(read_only=True)  # This field will be populated by the view using annotate

    class Meta:
        model = Requests
        fields = [ 'id', 'title', 'description', 'amount', 'platform', 'deadline', 'status', 'tags', 'num_proposals']

    def get_tags(self, obj):
        return [rt.tag.name for rt in obj.tags.all()]

class ProposalsBrandSerializer(serializers.ModelSerializer):
    tags = serializers.SerializerMethodField()
    avatar_url= serializers.SerializerMethodField()
    title= serializers.SerializerMethodField()
    username = serializers.SerializerMethodField()
    request_id = serializers.UUIDField(read_only=True)  # lets the proposals page narrow to one request

    class Meta:
        model = Proposals
        fields = ['id','avatar_url','title', 'username', 'delivery_days','proposed_price', 'status', 'tags', 'request_id']

    # proposals have no tags of their own, show the tags of the request they were sent on
    def get_tags(self, obj):
        return [rt.tag.name for rt in obj.request.tags.all()]
    def get_avatar_url(self, obj):
        return obj.creator.avatar_url
    def get_title(self, obj):
        return obj.request.title
    def get_username(self, obj):
        return obj.creator.usersdata.username

class ProfileBrandSerializer(serializers.ModelSerializer):
    username_profile = serializers.SerializerMethodField()
    speciality_data = serializers.SerializerMethodField()
    match_percent = serializers.SerializerMethodField()
    matching_tags = serializers.IntegerField(read_only=True)
    usersdata_id = serializers.UUIDField(source='usersdata.id',read_only=True)
    creator_id = serializers.UUIDField(source='id',read_only=True)

    class Meta:
        model=Profiles
        fields=['id', 'avatar_url', 'creator_id','usersdata_id', 'speciality_data','username_profile', 'match_percent', 'matching_tags']


    def get_speciality_data(self, obj):
        return [ps.speciality.speciality_name for ps in obj.specialities.all()]

    def get_username_profile(self, obj):
        return obj.usersdata.username
    
    def get_email_profile(self, obj):
        return obj.usersdata.email
    def get_match_percent(self, obj):
        total_tags = self.context.get('total_brand_tags', 0)
        if not total_tags:
            return 0
        return round((obj.matching_tags / total_tags) * 100)
    

class DealBrandSerializer(DealProgressFields, serializers.ModelSerializer):
    brand_username= serializers.SerializerMethodField()
    creator_username = serializers.SerializerMethodField()  # the other side of the deal, shown on the brand's deals table
    title=serializers.SerializerMethodField()
    platform=serializers.SerializerMethodField()
    avatar_url= serializers.SerializerMethodField()

    class Meta:
        model=Deals
        fields=['id', 'agreed_price', 'deadline', 'status', 'brand_username', 'creator_username', 'title', 'platform', 'avatar_url', 'escrow_status', 'deliverables_count', 'progress' ]

    escrow_status = serializers.SerializerMethodField()

    def get_escrow_status(self, obj):
        escrow = getattr(obj, 'escrow', None)
        return escrow.status if escrow else None

    def get_brand_username(self, obj):
        return obj.brand.username
    def get_creator_username(self, obj):
        return obj.creator.usersdata.username
    def get_title(self, obj):
        return obj.request.title
    def get_platform(self, obj):
        return obj.request.platform
    def get_avatar_url(self, obj):
        return obj.creator.avatar_url

class OffersBrandSerializer(serializers.ModelSerializer):
    tags = serializers.SerializerMethodField()
    username= serializers.SerializerMethodField()

    class Meta:
        model=Offers
        fields = ['id','image_url','title', 'username', 'amount', 'delivery_days', 'status', 'tags', 'content_type']

    def get_tags(self, obj):
        return [ot.tag.name for ot in obj.tags.all()]
    def get_username(self, obj):
        return obj.creator.username

class CreatorListSerializers(serializers.ModelSerializer):
    creator_avatar_url = serializers.SerializerMethodField()
    bio= serializers.SerializerMethodField()
    speciality_tags = serializers.SerializerMethodField()
    num_deals_done= serializers.IntegerField(read_only=True)  # This field will be populated by the view using annotate
    matching_tags = serializers.IntegerField(read_only=True)
    match_percent = serializers.SerializerMethodField()

    class Meta:
        model = customUsersData
        fields = ['id', 'username', 'bio', 'speciality_tags', 'creator_avatar_url', 'num_deals_done', 'match_percent', 'matching_tags']

    def get_bio(self, obj):
        return obj.profile.bio
    def get_creator_avatar_url(self, obj):
        return obj.profile.avatar_url
    def get_speciality_tags(self, obj):
        return [ps.speciality.speciality_name for ps in obj.profile.specialities.all()]
    def get_match_percent(self, obj):
        ref_tag_count = self.context.get('ref_tag_count', 0)
        if ref_tag_count == 0:
            return 0
        return round((obj.matching_tags / ref_tag_count) * 100)

# we are not serializing a model just the creator_id field
class StartConversationSerializer(serializers.Serializer):
    creator_id = serializers.UUIDField()

class StartConvoFromProposalSerializer(serializers.Serializer):
    proposal_id= serializers.UUIDField()

class StartConvoFromDealSerializer(serializers.Serializer):
    deal_id = serializers.UUIDField()

# input only: creator comes from request.user, never from the body
class CreateProposalSerializer(serializers.Serializer):
    request_id = serializers.UUIDField()
    proposed_price = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=1)
    delivery_days = serializers.IntegerField(min_value=1)

class MessageSerializer(serializers.ModelSerializer):
    sender_username = serializers.SerializerMethodField()

    class Meta:
        model = Messages
        fields = ['id', 'sender_username', "conversation", "sender","message","attachment_url","attachment_type","attachment_size","is_read",'created_at']
        # read_only_fields are derived fields that are not meant to be set by the user during creation or update. They are typically populated automatically by the system or derived from other fields.
        read_only_fields = ['id','conversation', 'sender_username','sender', 'is_read', 'created_at']

    def get_sender_username(self, obj):
        return obj.sender.username

# ---------- escrow / payments ----------


class FundDealSerializer(serializers.Serializer):
    phone = serializers.CharField(max_length=20)  # normalised and checked in escrow_service.normalize_phone


class OpenDisputeSerializer(serializers.Serializer):
    reason = serializers.CharField(min_length=10, max_length=2000)


class AdminDecisionSerializer(serializers.Serializer):
    note = serializers.CharField(max_length=2000, required=False, allow_blank=True)


class ResolveDisputeSerializer(serializers.Serializer):
    decision = serializers.ChoiceField(choices=['release', 'refund'])
    note = serializers.CharField(min_length=5, max_length=2000)


class PaymentSerializer(serializers.ModelSerializer):
    """ for brands and creators: no raw IntaSend data """
    class Meta:
        model = Payment
        fields = ['id', 'kind', 'amount', 'status', 'failed_reason', 'created_at']


class AdminPaymentSerializer(serializers.ModelSerializer):
    deal_id = serializers.UUIDField(source='escrow.deal_id', read_only=True)
    deal_title = serializers.CharField(source='escrow.deal.request.title', read_only=True)

    class Meta:
        model = Payment
        fields = ['id', 'deal_id', 'deal_title', 'kind', 'amount', 'phone', 'status', 'failed_reason',
                  'intasend_invoice_id', 'tracking_id', 'created_at', 'updated_at']


class EscrowSerializer(serializers.ModelSerializer):
    payments = PaymentSerializer(many=True, read_only=True)

    class Meta:
        model = Escrow
        fields = ['id', 'deal_id', 'amount', 'fee', 'creator_amount', 'currency', 'status', 'funded_at', 'closed_at', 'payments']


class DisputeSerializer(serializers.ModelSerializer):
    opened_by_username = serializers.CharField(source='opened_by.username', read_only=True)
    opened_by_role = serializers.CharField(source='opened_by.role', read_only=True)
    resolved_by_username = serializers.CharField(source='resolved_by.username', read_only=True, default=None)
    deal_id = serializers.UUIDField(read_only=True)
    deal_title = serializers.CharField(source='deal.request.title', read_only=True)
    brand_username = serializers.CharField(source='deal.brand.username', read_only=True)
    creator_username = serializers.CharField(source='deal.creator.usersdata.username', read_only=True)
    amount = serializers.DecimalField(source='deal.agreed_price', max_digits=10, decimal_places=2, read_only=True)
    conversation_id = serializers.SerializerMethodField()

    class Meta:
        model = Dispute
        fields = ['id', 'deal_id', 'deal_title', 'brand_username', 'creator_username', 'amount', 'reason', 'status',
                  'opened_by_username', 'opened_by_role', 'resolved_by_username', 'admin_note', 'created_at',
                  'resolved_at', 'conversation_id']

    def get_conversation_id(self, obj):
        # the brand+creator chat, so the admin can read both sides
        conv = Conversations.objects.filter(brand_id=obj.deal.brand_id, creator_id=obj.deal.creator_id).only('id').first()
        return str(conv.id) if conv else None


class AdminEscrowSerializer(serializers.ModelSerializer):
    deal_title = serializers.CharField(source='deal.request.title', read_only=True)
    deal_status = serializers.CharField(source='deal.status', read_only=True)
    brand_username = serializers.CharField(source='deal.brand.username', read_only=True)
    creator_username = serializers.CharField(source='deal.creator.usersdata.username', read_only=True)
    creator_has_phone = serializers.SerializerMethodField()
    has_open_dispute = serializers.BooleanField(read_only=True)

    class Meta:
        model = Escrow
        fields = ['id', 'deal_id', 'deal_title', 'deal_status', 'brand_username', 'creator_username', 'amount', 'fee',
                  'creator_amount', 'status', 'creator_has_phone', 'has_open_dispute', 'funded_at', 'closed_at', 'created_at']

    def get_creator_has_phone(self, obj):
        return bool(obj.deal.creator.mpesa_phone)


class OfferEnquirySerializer(serializers.Serializer):
    """brand's optional note appended to the 'interested in your offer' chat message"""
    note = serializers.CharField(max_length=500, required=False, allow_blank=True, trim_whitespace=True)


class NotificationPreferenceSerializer(serializers.ModelSerializer):
    """GET returns all toggles; PATCH accepts any subset of them (booleans only)"""

    class Meta:
        model = NotificationPreference
        fields = list(NotificationPreference.TOGGLE_FIELDS)
