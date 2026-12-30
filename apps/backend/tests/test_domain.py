from fastapi.testclient import TestClient
import uuid

from app.main import app

client = TestClient(app)


def test_blood_request_validation_requires_units():
    response = client.post("/api/v1/blood-requests", json={
        "blood_group": "A+",
        "units_required": 0,
        "hospital_name": "Fictional Hospital",
        "city": "Test City",
        "district": "Test District",
        "required_by": "2027-01-15",
    })
    assert response.status_code in {401, 422}


def test_donor_search_returns_page_shape():
    response = client.get("/api/v1/donors", params={"page": 1, "page_size": 20})
    assert response.status_code == 200
    body = response.json()
    assert body["page"] == 1
    assert body["page_size"] == 20
    assert "items" in body


def register_and_login(email: str) -> str:
    client.post("/api/v1/auth/register", json={
        "full_name": "Fictional Test User",
        "email": email,
        "password": "SecurePass123!",
        "role": "donor",
    })
    response = client.post("/api/v1/auth/login", json={"email": email, "password": "SecurePass123!"})
    assert response.status_code == 200
    return response.json()["access_token"]


def test_messages_are_limited_to_conversation_members():
    suffix = uuid.uuid4().hex
    first_token = register_and_login(f"first-{suffix}@example.com")
    second_token = register_and_login(f"second-{suffix}@example.com")
    outsider_token = register_and_login(f"outsider-{suffix}@example.com")

    first_user = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {first_token}"}).json()
    second_user = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {second_token}"}).json()
    outsider_headers = {"Authorization": f"Bearer {outsider_token}"}

    conversation = client.post(
        "/api/v1/messages/conversations",
        headers={"Authorization": f"Bearer {first_token}"},
        json={"participant_id": second_user["id"]},
    )
    assert conversation.status_code == 201
    conversation_id = conversation.json()["id"]

    sent = client.post(
        "/api/v1/messages",
        headers={"Authorization": f"Bearer {first_token}"},
        json={"conversation_id": conversation_id, "content": "Hello"},
    )
    assert sent.status_code == 200
    assert sent.json()["sender_id"] == first_user["id"]

    history = client.get(
        f"/api/v1/messages/{conversation_id}",
        headers={"Authorization": f"Bearer {second_token}"},
    )
    assert history.status_code == 200
    assert len(history.json()) == 1

    denied = client.get(f"/api/v1/messages/{conversation_id}", headers=outsider_headers)
    assert denied.status_code == 404


def test_authenticated_events_stream_delivers_live_messages():
    suffix = uuid.uuid4().hex
    sender_token = register_and_login(f"sender-{suffix}@example.com")
    receiver_token = register_and_login(f"receiver-{suffix}@example.com")
    sender_headers = {"Authorization": f"Bearer {sender_token}"}
    receiver_headers = {"Authorization": f"Bearer {receiver_token}"}
    receiver = client.get("/api/v1/auth/me", headers=receiver_headers).json()
    conversation = client.post(
        "/api/v1/messages/conversations",
        headers=sender_headers,
        json={"participant_id": receiver["id"]},
    ).json()

    with client.websocket_connect(f"/api/v1/events/ws?token={receiver_token}") as websocket:
        assert websocket.receive_json()["type"] == "presence.changed"
        message = client.post(
            "/api/v1/messages",
            headers=sender_headers,
            json={"conversation_id": conversation["id"], "content": "Real-time test"},
        )
        assert message.status_code == 200
        event = websocket.receive_json()
        assert event["type"] == "message.created"
        assert event["data"]["content"] == "Real-time test"

        presence = client.get("/api/v1/users/presence", params={"ids": receiver["id"]}, headers=sender_headers)
        assert presence.json()["online"][receiver["id"]] is True


def test_nearby_request_notifies_live_donor():
    suffix = uuid.uuid4().hex
    donor_token = register_and_login(f"nearby-donor-{suffix}@example.com")
    requester_token = register_and_login(f"requester-{suffix}@example.com")
    donor_headers = {"Authorization": f"Bearer {donor_token}"}
    requester_headers = {"Authorization": f"Bearer {requester_token}"}
    profile = client.put(
        "/api/v1/donors/me",
        headers=donor_headers,
        json={"blood_group": "B+", "city": "Example City", "district": "Central", "is_available": True},
    )
    assert profile.status_code == 200

    with client.websocket_connect(f"/api/v1/events/ws?token={donor_token}") as websocket:
        websocket.receive_json()
        created = client.post(
            "/api/v1/blood-requests",
            headers=requester_headers,
            json={
                "blood_group": "O-",
                "units_required": 2,
                "hospital_name": "Fictional Hospital",
                "city": "Example City",
                "district": "Central",
                "required_by": "2027-01-15",
                "urgency": "urgent",
            },
        )
        assert created.status_code == 201
        assert websocket.receive_json()["type"] == "blood_request.created"
        notification_event = websocket.receive_json()
        assert notification_event["type"] == "notification.created"
        assert notification_event["data"]["kind"] == "blood_request"

        notifications = client.get("/api/v1/notifications", headers=donor_headers)
        assert notifications.status_code == 200
        assert notifications.json()["items"][0]["kind"] == "blood_request"
