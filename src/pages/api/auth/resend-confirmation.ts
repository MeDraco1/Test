import type { APIRoute } from 'astro';
import { createSupabaseServer } from '../../../lib/supabase-server.js';
import { classifyAuthError } from '../../../lib/auth-errors.js';

const redirectTo = (request: Request, query: string) =>
  Response.redirect(new URL('/login/?' + query, request.url), 303);

export const POST: APIRoute = async ({ request, cookies }) => {
  const form = await request.formData();
  const email = String(form.get('email') || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return redirectTo(request, 'error=invalid-email');

  try {
    const supabase = createSupabaseServer(request, cookies);
    const emailRedirectTo = new URL('/auth/callback/', request.url).toString();
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo },
    });
    if (error) {
      console.warn('Confirmation resend failed:', { code: error.code, status: error.status });
      return redirectTo(request, 'error=' + classifyAuthError(error));
    }
    return redirectTo(request, 'sent=1');
  } catch (error) {
    console.error('Confirmation resend setup failed:', error);
    return redirectTo(request, 'error=' + classifyAuthError(error));
  }
};
