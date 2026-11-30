import type { APIRoute } from 'astro';
import { createSupabaseServer } from '../../../lib/supabase-server.js';

export const POST: APIRoute = async ({ request, cookies }) => {
  const form = await request.formData();
  const email = String(form.get('email') || '').trim().toLowerCase();
  if (!email) return Response.redirect(new URL('/forgot-password/?error=invalid', request.url), 303);
  try {
    const supabase = createSupabaseServer(request, cookies);
    const redirectTo = new URL('/auth/callback/?next=%2Freset-password%2F', request.url).toString();
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) return Response.redirect(new URL('/forgot-password/?error=setup', request.url), 303);
    // Use the same confirmation for known and unknown email addresses.
    return Response.redirect(new URL('/forgot-password/?sent=1', request.url), 303);
  } catch {
    return Response.redirect(new URL('/forgot-password/?error=setup', request.url), 303);
  }
};
