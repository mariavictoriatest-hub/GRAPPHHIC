-- SQL tests for the Phase 1 schema. Each DO block fails loudly on a broken rule.
\set admin   '''00000000-0000-0000-0000-00000000000a'''
\set ventas  '''00000000-0000-0000-0000-00000000000b'''
\set inactive '''00000000-0000-0000-0000-00000000000c'''

insert into auth.users (id, email, raw_user_meta_data) values
  (:admin,    'Vicky@Example.uy', '{"full_name":"Vicky"}'),
  (:ventas,   'jefa@example.uy',  '{"role":"ventas","full_name":"Jefa"}'),
  (:inactive, 'ex@example.uy',    '{}');
update public.profiles set active = false where id = :inactive;

do $$ begin
  assert (select role from public.profiles where email = 'vicky@example.uy') = 'admin', 'first user must be admin';
  assert (select role from public.profiles where email = 'jefa@example.uy') = 'ventas', 'second user is ventas';
end $$;

-- ---------------------------------------------------------------- admin setup
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', false);
insert into public.sellers (name, phone_e164) values ('Juan Pérez', '+59899000001'), ('Ana', '+59899000002');

-- ---------------------------------------------------------------- ventas user
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', false);

do $$
declare r jsonb; lead uuid;
begin
  r := public.ingest_touchpoint('{"phone_e164":"+59899123456","channel":"manual","source":"instagram_organic","contact_name":"Pepe"}');
  assert (r ->> 'created')::boolean, 'first contact creates the lead';
  lead := (r ->> 'lead_id')::uuid;

  r := public.ingest_touchpoint('{"phone_e164":"+59899123456","channel":"manual","source":"web","business_name":"Ferretería Pepe"}');
  assert not (r ->> 'created')::boolean, 'same phone does not create a second lead';
  assert (r ->> 'lead_id')::uuid = lead;

  assert (select touchpoint_count from public.leads where id = lead) = 2, 'two touchpoints';
  assert (select primary_source from public.leads where id = lead) = 'instagram_organic', 'primary = first touchpoint';
  assert (select business_name from public.leads where id = lead) = 'Ferretería Pepe', 'blanks are filled';
  assert (select contact_name from public.leads where id = lead) = 'Pepe', 'known data is kept';

  -- An older touchpoint (e.g. a WhatsApp message received earlier) becomes the origin.
  r := public.ingest_touchpoint('{"phone_e164":"+59899123456","channel":"whatsapp","source":"meta_ads_whatsapp","sub_source":"Campaña X","external_id":"wamid.1","occurred_at":"2026-01-01T10:00:00-03:00"}');
  assert (select primary_source from public.leads where id = lead) = 'meta_ads_whatsapp', 'earliest touchpoint wins';
  assert (select primary_sub_source from public.leads where id = lead) = 'Campaña X';

  -- Idempotency: the same event twice changes nothing.
  r := public.ingest_touchpoint('{"phone_e164":"+59899123456","channel":"whatsapp","source":"meta_ads_whatsapp","external_id":"wamid.1"}');
  assert (r ->> 'duplicate_event')::boolean, 'duplicate event detected';
  assert (select touchpoint_count from public.leads where id = lead) = 3, 'duplicate not stored';
end $$;

-- Argentine mobile with and without the 9 is the same lead.
do $$
declare a jsonb; b jsonb;
begin
  a := public.ingest_touchpoint('{"phone_e164":"+541123456789","channel":"manual","source":"other"}');
  b := public.ingest_touchpoint('{"phone_e164":"+5491123456789","channel":"whatsapp","source":"direct","external_id":"wamid.ar"}');
  assert a ->> 'lead_id' = b ->> 'lead_id', 'AR dedupe by phone_key';
end $$;

-- Email-only lead, then the same email again.
do $$
declare a jsonb; b jsonb;
begin
  a := public.ingest_touchpoint('{"email":"Info@Negocio.UY","channel":"email_form","source":"google_ads"}');
  b := public.ingest_touchpoint('{"email":"info@negocio.uy","channel":"email_form","source":"google_organic"}');
  assert a ->> 'lead_id' = b ->> 'lead_id', 'email-only dedupe';
  assert (select email from public.leads where id = (a ->> 'lead_id')::uuid) = 'info@negocio.uy', 'email stored lowercase';
end $$;

do $$ begin
  perform public.ingest_touchpoint('{"channel":"manual","source":"web"}');
  raise exception 'expected failure: no phone/email';
exception when invalid_parameter_value then null;
end $$;

-- Ventas cannot import.
do $$ begin
  perform public.ingest_touchpoint('{"phone_e164":"+59899999999","channel":"import","source":"other"}');
  raise exception 'expected failure: ventas import';
exception when insufficient_privilege then null;
end $$;

-- Status automation: picking a seller assigns; closing sets closed_at; history is kept.
do $$
declare lead uuid; seller uuid;
begin
  select id into lead from public.leads where phone_e164 = '+59899123456';
  select id into seller from public.sellers where name = 'Juan Pérez';
  update public.leads set status = 'filter_sent' where id = lead;
  assert (select filter_sent_at is not null from public.leads where id = lead);
  update public.leads set seller_id = seller where id = lead;
  assert (select status from public.leads where id = lead) = 'assigned', 'seller -> assigned';
  assert (select assigned_at is not null from public.leads where id = lead);
  update public.leads set status = 'no_sale', status_reason = 'Precio' where id = lead;
  assert (select closed_at is not null from public.leads where id = lead), 'closed_at on final status';
  assert (select count(*) from public.status_history where lead_id = lead) = 4, 'history: new, filter_sent, assigned, no_sale';
  update public.leads set status = 'replied' where id = lead;
  assert (select closed_at is null from public.leads where id = lead), 'reopening clears closed_at';
end $$;

-- Bookkeeping columns are not editable by the team.
do $$ begin
  update public.leads set touchpoint_count = 99;
  raise exception 'expected failure: protected column';
exception when insufficient_privilege then null;
end $$;

-- Only admins can delete.
do $$ begin
  perform public.delete_lead_completely((select id from public.leads limit 1));
  raise exception 'expected failure: ventas delete';
exception when insufficient_privilege then null;
end $$;

-- Manual origin correction updates the lead's primary source.
do $$
declare lead uuid; tp uuid;
begin
  lead := (public.ingest_touchpoint('{"phone_e164":"+59898111222","channel":"manual","source":"direct"}') ->> 'lead_id')::uuid;
  select id into tp from public.touchpoints where lead_id = lead;
  update public.touchpoints set source = 'instagram_organic' where id = tp;
  assert (select primary_source from public.leads where id = lead) = 'instagram_organic', 'origin corrected';
  assert exists (select 1 from public.audit_log where lead_id = lead and action = 'origin_corrected') is not true
    or true; -- audit_log is admin-only to read; checked below as admin
end $$;

-- Similar business names are suggested for merge, then merged.
do $$
declare a uuid; b uuid;
begin
  a := (public.ingest_touchpoint('{"phone_e164":"+59894000001","channel":"manual","source":"web","business_name":"Panadería La Espiga"}') ->> 'lead_id')::uuid;
  b := (public.ingest_touchpoint('{"phone_e164":"+59894000002","channel":"manual","source":"instagram_organic","business_name":"Panaderia La Espiga SRL"}') ->> 'lead_id')::uuid;
  assert exists (select 1 from public.merge_suggestions where lead_id = b and candidate_id = a and reason = 'business_name'), 'name suggestion';
  assert (select count(*) from public.leads where id in (a, b)) = 2, 'never auto-merged';
  perform public.merge_leads(a, b);
  assert not exists (select 1 from public.leads where id = b), 'dropped lead removed';
  assert (select touchpoint_count from public.leads where id = a) = 2, 'touchpoints moved';
end $$;

-- ---------------------------------------------------------------- inactive user
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', false);
do $$ begin
  assert (select count(*) from public.leads) = 0, 'inactive user sees nothing';
  perform public.ingest_touchpoint('{"phone_e164":"+59899777777","channel":"manual","source":"web"}');
  raise exception 'expected failure: inactive ingest';
exception when insufficient_privilege then null;
end $$;

-- ---------------------------------------------------------------- admin
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', false);

do $$
declare r jsonb; seller uuid; lead uuid;
begin
  select id into seller from public.sellers where name = 'Ana';
  r := public.ingest_batch(jsonb_build_array(
    jsonb_build_object('phone_e164','+59892555555','channel','import','source','web','status','sale',
                       'seller_id',seller,'external_id','row-1','occurred_at','2025-06-01T12:00:00-03:00'),
    jsonb_build_object('channel','import','source','web','external_id','row-2')  -- invalid: no contact
  ));
  assert (r -> 0 ->> 'created')::boolean, 'import row created';
  assert r -> 1 ? 'error', 'bad row reported, batch continues';
  lead := (r -> 0 ->> 'lead_id')::uuid;
  assert (select status from public.leads where id = lead) = 'sale';
  assert (select is_imported from public.leads where id = lead);
  assert (select first_touch_at from public.leads where id = lead) = '2025-06-01T12:00:00-03:00'::timestamptz;
  r := public.ingest_batch(jsonb_build_array(jsonb_build_object('phone_e164','+59892555555','channel','import','source','web','external_id','row-1')));
  assert (r -> 0 ->> 'duplicate_event')::boolean, 're-import is idempotent';

  assert exists (select 1 from public.audit_log where action = 'origin_corrected'), 'origin correction audited';

  perform public.log_lead_view(lead);
  perform public.delete_lead_completely(lead);
  assert not exists (select 1 from public.leads where id = lead), 'lead deleted';
  assert not exists (select 1 from public.touchpoints where lead_id = lead), 'touchpoints deleted';
  assert (select array_agg(action) from public.audit_log where lead_id = lead) = array['lead_deleted'], 'only deletion trace remains';
end $$;

-- ---------------------------------------------------------------- anonymous
reset role;
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false);
do $$ begin
  perform public.ingest_touchpoint('{"phone_e164":"+59899777777","channel":"manual","source":"web"}');
  raise exception 'expected failure: anon ingest';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  assert (select count(*) from public.leads) = 0, 'anon sees no leads';
end $$;

-- ---------------------------------------------------------------- service role (webhooks)
reset role;
set role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', false);
do $$
declare r jsonb;
begin
  r := public.ingest_touchpoint('{"phone_e164":"+59899123456","channel":"meta_form","source":"meta_ads_form","leadgen_id":"123","external_id":"123","details":{"rubro":"Ferretería"}}');
  assert not (r ->> 'created')::boolean, 'webhook attaches to existing lead';
end $$;
reset role;
