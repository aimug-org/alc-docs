#!/usr/bin/env bash
# End-to-end check of /api/subscribe and /api/confirm against `wrangler pages dev dist` with a local mock of the Resend API.
# Local only: never sends real email. Runs the unit check first. Usage: bash scripts/test-newsletter.sh  (PORT=8810 by default)
set -euo pipefail
cd "$(dirname "$0")/.."
node scripts/test-newsletter.mjs
PORT=${PORT:-8810}; MOCK=$((PORT + 1)); URL="http://127.0.0.1:$PORT"
STATE=$(mktemp -d "${TMPDIR:-/tmp}/aimug-newsletter-test.XXXXXX"); PIDS=()
cleanup() { for p in "${PIDS[@]}"; do kill "$p" 2>/dev/null || true; wait "$p" 2>/dev/null || true; done; rm -rf "$STATE"; }
trap cleanup EXIT
[ -d dist ] || { echo "no dist/; run npm run build first" >&2; exit 1; }
mkdir "$STATE/run" && ln -s "$PWD/dist" "$PWD/functions" "$STATE/run/" && cp wrangler.toml "$STATE/run/"

python3 -c '
import http.server, sys, json
class H(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        open(sys.argv[2], "ab").write(json.dumps({"path": self.path, "body": body.decode()}).encode() + b"\n")
        ok = self.headers.get("Authorization") == "Bearer test-key"
        self.send_response(200 if ok else 401); self.end_headers(); self.wfile.write(b"{}")
    def do_GET(self):
        self.send_response(404); self.end_headers(); self.wfile.write(b"{}")
    def log_message(self, *a): pass
http.server.HTTPServer(("127.0.0.1", int(sys.argv[1])), H).serve_forever()
' "$MOCK" "$STATE/mail.log" & PIDS+=($!)
(cd "$STATE/run" && exec wrangler pages dev dist --port "$PORT" --inspector-port $((PORT + 1000)) --persist-to "$STATE/d1" \
  --binding IP_SALT=s --binding RESEND_API_KEY=test-key --binding "RESEND_API_URL=http://127.0.0.1:$MOCK" \
  --binding NEWSLETTER_SECRET=test-secret --binding NEWSLETTER_BLOCKLIST=blocked@example.com,smith) >"$STATE/dev.log" 2>&1 & PIDS+=($!)
for i in $(seq 1 60); do curl -sf "$URL/" >/dev/null 2>&1 && break; sleep 1; done
curl -sf "$URL/" >/dev/null || { tail -20 "$STATE/dev.log"; echo "server did not start" >&2; exit 1; }

fail=0; check() { if [ "$2" = "$3" ]; then echo "PASS $1"; else echo "FAIL $1: got '$2' want '$3'"; fail=1; fi; }
post() { curl -s -o /dev/null -w '%{http_code} %{redirect_url}' -X POST -H 'Content-Type: application/x-www-form-urlencoded' --data "$2" "$URL$1"; }
mails() { wc -l <"$STATE/mail.log" 2>/dev/null | tr -d ' ' || echo 0; }
touch "$STATE/mail.log"

check "subscribe redirects to success" "$(post /api/subscribe 'email=reader%40example.com')" "303 $URL/subscribe-success/"
check "confirm mail sent" "$(mails)" 1
check "honeypot looks like success" "$(post /api/subscribe 'email=bot%40example.com&website=x')" "303 $URL/subscribe-success/"
check "blocked address looks like success" "$(post /api/subscribe 'email=Blocked%40Example.com')" "303 $URL/subscribe-success/"
check "blocked fragment looks like success" "$(post /api/subscribe 'email=j.smith%40example.com')" "303 $URL/subscribe-success/"
check "no mail for honeypot or blocked" "$(mails)" 1
check "bad email is 400" "$(post /api/subscribe 'email=nope')" "400 "
check "GET is 405" "$(curl -s -o /dev/null -w '%{http_code}' "$URL/api/subscribe")" 405
check "cross-origin is 403" "$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Origin: https://evil.example' -H 'Content-Type: application/x-www-form-urlencoded' --data 'email=a%40b.co' "$URL/api/subscribe")" 403

TOKEN=$(python3 -c 'import json,sys,re; b=json.loads(open(sys.argv[1]).readline())["body"]; m=re.search(r"t=([A-Za-z0-9_.-]+)", json.loads(b)["text"]); print(m.group(1))' "$STATE/mail.log")
check "confirm mail goes to the reader" "$(python3 -c 'import json,sys; print(json.loads(json.loads(open(sys.argv[1]).readline())["body"])["to"][0])' "$STATE/mail.log")" "reader@example.com"
check "confirm page embeds the token for the no-JS button" "$(curl -s "$URL/subscribe-confirm?t=$TOKEN" | grep -c "name=\"t\" value=\"$TOKEN\"")" 1
check "confirm page has no analytics" "$(curl -s "$URL/subscribe-confirm?t=$TOKEN" | grep -c gtag)" 0
check "confirm page without a token explains" "$(curl -s "$URL/subscribe-confirm" | grep -c "Subscribe again")" 1
check "confirm redirects to confirmed" "$(post /api/confirm "t=$TOKEN")" "303 $URL/subscribe-confirmed/"
check "unknown contact created in the AIMUG segment, flag untouched" "$(python3 -c 'import json,sys; r=[json.loads(l) for l in open(sys.argv[1])][-1]; b=json.loads(r["body"]); print(r["path"], b["email"], b["segments"][0]["id"], "unsubscribed" in b)' "$STATE/mail.log")" "/contacts reader@example.com 8379f94c-5ded-4651-ac6a-794e5479fe21 False"
SIG=${TOKEN#*.}; FLIP=$([ "${SIG:0:1}" = A ] && echo B || echo A)
check "tampered token is 400" "$(post /api/confirm "t=${TOKEN%%.*}.$FLIP${SIG:1}")" "400 "
check "missing token is 400" "$(post /api/confirm "t=")" "400 "
check "no extra Resend calls" "$(mails)" 2
post /api/subscribe 'email=r2%40example.com' >/dev/null; post /api/subscribe 'email=r3%40example.com' >/dev/null
check "4th signup from one IP in 10 min is 429" "$(post /api/subscribe 'email=r4%40example.com')" "429 "
check "rate-limited signup sent no mail" "$(mails)" 4
[ $fail = 0 ] && echo "newsletter e2e: all checks passed" || { echo "newsletter e2e: FAILURES"; tail -20 "$STATE/dev.log"; exit 1; }
