import type { APIRoute } from 'astro';
import { createClient } from '@supabase/supabase-js';
import { isInvoraAdmin } from '../../../lib/admin-auth.js';

export const prerender = false;

const statuses = new Set(['New', 'In Progress', 'Awaiting Response', 'Resolved']);
const inquiryTypes = new Set(['General Inquiry', 'Product Information', 'Technical Support', 'Business Partnership', 'Feature Request', 'Other']);
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const columns = [
  ['Submission ID', 'id'], ['Full Name', 'full_name'], ['Company', 'company_name'],
  ['Email Address', 'email'], ['Inquiry Type', 'inquiry_type'], ['Subject', 'subject'],
  ['Submission Date', 'created_at'], ['Status', 'status'], ['Message', 'message'],
  ['Internal Notes', 'admin_notes'],
] as const;

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
function serviceClient() {
  const url = import.meta.env.PUBLIC_SUPABASE_URL;
  const key = import.meta.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('Server-side Supabase secret key is not configured.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
function cleanSearch(value: string) {
  return value.normalize('NFKC').replace(/[^\p{L}\p{N}\s@._+-]/gu, '').trim().slice(0, 120);
}
function csv(value: unknown) {
  let text = String(value ?? '').replace(/[\r\n]+/g, ' ');
  if (/^[\s]*[=+\-@]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}
function filteredQuery(db: any, params: URLSearchParams) {
  let query = db.from('contact_submissions').select(
    'id,full_name,company_name,email,subject,inquiry_type,message,status,admin_notes,consent_given,created_at,updated_at',
    { count: 'exact' },
  );
  const status = params.get('status') || '';
  const type = params.get('type') || '';
  const search = cleanSearch(params.get('q') || '');
  if (statuses.has(status)) query = query.eq('status', status);
  if (inquiryTypes.has(type)) query = query.eq('inquiry_type', type);
  if (search) {
    const like = '%' + search + '%';
    query = query.or([
      'full_name.ilike.' + like, 'company_name.ilike.' + like,
      'email.ilike.' + like, 'subject.ilike.' + like,
    ].join(','));
  }
  return query;
}
function canAdmin(userId?: string | null) { return isInvoraAdmin(userId); }
function sameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  return !origin || origin === new URL(request.url).origin;
}


export const GET: APIRoute = async ({ request, locals }) => {
  if (!canAdmin(locals.user?.id)) return json(404, { error: 'Not found.' });
  const params = new URL(request.url).searchParams;
  const db = serviceClient();

  if (params.get('id')) {
    const id = params.get('id') || '';
    if (!idPattern.test(id)) return json(400, { error: 'Invalid submission ID.' });
    const { data, error } = await db.from('contact_submissions')
      .select('id,full_name,company_name,email,subject,inquiry_type,message,status,admin_notes,consent_given,created_at,updated_at')
      .eq('id', id).maybeSingle();
    if (error) return json(503, { error: 'Could not load this submission.' });
    if (!data) return json(404, { error: 'Submission not found.' });
    return json(200, { submission: data });
  }

  if (params.get('export') === 'csv') {
    const { data, error, count } = await filteredQuery(db, params)
      .order('created_at', { ascending: false }).range(0, 9999);
    if (error) return json(503, { error: 'Could not export submissions.' });
    const rows = [columns.map(([label]) => csv(label)).join(',')];
    for (const item of data || []) rows.push(columns.map(([, key]) => csv((item as any)[key])).join(','));
    return new Response(rows.join('\r\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="invora-contact-submissions.csv"',
        'Cache-Control': 'no-store',
        ...(Number(count || 0) > 10000 ? { 'X-Export-Truncated': 'true' } : {}),
      },
    });
  }

  const rawLimit = Number(params.get('limit') || 25);
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, Math.floor(rawLimit))) : 25;
  const rawOffset = Number(params.get('offset') || 0);
  const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.min(1000000, Math.floor(rawOffset))) : 0;
  const [rows, total, ...counts] = await Promise.all([
    filteredQuery(db, params).order('created_at', { ascending: false }).range(offset, offset + limit - 1),
    db.from('contact_submissions').select('id', { count: 'exact', head: true }),
    ...['New', 'In Progress', 'Resolved'].map((status) =>
      db.from('contact_submissions').select('id', { count: 'exact', head: true }).eq('status', status)),
  ]);
  if (rows.error || total.error || counts.some((item: any) => item.error)) {
    return json(503, { error: 'Could not load the contact inbox.' });
  }
  return json(200, {
    submissions: rows.data || [], filteredTotal: rows.count || 0, offset, limit,
    counts: { total: total.count || 0, new: counts[0].count || 0, inProgress: counts[1].count || 0, resolved: counts[2].count || 0 },
  });
};

export const PATCH: APIRoute = async ({ request, locals }) => {
  if (!sameOrigin(request)) return json(403, { error: 'Request could not be verified.' });
  if (!canAdmin(locals.user?.id)) return json(404, { error: 'Not found.' });
  let body: any;
  try { body = await request.json(); } catch { return json(400, { error: 'Invalid request body.' }); }
  const id = String(body?.id || '');
  if (!idPattern.test(id)) return json(400, { error: 'Invalid submission ID.' });
  const update: Record<string, string> = { updated_at: new Date().toISOString() };
  if (body.status !== undefined) {
    if (!statuses.has(String(body.status))) return json(400, { error: 'Choose a valid submission status.' });
    update.status = String(body.status);
  }
  if (body.adminNotes !== undefined) {
    update.admin_notes = String(body.adminNotes).normalize('NFKC')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, 10000);
  }
  if (Object.keys(update).length === 1) return json(400, { error: 'No changes were provided.' });
  const { data, error } = await serviceClient().from('contact_submissions').update(update)
    .eq('id', id).select('id,status,admin_notes,updated_at').maybeSingle();
  if (error) return json(503, { error: 'Could not update this submission.' });
  if (!data) return json(404, { error: 'Submission not found.' });
  return json(200, { submission: data });
};

export const DELETE: APIRoute = async ({ request, locals }) => {
  if (!sameOrigin(request)) return json(403, { error: 'Request could not be verified.' });
  if (!canAdmin(locals.user?.id)) return json(404, { error: 'Not found.' });
  let body: any;
  try { body = await request.json(); } catch { return json(400, { error: 'Invalid request body.' }); }
  const id = String(body?.id || '');
  if (!idPattern.test(id)) return json(400, { error: 'Invalid submission ID.' });
  const { error, count } = await serviceClient().from('contact_submissions')
    .delete({ count: 'exact' }).eq('id', id);
  if (error) return json(503, { error: 'Could not delete this submission.' });
  if (!count) return json(404, { error: 'Submission not found.' });
  return json(200, { success: true });
};
