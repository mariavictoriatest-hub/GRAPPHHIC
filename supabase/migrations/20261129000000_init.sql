-- CRM 1122 — Phase 1 schema (option B: forms + WhatsApp capture, no AI/score yet).
-- Every lead enters through ingest_touchpoint(): quick form, CSV import and,
-- later, the Meta / WhatsApp webhooks.

create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('admin', 'ventas');

create type public.lead_status as enum (
  'new',            -- Nuevo
  'filter_sent',    -- Filtro enviado
  'replied',        -- Respondió
  'no_reply',       -- No respondió
  'assigned',       -- Asignado a vendedor
  'sale',           -- Venta
  'no_sale',        -- No venta (con motivo)
  'already_client', -- Ya es cliente
  'discarded'       -- Descartado (spam, particular, no es un negocio)
);

create type public.lead_channel as enum ('whatsapp', 'meta_form', 'email_form', 'manual', 'import');

-- ---------------------------------------------------------------------------
-- Users and configuration
-- ---------------------------------------------------------------------------
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  email      text not null,
  full_name  text,
  role       public.app_role not null default 'ventas',
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.sources (
  key    text primary key,
  label  text not null,
  sort   int not null default 100,
  active boolean not null default true
);

insert into public.sources (key, label, sort) values
  ('meta_ads_whatsapp',      'Meta Ads – WhatsApp',             10),
  ('meta_ads_form',          'Meta Ads – Formulario',           20),
  ('meta_ads_form_whatsapp', 'Meta Ads – Formulario + WhatsApp', 30),
  ('web',                    'Web',                             40),
  ('instagram_organic',      'Instagram orgánico',              50),
  ('google_ads',             'Google Ads',                      60),
  ('google_organic',         'Google orgánico',                 70),
  ('official_site',          'Sitio oficial de 1122',           80),
  ('referral',               'Recomendación',                   90),
  ('other',                  'Otro',                           100),
  ('direct',                 'Directo / sin identificar',      110);

create table public.sellers (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  phone_e164 text unique check (phone_e164 is null or phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index sellers_name_unique on public.sellers (lower(name));

create table public.app_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (key, value) values
  ('no_reply_hours', '72'),
  ('stale_assigned_days', '15');

-- ---------------------------------------------------------------------------
-- Raw events (webhooks, Phase 2+). Kept so any event can be reprocessed.
-- ---------------------------------------------------------------------------
create table public.raw_events (
  id              bigserial primary key,
  provider        text not null,
  external_id     text not null,
  payload         jsonb not null,
  signature_valid boolean,
  received_at     timestamptz not null default now(),
  processed_at    timestamptz,
  error           text,
  unique (provider, external_id)
);

-- ---------------------------------------------------------------------------
-- Leads and touchpoints
-- ---------------------------------------------------------------------------
create table public.leads (
  id                 uuid primary key default gen_random_uuid(),
  phone_e164         text check (phone_e164 is null or phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  -- Dedupe key: Argentine mobiles are stored by WhatsApp as +549..., typed as +54...
  phone_key          text generated always as (
                       case when phone_e164 like '+549%' then '+54' || substr(phone_e164, 5)
                            else phone_e164 end) stored unique,
  email              text check (email is null or email = lower(email)),
  contact_name       text,
  business_name      text,
  department         text,
  locality           text,
  rubro              text,
  status             public.lead_status not null default 'new',
  status_reason      text,
  seller_id          uuid references public.sellers (id) on delete set null,
  primary_source     text references public.sources (key),
  primary_sub_source text,
  first_touch_at     timestamptz not null default now(),
  touchpoint_count   int not null default 0,
  is_imported        boolean not null default false,
  notes              text,
  filter_sent_at     timestamptz,
  replied_at         timestamptz,
  assigned_at        timestamptz,
  closed_at          timestamptz,
  created_by         uuid references auth.users (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint leads_has_contact check (phone_e164 is not null or email is not null)
);

create index leads_status_idx on public.leads (status);
create index leads_source_idx on public.leads (primary_source);
create index leads_seller_idx on public.leads (seller_id);
create index leads_first_touch_idx on public.leads (first_touch_at desc);
create index leads_email_idx on public.leads (email);

create table public.touchpoints (
  id            uuid primary key default gen_random_uuid(),
  lead_id       uuid not null references public.leads (id) on delete cascade,
  occurred_at   timestamptz not null default now(),
  channel       public.lead_channel not null,
  source        text not null references public.sources (key),
  sub_source    text,
  campaign_id   text,
  campaign_name text,
  adset_id      text,
  adset_name    text,
  ad_id         text,
  ad_name       text,
  form_id       text,
  leadgen_id    text,
  ctwa_clid     text,
  gclid         text,
  utm           jsonb,
  details       jsonb not null default '{}'::jsonb, -- form answers, extra import columns
  external_id   text,                               -- idempotency key per channel
  raw_event_id  bigint references public.raw_events (id) on delete set null,
  created_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  unique (channel, external_id)
);
create index touchpoints_lead_idx on public.touchpoints (lead_id, occurred_at);

create table public.status_history (
  id          bigserial primary key,
  lead_id     uuid not null references public.leads (id) on delete cascade,
  from_status public.lead_status,
  to_status   public.lead_status not null,
  seller_id   uuid references public.sellers (id) on delete set null,
  reason      text,
  changed_by  uuid references auth.users (id) on delete set null,
  automatic   boolean not null default false,
  changed_at  timestamptz not null default now()
);
create index status_history_lead_idx on public.status_history (lead_id, changed_at);

create table public.merge_suggestions (
  id           bigserial primary key,
  lead_id      uuid not null references public.leads (id) on delete cascade,
  candidate_id uuid not null references public.leads (id) on delete cascade,
  reason       text not null check (reason in ('email', 'business_name')),
  similarity   real,
  status       text not null default 'pending' check (status in ('pending', 'merged', 'dismissed')),
  created_at   timestamptz not null default now(),
  resolved_by  uuid references auth.users (id) on delete set null,
  resolved_at  timestamptz,
  unique (lead_id, candidate_id),
  check (lead_id <> candidate_id)
);

-- Access log (Ley 18.331). lead_id is not a FK on purpose: the entry survives deletion.
create table public.audit_log (
  id       bigserial primary key,
  actor_id uuid,
  action   text not null,
  lead_id  uuid,
  details  jsonb not null default '{}'::jsonb,
  at       timestamptz not null default now()
);
create index audit_log_lead_idx on public.audit_log (lead_id, at desc);

-- ---------------------------------------------------------------------------
-- Role helpers
-- ---------------------------------------------------------------------------
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active);
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active and role = 'admin');
$$;

create or replace function public.is_service() returns boolean
language sql stable as $$
  select coalesce(auth.role(), '') = 'service_role';
$$;

-- New auth users get a profile. Signups are invite-only (configured in Supabase);
-- the very first user becomes admin so the project can be bootstrapped.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_role public.app_role;
begin
  if not exists (select 1 from public.profiles where role = 'admin') then
    v_role := 'admin';
  else
    v_role := coalesce(nullif(new.raw_user_meta_data ->> 'role', '')::public.app_role, 'ventas');
  end if;
  insert into public.profiles (id, email, full_name, role)
  values (new.id, lower(new.email), new.raw_user_meta_data ->> 'full_name', v_role)
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Lead lifecycle triggers
-- ---------------------------------------------------------------------------
create or replace function public.leads_before_write() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  if new.email is not null then
    new.email := nullif(lower(trim(new.email)), '');
  end if;

  if tg_op = 'UPDATE' then
    -- Picking a seller on an open lead moves it to "Asignado".
    if new.seller_id is not null and new.seller_id is distinct from old.seller_id
       and new.status = old.status
       and new.status in ('new', 'filter_sent', 'replied', 'no_reply') then
      new.status := 'assigned';
    end if;
  end if;

  if tg_op = 'INSERT' or new.status is distinct from old.status then
    case new.status
      when 'filter_sent' then new.filter_sent_at := coalesce(new.filter_sent_at, now());
      when 'replied'     then new.replied_at     := coalesce(new.replied_at, now());
      when 'assigned'    then new.assigned_at    := coalesce(new.assigned_at, now());
      else null;
    end case;
    if new.status in ('sale', 'no_sale', 'already_client', 'discarded') then
      new.closed_at := coalesce(new.closed_at, now());
    else
      new.closed_at := null;
    end if;
  end if;
  return new;
end;
$$;

create trigger leads_before_write
  before insert or update on public.leads
  for each row execute function public.leads_before_write();

create or replace function public.leads_after_write() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    insert into public.status_history (lead_id, from_status, to_status, seller_id, reason, changed_by, automatic)
    values (new.id, null, new.status, new.seller_id, new.status_reason, auth.uid(), auth.uid() is null);
    insert into public.audit_log (actor_id, action, lead_id)
    values (auth.uid(), 'lead_created', new.id);
  else
    if new.status is distinct from old.status or new.seller_id is distinct from old.seller_id then
      insert into public.status_history (lead_id, from_status, to_status, seller_id, reason, changed_by, automatic)
      values (new.id, old.status, new.status, new.seller_id, new.status_reason, auth.uid(), auth.uid() is null);
    end if;
    insert into public.audit_log (actor_id, action, lead_id, details)
    select auth.uid(), 'lead_updated', new.id, jsonb_build_object('fields', coalesce(jsonb_agg(n.key), '[]'::jsonb))
    from jsonb_each(to_jsonb(new)) n
    join jsonb_each(to_jsonb(old)) o using (key)
    where n.value is distinct from o.value
      and n.key not in ('updated_at', 'touchpoint_count', 'first_touch_at')
    having count(*) > 0;
  end if;
  return null;
end;
$$;

create trigger leads_after_write
  after insert or update on public.leads
  for each row execute function public.leads_after_write();

-- Recomputes first touch, primary source and touchpoint count from the touchpoints.
create or replace function public.refresh_lead_origin(p_lead_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.leads l
  set first_touch_at     = t.occurred_at,
      primary_source     = t.source,
      primary_sub_source = t.sub_source,
      touchpoint_count   = (select count(*) from public.touchpoints where lead_id = p_lead_id)
  from (
    select occurred_at, source, sub_source
    from public.touchpoints
    where lead_id = p_lead_id
    order by occurred_at, created_at
    limit 1
  ) t
  where l.id = p_lead_id
    and (l.first_touch_at, l.primary_source, l.primary_sub_source, l.touchpoint_count)
        is distinct from (t.occurred_at, t.source, t.sub_source,
                          (select count(*)::int from public.touchpoints where lead_id = p_lead_id));
end;
$$;

-- Manual origin correction ("sin identificar" -> real channel) keeps the lead in sync.
create or replace function public.touchpoints_after_update() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.refresh_lead_origin(new.lead_id);
  if new.source is distinct from old.source or new.sub_source is distinct from old.sub_source then
    insert into public.audit_log (actor_id, action, lead_id, details)
    values (auth.uid(), 'origin_corrected', new.lead_id,
            jsonb_build_object('from', old.source, 'to', new.source, 'touchpoint_id', new.id));
  end if;
  return null;
end;
$$;

create trigger touchpoints_after_update
  after update on public.touchpoints
  for each row execute function public.touchpoints_after_update();

-- ---------------------------------------------------------------------------
-- Ingestion: the single entry point for every new contact
-- ---------------------------------------------------------------------------
-- p keys: phone_e164, email, contact_name, business_name, department, locality,
--   rubro, notes, channel, source, sub_source, occurred_at, campaign_id,
--   campaign_name, adset_id, adset_name, ad_id, ad_name, form_id, leadgen_id,
--   ctwa_clid, gclid, utm, details, external_id, raw_event_id,
--   import-only: status, status_reason, seller_id
create or replace function public.ingest_touchpoint(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_channel   public.lead_channel := (p ->> 'channel')::public.lead_channel;
  v_phone     text := nullif(trim(p ->> 'phone_e164'), '');
  v_email     text := nullif(lower(trim(p ->> 'email')), '');
  v_when      timestamptz := coalesce((p ->> 'occurred_at')::timestamptz, now());
  v_source    text := coalesce(nullif(p ->> 'source', ''), 'direct');
  v_external  text := nullif(p ->> 'external_id', '');
  v_key       text;
  v_lead      public.leads;
  v_created   boolean := false;
  v_existing  uuid;
begin
  if not (public.is_service() or public.is_staff()) then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if v_channel = 'import' and not (public.is_service() or public.is_admin()) then
    raise exception 'only admins can import' using errcode = '42501';
  end if;
  if v_phone is null and v_email is null then
    raise exception 'phone or email required' using errcode = '22023';
  end if;

  -- Same event twice (webhook retry, re-import of the same row) changes nothing.
  if v_external is not null then
    select lead_id into v_existing from public.touchpoints
    where channel = v_channel and external_id = v_external;
    if found then
      return jsonb_build_object('lead_id', v_existing, 'created', false, 'duplicate_event', true);
    end if;
  end if;

  v_key := case when v_phone like '+549%' then '+54' || substr(v_phone, 5) else v_phone end;

  if v_key is not null then
    select * into v_lead from public.leads where phone_key = v_key for update;
  end if;
  if v_lead.id is null and v_phone is null and v_email is not null then
    select * into v_lead from public.leads where email = v_email order by created_at limit 1 for update;
  end if;

  if v_lead.id is null then
    begin
    insert into public.leads (
      phone_e164, email, contact_name, business_name, department, locality, rubro, notes,
      status, status_reason, seller_id, primary_source, primary_sub_source, first_touch_at,
      is_imported, created_by)
    values (
      v_phone, v_email,
      nullif(trim(p ->> 'contact_name'), ''), nullif(trim(p ->> 'business_name'), ''),
      nullif(trim(p ->> 'department'), ''), nullif(trim(p ->> 'locality'), ''),
      nullif(trim(p ->> 'rubro'), ''), nullif(trim(p ->> 'notes'), ''),
      case when v_channel = 'import' then coalesce(nullif(p ->> 'status', '')::public.lead_status, 'new') else 'new' end,
      case when v_channel = 'import' then nullif(p ->> 'status_reason', '') end,
      case when v_channel = 'import' then nullif(p ->> 'seller_id', '')::uuid end,
      v_source, nullif(p ->> 'sub_source', ''), v_when,
      v_channel = 'import', auth.uid())
    returning * into v_lead;
    v_created := true;
    exception when unique_violation then
      -- Another request created the same phone a moment ago: attach to it.
      select * into v_lead from public.leads where phone_key = v_key;
      if v_lead.id is null then raise; end if;
    end;
  else
    -- Fill only what we did not know; never overwrite what the team already edited.
    update public.leads set
      phone_e164    = coalesce(phone_e164, v_phone),
      email         = coalesce(email, v_email),
      contact_name  = coalesce(contact_name, nullif(trim(p ->> 'contact_name'), '')),
      business_name = coalesce(business_name, nullif(trim(p ->> 'business_name'), '')),
      department    = coalesce(department, nullif(trim(p ->> 'department'), '')),
      locality      = coalesce(locality, nullif(trim(p ->> 'locality'), '')),
      rubro         = coalesce(rubro, nullif(trim(p ->> 'rubro'), ''))
    where id = v_lead.id;
  end if;

  insert into public.touchpoints (
    lead_id, occurred_at, channel, source, sub_source, campaign_id, campaign_name,
    adset_id, adset_name, ad_id, ad_name, form_id, leadgen_id, ctwa_clid, gclid,
    utm, details, external_id, raw_event_id, created_by)
  values (
    v_lead.id, v_when, v_channel, v_source, nullif(p ->> 'sub_source', ''),
    p ->> 'campaign_id', p ->> 'campaign_name', p ->> 'adset_id', p ->> 'adset_name',
    p ->> 'ad_id', p ->> 'ad_name', p ->> 'form_id', p ->> 'leadgen_id',
    p ->> 'ctwa_clid', p ->> 'gclid', p -> 'utm', coalesce(p -> 'details', '{}'::jsonb),
    v_external, nullif(p ->> 'raw_event_id', '')::bigint, auth.uid());

  perform public.refresh_lead_origin(v_lead.id);

  if v_created then
    perform public.suggest_merges(v_lead.id);
  end if;

  return jsonb_build_object('lead_id', v_lead.id, 'created', v_created, 'duplicate_event', false);
end;
$$;

-- Batch version for the CSV import (one round trip per chunk).
create or replace function public.ingest_batch(rows jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r jsonb;
  out jsonb := '[]'::jsonb;
begin
  for r in select * from jsonb_array_elements(rows) loop
    begin
      out := out || jsonb_build_array(public.ingest_touchpoint(r));
    exception when others then
      if sqlstate = '42501' then raise; end if;
      out := out || jsonb_build_array(jsonb_build_object('error', sqlerrm));
    end;
  end loop;
  return out;
end;
$$;

-- Secondary keys: same email or a similar business name -> suggest, never auto-merge.
create or replace function public.suggest_merges(p_lead_id uuid) returns void
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v public.leads;
begin
  select * into v from public.leads where id = p_lead_id;
  if v.email is not null then
    insert into public.merge_suggestions (lead_id, candidate_id, reason, similarity)
    select v.id, l.id, 'email', 1
    from public.leads l
    where l.email = v.email and l.id <> v.id
    on conflict do nothing;
  end if;
  if length(coalesce(v.business_name, '')) >= 4 then
    insert into public.merge_suggestions (lead_id, candidate_id, reason, similarity)
    select v.id, l.id, 'business_name',
           similarity(lower(unaccent(l.business_name)), lower(unaccent(v.business_name)))
    from public.leads l
    where l.id <> v.id
      and l.business_name is not null
      and similarity(lower(unaccent(l.business_name)), lower(unaccent(v.business_name))) >= 0.6
    on conflict do nothing;
  end if;
end;
$$;

-- Merge drop_id into keep_id: touchpoints and history move, blanks are filled.
create or replace function public.merge_leads(keep_id uuid, drop_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  d public.leads;
begin
  if not public.is_staff() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if keep_id = drop_id then
    raise exception 'cannot merge a lead with itself' using errcode = '22023';
  end if;
  select * into d from public.leads where id = drop_id for update;
  if d.id is null then
    raise exception 'lead not found' using errcode = 'P0002';
  end if;

  update public.touchpoints set lead_id = keep_id where lead_id = drop_id;
  update public.status_history set lead_id = keep_id where lead_id = drop_id;
  update public.merge_suggestions set status = 'merged', resolved_by = auth.uid(), resolved_at = now()
  where (lead_id = keep_id and candidate_id = drop_id) or (lead_id = drop_id and candidate_id = keep_id);

  delete from public.leads where id = drop_id;

  update public.leads k set
    phone_e164    = coalesce(k.phone_e164, d.phone_e164),
    email         = coalesce(k.email, d.email),
    contact_name  = coalesce(k.contact_name, d.contact_name),
    business_name = coalesce(k.business_name, d.business_name),
    department    = coalesce(k.department, d.department),
    locality      = coalesce(k.locality, d.locality),
    rubro         = coalesce(k.rubro, d.rubro),
    notes         = nullif(concat_ws(E'\n', k.notes, d.notes), '')
  where k.id = keep_id;

  perform public.refresh_lead_origin(keep_id);

  insert into public.audit_log (actor_id, action, lead_id, details)
  values (auth.uid(), 'lead_merged', keep_id, jsonb_build_object('merged_lead_id', drop_id));
end;
$$;

-- Right to deletion (Ley 18.331): removes the lead, its touchpoints, history and raw events.
create or replace function public.delete_lead_completely(p_lead_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then
    raise exception 'only admins can delete leads' using errcode = '42501';
  end if;
  delete from public.raw_events
  where id in (select raw_event_id from public.touchpoints where lead_id = p_lead_id and raw_event_id is not null);
  delete from public.leads where id = p_lead_id;
  delete from public.audit_log where lead_id = p_lead_id and action <> 'lead_deleted';
  insert into public.audit_log (actor_id, action, lead_id) values (auth.uid(), 'lead_deleted', p_lead_id);
end;
$$;

create or replace function public.log_lead_view(p_lead_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_staff() then return; end if;
  insert into public.audit_log (actor_id, action, lead_id) values (auth.uid(), 'lead_viewed', p_lead_id);
end;
$$;

create or replace function public.log_export(p_count int, p_filters jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then
    raise exception 'only admins can export' using errcode = '42501';
  end if;
  insert into public.audit_log (actor_id, action, details)
  values (auth.uid(), 'leads_exported', jsonb_build_object('count', p_count, 'filters', p_filters));
end;
$$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.profiles          enable row level security;
alter table public.sources           enable row level security;
alter table public.sellers           enable row level security;
alter table public.app_settings      enable row level security;
alter table public.raw_events        enable row level security;
alter table public.leads             enable row level security;
alter table public.touchpoints       enable row level security;
alter table public.status_history    enable row level security;
alter table public.merge_suggestions enable row level security;
alter table public.audit_log         enable row level security;

create policy profiles_read  on public.profiles for select to authenticated using (public.is_staff() or id = auth.uid());
create policy profiles_admin on public.profiles for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy sources_read  on public.sources for select to authenticated using (public.is_staff());
create policy sources_admin on public.sources for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy sellers_read  on public.sellers for select to authenticated using (public.is_staff());
create policy sellers_admin on public.sellers for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy settings_read  on public.app_settings for select to authenticated using (public.is_staff());
create policy settings_admin on public.app_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy raw_events_admin on public.raw_events for select to authenticated using (public.is_admin());

create policy leads_read   on public.leads for select to authenticated using (public.is_staff());
create policy leads_update on public.leads for update to authenticated using (public.is_staff()) with check (public.is_staff());
-- Inserts go through ingest_touchpoint(); deletes through delete_lead_completely().

create policy touchpoints_read   on public.touchpoints for select to authenticated using (public.is_staff());
create policy touchpoints_update on public.touchpoints for update to authenticated using (public.is_staff()) with check (public.is_staff());

create policy history_read on public.status_history for select to authenticated using (public.is_staff());

create policy merges_read   on public.merge_suggestions for select to authenticated using (public.is_staff());
create policy merges_update on public.merge_suggestions for update to authenticated using (public.is_staff()) with check (public.is_staff());

create policy audit_admin on public.audit_log for select to authenticated using (public.is_admin());

-- Column-level guard: the team edits lead data and status, not bookkeeping fields.
revoke update on public.leads from authenticated;
grant update (email, contact_name, business_name, department, locality, rubro, status,
              status_reason, seller_id, notes, phone_e164) on public.leads to authenticated;
revoke update on public.touchpoints from authenticated;
grant update (source, sub_source) on public.touchpoints to authenticated;

revoke all on function public.ingest_touchpoint(jsonb) from public, anon;
revoke all on function public.ingest_batch(jsonb) from public, anon;
revoke all on function public.merge_leads(uuid, uuid) from public, anon;
revoke all on function public.delete_lead_completely(uuid) from public, anon;
revoke all on function public.log_lead_view(uuid) from public, anon;
revoke all on function public.log_export(int, jsonb) from public, anon;
revoke all on function public.suggest_merges(uuid) from public, anon, authenticated;
revoke all on function public.refresh_lead_origin(uuid) from public, anon, authenticated;
grant execute on function public.ingest_touchpoint(jsonb) to authenticated, service_role;
grant execute on function public.ingest_batch(jsonb) to authenticated, service_role;
grant execute on function public.merge_leads(uuid, uuid) to authenticated;
grant execute on function public.delete_lead_completely(uuid) to authenticated;
grant execute on function public.log_lead_view(uuid) to authenticated;
grant execute on function public.log_export(int, jsonb) to authenticated;
