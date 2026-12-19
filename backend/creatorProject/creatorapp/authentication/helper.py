from django.conf import settings


def set_auth_cookie(response, token):
    # HttpOnly: page scripts can't read the token, the browser still sends it on API calls and the
    # websocket handshake (see chat/middleware.py). secure outside DEBUG so it only travels over https.
    response.set_cookie(
        key='access_token',
        value=token,
        httponly=True,
        secure=not settings.DEBUG,
        samesite='Lax',
        max_age=60 * 60 * 2
    )
