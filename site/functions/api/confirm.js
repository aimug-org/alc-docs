// POST /api/confirm: step 2 of double opt-in. /subscribe-confirm/ posts the token from the emailed link.
// POST, not GET, so mail scanners that prefetch the link can't subscribe anyone.
import { SEGMENT_ID, errorPage, isBlocked, readBody, readToken, resend } from '../_lib/newsletter.js';

export async function onRequestPost({ request, env }) {
  const body = await readBody(request);
  if (!body) return errorPage('Could not read the form.');
  if (!env.RESEND_API_KEY || !env.NEWSLETTER_SECRET) return errorPage('Signups are not configured. Email hello@aimug.org instead.', 500);
  const email = await readToken(body.t, env.NEWSLETTER_SECRET);
  if (!email) return errorPage('This link has expired or is not valid. Please subscribe again.');
  const done = Response.redirect(new URL('/subscribe-confirmed/', request.url).href, 303);
  if (isBlocked(email, env.NEWSLETTER_BLOCKLIST)) return done;

  // Resend's POST /contacts upserts and resets the account-wide unsubscribed flag (checked live 2026-11-28, even with the
  // field omitted). So: look the contact up first; an existing one is only added to the AIMUG segment, and a past opt-out
  // from another list is never undone here. Only a contact Resend doesn't know gets created.
  const id = encodeURIComponent(email);
  const existing = await resend(env, `/contacts/${id}`, 'GET');
  const res = existing.ok
    ? await resend(env, `/contacts/${id}/segments/${SEGMENT_ID}`, 'POST')
    : await resend(env, '/contacts', 'POST', { email, segments: [{ id: SEGMENT_ID }] });
  if (!res.ok) {
    console.error('confirm: Resend', existing.status, res.status, await res.text().catch(() => ''));
    return errorPage('Something broke on our side. Please try the link again in a few minutes.', 500);
  }
  return done;
}

export const onRequest = () => Response.json({ ok: false, error: 'Use POST.' }, { status: 405, headers: { Allow: 'POST' } });
