"""Public chat names must not include an identity-provider subject."""

from django.contrib.auth.base_user import AbstractBaseUser
from django.contrib.auth.models import AnonymousUser


def public_account_name(user: AbstractBaseUser | AnonymousUser) -> str:
    account = getattr(user, "account", None)
    if account and account.username:
        return account.username
    username = user.get_username()
    return username if username and "|" not in username else "Member"
