import requests
from django.conf import settings
from .models import OfferTags
from rest_framework.response import Response
from rest_framework.views import exception_handler
from django.db.models import Case, IntegerField, Value, When

#custom exception handler for rest framework
def custom_exception_handler(exc, context):
    # call rest_framework exception handler
    # to get the error response
    response = exception_handler(exc, context)

    if response is None:   # a real bug, not a DRF error
        return None     # Django will produce the 500

    data = response.data

    if isinstance(data, dict) and "detail" in data:
        message, details = str(data["detail"]), None
    else:
        # validation errors: surface the first real reason instead of a generic "Invalid input."
        # details keeps the full per-field errors, so the response shape is unchanged
        message, details = first_error_message(data) or "Invalid input.", data

    response.data = {
        "success": False,
        "error": message,
        "details": details,
    }
    return response



def first_error_message(data, field=None):
    """
    DRF validation errors nest as {field: [msg, ...]} (or lists/dicts deeper for nested serializers).
    Return the first message, prefixed with its field name so "This field is required." still makes sense.
    """
    if isinstance(data, dict):
        for key, value in data.items():
            name = None if key in ("non_field_errors", "detail") else key
            message = first_error_message(value, name or field)
            if message:
                return message
        return None
    if isinstance(data, (list, tuple)):
        for item in data:
            message = first_error_message(item, field)
            if message:
                return message
        return None
    if data in (None, ""):
        return None
    text = str(data)
    return f"{field.replace('_', ' ').capitalize()}: {text}" if field else text


def verify_turnstile(token, remote_ip=None):

    if not token:
        print("Turnstile: no token received from the frontend")
        return False
    
    url='https://challenges.cloudflare.com/turnstile/v0/siteverify'
    data={
        'secret': settings.TURNSTILE_SECRET_KEY,
        'response':token,
        'remoteip': remote_ip
    }

    try:
        verify_ts = requests.post(url, data=data, timeout=5)
        res = verify_ts.json()
    except (requests.RequestException, ValueError) as e:
        # Handles network timeouts or connection drops
        print("Turnstile: request to Cloudflare failed:", repr(e))
        return False

    
    return res.get('success', False)


def get_or_create_tags(names):
    """
    offers and requests share the offer_tags table: reuse a tag whose name matches ignoring case, otherwise create it
    names are already cleaned by the serializer (trimmed, deduped)
    """
    tags = []
    for name in names:
        tag = OfferTags.objects.filter(name__iexact=name).first()
        if tag is None:
            tag = OfferTags.objects.create(name=name)
        tags.append(tag)
    return tags


class ProposalOrdering:
    """ brand-side proposal lists: pending (still needs a reply) first, then newest first """

    @staticmethod
    def pending_first(queryset):
        return queryset.order_by(
            Case(When(status='pending', then=Value(0)), default=Value(1), output_field=IntegerField()),
            '-created_at', 'id',
        )


def client_ip(request):
    """
    the visitor's IP as set by our own proxy. nginx overwrites X-Real-IP with the address it actually saw,
    so a client can't fake it the way it can fake X-Forwarded-For. Falls back to the socket address
    (correct when there is no proxy, e.g. tests and runserver).
    """
    return request.META.get(settings.TRUSTED_IP_HEADER) or request.META.get('REMOTE_ADDR')
