import { defineMiddleware } from 'astro:middleware';
import { createSupabaseServer } from './lib/supabase-server.js';
import { isInvoraAdmin } from './lib/admin-auth.js';

const publicPaths = new Set([
  '/',
  '/platform',
  '/about',
  '/pricing',
  '/support',
  '/contact',
  '/contact/direct',
  '/privacy',
  '/terms',
  '/login',
  '/signup',
  '/forgot-password',
  '/auth/callback',
]);
const protectedApiExemptions = new Set([
  '/api/auth/signup',
  '/api/auth/resend-confirmation',
  '/api/auth/forgot-password',
  '/api/auth/signin',
  '/api/auth/signout',
  '/api/contact',
]);

export const onRequest = defineMiddleware(async (context, next) => {
  const url = new URL(context.request.url);
  const path = url.pathname;
  const normalizedPath = path.length > 1 ? path.replace(/\/+$/, '') : path;
  const isStaticAsset = normalizedPath.startsWith('/_astro/') || /\.[a-z0-9]+$/i.test(normalizedPath);
  const isPublicPage = publicPaths.has(normalizedPath);
  const isPublicAuthApi = protectedApiExemptions.has(normalizedPath);
  if (isStaticAsset) return next();
  if (isPublicPage || isPublicAuthApi) return next();

  let supabase;
  try {
    supabase = createSupabaseServer(context.request, context.cookies);
  } catch {
    if (path.startsWith('/api/')) {
      return new Response(JSON.stringify({ error: 'Authentication service is not configured.' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
    return new Response('INVORA web setup is incomplete. Configure Supabase before opening the app.', { status: 503 });
  }

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    if (path.startsWith('/api/')) {
      return new Response(JSON.stringify({ error: 'Sign in to continue.' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
    return context.redirect('/login/');
  }

  if ((normalizedPath === '/admin' || normalizedPath.startsWith('/admin/')) && !isInvoraAdmin(data.user.id)) {
    return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  if (normalizedPath.startsWith('/api/admin/') && !isInvoraAdmin(data.user.id)) {
    return new Response(JSON.stringify({ error: 'Not found.' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }

  context.locals.supabase = supabase;
  context.locals.user = data.user;
  return next();
});
