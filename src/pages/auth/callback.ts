import type { APIRoute } from 'astro';
import { createSupabaseServer, ensureWorkspace } from '../../lib/supabase-server.js';

export const GET: APIRoute = async ({ request, cookies }) => {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  if (!code) return Response.redirect(new URL('/login/?error=confirmation', request.url), 303);

  try {
    const supabase = createSupabaseServer(request, cookies);
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data.user) {
      if (error) console.warn('Auth callback exchange failed:', { code: error.code, status: error.status });
      return Response.redirect(new URL('/login/?error=confirmation', request.url), 303);
    }
    try {
      await ensureWorkspace(supabase, data.user);
    } catch (error) {
      console.error('Workspace provisioning after confirmation failed:', error);
      return Response.redirect(new URL('/login/?error=workspace', request.url), 303);
    }
    const next = url.searchParams.get('next');
    const destination = next === '/reset-password/' ? next : '/dashboard/';
    return Response.redirect(new URL(destination, request.url), 303);
  } catch (error) {
    console.error('Auth callback setup failed:', error);
    return Response.redirect(new URL('/login/?error=setup', request.url), 303);
  }
};
