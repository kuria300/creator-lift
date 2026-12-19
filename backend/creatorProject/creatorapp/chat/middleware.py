import jwt
from django.http.cookie import parse_cookie
from django.contrib.auth import get_user_model
from django.contrib.auth.models import AnonymousUser
from rest_framework.response import Response
from channels.db import database_sync_to_async
from channels.middleware import BaseMiddleware
from ..authentication.jwt_utils import jwt_decode

@database_sync_to_async
def get_user(user_id):
    User=get_user_model()
    try:
        return User.objects.get(pk=user_id)
    except User.DoesNotExist:
        return AnonymousUser()

class JWTAuthMiddleware(BaseMiddleware):
    async def __call__(self, scope, receive, send):
        scope = dict(scope)  # we first copythe scope dont mosify the scope directly
        scope["user"] = AnonymousUser()  # set by default and wen error occurs 401 we set as anonymous then permissions decide if i can access 
        scope['token_exp']=0

        # the browser sends the HttpOnly access_token cookie with the handshake, so the token never goes in the
        # URL (where nginx logs and browser history would keep it) and page scripts never touch it.
        # scope["headers"] is a list of (name, value) byte pairs
        cookie_header = dict(scope.get('headers', [])).get(b'cookie', b'').decode('latin-1')
        token = parse_cookie(cookie_header).get('access_token')

        if token:
            try:
                payload=jwt_decode(token=token) # add token exp for the token so they expire at same time 
                scope['token_exp']= payload['exp']
                scope['user']= await get_user(payload.get('user_id'))
            except (jwt.InvalidTokenError, KeyError):
                pass                  

        print("MIDDLEWARE reached:", scope.get("path"))
    
        return await super().__call__(scope, receive, send)
