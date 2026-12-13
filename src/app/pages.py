"""Páginas HTML simples servidas pela própria API: link com senha, link indisponível e prévia para redes sociais."""
from html import escape

from fastapi.responses import HTMLResponse

STYLE = """
:root{color-scheme:light dark;--bg:#f6f7fb;--card:#fff;--ink:#14171f;--muted:#5b6270;--line:#dfe2ea;--accent:#2f5bea}
@media (prefers-color-scheme:dark){:root{--bg:#0e1117;--card:#161a22;--ink:#e8eaf0;--muted:#9aa1ae;--line:#2a2f3a;--accent:#7d9bff}}
*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;background:var(--bg);color:var(--ink);
font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;padding:16px}
main{width:100%;max-width:400px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:28px}
h1{font-size:1.3rem;margin:0 0 6px}p{color:var(--muted);margin:0 0 18px}
input{width:100%;height:44px;border:1px solid var(--line);border-radius:8px;padding:0 12px;font:inherit;background:transparent;color:inherit}
button{width:100%;height:44px;margin-top:12px;border:0;border-radius:8px;background:var(--accent);color:#fff;font:inherit;font-weight:600;cursor:pointer}
.error{color:#d43c3c;margin:10px 0 0}
"""


def _page(title: str, body: str, status_code: int = 200, head: str = "") -> HTMLResponse:
    html = (
        f'<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">'
        f'<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">'
        f"<title>{escape(title)}</title>{head}<style>{STYLE}</style></head><body><main>{body}</main></body></html>"
    )
    return HTMLResponse(html, status_code=status_code, headers={"Cache-Control": "no-store"})


def password_page(code: str, error: str | None = None, status_code: int = 200) -> HTMLResponse:
    message = f'<p class="error" role="alert">{escape(error)}</p>' if error else ""
    return _page(
        "Link protegido",
        "<h1>Link protegido</h1><p>Digite a senha para continuar.</p>"
        f'<form method="post" action="/{escape(code)}"><label for="password" style="position:absolute;left:-9999px">Senha</label>'
        '<input id="password" name="password" type="password" required autofocus autocomplete="current-password" placeholder="Senha">'
        f"{message}<button>Abrir link</button></form>",
        status_code,
    )


def unavailable_page(message: str, status_code: int) -> HTMLResponse:
    return _page("Link indisponível", f"<h1>Link indisponível</h1><p>{escape(message)}</p>", status_code)


def preview_page(title: str, description: str | None, image: str | None, url: str) -> HTMLResponse:
    """Para robôs de prévia (WhatsApp, Slack...): as meta tags escolhidas, sem redirecionar."""
    tags = [("og:title", title), ("og:url", url), ("og:type", "website"), ("twitter:card", "summary_large_image" if image else "summary")]
    if description:
        tags.append(("og:description", description))
    if image:
        tags.append(("og:image", image))
    head = "".join(f'<meta property="{name}" content="{escape(value)}">' for name, value in tags)
    return _page(title, f"<h1>{escape(title)}</h1><p>{escape(description or '')}</p>", head=head)


def wants_html(accept: str | None) -> bool:
    return "text/html" in (accept or "")
