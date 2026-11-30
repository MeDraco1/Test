import type { APIRoute } from 'astro';
import { createSupabaseServer, ensureWorkspace } from '../../../lib/supabase-server.js';
import { classifyAuthError } from '../../../lib/auth-errors.js';

const redirectTo = (request: Request, query: string) =>
  Response.redirect(new URL('/login/?' + query, request.url), 303);

export const POST: APIRoute = async ({ request, cookies }) => {
  const form = await request.formData();
  const email = String(form.get('email') || '').trim().toLowerCase();
  const password = String(form.get('password') || '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return redirectTo(request, 'error=invalid-email');
  if (!password) return redirectTo(request, 'error=credentials');

  try {
    const supabase = createSupabaseServer(request, cookies);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) {
      if (error) console.warn('Supabase sign-in failed:', { code: error.code, status: error.status });
      return redirectTo(request, 'error=' + (error ? classifyAuthError(error) : 'credentials'));
    }
    try {
      await ensureWorkspace(supabase, data.user);
    } catch (error) {
      console.error('Workspace provisioning after sign-in failed:', error);
      return redirectTo(request, 'error=workspace');
    }
    return Response.redirect(new URL('/dashboard/', request.url), 303);
  } catch (error) {
    console.error('Sign-in request failed:', error);
    return redirectTo(request, 'error=' + classifyAuthError(error));
  }
};
