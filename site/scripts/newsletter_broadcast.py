#!/usr/bin/env python3
"""Create a Resend broadcast draft for the AIMUG list, and schedule it once Colin has approved it.

    python3 scripts/newsletter_broadcast.py draft <email.html> --subject "..." [--dry-run]
    python3 scripts/newsletter_broadcast.py schedule <broadcast-id> <YYYY-MM-DDTHH:MM, Central>

draft builds the email from an HTML fragment (the plain-text part is derived from it), aimed at the "AIMUG" segment,
and only creates a draft. schedule runs only after Colin approved that draft's text, list and time: it refuses unless
every contact in the segment clears NEWSLETTER_BLOCKLIST, then schedules the broadcast and reads back what Resend queued.
The HTML must contain {{{RESEND_UNSUBSCRIBE_URL}}}; Resend fills it per recipient.

RESEND_API_KEY and NEWSLETTER_BLOCKLIST come from the environment or the macOS Keychain
(services resend-api-key and aimug-newsletter-blocklist). Adapted from colinmcnamara.com-blog/scripts/newsletter_draft.py.
"""
import html
import json
import os
import re
import subprocess
import sys
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

SEGMENT_ID = "8379f94c-5ded-4651-ac6a-794e5479fe21"  # "AIMUG" (same as functions/_lib/newsletter.js)
FROM = os.environ.get("NEWSLETTER_FROM", "AIMUG <hello@updates.aimug.org>")
REPLY_TO = os.environ.get("NEWSLETTER_REPLY_TO", "hello@aimug.org")
KEYCHAIN = {"RESEND_API_KEY": "resend-api-key", "NEWSLETTER_BLOCKLIST": "aimug-newsletter-blocklist"}


def setting(name: str) -> str:
    if os.environ.get(name):
        return os.environ[name]
    r = subprocess.run(["security", "find-generic-password", "-s", KEYCHAIN[name], "-w"], capture_output=True, text=True)
    if r.returncode or not r.stdout.strip():
        sys.exit(f"{name} not in env or Keychain ({KEYCHAIN[name]})")
    return r.stdout.strip()


def resend(method: str, path: str, body: dict | None = None) -> dict:
    req = urllib.request.Request(f"https://api.resend.com{path}", method=method,
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Authorization": f"Bearer {setting('RESEND_API_KEY')}", "Content-Type": "application/json", "User-Agent": "aimug.org newsletter scripts"})
    try:
        with urllib.request.urlopen(req) as r:
            return json.load(r)
    except urllib.error.HTTPError as err:
        sys.exit(f"Resend error {err.code} on {method} {path}: {err.read().decode()[:300]}")


def to_text(fragment: str) -> str:
    t = re.sub(r"<a\b[^>]*href=([\"'])(.*?)\1[^>]*>(.*?)</a>", lambda m: f"{m.group(3)} ({m.group(2)})" if m.group(3).strip() != m.group(2) else m.group(2), fragment, flags=re.S | re.I)
    t = re.sub(r"</(p|h\d|li|div|tr)>|<br\s*/?>", "\n", t)
    t = re.sub(r"<li\b[^>]*>", "- ", t)
    t = re.sub(r"<[^>]+>", "", t)
    return re.sub(r"\n{3,}", "\n\n", html.unescape(t)).strip() + "\n"


def draft(path: str, subject: str, dry: bool) -> None:
    body = Path(path).read_text()
    if "{{{RESEND_UNSUBSCRIBE_URL}}}" not in body or "{{{RESEND_UNSUBSCRIBE_URL}}}" not in to_text(body):
        sys.exit("refusing: the HTML (or its text version) has no {{{RESEND_UNSUBSCRIBE_URL}}} unsubscribe link")
    payload = {"segment_id": SEGMENT_ID, "from": FROM, "reply_to": REPLY_TO, "subject": subject,
               "html": body, "text": to_text(body), "name": f"{Path(path).stem} (draft from newsletter_broadcast.py)"}
    assert "send" not in payload and "scheduled_at" not in payload  # drafts only, by design
    if dry:
        print(json.dumps({k: v for k, v in payload.items() if k != "html"}, indent=2))
        return
    d = resend("POST", "/broadcasts", payload)
    print(f"Draft created (not sent): {d['id']}\nAfter Colin approves: schedule {d['id']} <YYYY-MM-DDTHH:MM>")


def schedule(broadcast_id: str, when_ct: str) -> None:
    ct = ZoneInfo("America/Chicago")
    when = datetime.fromisoformat(when_ct).replace(tzinfo=ct)
    b = resend("GET", f"/broadcasts/{broadcast_id}")
    if b.get("segment_id") != SEGMENT_ID or b.get("status") != "draft":
        sys.exit(f"refusing: broadcast is {b.get('status')} for segment {b.get('segment_id')}, expected a draft for {SEGMENT_ID}")
    blocked = [a.strip().lower() for a in setting("NEWSLETTER_BLOCKLIST").split(",") if a.strip()]
    if not blocked:
        sys.exit("refusing: NEWSLETTER_BLOCKLIST is empty")
    contacts, after = [], None
    while True:  # the whole segment, page by page
        page = resend("GET", f"/segments/{SEGMENT_ID}/contacts?limit=100" + (f"&after={after}" if after else ""))
        contacts += page.get("data", [])
        if not page.get("has_more"):
            break
        after = contacts[-1]["id"]
    hits = sum(any(bl in c["email"].strip().lower() for bl in blocked) for c in contacts)
    if hits:  # never print the addresses themselves
        sys.exit(f"refusing: {hits} blocklisted contact(s) in the segment; remove them in Resend first. Nothing scheduled.")
    print(f"segment screened: {len(contacts)} contacts, 0 blocklisted")
    if when < datetime.now(ct) + timedelta(hours=1):  # Resend would send a past time right away
        sys.exit(f"refusing: {when:%a %b %d %I:%M %p} CT is past or under an hour away. Nothing scheduled.")
    resend("POST", f"/broadcasts/{broadcast_id}/send", {"scheduled_at": when.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")})
    back = resend("GET", f"/broadcasts/{broadcast_id}")
    at = datetime.fromisoformat(back["scheduled_at"].replace("Z", "+00:00")) if back.get("scheduled_at") else None
    print(f"Resend holds: status={back.get('status')} subject={back.get('subject')!r} scheduled={at.astimezone(ct):%a %b %d %I:%M %p %Z}" if at
          else f"Resend holds: status={back.get('status')}, no scheduled_at")
    if back.get("status") not in ("scheduled", "queued") or at != when:
        sys.exit("STOP: read-back does not match the requested schedule; check it in Resend")


def main(argv: list[str]) -> None:
    subject = argv[argv.index("--subject") + 1] if "--subject" in argv else ""
    args = [a for a in argv if not a.startswith("--") and a != subject]
    if args[:1] == ["draft"] and len(args) == 2 and subject:
        return draft(args[1], subject, "--dry-run" in argv)
    if args[:1] == ["schedule"] and len(args) == 3:
        return schedule(args[1], args[2])
    sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
