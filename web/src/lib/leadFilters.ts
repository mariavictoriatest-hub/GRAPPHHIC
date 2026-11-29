import type { LeadStatus } from './labels';

export type InboxView = 'open' | 'to_write' | 'stale' | 'closed' | 'all';

export const VIEW_LABELS: Record<InboxView, string> = {
  open: 'Abiertos',
  to_write: 'Para escribir',
  stale: 'Asignados +15 días sin resultado',
  closed: 'Cerrados',
  all: 'Todos',
};

export const OPEN_STATUSES: LeadStatus[] = ['new', 'filter_sent', 'replied', 'no_reply', 'assigned'];
export const CLOSED_STATUSES: LeadStatus[] = ['sale', 'no_sale', 'already_client', 'discarded'];

export interface LeadFilters {
  view: InboxView;
  q: string;
  status: string;
  source: string;
  seller: string;
  department: string;
  from: string; // YYYY-MM-DD, Montevideo
  to: string;
}

export function filtersFromParams(p: URLSearchParams): LeadFilters {
  const view = (p.get('view') as InboxView) || 'open';
  return {
    view: view in VIEW_LABELS ? view : 'open',
    q: p.get('q') ?? '',
    status: p.get('status') ?? '',
    source: p.get('source') ?? '',
    seller: p.get('seller') ?? '',
    department: p.get('department') ?? '',
    from: p.get('from') ?? '',
    to: p.get('to') ?? '',
  };
}

export function filtersToParams(f: LeadFilters): URLSearchParams {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v && !(k === 'view' && v === 'open')) p.set(k, v);
  return p;
}

/** Start of a Montevideo day (UTC-3, no DST since 2015) as an ISO instant. */
export function dayStart(d: string): string {
  return `${d}T00:00:00-03:00`;
}

/** Exclusive end: start of the following day. */
export function dayEndExclusive(d: string): string {
  const [y, m, day] = d.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, day + 1));
  return `${next.toISOString().slice(0, 10)}T00:00:00-03:00`;
}

export interface SearchClause {
  kind: 'phone' | 'text';
  value: string;
}

/** Digits -> phone search; anything else -> name / business / email search. */
export function searchClause(q: string): SearchClause | null {
  const t = q.trim();
  if (!t) return null;
  const digits = t.replace(/\D/g, '');
  if (digits.length >= 4 && /^[\d\s+().-]+$/.test(t)) {
    // Uruguayan numbers are typed with a leading 0 that E.164 drops.
    return { kind: 'phone', value: digits.replace(/^0/, '') };
  }
  // PostgREST "or" syntax breaks on commas and parentheses.
  return { kind: 'text', value: t.replace(/[,()*%]/g, ' ').trim() };
}

export function staleCutoff(days: number, now = new Date()): string {
  return new Date(now.getTime() - days * 86400000).toISOString();
}
