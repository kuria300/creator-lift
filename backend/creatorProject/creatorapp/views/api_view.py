import logging
import uuid
from django.utils import timezone
from django.core.cache import cache
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError  # 400s go through custom_exception_handler: {success, error, details}
from rest_framework import status
from django.conf import settings
from ..serializer import Userserializer, Goggleserializer
from django.contrib.auth import get_user_model
from rest_framework.permissions import AllowAny, IsAuthenticated
from creatorapp.authentication.authentication import JWTAuthentication
from ..models import Profiles, AIMessage, AIConversation
from ..utils import client_ip, verify_turnstile
from ..ai.services.agent import AIagent
from ..ai.serializers import ChatInputSerializer, ChatOutputSerializer, GuestChatSerializer


agent = AIagent()
logger = logging.getLogger(__name__)

class ChatView(APIView):
    def post(self, request):
        data_serialized = ChatInputSerializer(data=request.data)

        if not data_serialized.is_valid():
            raise ValidationError(data_serialized.errors)

        message= data_serialized.validated_data.get('message')
        conversation_id= data_serialized.validated_data.get('conversation_id')
        sender_id=request.user.id
        try:
            result = agent.handle_message(
                message=message,
                conversation_id=conversation_id,
                sender_id=sender_id
                )
            # handle_message catches its own errors and returns {success: False, error}; without this
            # check that became a 200 with no reply, so the chat showed an empty bubble
            if not result.get('success'):
                logger.error("ChatView: handle_message failed for user %s: %s", sender_id, result.get('error'))
                return Response({'error': result.get('error') or 'The assistant could not reply.'}, status=502)

            output_serializer = ChatOutputSerializer(data=result)
            if not output_serializer.is_valid():
                logger.error("ChatView: bad reply shape %s", output_serializer.errors)
                return Response({'error': 'The assistant returned an empty reply.'}, status=502)
            return Response({'result': output_serializer.data}, status=200)

        except Exception as e:
            logger.exception("ChatView failed")
            return Response({'error': str(e)}, status=400)


class GuestChatView(APIView):
    """
    POST /api/chat/guest  { message, turnstile_token }
    the homepage assistant for visitors who aren't signed in. Layers, cheapest first:
      1. global daily cap for all guests together (a known worst-case cost)
      2. backup cap per IP, loose because a whole mobile network can share one IP
      3. main cap per browser, from a signed HttpOnly cookie, so people on a shared IP each get their own
      4. Turnstile, checked before anything is counted, to keep bots out
      5. short messages in, hard-capped replies out (GuestChatSerializer, GUEST_CHAT_MAX_TOKENS)
    History is kept per browser ID, never per IP, so two people on the same IP never see each other's chat.
    """
    permission_classes = [AllowAny]
    authentication_classes = []
    # no DRF throttle here: it identifies clients by the spoofable X-Forwarded-For and its per-IP rate would
    # block a whole mobile network. The trusted-IP, per-browser and global caps below do that job instead.
    WINDOW = 60 * 60 * 24
    COOKIE = 'guest_id'
    COOKIE_SALT = 'guest-chat'

    def _limit_reached(self, message):
        return Response({'error': message, 'limit_reached': True, 'remaining': 0}, status=status.HTTP_429_TOO_MANY_REQUESTS)

    def _bump(self, key):
        # add() is a no-op if the key exists, so the 24h window starts at the first message
        cache.add(key, 0, timeout=self.WINDOW)
        try:
            cache.incr(key)
        except ValueError:  # expired between add and incr
            cache.set(key, 1, timeout=self.WINDOW)

    def post(self, request):
        ip = client_ip(request)
        # a tampered or missing cookie just means a new browser ID
        guest_id = request.get_signed_cookie(self.COOKIE, default=None, salt=self.COOKIE_SALT) or uuid.uuid4().hex
        day = timezone.now().strftime('%Y-%m-%d')
        keys = {
            'global': f'guest_chat_global:{day}',
            'ip': f'guest_chat_ip:{ip}',
            'browser': f'guest_chat_count:{guest_id}',
            'history': f'guest_chat_history:{guest_id}',
        }
        signup = 'Create a free account to keep chatting.'

        if cache.get(keys['global'], 0) >= settings.GUEST_CHAT_GLOBAL_LIMIT:
            return self._set_cookie(self._limit_reached(f'The assistant has reached its limit for today. {signup}'), guest_id)
        if cache.get(keys['ip'], 0) >= settings.GUEST_CHAT_IP_LIMIT:
            return self._set_cookie(self._limit_reached(f'Too many free messages from this network today. {signup}'), guest_id)
        used = cache.get(keys['browser'], 0)
        if used >= settings.GUEST_CHAT_LIMIT:
            return self._set_cookie(self._limit_reached(f"You've used your {settings.GUEST_CHAT_LIMIT} free messages. {signup}"), guest_id)

        serializer = GuestChatSerializer(data=request.data)
        if not serializer.is_valid():
            raise ValidationError(serializer.errors)

        if not verify_turnstile(serializer.validated_data.get('turnstile_token'), ip):
            return Response({'error': 'Verification failed. Please try again.'}, status=status.HTTP_400_BAD_REQUEST)

        message = serializer.validated_data['message']
        history = cache.get(keys['history'], [])
        try:
            reply = agent.handle_guest_message(message, history)
        except Exception:
            # a failed reply doesn't use up one of the visitor's messages
            logger.exception('guest chat reply failed')
            return Response({'error': 'The assistant is unavailable right now. Please try again shortly.'}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        history = (history + [{'role': 'user', 'content': message}, {'role': 'model', 'content': reply}])[-4:]
        cache.set(keys['history'], history, timeout=self.WINDOW)
        for k in ('global', 'ip', 'browser'):
            self._bump(keys[k])

        response = Response({'reply': reply, 'remaining': settings.GUEST_CHAT_LIMIT - used - 1}, status=status.HTTP_200_OK)
        return self._set_cookie(response, guest_id)

    def _set_cookie(self, response, guest_id):
        # HttpOnly: page scripts can't read or copy it. Signed: the server rejects a hand-edited ID
        response.set_signed_cookie(
            self.COOKIE, guest_id, salt=self.COOKIE_SALT, max_age=self.WINDOW,
            httponly=True, samesite='Lax', secure=not settings.DEBUG,
        )
        return response


class ChatHistoryView(APIView):
    """
    GET /api/chat/history/?conversation_id=uuid
 
    Returns full conversation history for a given conversation_id.
    Called by React when the chatbot opens and a saved conversation_id exists.
    """
 
    def get(self, request):
        conversation_id = request.query_params.get('conversation_id')
 
        if not conversation_id:
            return Response({'messages': []}, status=200)
 
        try:
            conversation = AIConversation.objects.get(
                id=conversation_id,
                user_id=request.user.id,   
            )
        except AIConversation.DoesNotExist:
            return Response({'messages': []}, status=200)
 
        messages = AIMessage.objects.filter(
            conversation=conversation
        ).order_by('created_at')
 
        data = [
            {'sender': m.role, 'text': m.content}
            for m in messages
        ]
 
        return Response({'messages': data}, status=200)
 







