import uuid

from fastapi.testclient import TestClient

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


def test_login_rejects_invalid_password():
    response = client.post("/api/v1/auth/login", json={"email": "missing@example.com", "password": "wrong-password"})
    assert response.status_code == 401
