import type { APIRoute } from 'astro';
import { createSupabaseServer } from '../../../lib/supabase-server.js';

export const POST: APIRoute = async ({ request, cookies }) => {
  try {
    const supabase = createSupabaseServer(request, cookies);
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) {
      console.warn('Local sign-out could not confirm server token revocation:', {
        code: error.code,
        status: error.status,
      });
      return Response.redirect(new URL('/login/?error=signout', request.url), 303);
    }
  } catch (error) {
    console.error('Sign-out setup failed:', error);
    return Response.redirect(new URL('/login/?error=signout', request.url), 303);
  }
  return Response.redirect(new URL('/', request.url), 303);
};
