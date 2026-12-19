import re
import secrets

from django.contrib.auth import get_user_model

# one place for username rules: format, "is it taken" (case-insensitive) and picking a free one
class Usernames:
    PATTERN = re.compile(r'^[a-zA-Z][a-zA-Z0-9_]{4,14}$')  # same rule as the signup form (AuthSchema.js)
    MAX = 15

    @classmethod
    def is_valid(cls, name):
        return bool(name) and bool(cls.PATTERN.fullmatch(name))

    @classmethod
    def is_taken(cls, name, exclude_pk=None):
        qs = get_user_model().objects.filter(username__iexact=name)
        if exclude_pk is not None:
            qs = qs.exclude(pk=exclude_pk)
        return qs.exists()

    @classmethod
    def make_available(cls, raw):
        """
        turn anything (a Google display name, an email) into a valid username nobody has,
        e.g. 'Wanjiku Kamau' -> 'WanjikuKamau', or 'WanjikuKamau42' if that's taken
        """
        base = re.sub(r'[^a-zA-Z0-9_]', '', raw or '')
        base = re.sub(r'^[^a-zA-Z]+', '', base)  # must start with a letter
        if len(base) < 3:
            base = 'user' + base
        base = base[:cls.MAX - 2]  # leave room for 2 digits

        if len(base) >= 5 and not cls.is_taken(base):
            return base
        for _ in range(30):
            candidate = f'{base}{secrets.randbelow(100):02d}'
            if cls.is_valid(candidate) and not cls.is_taken(candidate):
                return candidate
        # very crowded base: 4 digits gives 10,000 more options
        while True:
            candidate = f'{base[:cls.MAX - 4]}{secrets.randbelow(10000):04d}'
            if not cls.is_taken(candidate):
                return candidate
