import uuid

from fastapi.testclient import TestClient

from app.api.v1 import auth
from app.core.config import get_settings
from app.main import app

client = TestClient(app)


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
    first_cookie = login.cookies.get("bloodlink_refresh")
    assert first_cookie

    refreshed = client.post("/api/v1/auth/refresh")
    second_cookie = refreshed.cookies.get("bloodlink_refresh")
    assert refreshed.status_code == 200
    assert second_cookie and second_cookie != first_cookie

    logout = client.post("/api/v1/auth/logout")
    assert logout.status_code == 200
    assert client.post("/api/v1/auth/refresh").status_code == 401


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
    assert client.post("/api/v1/auth/login", json={"email": email, "password": "SecurePass123!"}).status_code == 401
    assert client.post("/api/v1/auth/login", json={"email": email, "password": "AnotherSecurePass123!"}).status_code == 200


def test_unconfigured_social_provider_does_not_issue_a_session(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "google_client_id", None)
    monkeypatch.setattr(settings, "google_client_secret", None)
    response = client.get("/api/v1/auth/oauth/google", follow_redirects=False)
    assert response.status_code == 404
    assert client.get("/api/v1/auth/providers").json()["providers"]["google"] is False


def test_registration_rejects_whitespace_only_name():
    response = client.post("/api/v1/auth/register", json={
        "full_name": "  ",
        "email": f"space-{uuid.uuid4()}@example.com",
        "password": "SecurePass123!",
    })
    assert response.status_code == 422
