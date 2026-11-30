import type { APIRoute } from 'astro';
import { createClient } from '@supabase/supabase-js';
import { createHmac } from 'node:crypto';

export const prerender = false;

const inquiryTypes = new Set([
  'General Inquiry', 'Product Information', 'Technical Support',
  'Business Partnership', 'Feature Request', 'Other',
]);

function response(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function clean(value: unknown, max: number) {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\r\n?/g, '\n')
    .trim()
    .slice(0, max);
}

function serviceClient() {
  const url = import.meta.env.PUBLIC_SUPABASE_URL;
  const key = import.meta.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('Contact database is not configured.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export const POST: APIRoute = async ({ request }) => {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return response(403, { error: 'Request could not be verified.' });

  const declaredLength = Number(request.headers.get('content-length') || 0);
  if (declaredLength > 30000) return response(413, { error: 'Please shorten your message and try again.' });

  let input: any;
  try {
    const raw = await request.text();
    if (raw.length > 30000) return response(413, { error: 'Please shorten your message and try again.' });
    input = JSON.parse(raw);
  } catch {
    return response(400, { error: 'Enter your contact details and try again.' });
  }
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return response(400, { error: 'Enter your contact details and try again.' });
  }

  // Quietly accept bot traps without storing or exposing an inbox signal.
  if (clean(input.website, 300)) return response(200, { success: true, id: null });

  const fullName = clean(input.fullName, 120);
  const companyName = clean(input.companyName, 160);
  const email = clean(input.email, 254).toLowerCase();
  const subject = clean(input.subject, 180);
  const inquiryType = clean(input.inquiryType, 60);
  const message = clean(input.message, 10000);
  const consentGiven = input.consent === true;
  if (!fullName || fullName.length < 2) return response(400, { error: 'Enter your full name.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return response(400, { error: 'Enter a valid email address.' });
  if (!subject) return response(400, { error: 'Enter a subject.' });
  if (!inquiryTypes.has(inquiryType)) return response(400, { error: 'Choose an inquiry type.' });
  if (message.length < 10) return response(400, { error: 'Write a message of at least 10 characters.' });
  if (!consentGiven) return response(400, { error: 'Please agree to the privacy notice before sending.' });

  const secret = import.meta.env.SUPABASE_SECRET_KEY;
  if (!secret) return response(503, { error: 'The contact form is temporarily unavailable. Please try again later.' });
  const forwarded = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown';
  const sourceAddress = forwarded.split(',')[0].trim().slice(0, 120) || 'unknown';
  const keyHash = createHmac('sha256', secret).update(sourceAddress).digest('hex');

  try {
    const db = serviceClient();
    const { data: allowed, error: limitError } = await db.rpc('consume_contact_rate_limit', {
      p_key_hash: keyHash,
      p_max_submissions: 5,
      p_window_seconds: 3600,
    });
    if (limitError) throw limitError;
    if (!allowed) return response(429, { error: 'You have sent several messages recently. Please try again in about an hour.' });

    const { data, error } = await db.from('contact_submissions').insert({
      full_name: fullName,
      company_name: companyName,
      email,
      subject,
      inquiry_type: inquiryType,
      message,
      consent_given: consentGiven,
      status: 'New',
    }).select('id').single();
    if (error || !data?.id) throw error || new Error('Submission did not return an ID.');
    return response(201, { success: true, id: data.id });
  } catch (error) {
    console.error('Contact submission failed:', error instanceof Error ? error.message : 'unknown error');
    return response(503, { error: 'We could not send your message just now. Please try again later.' });
  }
};
