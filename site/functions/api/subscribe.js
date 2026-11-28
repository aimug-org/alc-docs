// POST /api/subscribe: step 1 of double opt-in for the meetup emails (home page and /community/ forms).
// Emails a signed confirm link; the contact is only created when the reader confirms (api/confirm.js).
import { EMAIL, errorPage, isBlocked, makeToken, readBody, resend } from '../_lib/newsletter.js';
import { sha256Hex } from '../_lib/release.js';

const RATE_LIMIT = 3; // confirm emails per ip_hash per window; stops one IP flooding an inbox
const RATE_WINDOW_MS = 10 * 60 * 1000;
// Count and insert in one statement, so concurrent posts can't all pass the count. The table is in functions/schema.sql;
// IF NOT EXISTS here means an existing database needs no migration step.
const CREATE = 'CREATE TABLE IF NOT EXISTS signups (ip_hash TEXT NOT NULL, created_at TEXT NOT NULL)';
const INSERT = `INSERT INTO signups (ip_hash, created_at) SELECT ?, ? WHERE (SELECT COUNT(*) FROM signups WHERE ip_hash = ? AND created_at > ?) < ${RATE_LIMIT}`;

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return errorPage('Send this from the form on aimug.org.', 403);
  const body = await readBody(request);
  if (!body) return errorPage('Could not read the form.');
  const email = String(body.email || '').trim();
  const success = Response.redirect(new URL('/subscribe-success/', request.url).href, 303);

  // Honeypot (bots fill it in) and the no-contact blocklist: same reply, nothing sent.
  if (body.website || isBlocked(email, env.NEWSLETTER_BLOCKLIST)) return success;
  if (email.length > 254 || !EMAIL.test(email)) return errorPage('Enter a valid email address.');
  if (!env.RESEND_API_KEY || !env.NEWSLETTER_SECRET || !env.IP_SALT) return errorPage('Signups are not configured. Email hello@aimug.org instead.', 500);

  try {
    const ipHash = await sha256Hex(env.IP_SALT + (request.headers.get('CF-Connecting-IP') || ''));
    const now = new Date();
    await env.DB.prepare(CREATE).run();
    const { meta } = await env.DB.prepare(INSERT).bind(ipHash, now.toISOString(), ipHash, new Date(now - RATE_WINDOW_MS).toISOString()).run();
    if (!meta.changes) return errorPage('Too many signups from here in the last few minutes. Try again in 10 minutes.', 429);
  } catch (e) {
    console.error('subscribe: rate limit', e);
    return errorPage('Something broke on our side. Please try again in a few minutes.', 500);
  }

  const link = new URL(`/subscribe-confirm?t=${await makeToken(email, env.NEWSLETTER_SECRET)}`, request.url).href;
  const res = await resend(env, '/emails', 'POST', {
    from: env.NEWSLETTER_FROM || 'AIMUG <hello@updates.aimug.org>',
    to: [email],
    reply_to: env.REPLY_TO || 'hello@aimug.org', // the send domain takes no replies
    subject: 'Confirm your AIMUG meetup emails',
    text: [
      'Thanks for signing up at aimug.org. Confirm here:',
      '',
      link,
      '',
      "You'll get about two emails a month: the lineup before each meetup, and the talks once they are up.",
      "The link works for 7 days. If you didn't sign up, ignore this email and you won't be added.",
    ].join('\n'),
  });
  if (!res.ok) {
    console.error('subscribe: Resend', res.status, await res.text().catch(() => ''));
    return errorPage('Something broke on our side. Please try again in a few minutes.', 500);
  }
  return success;
}

export const onRequest = () => Response.json({ ok: false, error: 'Use POST.' }, { status: 405, headers: { Allow: 'POST' } });
