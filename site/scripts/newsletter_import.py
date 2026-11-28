#!/usr/bin/env python3
"""Import the Buttondown subscriber export into the Resend "AIMUG" segment. Dry run by default.

    python3 scripts/newsletter_import.py <buttondown-subscribers.csv> [--write] [--assume-active]

Keeps only active subscribers (Buttondown type "regular"; unactivated, unsubscribed, churned and spammy rows are
skipped), drops anyone matching NEWSLETTER_BLOCKLIST, and prints counts only, never addresses. --write creates each
contact in Resend, or, if the account already has it, only adds it to the segment (its unsubscribe flag is never touched).

RESEND_API_KEY and NEWSLETTER_BLOCKLIST come from the environment or the macOS Keychain
(services resend-api-key and aimug-newsletter-blocklist). The blocklist is required; the script refuses without it.
"""
import csv
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

SEGMENT_ID = "8379f94c-5ded-4651-ac6a-794e5479fe21"  # "AIMUG" (same as functions/_lib/newsletter.js)
ACTIVE = {"regular", "premium", "gifted", "trialed"}  # Buttondown subscriber types that still get mail
KEYCHAIN = {"RESEND_API_KEY": "resend-api-key", "NEWSLETTER_BLOCKLIST": "aimug-newsletter-blocklist"}


def setting(name: str) -> str:
    if os.environ.get(name):
        return os.environ[name]
    r = subprocess.run(["security", "find-generic-password", "-s", KEYCHAIN[name], "-w"], capture_output=True, text=True)
    if r.returncode or not r.stdout.strip():
        sys.exit(f"{name} not in env or Keychain ({KEYCHAIN[name]})")
    return r.stdout.strip()


def resend(method: str, path: str, body: dict | None = None):
    req = urllib.request.Request(f"https://api.resend.com{path}", method=method,
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Authorization": f"Bearer {setting('RESEND_API_KEY')}", "Content-Type": "application/json", "User-Agent": "aimug.org newsletter scripts"})
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, json.load(r)
    except urllib.error.HTTPError as err:
        return err.code, err.read().decode()[:200]


def main(argv: list[str]) -> None:
    args = [a for a in argv if not a.startswith("--")]
    if len(args) != 1:
        sys.exit(__doc__)
    write = "--write" in argv
    blocked = [b.strip().lower() for b in setting("NEWSLETTER_BLOCKLIST").split(",") if b.strip()]
    if not blocked:
        sys.exit("refusing: NEWSLETTER_BLOCKLIST is empty")

    with open(args[0], newline="", encoding="utf-8-sig") as f:
        rows = list(csv.DictReader(f))
    if not rows:
        sys.exit("empty CSV")
    cols = {c.lower(): c for c in rows[0]}
    email_col = next((cols[c] for c in cols if c == "email" or c.endswith("email")), None)
    type_col = next((cols[c] for c in cols if c in ("subscriber_type", "type", "status")), None)
    if not email_col:
        sys.exit(f"no email column in {list(cols.values())}")
    if not type_col and "--assume-active" not in argv:
        sys.exit("refusing: no subscriber_type/type/status column, so unsubscribed and unconfirmed readers can't be told apart. "
                 "Export with the subscriber type included, or pass --assume-active if the export was filtered to active subscribers.")

    by_type, keep, gate_hits, seen = {}, [], 0, set()
    for r in rows:
        email = (r.get(email_col) or "").strip().lower()
        kind = (r.get(type_col) or "").strip().lower() if type_col else "regular"  # blank status is skipped (counted as "")
        by_type[kind] = by_type.get(kind, 0) + 1
        if not email or "@" not in email or email in seen or kind not in ACTIVE:
            continue
        seen.add(email)
        if any(b in email for b in blocked):
            gate_hits += 1
            continue
        keep.append(email)

    print(f"rows: {len(rows)}; by type: {json.dumps(by_type, sort_keys=True)}")
    print(f"active and unique: {len(keep) + gate_hits}; removed by no-contact gate: {gate_hits}; to import: {len(keep)}")
    if not write:
        print("dry run; add --write to import")
        return

    created = added = failed = 0
    for email in keep:
        # POST /contacts upserts and resets the account-wide unsubscribed flag (checked live 2026-11-28), so look first:
        # a contact Resend already has is only added to the segment, and its unsubscribe state is left alone.
        status, _ = resend("GET", f"/contacts/{urllib.parse.quote(email)}")
        if status == 200:
            status, out = resend("POST", f"/contacts/{urllib.parse.quote(email)}/segments/{SEGMENT_ID}")
            added += status < 300
        else:
            status, out = resend("POST", "/contacts", {"email": email, "segments": [{"id": SEGMENT_ID}]})
            created += status < 300
        if status >= 300:
            failed += 1
            print(f"failed ({status}): {out}", file=sys.stderr)  # Resend's message, which does not echo the address
        time.sleep(1.1)  # two calls per contact; Resend allows 2 requests a second
    print(f"imported: created {created}, added existing {added}, failed {failed}")
    _, seg = resend("GET", f"/segments/{SEGMENT_ID}/contacts?limit=100")
    print(f"read-back: segment now returns {len(seg.get('data', []))}{'+' if seg.get('has_more') else ''} contacts")


if __name__ == "__main__":
    main(sys.argv[1:])
