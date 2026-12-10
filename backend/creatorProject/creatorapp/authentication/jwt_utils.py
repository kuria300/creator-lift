import jwt
from django.conf import settings

SECRET_KEY= settings.JWT_SECRET_KEY

def jwt_decode(token):
    """ return a decded token """
    return jwt.decode(token, SECRET_KEY, algorithms=['HS256'])
