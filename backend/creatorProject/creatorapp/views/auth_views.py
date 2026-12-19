import requests
import jwt as pyjwt
import re
from django.shortcuts import render
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError  # 400s go through custom_exception_handler: {success, error, details}
from rest_framework import status
from django.conf import settings
from ..serializer import Userserializer, Goggleserializer, ForgotPasswordSerializer, ResetPasswordSerializer
import logging
from rest_framework.throttling import ScopedRateThrottle
from django.contrib.auth.tokens import default_token_generator
from django.utils.http import urlsafe_base64_encode, urlsafe_base64_decode
from django.utils.encoding import force_bytes, force_str
from django.core.mail import send_mail
from django.core.exceptions import ValidationError as DjangoValidationError
from django.contrib.auth import get_user_model
from rest_framework.permissions import AllowAny, IsAuthenticated
from creatorapp.authentication.authentication import JWTAuthentication
from ..models import Profiles
from ..utils import verify_turnstile, client_ip
from ..authentication.helper import set_auth_cookie
from ..usernames import Usernames

User = get_user_model() #referrrence the currently active usermodel in auth_user_model in settings.py
authentication= JWTAuthentication()

# Create your views here.
class homePage(APIView):
    def get(self, request):
        my_message={'message':'hello', 'age':23}
        
        return Response(data=my_message, status=status.HTTP_200_OK)

class LogoutPage(APIView):
    permission_classes=[IsAuthenticated]
    
    def post(self,request):
        response= Response({'message': 'successfully Logged out'})
        response.delete_cookie('access_token')
        return response


class normal_loginPage(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []  # disables auth entirely

    def post(self, request):
        data=request.data


        if 'email' not in data or 'password' not in data:
            return Response({'error':'All fields are required'}, status=status.HTTP_400_BAD_REQUEST)

        remote_ip = client_ip(request)  # trusted X-Real-IP from nginx, not the spoofable X-Forwarded-For

        if not verify_turnstile(data.get('turnstile_token'), remote_ip):
            return Response({'error': 'Verification failed'}, status=400)
        
        try:
            existing_email=User.objects.get(email=data.get('email'))

            if not existing_email.check_password(data.get('password')):
                return Response({'error':'Invalid Credentials'}, status=status.HTTP_400_BAD_REQUEST)
            
            # create token
            token= authentication.create_token(existing_email)

            serializer=Userserializer(existing_email)

             
            response= Response({"data": serializer.data,'is_new': False}, status=status.HTTP_200_OK)

            set_auth_cookie(response, token)
            
            return response
        except User.DoesNotExist:

            return Response({'error': 'Invalid Credentials'}, status=status.HTTP_400_BAD_REQUEST)


class RegisterPage(APIView):
    permission_classes = [AllowAny]
    authentication_classes = [] 

    def post(self, request):
        data=request.data

        if 'email' not in data or 'password' not in data or 'role' not in data:
            return Response({'error':'All fields are required'}, status=status.HTTP_400_BAD_REQUEST)
        
        remote_ip = client_ip(request)  # trusted X-Real-IP from nginx, not the spoofable X-Forwarded-For

        if not verify_turnstile(data.get('turnstile_token'), remote_ip):
            return Response({'error': 'Verification failed'}, status=400)

        serializer= Userserializer(data=data)

        # serializer.is_valid(raise_exception=True):  for custom_exeception_handler
        if serializer.is_valid():
            user_obj=serializer.save()
            # print(mock) creates a user object

            Profiles.objects.get_or_create(usersdata=user_obj)

            token= authentication.create_token(user_obj)

            response= Response({'data':serializer.data}, status=status.HTTP_201_CREATED)

            set_auth_cookie(response, token)

            return response
   
        raise ValidationError(serializer.errors)


logger = logging.getLogger(__name__)

FORGOT_PASSWORD_MESSAGE = 'If an account exists for that email, we have sent a link to reset your password.'


class ForgotPasswordView(APIView):
    """
    emails a one-time reset link (Django's built-in reset tokens, no extra table needed)

    the response is identical whether the email exists or not, so this endpoint can't be used to find out who has an account
    turnstile + throttle stop it from being used to spam inboxes
    """
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'password_forgot'

    def post(self, request):
        remote_ip = client_ip(request)  # trusted X-Real-IP from nginx, not the spoofable X-Forwarded-For

        if not verify_turnstile(request.data.get('turnstile_token'), remote_ip):
            return Response({'error': 'Verification failed'}, status=400)

        serializer = ForgotPasswordSerializer(data=request.data)
        if not serializer.is_valid():
            raise ValidationError(serializer.errors)

        user = User.objects.filter(email__iexact=serializer.validated_data['email']).first()

        if user:
            # uid is the user's id in a url-safe form, the token is tied to the current password hash and expires after PASSWORD_RESET_TIMEOUT
            # so it stops working once the password is changed
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = default_token_generator.make_token(user)
            reset_link = f"{settings.FRONTEND_URL}/reset-password/{uid}/{token}"

            try:
                send_mail(
                    subject='Reset your Creator Lift password',
                    message=(
                        f"Hi {user.username or 'there'},\n\n"
                        f"Use the link below to set a new password. It expires in {settings.PASSWORD_RESET_TIMEOUT // 60} minutes.\n\n"
                        f"{reset_link}\n\n"
                        "If you didn't ask for this, you can ignore this email."
                    ),
                    from_email=None,  # DEFAULT_FROM_EMAIL
                    recipient_list=[user.email],
                )
            except Exception:
                # still return the generic message so a mail failure doesn't reveal the account exists
                logger.exception('password reset email failed')

        return Response({'message': FORGOT_PASSWORD_MESSAGE}, status=status.HTTP_200_OK)


class UsernameAvailableView(APIView):
    """
    GET /api/username/available?username=WanjikuK27 -> {available, reason}
    lets the signup page check a suggestion before the form is sent. Usernames are shown publicly on
    profiles anyway, so saying one is taken reveals nothing private; the throttle stops bulk scraping.
    """
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'username_check'

    def get(self, request):
        name = (request.query_params.get('username') or '').strip()
        if not Usernames.is_valid(name):
            return Response({'available': False, 'reason': 'invalid'})
        if Usernames.is_taken(name):
            return Response({'available': False, 'reason': 'taken'})
        return Response({'available': True, 'reason': None})


class ResetPasswordView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)
        if not serializer.is_valid():
            raise ValidationError(serializer.errors)

        try:
            user_id = force_str(urlsafe_base64_decode(serializer.validated_data['uid']))
            user = User.objects.get(pk=user_id)
        except (ValueError, TypeError, OverflowError, DjangoValidationError, User.DoesNotExist):
            # DjangoValidationError = the decoded uid isn't a valid UUID
            user = None

        if user is None or not default_token_generator.check_token(user, serializer.validated_data['token']):
            return Response({'error': 'This reset link is invalid or has expired'}, status=status.HTTP_400_BAD_REQUEST)

        user.set_password(serializer.validated_data['newPassword'])
        user.save()

        return Response({'message': 'Password reset successfully. You can now log in.'}, status=status.HTTP_200_OK)


class GoogleLoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []  

    def post(self, request):
        code = request.data.get('code')
        role=request.data.get('role')

        if not code:
            return Response({'error':'no code received'}, status=status.HTTP_400_BAD_REQUEST)
        #print(code)
        token='https://oauth2.googleapis.com/token'
        data={
            'code': code,
            'client_id': settings.GOOGLE_CLIENT_ID,
            'client_secret': settings.GOOGLE_SECRET,
            'redirect_uri': 'postmessage', #I’ll handle the ticket myself, don’t send it anywhere else.” then send to server
            'grant_type': 'authorization_code'
        }
            
        response = requests.post(token, data=data)

        # print(response.status_code)
        # print(response.text)

        token_response = response.json()
        #Google ID Tokens: These are JWTs.  If you want to decode user info locally, you must request and use the id_token, not the access_token.
        # if u want access_token you will have to query external api googleapis
        if 'id_token' not in token_response:
            return Response({'error':'no access token available from Google'}, status=status.HTTP_400_BAD_REQUEST)

        #print(token_response)

        id_token=token_response["id_token"]
        # no need for this access_token already contains user_info no uncesesary network calls to reduce load time on UI
        # headers={
        #     'Authorization': f'Bearer {access_token}'
        # }
        # # print(access_token)
        # user_info=requests.get('https://www.googleapis.com/oauth2/v3/userinfo', headers=headers).json()

        user_info = pyjwt.decode( id_token, options={"verify_signature": False})

        print(user_info)

        username = Usernames.make_available(user_info.get('name') or user_info.get('email', '').split('@')[0])

        user_data={
            "username": username,
            "email":user_info.get('email'),
            "picture":user_info.get('picture'),
            "role":role
        }
        try:
            user_email=User.objects.get(email=user_info.get('email'))

            Profiles.objects.get_or_create(usersdata=user_email)

            token= authentication.create_token(user_email)
            #existing user
            serializer = Userserializer(user_email)
            response= Response({"data": serializer.data, "is_new": False}, status=status.HTTP_200_OK)

            set_auth_cookie(response, token)

            return response
            
        except User.DoesNotExist:
            serializer= Goggleserializer(data=user_data)

            if serializer.is_valid():
                print(serializer.validated_data)
                mock=serializer.save()

                Profiles.objects.get_or_create(usersdata=mock)

                token= authentication.create_token(mock)

                response= Response({"data":serializer.data,"is_new":True}, status=status.HTTP_201_CREATED)

                set_auth_cookie(response, token)
                return response
            print(serializer.errors)
            raise ValidationError(serializer.errors)
        

        

