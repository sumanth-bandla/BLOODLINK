import logging
import smtplib
import ssl
from email.message import EmailMessage
from urllib.parse import urlencode

from fastapi import HTTPException

from app.core.config import get_settings

logger = logging.getLogger(__name__)


def smtp_is_configured() -> bool:
    settings = get_settings()
    if not settings.smtp_host or not settings.smtp_from_email:
        return False
    if bool(settings.smtp_username) != bool(settings.smtp_password):
        return False
    return True


def _render_html_email(title: str, intro: str, cta_label: str | None, cta_url: str | None, footer_note: str) -> str:
    button_html = ""
    if cta_label and cta_url:
        button_html = (
            f'<p style="margin:24px 0;">'
            f'<a href="{cta_url}" style="display:inline-block;background:#b91c1c;color:#ffffff;'
            f'text-decoration:none;font-weight:600;padding:12px 24px;border-radius:8px;">'
            f'{cta_label}</a></p>'
        )
    return f"""<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <div style="background:#991b1b;padding:20px 24px;color:#ffffff;">
      <strong style="font-size:18px;letter-spacing:0.06em;">BLOODLINK</strong>
      <div style="font-size:12px;opacity:0.9;margin-top:4px;">Blood Donation &amp; Emergency Coordination</div>
    </div>
    <div style="padding:24px;">
      <h1 style="margin:0 0 12px;font-size:20px;color:#0f172a;">{title}</h1>
      <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">{intro}</p>
      {button_html}
      <p style="margin:16px 0 0;font-size:13px;line-height:1.5;color:#64748b;">{footer_note}</p>
    </div>
    <div style="padding:16px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
      Need help? Contact BLOODLINK Support at support@bloodlink.example.
    </div>
  </div>
</body>
</html>"""


def _send_email(recipient: str, subject: str, text_body: str, html_body: str, *, raise_on_unconfigured: bool = True) -> bool:
    settings = get_settings()
    if not smtp_is_configured():
        if raise_on_unconfigured:
            raise HTTPException(status_code=503, detail="Email delivery is not configured")
        logger.info("SMTP is not configured; skipping email delivery for subject=%s", subject)
        return False

    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = settings.smtp_from_email
    message["To"] = recipient
    message.set_content(text_body)
    message.add_alternative(html_body, subtype="html")

    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as server:
            server.starttls(context=ssl.create_default_context())
            if settings.smtp_username and settings.smtp_password:
                server.login(settings.smtp_username, settings.smtp_password)
            server.send_message(message)
        return True
    except (OSError, smtplib.SMTPException) as error:
        logger.exception("Could not send email subject=%s", subject)
        if raise_on_unconfigured:
            raise HTTPException(status_code=503, detail="Email could not be sent; try again later") from error
        return False


def send_verification_email(recipient: str, token: str, *, raise_on_unconfigured: bool = True) -> bool:
    settings = get_settings()
    verify_url = f"{settings.web_app_url.rstrip('/')}/verify-email?{urlencode({'token': token})}"
    text_body = (
        "Welcome to BLOODLINK.\n\n"
        f"Verify your email address within 24 hours: {verify_url}\n\n"
        "If you did not create a BLOODLINK account, you can ignore this email."
    )
    html_body = _render_html_email(
        title="Verify your BLOODLINK email",
        intro="Thank you for joining BLOODLINK. Please confirm your email address to activate full account access.",
        cta_label="Verify Email Address",
        cta_url=verify_url,
        footer_note="This verification link expires in 24 hours. If you did not create an account, you can safely ignore this message.",
    )
    return _send_email(recipient, "Verify your BLOODLINK email", text_body, html_body, raise_on_unconfigured=raise_on_unconfigured)


def send_password_reset_email(recipient: str, token: str) -> None:
    settings = get_settings()
    reset_url = f"{settings.web_app_url.rstrip('/')}/reset-password?{urlencode({'token': token})}"
    text_body = (
        "A password reset was requested for your BLOODLINK account.\n\n"
        f"Use this one-time link within 30 minutes: {reset_url}\n\n"
        "If you did not request this, you can ignore this email."
    )
    html_body = _render_html_email(
        title="Reset your BLOODLINK password",
        intro="We received a request to reset the password for your BLOODLINK account.",
        cta_label="Reset Password",
        cta_url=reset_url,
        footer_note="This one-time link expires in 30 minutes. If you did not request a password reset, you can ignore this email.",
    )
    _send_email(recipient, "Reset your BLOODLINK password", text_body, html_body, raise_on_unconfigured=True)


def send_password_changed_notification(recipient: str) -> None:
    text_body = (
        "Your BLOODLINK account password was recently changed.\n\n"
        "All active sessions have been signed out. If you did not make this change, contact support immediately."
    )
    html_body = _render_html_email(
        title="Your BLOODLINK password was changed",
        intro="Your BLOODLINK account password was recently updated and all active sessions were signed out for your security.",
        cta_label=None,
        cta_url=None,
        footer_note="If you did not make this change, please contact BLOODLINK support immediately.",
    )
    _send_email(recipient, "Security notice: BLOODLINK password changed", text_body, html_body, raise_on_unconfigured=False)
