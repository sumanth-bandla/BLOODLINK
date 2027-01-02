import uuid
from urllib.parse import parse_qs, urlparse

from fastapi.testclient import TestClient

from app.api.v1 import auth
from app.core.config import get_settings
from app.core.oauth import callback_uri
from app.core.security import hash_password, verify_password
from app.main import app

client = TestClient(app)


def test_passwords_are_stored_as_argon2_hashes():
    encoded = hash_password("SecurePass123!")
    assert encoded.startswith("$argon2id$")
    assert verify_password("SecurePass123!", encoded)
    assert not verify_password("IncorrectPass123!", encoded)


def test_register_login_and_me():
    email = f"donor-{uuid.uuid4()}@example.com"
    registration = client.post("/api/v1/auth/register", json={
        "full_name": "Fictional Donor",
        "email": email,
        "password": "SecurePass123!",
        "role": "donor",
    })
    assert registration.status_code == 201

    login = client.post("/api/v1/auth/login", json={"email": email, "password": "SecurePass123!"})
    assert login.status_code == 200
    tokens = login.json()

    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {tokens['access_token']}"})
    assert me.status_code == 200
    assert me.json()["email"] == email
    assert "refresh_token" not in tokens
    assert "httponly" in login.headers["set-cookie"].lower()


def test_login_rejects_invalid_password():
    response = client.post("/api/v1/auth/login", json={"email": "missing@example.com", "password": "wrong-password"})
    assert response.status_code == 401


def test_duplicate_registration_returns_conflict():
    email = f"duplicate-{uuid.uuid4()}@example.com"
    payload = {"full_name": "Duplicate User", "email": email, "password": "SecurePass123!"}
    assert client.post("/api/v1/auth/register", json=payload).status_code == 201
    duplicate = client.post("/api/v1/auth/register", json=payload)
    assert duplicate.status_code == 409
    assert duplicate.json()["detail"] == "An account already uses this email"


def test_registration_rejects_short_password():
    response = client.post("/api/v1/auth/register", json={
        "full_name": "Short Password",
        "email": f"short-{uuid.uuid4()}@example.com",
        "password": "short",
    })
    assert response.status_code == 422


def test_protected_identity_endpoint_rejects_missing_or_invalid_tokens():
    assert client.get("/api/v1/auth/me").status_code == 401
    assert client.get(
        "/api/v1/auth/me",
        headers={"Authorization": "Bearer not-a-valid-token"},
    ).status_code == 401


def test_registration_cannot_self_assign_administrator():
    response = client.post("/api/v1/auth/register", json={
        "full_name": "Unauthorized Admin",
        "email": f"admin-{uuid.uuid4()}@example.com",
        "password": "SecurePass123!",
        "role": "administrator",
    })
    assert response.status_code == 422


def test_refresh_rotates_http_only_cookie_and_logout_revokes_it():
    email = f"session-{uuid.uuid4()}@example.com"
    client.post("/api/v1/auth/register", json={
        "full_name": "Session User",
        "email": email,
        "password": "SecurePass123!",
    })
    login = client.post("/api/v1/auth/login", json={"email": email, "password": "SecurePass123!"})
    assert login.status_code == 200
    first_cookie = login.cookies.get("bloodlink_refresh")
    access_token = login.json()["access_token"]
    assert first_cookie

    refreshed = client.post("/api/v1/auth/refresh")
    second_cookie = refreshed.cookies.get("bloodlink_refresh")
    assert refreshed.status_code == 200
    assert second_cookie and second_cookie != first_cookie
    refreshed_access_token = refreshed.json()["access_token"]
    assert client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {access_token}"},
    ).status_code == 401
    assert client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {refreshed_access_token}"},
    ).status_code == 200

    logout = client.post("/api/v1/auth/logout")
    assert logout.status_code == 200
    assert client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {access_token}"},
    ).status_code == 401
    assert client.post("/api/v1/auth/refresh").status_code == 401


def test_refresh_rejects_untrusted_browser_origin():
    email = f"origin-{uuid.uuid4()}@example.com"
    client.post("/api/v1/auth/register", json={
        "full_name": "Origin User",
        "email": email,
        "password": "SecurePass123!",
    })
    assert client.post("/api/v1/auth/login", json={"email": email, "password": "SecurePass123!"}).status_code == 200

    rejected = client.post(
        "/api/v1/auth/refresh",
        headers={"Origin": "https://attacker.example"},
    )
    assert rejected.status_code == 403
    assert client.post("/api/v1/auth/refresh").status_code == 200


def test_production_refresh_cookie_is_secure_and_http_only(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "environment", "production")
    cookie_options = auth._cookie_settings()
    assert cookie_options["secure"] is True
    assert cookie_options["httponly"] is True
    assert cookie_options["samesite"] == "none"


def test_password_reset_uses_one_time_token_and_revokes_sessions(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "smtp_host", "smtp.example.test")
    monkeypatch.setattr(settings, "smtp_from_email", "no-reply@example.test")
    captured: dict[str, str] = {}
    monkeypatch.setattr(auth, "_password_reset_email", lambda email, token: captured.update(email=email, token=token))

    email = f"reset-{uuid.uuid4()}@example.com"
    client.post("/api/v1/auth/register", json={
        "full_name": "Reset User",
        "email": email,
        "password": "SecurePass123!",
    })
    login = client.post("/api/v1/auth/login", json={"email": email, "password": "SecurePass123!"})
    assert login.status_code == 200
    access_token = login.json()["access_token"]

    requested = client.post("/api/v1/auth/forgot-password", json={"email": email})
    assert requested.status_code == 202
    assert captured["email"] == email
    reset = client.post("/api/v1/auth/reset-password", json={
        "token": captured["token"],
        "password": "AnotherSecurePass123!",
    })
    assert reset.status_code == 200
    assert client.post("/api/v1/auth/reset-password", json={
        "token": captured["token"],
        "password": "SecondPassword123!",
    }).status_code == 400
    assert client.post("/api/v1/auth/refresh").status_code == 401
    assert client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {access_token}"},
    ).status_code == 401
    assert client.post("/api/v1/auth/login", json={"email": email, "password": "SecurePass123!"}).status_code == 401
    assert client.post("/api/v1/auth/login", json={"email": email, "password": "AnotherSecurePass123!"}).status_code == 200


def test_unconfigured_social_provider_does_not_issue_a_session(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "google_client_id", None)
    monkeypatch.setattr(settings, "google_client_secret", None)
    response = client.get("/api/v1/auth/oauth/google", follow_redirects=False)
    assert response.status_code == 404
    assert client.get("/api/v1/auth/providers").json()["providers"]["google"] is False


def test_facebook_callback_rejects_invalid_oauth_state(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "facebook_client_id", "facebook-test-client")
    monkeypatch.setattr(settings, "facebook_client_secret", "facebook-test-secret")
    authorization = client.get("/api/v1/auth/oauth/facebook", follow_redirects=False)
    assert authorization.status_code == 303
    state = parse_qs(urlparse(authorization.headers["location"]).query)["state"][0]

    callback = client.get(
        "/api/v1/auth/oauth/facebook/callback",
        params={"code": "untrusted-code", "state": "incorrect-state"},
        follow_redirects=False,
    )
    assert callback.status_code == 303
    assert "auth_error=provider_failed" in callback.headers["location"]
    assert "bloodlink_refresh" not in callback.cookies
    assert state


def test_oauth_callback_uses_vercel_origin_when_public_origin_is_unset(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "backend_public_url", None)
    monkeypatch.delenv("RENDER_EXTERNAL_URL", raising=False)
    monkeypatch.setenv("VERCEL_URL", "bloodlink-api.example.vercel.app")
    assert callback_uri("google") == "https://bloodlink-api.example.vercel.app/api/v1/auth/oauth/google/callback"


def test_registration_rejects_whitespace_only_name():
    response = client.post("/api/v1/auth/register", json={
        "full_name": "  ",
        "email": f"space-{uuid.uuid4()}@example.com",
        "password": "SecurePass123!",
    })
    assert response.status_code == 422


def test_email_verification_flow_and_token_reuse_rejection(monkeypatch):
    from app.core.rate_limit import rate_limiter

    rate_limiter.reset()
    settings = get_settings()
    monkeypatch.setattr(settings, "smtp_host", "smtp.example.test")
    monkeypatch.setattr(settings, "smtp_from_email", "no-reply@example.test")
    captured: dict[str, str] = {}
    monkeypatch.setattr(
        auth,
        "send_verification_email",
        lambda email, token, raise_on_unconfigured=True: captured.update(email=email, token=token) or True,
    )

    email = f"verify-{uuid.uuid4()}@example.com"
    reg = client.post("/api/v1/auth/register", json={
        "full_name": "Verify User",
        "email": email,
        "password": "SecurePass123!",
    })
    assert reg.status_code == 201
    assert reg.json()["email_verified"] is False
    assert captured["email"] == email
    first_token = captured["token"]

    resend = client.post("/api/v1/auth/send-verification", json={"email": email})
    assert resend.status_code == 202
    second_token = captured["token"]
    assert second_token != first_token

    # Old token should be invalidated
    old_attempt = client.get("/api/v1/auth/verify-email", params={"token": first_token})
    assert old_attempt.status_code == 400

    # New token succeeds
    verified = client.get("/api/v1/auth/verify-email", params={"token": second_token})
    assert verified.status_code == 200

    # Reusing the same token fails
    reuse = client.get("/api/v1/auth/verify-email", params={"token": second_token})
    assert reuse.status_code == 400


def test_login_rate_limiting():
    from app.core.rate_limit import rate_limiter

    rate_limiter.reset()
    email = f"ratelimit-{uuid.uuid4()}@example.com"
    for _ in range(10):
        resp = client.post("/api/v1/auth/login", json={"email": email, "password": "WrongPassword123!"})
        assert resp.status_code == 401

    blocked = client.post("/api/v1/auth/login", json={"email": email, "password": "WrongPassword123!"})
    assert blocked.status_code == 429
    assert "Retry-After" in blocked.headers
    rate_limiter.reset()
