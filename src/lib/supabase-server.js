import { createServerClient } from '@supabase/ssr';

function parseCookies(request) {
  const header = request.headers.get('cookie') || '';
  return header.split(';').map((part) => {
    const index = part.indexOf('=');
    if (index < 0) return null;
    const name = part.slice(0, index).trim();
    const raw = part.slice(index + 1).trim();
    if (!name) return null;
    try { return { name, value: decodeURIComponent(raw) }; }
    catch { return { name, value: raw }; }
  }).filter(Boolean);
}

export function createSupabaseServer(request, cookies) {
  const url = import.meta.env.PUBLIC_SUPABASE_URL;
  const key = import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error('Supabase is not configured. Set the public URL and publishable key.');

  return createServerClient(url, key, {
    cookies: {
      getAll: () => parseCookies(request),
      setAll(values) {
        for (const { name, value, options } of values) cookies.set(name, value, options);
      },
    },
  });
}

export async function ensureWorkspace(supabase, user, preferredName = '') {
  const { data, error } = await supabase
    .from('workspace_memberships')
    .select('workspace_id')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (data?.workspace_id) return data.workspace_id;

  const metadataName = user.user_metadata?.workspace_name || '';
  const { data: workspaceId, error: createError } = await supabase.rpc('create_workspace', {
    p_name: preferredName || metadataName || 'My workspace',
  });
  if (createError && createError.code !== '23505') throw createError;
  if (workspaceId) return workspaceId;

  const { data: retry, error: retryError } = await supabase
    .from('workspace_memberships')
    .select('workspace_id')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();
  if (retryError || !retry?.workspace_id) throw retryError || new Error('Workspace setup failed.');
  return retry.workspace_id;
}
