import type { APIRoute } from 'astro';
import { createSupabaseServer, ensureWorkspace } from '../../../lib/supabase-server.js';
import { classifyAuthError } from '../../../lib/auth-errors.js';

const redirectTo = (request: Request, query: string) =>
  Response.redirect(new URL('/signup/?' + query, request.url), 303);

export const POST: APIRoute = async ({ request, cookies }) => {
  const form = await request.formData();
  const email = String(form.get('email') || '').trim().toLowerCase();
  const password = String(form.get('password') || '');
  const workspaceName = String(form.get('workspaceName') || '').trim();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return redirectTo(request, 'error=invalid-email');
  if (password.length < 8) return redirectTo(request, 'error=password');
  if (!workspaceName || workspaceName.length > 120) return redirectTo(request, 'error=workspace-name');

  try {
    const supabase = createSupabaseServer(request, cookies);
    const emailRedirectTo = new URL('/auth/callback/', request.url).toString();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { workspace_name: workspaceName }, emailRedirectTo },
    });
    if (error) {
      console.warn('Supabase sign-up failed:', { code: error.code, status: error.status });
      return redirectTo(request, 'error=' + classifyAuthError(error));
    }
    if (!data.user) {
      console.error('Supabase sign-up returned no user and no error.');
      return redirectTo(request, 'error=setup');
    }
    if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return redirectTo(request, 'error=duplicate');
    }

    if (data.session) {
      try {
        await ensureWorkspace(supabase, data.user, workspaceName);
      } catch (error) {
        console.error('Workspace provisioning after sign-up failed:', error);
        return redirectTo(request, 'error=workspace');
      }
      return Response.redirect(new URL('/dashboard/', request.url), 303);
    }
    return redirectTo(request, 'sent=1');
  } catch (error) {
    console.error('Sign-up request failed:', error);
    return redirectTo(request, 'error=' + classifyAuthError(error));
  }
};
