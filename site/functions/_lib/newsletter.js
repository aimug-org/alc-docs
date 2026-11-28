// Shared by /api/subscribe and /api/confirm. Double opt-in without storage: the confirm link carries the
// email and an expiry, signed with env.NEWSLETTER_SECRET, so nothing reaches Resend until the reader confirms.
// Same design as colinmcnamara.com's newsletter, on Web Crypto because Pages Functions have no node:crypto.
export const SEGMENT_ID = '8379f94c-5ded-4651-ac6a-794e5479fe21'; // Resend segment "AIMUG"; contacts are account-wide
export const RESEND_URL = 'https://api.resend.com'; // env.RESEND_API_URL overrides it, for local tests only
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const TOKEN = /^[A-Za-z0-9_-]{1,512}\.[A-Za-z0-9_-]{43}$/; // base64url payload . base64url HMAC-SHA256
const TTL_MS = 7 * 24 * 60 * 60 * 1000;

const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const key = (secret, use) => crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [use]);

export async function makeToken(email, secret, now = Date.now()) {
  const payload = b64url(new TextEncoder().encode(JSON.stringify({ e: email, x: now + TTL_MS })));
  const sig = await crypto.subtle.sign('HMAC', await key(secret, 'sign'), new TextEncoder().encode(payload));
  return `${payload}.${b64url(sig)}`;
}

// The email for a valid, unexpired token; null for anything else. subtle.verify is constant-time.
export async function readToken(token, secret, now = Date.now()) {
  const [payload, sig] = String(token).split('.');
  if (!payload || !sig) return null;
  try {
    if (!(await crypto.subtle.verify('HMAC', await key(secret, 'verify'), unb64url(sig), new TextEncoder().encode(payload)))) return null;
    const { e, x } = JSON.parse(new TextDecoder().decode(unb64url(payload)));
    return typeof e === 'string' && typeof x === 'number' && x > now ? e : null;
  } catch {
    return null;
  }
}

// env.NEWSLETTER_BLOCKLIST: comma-separated addresses or name fragments that must never get mail from aimug.org.
// A fragment match (surname in the address) blocks too; over-blocking a signup is the safe side.
export const isBlocked = (email, list = '') => {
  const e = email.trim().toLowerCase();
  return list.toLowerCase().split(',').map((s) => s.trim()).filter(Boolean).some((b) => e.includes(b));
};

export const resend = (env, path, method, body) => fetch((env.RESEND_API_URL || RESEND_URL) + path, {
  method,
  headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'User-Agent': 'aimug.org newsletter' }, // Resend 403s without a UA
  body: body && JSON.stringify(body),
});

// Both forms post form-encoded (no JS) or JSON. Returns the fields, or null if the body can't be read.
export async function readBody(request) {
  const type = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  try {
    const text = await request.text();
    if (text.length > 4096) return null;
    if (type === 'application/json') return JSON.parse(text);
    if (type === 'application/x-www-form-urlencoded') return Object.fromEntries(new URLSearchParams(text));
  } catch { /* fall through */ }
  return null;
}

// For form posts that fail: a redirect to the page the reader expects (success pages), or a plain error page.
export const errorPage = (msg, status = 400) => new Response(
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Not sent | AIMUG</title></head>
<body style="background:#06182b;color:#eef3f7;font:18px/1.5 sans-serif;padding:24px;max-width:640px;margin:auto"><h1>That didn't work</h1><p>${msg}</p><p><a style="color:#f5b81c" href="/community/#newsletter">Back to the signup form</a>.</p></body></html>`,
  { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
