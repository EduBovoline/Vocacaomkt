#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Script de Notificação e Submissão Instantânea para IndexNow e Motores de IA
(Bing, Perplexity, Copilot, Seznam, Naver)
"""

import json
import ssl
import sys
import urllib.error
import urllib.request
from pathlib import Path

INDEXNOW_KEY = "b63a2948c2674e7bb414169dc20689fa"
HOST = "vocacao.digital"
KEY_LOCATION = f"https://{HOST}/{INDEXNOW_KEY}.txt"

SITE_DIR = Path(__file__).resolve().parents[1]
BLOG_DIR = SITE_DIR / "blog"


def build_url_list() -> list[str]:
    urls = [
        f"https://{HOST}/",
        f"https://{HOST}/exterior",
        f"https://{HOST}/en",
        f"https://{HOST}/blog",
        f"https://{HOST}/vocacao-update",
        f"https://{HOST}/llms.txt",
        f"https://{HOST}/llms-full.txt",
        f"https://{HOST}/portfolio",
        f"https://{HOST}/presenca-local",
        f"https://{HOST}/diagnostico",
        f"https://{HOST}/privacidade",
    ]
    if BLOG_DIR.exists():
        for post in sorted(BLOG_DIR.glob("*.html")):
            if post.stem != "index":
                urls.append(f"https://{HOST}/blog/{post.stem}")
    return urls


URLS_TO_INDEX = build_url_list()


def submit_indexnow() -> bool:
    endpoint = "https://api.indexnow.org/indexnow"
    payload = {
        "host": HOST,
        "key": INDEXNOW_KEY,
        "keyLocation": KEY_LOCATION,
        "urlList": URLS_TO_INDEX
    }

    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        endpoint,
        data=data,
        headers={"Content-Type": "application/json; charset=utf-8", "User-Agent": "Vocacao-Index-Engine/1.0"}
    )

    ctx = ssl.create_default_context()
    print(f"[*] Disparando submissao IndexNow para {len(URLS_TO_INDEX)} URLs...")
    try:
        with urllib.request.urlopen(req, context=ctx, timeout=15) as res:
            status = res.getcode()
            print(f"[+] IndexNow respondeu com status {status} (200/202 = Sucesso!)")
            return status in (200, 202)
    except urllib.error.HTTPError as e:
        print(f"[!] Resposta HTTP do IndexNow: {e.code} ({e.reason})", file=sys.stderr)
        return False
    except Exception as e:
        print(f"[-] Erro de conexao IndexNow: {e}", file=sys.stderr)
        return False


def ping_sitemaps():
    print("[*] Submissao via IndexNow cobre Bing, Copilot, Seznam, Naver e parceiros automaticamente.")


if __name__ == "__main__":
    ok = submit_indexnow()
    ping_sitemaps()
    if not ok:
        sys.exit(1)
    print("[*] Ciclo de submissao e notificacao aos crawlers concluido!")
