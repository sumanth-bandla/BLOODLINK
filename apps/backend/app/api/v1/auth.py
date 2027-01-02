import hashlib
import logging
import secrets
import smtplib
import ssl
from collections.abc import Mapping
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from typing import Literal, TypedDict
from urllib.parse import urlencode

import httpx
from authlib.integrations.base_client.errors import OAuthError
from fastapi import APIRouter, Cookie, Depends, HTTPException, Response, status
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, EmailStr, Field, TypeAdapter, ValidationError, field_validator
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from starlette.requests import Request

from app.core.config import get_settings
from app.core.email import (
    send_password_changed_notification,
    send_password_reset_email,
    send_verification_email,
    smtp_is_configured,
)
from app.core.oauth import callback_uri, oauth, provider_is_configured
from app.core.rate_limit import client_identifier, rate_limiter
from app.core.security import create_access_token, create_refresh_token, get_current_user, hash_password, verify_password
from app.db.session import get_db
from app.models.auth import EmailVerificationToken, OAuthIdentity, PasswordResetToken, RefreshToken, User

router = APIRouter(prefix="/auth", tags=["authentication"])
logger = logging.getLogger(__name__)
SUPPORTED_PROVIDERS = ("google", "facebook", "linkedin")
_password_reset_email = send_password_reset_email


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)
    role: str = Field(default="donor", pattern="^(donor|requester|hospital|blood_bank)$")

    @field_validator("full_name")
    @classmethod
    def normalize_full_name(cls, value: str) -> str:
        normalized = value.strip()
        if len(normalized) < 2:
            raise ValueError("Full name must contain at least two non-space characters")
        return normalized


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class SendVerificationRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=32, max_length=128)
    password: str = Field(min_length=10, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class RefreshCookieOptions(TypedDict):
    httponly: bool
    secure: bool
    samesite: Literal["lax", "none"]
    path: str


def _cookie_settings() -> RefreshCookieOptions:
    settings = get_settings()
    production = settings.environment.lower() == "production"
    return {
        "httponly": True,
        "secure": production,
        "samesite": "none" if production else "lax",
        "path": f"{settings.api_prefix}/auth",
    }


def _set_refresh_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        "bloodlink_refresh",
        token,
        max_age=get_settings().refresh_token_days * 24 * 60 * 60,
        **_cookie_settings(),
    )


def _clear_refresh_cookie(response: Response) -> None:
    response.delete_cookie("bloodlink_refresh", **_cookie_settings())


def _validate_cookie_origin(request: Request) -> None:
    origin = request.headers.get("origin")
    allowed_origins = {configured.rstrip("/") for configured in get_settings().cors_origins}
    if origin and origin.rstrip("/") not in allowed_origins:
        raise HTTPException(status_code=403, detail="This request origin is not allowed")


def _issue_session(user: User, db: Session, response: Response) -> TokenResponse:
    refresh_token, token_hash, expires = create_refresh_token()
    session = RefreshToken(user_id=user.id, token_hash=token_hash, expires_at=expires)
    db.add(session)
    db.flush()
    db.commit()
    _set_refresh_cookie(response, refresh_token)
    return TokenResponse(access_token=create_access_token(user.id, user.role, session.id))


def _token_digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


async def _facebook_profile(code: str) -> dict[str, object]:
    settings = get_settings()
    async with httpx.AsyncClient(timeout=10) as client:
        token_response = await client.get(
            "https://graph.facebook.com/v27.0/oauth/access_token",
            params={
                "client_id": settings.facebook_client_id,
                "client_secret": settings.facebook_client_secret,
                "redirect_uri": callback_uri("facebook"),
                "code": code,
            },
        )
        token_response.raise_for_status()
        token_data = token_response.json()
        if not isinstance(token_data, dict) or not isinstance(token_data.get("access_token"), str):
            raise ValueError("Facebook did not return an access token")
        profile_response = await client.get(
            "https://graph.facebook.com/v27.0/me",
            params={"fields": "id,name,email"},
            headers={"Authorization": f"Bearer {token_data['access_token']}"},
        )
        profile_response.raise_for_status()
        profile = profile_response.json()
        if not isinstance(profile, dict):
            raise ValueError("Facebook did not return an identity")
        return profile


def _password_reset_email(recipient: str, token: str) -> None:
    settings = get_settings()
    if not settings.smtp_host or not settings.smtp_from_email:
        raise HTTPException(status_code=503, detail="Password reset email is not configured")
    if bool(settings.smtp_username) != bool(settings.smtp_password):
        raise HTTPException(status_code=503, detail="Password reset email is not configured correctly")

    reset_url = f"{settings.web_app_url.rstrip('/')}/reset-password?{urlencode({'token': token})}"
    message = EmailMessage()
    message["Subject"] = "Reset your BLOODLINK password"
    message["From"] = settings.smtp_from_email
    message["To"] = recipient
    message.set_content(
        "A password reset was requested for your BLOODLINK account.\n\n"
        f"Use this one-time link within 30 minutes: {reset_url}\n\n"
        "If you did not request this, you can ignore this email."
    )

    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as server:
            server.starttls(context=ssl.create_default_context())
            if settings.smtp_username and settings.smtp_password:
                server.login(settings.smtp_username, settings.smtp_password)
            server.send_message(message)
    except (OSError, smtplib.SMTPException) as error:
        logger.exception("Could not send password reset email")
        raise HTTPException(status_code=503, detail="Password reset email could not be sent; try again later") from error


@router.get("/providers")
def providers():
    return {"providers": {name: provider_is_configured(name) for name in SUPPORTED_PROVIDERS}}


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    normalized_email = str(payload.email).lower()
    if db.query(User).filter(User.email == normalized_email).first():
        raise HTTPException(status_code=409, detail="An account already uses this email")
    user = User(
        email=normalized_email,
        full_name=payload.full_name,
        password_hash=hash_password(payload.password),
        role=payload.role,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        if db.query(User).filter(User.email == normalized_email).first():
            raise HTTPException(status_code=409, detail="An account already uses this email")
        raise
    db.refresh(user)
    raw_token = secrets.token_urlsafe(32)
    db.add(EmailVerificationToken(
        user_id=user.id,
        token_hash=_token_digest(raw_token),
        expires_at=datetime.now(timezone.utc) + timedelta(hours=24),
    ))
    db.commit()
    send_verification_email(user.email, raw_token, raise_on_unconfigured=False)
    return {"id": user.id, "email": user.email, "full_name": user.full_name, "role": user.role, "email_verified": user.email_verified}


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    normalized_email = str(payload.email).lower()
    rate_limiter.check(f"login:{client_identifier(request)}:{normalized_email}", max_requests=10, window_seconds=300)
    user = db.query(User).filter(User.email == normalized_email, User.deleted_at.is_(None)).first()
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is unavailable")
    return _issue_session(user, db, response)


@router.post("/refresh", response_model=TokenResponse)
def refresh(
    response: Response,
    request: Request,
    refresh_cookie: str | None = Cookie(default=None, alias="bloodlink_refresh"),
    db: Session = Depends(get_db),
):
    _validate_cookie_origin(request)
    token = refresh_cookie
    if not token:
        _clear_refresh_cookie(response)
        raise HTTPException(status_code=401, detail="Session is unavailable")

    now = datetime.now(timezone.utc)
    stored = db.query(RefreshToken).join(User).filter(
        RefreshToken.token_hash == _token_digest(token),
        RefreshToken.revoked_at.is_(None),
        RefreshToken.expires_at > now,
        User.deleted_at.is_(None),
        User.is_active.is_(True),
    ).with_for_update().first()
    if stored is None:
        _clear_refresh_cookie(response)
        raise HTTPException(status_code=401, detail="Invalid or expired session")

    stored.revoked_at = now
    new_refresh, new_hash, expires = create_refresh_token()
    new_session = RefreshToken(user_id=stored.user_id, token_hash=new_hash, expires_at=expires)
    db.add(new_session)
    db.flush()
    db.commit()
    _set_refresh_cookie(response, new_refresh)
    return TokenResponse(access_token=create_access_token(stored.user_id, stored.user.role, new_session.id))


@router.post("/logout")
def logout(
    response: Response,
    request: Request,
    refresh_cookie: str | None = Cookie(default=None, alias="bloodlink_refresh"),
    db: Session = Depends(get_db),
):
    _validate_cookie_origin(request)
    token = refresh_cookie
    if token:
        stored = db.query(RefreshToken).filter(
            RefreshToken.token_hash == _token_digest(token),
            RefreshToken.revoked_at.is_(None),
        ).first()
        if stored:
            stored.revoked_at = datetime.now(timezone.utc)
            db.commit()
    _clear_refresh_cookie(response)
    return {"status": "logged_out"}


@router.post("/forgot-password", status_code=status.HTTP_202_ACCEPTED)
def forgot_password(payload: ForgotPasswordRequest, request: Request, db: Session = Depends(get_db)):
    rate_limiter.check(f"forgot:{client_identifier(request)}", max_requests=5, window_seconds=300)
    if not smtp_is_configured():
        raise HTTPException(status_code=503, detail="Password reset email is not configured")

    message = {"message": "If that address is registered, a password reset link will be sent."}
    user = db.query(User).filter(User.email == str(payload.email).lower(), User.deleted_at.is_(None)).first()
    if user is None or not user.is_active:
        return message

    now = datetime.now(timezone.utc)
    for previous in db.query(PasswordResetToken).filter(
        PasswordResetToken.user_id == user.id,
        PasswordResetToken.used_at.is_(None),
    ):
        previous.used_at = now

    raw_token = secrets.token_urlsafe(32)
    db.add(PasswordResetToken(
        user_id=user.id,
        token_hash=_token_digest(raw_token),
        expires_at=now + timedelta(minutes=30),
    ))
    db.commit()
    _password_reset_email(user.email, raw_token)
    return message


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    reset_token = db.query(PasswordResetToken).filter(
        PasswordResetToken.token_hash == _token_digest(payload.token),
        PasswordResetToken.used_at.is_(None),
        PasswordResetToken.expires_at > now,
    ).first()
    if reset_token is None:
        raise HTTPException(status_code=400, detail="This password reset link is invalid or expired")

    user = db.query(User).filter(User.id == reset_token.user_id, User.deleted_at.is_(None)).first()
    if user is None or not user.is_active:
        raise HTTPException(status_code=400, detail="This password reset link is invalid or expired")
    user.password_hash = hash_password(payload.password)
    reset_token.used_at = now
    for active_session in db.query(RefreshToken).filter(
        RefreshToken.user_id == user.id,
        RefreshToken.revoked_at.is_(None),
    ):
        active_session.revoked_at = now
    db.commit()
    send_password_changed_notification(user.email)
    return {"message": "Password reset. Sign in with your new password."}


@router.post("/send-verification", status_code=status.HTTP_202_ACCEPTED)
def send_verification(payload: SendVerificationRequest, request: Request, db: Session = Depends(get_db)):
    rate_limiter.check(f"verify-send:{client_identifier(request)}", max_requests=5, window_seconds=300)
    if not smtp_is_configured():
        raise HTTPException(status_code=503, detail="Verification email is not configured")

    message = {"message": "If that address is registered and unverified, a verification link will be sent."}
    user = db.query(User).filter(User.email == str(payload.email).lower(), User.deleted_at.is_(None)).first()
    if user is None or not user.is_active or user.email_verified:
        return message

    now = datetime.now(timezone.utc)
    for previous in db.query(EmailVerificationToken).filter(
        EmailVerificationToken.user_id == user.id,
        EmailVerificationToken.used_at.is_(None),
    ):
        previous.used_at = now

    raw_token = secrets.token_urlsafe(32)
    db.add(EmailVerificationToken(
        user_id=user.id,
        token_hash=_token_digest(raw_token),
        expires_at=now + timedelta(hours=24),
    ))
    db.commit()
    send_verification_email(user.email, raw_token, raise_on_unconfigured=True)
    return message


@router.get("/verify-email")
def verify_email(token: str, db: Session = Depends(get_db)):
    if len(token) < 32 or len(token) > 128:
        raise HTTPException(status_code=400, detail="This verification link is invalid or expired")
    now = datetime.now(timezone.utc)
    verification_token = db.query(EmailVerificationToken).filter(
        EmailVerificationToken.token_hash == _token_digest(token),
        EmailVerificationToken.used_at.is_(None),
        EmailVerificationToken.expires_at > now,
    ).first()
    if verification_token is None:
        raise HTTPException(status_code=400, detail="This verification link is invalid or expired")

    user = db.query(User).filter(User.id == verification_token.user_id, User.deleted_at.is_(None)).first()
    if user is None or not user.is_active:
        raise HTTPException(status_code=400, detail="This verification link is invalid or expired")

    user.email_verified = True
    verification_token.used_at = now
    db.commit()
    return {"message": "Email verified. You can now sign in."}


@router.get("/oauth/{provider}")
async def start_oauth(provider: str, request: Request):
    if provider not in SUPPORTED_PROVIDERS or not provider_is_configured(provider):
        raise HTTPException(status_code=404, detail="This sign-in provider is not configured")
    if provider == "facebook":
        settings = get_settings()
        state = secrets.token_urlsafe(32)
        request.session["bloodlink_facebook_oauth_state"] = state
        query = urlencode({
            "client_id": settings.facebook_client_id,
            "redirect_uri": callback_uri(provider),
            "response_type": "code",
            "scope": "email,public_profile",
            "state": state,
        })
        return RedirectResponse(f"https://www.facebook.com/v27.0/dialog/oauth?{query}", status_code=303)
    client = oauth.create_client(provider)
    if client is None:
        raise HTTPException(status_code=503, detail="This sign-in provider is unavailable")
    parameters = {}
    if provider != "facebook":
        parameters["code_verifier"] = secrets.token_urlsafe(48)
    return await client.authorize_redirect(request, callback_uri(provider), **parameters)


@router.get("/oauth/{provider}/callback")
async def oauth_callback(provider: str, request: Request, db: Session = Depends(get_db)):
    settings = get_settings()
    failure_url = f"{settings.web_app_url.rstrip('/')}/login?auth_error="
    if provider not in SUPPORTED_PROVIDERS or not provider_is_configured(provider):
        return RedirectResponse(f"{failure_url}provider_unavailable", status_code=303)

    if provider == "facebook":
        expected_state = request.session.pop("bloodlink_facebook_oauth_state", None)
        returned_state = request.query_params.get("state", "")
        code = request.query_params.get("code", "")
        if not expected_state or not secrets.compare_digest(expected_state, returned_state) or not code:
            return RedirectResponse(f"{failure_url}provider_failed", status_code=303)
        try:
            profile = await _facebook_profile(code)
        except (httpx.HTTPError, ValueError) as error:
            logger.warning("OAuth sign-in failed for provider facebook (%s)", type(error).__name__)
            return RedirectResponse(f"{failure_url}provider_failed", status_code=303)
    else:
        client = oauth.create_client(provider)
        if client is None:
            return RedirectResponse(f"{failure_url}provider_unavailable", status_code=303)
        try:
            token = await client.authorize_access_token(request)
            profile = token.get("userinfo")
        except (OAuthError, httpx.HTTPError) as error:
            logger.warning("OAuth sign-in failed for provider %s (%s)", provider, type(error).__name__)
            return RedirectResponse(f"{failure_url}provider_failed", status_code=303)

    if not isinstance(profile, Mapping):
        return RedirectResponse(f"{failure_url}provider_profile_incomplete", status_code=303)
    profile = dict(profile)
    provider_user_id = str(profile.get("sub") or profile.get("id") or "")
    email = str(profile.get("email") or "").strip().lower()
    if not provider_user_id or not email:
        return RedirectResponse(f"{failure_url}provider_profile_incomplete", status_code=303)
    try:
        email = str(TypeAdapter(EmailStr).validate_python(email))
    except ValidationError:
        return RedirectResponse(f"{failure_url}provider_profile_incomplete", status_code=303)
    if provider in {"google", "linkedin"} and profile.get("email_verified") is not True:
        return RedirectResponse(f"{failure_url}provider_email_unverified", status_code=303)

    identity = db.query(OAuthIdentity).filter(
        OAuthIdentity.provider == provider,
        OAuthIdentity.provider_user_id == provider_user_id,
    ).first()
    if identity:
        user = db.query(User).filter(User.id == identity.user_id, User.deleted_at.is_(None)).first()
        if user is None or not user.is_active:
            return RedirectResponse(f"{failure_url}account_unavailable", status_code=303)
    else:
        user = db.query(User).filter(User.email == email, User.deleted_at.is_(None)).first()
        if user is not None:
            if not user.is_active or not user.email_verified or profile.get("email_verified") is not True:
                return RedirectResponse(f"{failure_url}account_exists", status_code=303)
        else:
            full_name = str(profile.get("name") or email.split("@", 1)[0]).strip()[:150]
            user = User(
                email=email,
                full_name=full_name or "BLOODLINK member",
                password_hash=hash_password(secrets.token_urlsafe(48)),
                role="donor",
                email_verified=profile.get("email_verified") is True,
            )
            db.add(user)
            db.flush()
        db.add(OAuthIdentity(user_id=user.id, provider=provider, provider_user_id=provider_user_id))
        db.commit()

    redirect = RedirectResponse(f"{settings.web_app_url.rstrip('/')}/auth/callback", status_code=303)
    _issue_session(user, db, redirect)
    return redirect


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return {"id": user.id, "email": user.email, "full_name": user.full_name, "role": user.role, "email_verified": user.email_verified}
