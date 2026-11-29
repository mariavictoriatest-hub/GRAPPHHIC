// Invites a team member by email (magic link). Only active admins can call it.
// Deploy with JWT verification ON (default).
import { createClient } from 'npm:@supabase/supabase-js@2.46.1';
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-export-token',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  const asCaller = createClient(url, anonKey, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: isAdmin, error: roleError } = await asCaller.rpc('is_admin');
  if (roleError || isAdmin !== true) return json({ error: 'Solo un admin puede invitar usuarios.' }, 403);

  let body: { email?: string; full_name?: string; role?: string; redirect_to?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid json' }, 400);
  }
  const email = (body.email ?? '').trim().toLowerCase();
  const role = body.role === 'admin' ? 'admin' : 'ventas';
  if (!EMAIL_RE.test(email)) return json({ error: 'Mail no válido.' }, 400);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { role, full_name: (body.full_name ?? '').trim() || null },
    redirectTo: body.redirect_to,
  });
  if (error) return json({ error: error.message }, 400);

  // If the user already existed (re-invite), make sure the profile reflects the chosen role.
  if (data.user) {
    await admin.from('profiles').update({ role, active: true }).eq('id', data.user.id);
  }
  return json({ ok: true, user_id: data.user?.id ?? null });
});
