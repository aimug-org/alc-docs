// GET /subscribe-confirm?t=...: the landing page for the link in the signup email. A Function, not a site page, so the
// token never reaches analytics. The form posts the token to /api/confirm (POST, so link scanners can't confirm anyone);
// the script submits on load so the reader clicks nothing, and without JavaScript it's one button.
import { TOKEN } from './_lib/newsletter.js';

const page = (body) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Confirm your AIMUG emails | AIMUG</title></head>
<body style="background:#06182b;color:#eef3f7;font:18px/1.5 sans-serif;padding:24px;max-width:640px;margin:auto"><h1>One more step</h1>${body}</body></html>`,
  { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY' } });

export function onRequestGet({ request }) {
  const t = new URL(request.url).searchParams.get('t') || '';
  if (!TOKEN.test(t)) return page('<p>This page needs the link from your confirmation email. <a style="color:#f5b81c" href="/community/#newsletter">Subscribe again</a>.</p>');
  return page(`<form id="confirm" action="/api/confirm" method="post"><input type="hidden" name="t" value="${t}">
<p>Confirm your AIMUG meetup emails: about two a month, the lineup before each meetup and the talks once they are up.</p>
<button type="submit" style="background:#f5b81c;color:#06182b;border:0;border-radius:12px;padding:14px 24px;font:inherit;font-weight:700;cursor:pointer">Confirm subscription</button></form>
<script>document.getElementById('confirm').submit()</script>`);
}
