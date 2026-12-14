"""Envio de e-mails por SMTP. Sem SMTP_HOST, o e-mail só aparece no log, para desenvolvimento."""
import logging
import smtplib
import ssl
from email.message import EmailMessage

from app.config import settings

logger = logging.getLogger("uvicorn.error")


def _deliver(message: EmailMessage) -> None:
    if not settings.smtp_host:
        logger.info("E-mail não enviado (SMTP_HOST vazio):\n%s", message)
        return
    smtp_class = smtplib.SMTP_SSL if settings.smtp_tls == "ssl" else smtplib.SMTP
    with smtp_class(settings.smtp_host, settings.smtp_port, timeout=20) as smtp:
        if settings.smtp_tls == "starttls":
            smtp.starttls(context=ssl.create_default_context())
        if settings.smtp_user:
            smtp.login(settings.smtp_user, settings.smtp_password)
        smtp.send_message(message)


def send(to: str, subject: str, body: str) -> None:
    """Chamado em segundo plano. Uma falha vai para o log e não derruba a requisição."""
    message = EmailMessage()
    message["From"] = settings.smtp_from
    message["To"] = to
    message["Subject"] = subject
    message.set_content(body)
    try:
        _deliver(message)
    except (OSError, smtplib.SMTPException):
        logger.exception("Falha ao enviar e-mail para %s", to)


def send_password_reset(to: str, name: str, token: str) -> None:
    send(
        to,
        "Redefina sua senha",
        f"Olá, {name}.\n\n"
        "Para criar uma nova senha, abra o link abaixo. Ele vale por 1 hora e só pode ser usado uma vez:\n\n"
        f"{settings.app_base_url}/#/nova-senha/{token}\n\n"
        "Se não foi você que pediu, ignore este e-mail. Sua senha continua a mesma.\n",
    )


def send_email_verification(to: str, name: str, token: str) -> None:
    send(
        to,
        "Confirme seu e-mail",
        f"Olá, {name}.\n\n"
        "Para confirmar que este e-mail é seu, abra o link abaixo. Ele vale por 7 dias:\n\n"
        f"{settings.app_base_url}/#/verificar-email/{token}\n\n"
        "Se você não criou uma conta, ignore este e-mail.\n",
    )


def send_invite(to: str, inviter: str, workspace: str, token: str) -> None:
    send(
        to,
        f"{inviter} convidou você para o espaço {workspace}",
        f"Olá!\n\n{inviter} convidou você para participar do espaço \"{workspace}\" no URL Shortener.\n\n"
        "Para aceitar, abra o link abaixo. Ele vale por 7 dias:\n\n"
        f"{settings.app_base_url}/#/convite/{token}\n\n"
        f"Entre ou crie sua conta com este e-mail ({to}). Se não esperava o convite, ignore este e-mail.\n",
    )


def send_alert(to: str, subject: str, body: str) -> None:
    send(to, subject, body + f"\n\nVeja os dados em {settings.app_base_url}\n")


def send_weekly_report(to: str, name: str, workspace: str, summary: str) -> None:
    send(
        to,
        f"Resumo da semana: {workspace}",
        f"Olá, {name}.\n\nOs acessos dos links de \"{workspace}\" nos últimos 7 dias:\n\n{summary}\n\n"
        f"Veja tudo no painel: {settings.app_base_url}\n\n"
        "Para não receber mais, desligue o relatório semanal no dashboard do espaço.\n",
    )
