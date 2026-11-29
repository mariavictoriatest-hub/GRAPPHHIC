import { createClient } from '@supabase/supabase-js';
import type { LeadStatus } from './labels';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isConfigured = Boolean(url && anonKey);

export const supabase = createClient(url ?? 'http://localhost:54321', anonKey ?? 'missing-key', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  role: 'admin' | 'ventas';
  active: boolean;
}

export interface Source {
  key: string;
  label: string;
  sort: number;
  active: boolean;
}

export interface Seller {
  id: string;
  name: string;
  phone_e164: string | null;
  active: boolean;
}

export interface Lead {
  id: string;
  phone_e164: string | null;
  email: string | null;
  contact_name: string | null;
  business_name: string | null;
  department: string | null;
  locality: string | null;
  rubro: string | null;
  status: LeadStatus;
  status_reason: string | null;
  seller_id: string | null;
  primary_source: string | null;
  primary_sub_source: string | null;
  first_touch_at: string;
  touchpoint_count: number;
  is_imported: boolean;
  notes: string | null;
  filter_sent_at: string | null;
  replied_at: string | null;
  assigned_at: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Touchpoint {
  id: string;
  lead_id: string;
  occurred_at: string;
  channel: string;
  source: string;
  sub_source: string | null;
  campaign_name: string | null;
  adset_name: string | null;
  ad_name: string | null;
  details: Record<string, unknown>;
}

export interface StatusChange {
  id: number;
  from_status: LeadStatus | null;
  to_status: LeadStatus;
  seller_id: string | null;
  reason: string | null;
  changed_by: string | null;
  automatic: boolean;
  changed_at: string;
}

export interface MergeSuggestion {
  id: number;
  lead_id: string;
  candidate_id: string;
  reason: 'email' | 'business_name';
  similarity: number | null;
  status: string;
}

export interface IngestResult {
  lead_id: string;
  created: boolean;
  duplicate_event: boolean;
}

/** Turns Supabase/Postgres errors into short Spanish messages for the UI. */
export function errorMessage(err: unknown): string {
  const e = err as { message?: string; code?: string } | null;
  if (!e) return 'Error desconocido';
  if (e.code === '42501') return 'No tenés permiso para hacer esto.';
  if (e.code === '23505') return 'Ya existe un registro con ese dato.';
  if (e.message?.includes('Failed to fetch')) return 'Sin conexión. Probá de nuevo en un momento.';
  return e.message ?? 'Error desconocido';
}
