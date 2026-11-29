// Weekly backup source: returns every table as JSON. Called by the Google Apps
// Script in ops/apps-script.gs, which stores the result in Google Drive.
// Deploy with JWT verification OFF; protected by the EXPORT_TOKEN secret instead.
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

const TABLES = [
  'profiles', 'sources', 'sellers', 'app_settings', 'leads', 'touchpoints',
  'status_history', 'merge_suggestions', 'raw_events', 'audit_log',
];
const PAGE = 1000;

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const expected = Deno.env.get('EXPORT_TOKEN') ?? '';
  const given = req.headers.get('x-export-token') ?? '';
  if (expected.length < 32 || !safeEqual(given, expected)) return json({ error: 'forbidden' }, 403);

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  const tables: Record<string, unknown[]> = {};
  for (const table of TABLES) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await db.from(table).select('*').range(from, from + PAGE - 1);
      if (error) return json({ error: `${table}: ${error.message}` }, 500);
      rows.push(...(data ?? []));
      if (!data || data.length < PAGE) break;
    }
    tables[table] = rows;
  }

  await db.from('audit_log').insert({ action: 'backup_exported', details: { counts: Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length])) } });

  return json({ generated_at: new Date().toISOString(), tables });
});
