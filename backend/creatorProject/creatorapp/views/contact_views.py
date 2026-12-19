import logging
from django.conf import settings
from django.core.mail import EmailMessage
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from ..serializer import ContactSerializer
from ..utils import verify_turnstile, client_ip

logger = logging.getLogger(__name__)


class ContactView(APIView):
    """
    the public contact form: emails the message to SUPPORT_EMAIL with reply-to set to the sender
    nothing is stored, turnstile + throttle keep it from being used to spam the support inbox
    """
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'contact'

    def post(self, request):
        remote_ip = client_ip(request)  # trusted X-Real-IP from nginx, not the spoofable X-Forwarded-For

        if not verify_turnstile(request.data.get('turnstile_token'), remote_ip):
            return Response({'error': 'Verification failed'}, status=400)

        serializer = ContactSerializer(data=request.data)
        if not serializer.is_valid():
            raise ValidationError(serializer.errors)
        data = serializer.validated_data

        email = EmailMessage(
            subject=f"[Contact] {data['topic']} from {data['name']}",
            body=f"From: {data['name']} <{data['email']}>\nTopic: {data['topic']}\n\n{data['message']}",
            to=[settings.SUPPORT_EMAIL],
            reply_to=[data['email']],
        )
        try:
            email.send()
        except Exception:
            logger.exception('contact email failed')
            return Response({'error': 'Could not send your message. Please try again later.'}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        return Response({'message': "Message sent. We'll reply to your email."}, status=status.HTTP_200_OK)
