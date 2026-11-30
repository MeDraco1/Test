import type { APIRoute } from 'astro';
import { createSupabaseServer } from '../../../lib/supabase-server.js';

export const POST: APIRoute = async ({ request, cookies }) => {
  const form = await request.formData();
  const password = String(form.get('password') || '');
  const confirmation = String(form.get('confirmation') || '');
  if (password.length < 8 || password !== confirmation) {
    return Response.redirect(new URL('/reset-password/?error=invalid', request.url), 303);
  }
  try {
    const supabase = createSupabaseServer(request, cookies);
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) return Response.redirect(new URL('/login/?error=confirmation', request.url), 303);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return Response.redirect(new URL('/reset-password/?error=update', request.url), 303);
    await supabase.auth.signOut();
    return Response.redirect(new URL('/login/?error=reset', request.url), 303);
  } catch {
    return Response.redirect(new URL('/reset-password/?error=setup', request.url), 303);
  }
};
