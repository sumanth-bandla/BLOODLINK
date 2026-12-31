import os

from authlib.integrations.starlette_client import OAuth

from app.core.config import get_settings


settings = get_settings()
oauth = OAuth()


def register_provider(name: str, client_id: str | None, client_secret: str | None) -> None:
    if not client_id or not client_secret:
        return

    metadata_url = (
        "https://accounts.google.com/.well-known/openid-configuration"
        if name == "google"
        else "https://www.linkedin.com/oauth/.well-known/openid-configuration"
    )
    oauth.register(
        name=name,
        client_id=client_id,
        client_secret=client_secret,
        server_metadata_url=metadata_url,
        client_kwargs={"scope": "openid email profile"},
    )


register_provider("google", settings.google_client_id, settings.google_client_secret)
register_provider("linkedin", settings.linkedin_client_id, settings.linkedin_client_secret)


def provider_is_configured(name: str) -> bool:
    client_id = getattr(settings, f"{name}_client_id", None)
    client_secret = getattr(settings, f"{name}_client_secret", None)
    if not client_id or not client_secret:
        return False
    return name == "facebook" or oauth.create_client(name) is not None


def callback_uri(name: str) -> str:
    base_url = settings.backend_public_url or os.getenv("RENDER_EXTERNAL_URL")
    if not base_url and (vercel_url := os.getenv("VERCEL_URL")):
        base_url = vercel_url if vercel_url.startswith(("http://", "https://")) else f"https://{vercel_url}"
    base_url = base_url or "http://127.0.0.1:8000"
    return f"{base_url.rstrip('/')}{settings.api_prefix}/auth/oauth/{name}/callback"
