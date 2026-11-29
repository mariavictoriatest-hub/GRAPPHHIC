import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Papa from 'papaparse';
import StatusBadge from '../components/StatusBadge';
import { DEPARTMENTS, STATUS_LABELS, STATUS_ORDER, fmtDate, timeAgo } from '../lib/labels';
import {
  CLOSED_STATUSES, OPEN_STATUSES, VIEW_LABELS, dayEndExclusive, dayStart, filtersFromParams,
  filtersToParams, searchClause, staleCutoff, type InboxView, type LeadFilters,
} from '../lib/leadFilters';
import { formatPhone } from '../lib/phone';
import { useSession } from '../lib/session';
import { errorMessage, supabase, type Lead } from '../lib/supabase';

const PAGE = 50;

function buildQuery(f: LeadFilters, staleDays: number, opts: { count?: boolean } = {}) {
  let q = supabase
    .from('leads')
    .select('*', opts.count ? { count: 'exact' } : undefined)
    .order('first_touch_at', { ascending: false });

  if (f.view === 'open') q = q.in('status', OPEN_STATUSES);
  if (f.view === 'to_write') q = q.eq('status', 'new');
  if (f.view === 'closed') q = q.in('status', CLOSED_STATUSES);
  if (f.view === 'stale') q = q.eq('status', 'assigned').lt('assigned_at', staleCutoff(staleDays));

  if (f.status) q = q.eq('status', f.status);
  if (f.source) q = q.eq('primary_source', f.source);
  if (f.seller) q = f.seller === 'none' ? q.is('seller_id', null) : q.eq('seller_id', f.seller);
  if (f.department) q = q.eq('department', f.department);
  if (f.from) q = q.gte('first_touch_at', dayStart(f.from));
  if (f.to) q = q.lt('first_touch_at', dayEndExclusive(f.to));

  const s = searchClause(f.q);
  if (s?.kind === 'phone') q = q.ilike('phone_e164', `%${s.value}%`);
  if (s?.kind === 'text') {
    const v = `%${s.value}%`;
    q = q.or(`contact_name.ilike.${v},business_name.ilike.${v},email.ilike.${v},notes.ilike.${v}`);
  }
  return q;
}

export default function InboxPage() {
  const { sources, sellers, sourceLabel, sellerName, isAdmin } = useSession();
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => filtersFromParams(params), [params]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [staleDays, setStaleDays] = useState(15);
  const [searchText, setSearchText] = useState(filters.q);

  useEffect(() => {
    supabase.from('app_settings').select('value').eq('key', 'stale_assigned_days').maybeSingle()
      .then(({ data }) => data && setStaleDays(Number(data.value) || 15));
  }, []);

  const update = useCallback(
    (patch: Partial<LeadFilters>) => {
      setLimit(PAGE);
      setParams(filtersToParams({ ...filters, ...patch }), { replace: true });
    },
    [filters, setParams],
  );

  // Debounced search box.
  useEffect(() => {
    const t = setTimeout(() => { if (searchText !== filters.q) update({ q: searchText }); }, 350);
    return () => clearTimeout(t);
  }, [searchText, filters.q, update]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    buildQuery(filters, staleDays, { count: true })
      .range(0, limit - 1)
      .then(({ data, error, count }) => {
        if (cancelled) return;
        if (error) setError(errorMessage(error));
        else {
          setError(null);
          setLeads((data ?? []) as Lead[]);
          setTotal(count ?? null);
        }
        setLoading(false);
      });
    return () => { cancelled = true; };
  }, [filters, limit, staleDays]);

  async function exportCsv() {
    const { data, error } = await buildQuery(filters, staleDays).range(0, 9999);
    if (error) return setError(errorMessage(error));
    const rows = (data as Lead[]).map((l) => ({
      'Fecha de ingreso': fmtDate(l.first_touch_at),
      Negocio: l.business_name ?? '',
      Contacto: l.contact_name ?? '',
      'Teléfono': l.phone_e164 ?? '',
      Email: l.email ?? '',
      Origen: sourceLabel(l.primary_source),
      'Detalle del origen': l.primary_sub_source ?? '',
      Estado: STATUS_LABELS[l.status],
      Motivo: l.status_reason ?? '',
      Vendedor: sellerName(l.seller_id),
      Departamento: l.department ?? '',
      Localidad: l.locality ?? '',
      Rubro: l.rubro ?? '',
      'Cantidad de ingresos': l.touchpoint_count,
      Importado: l.is_imported ? 'Sí' : 'No',
      Notas: l.notes ?? '',
    }));
    await supabase.rpc('log_export', { p_count: rows.length, p_filters: filters });
    const csv = '﻿' + Papa.unparse(rows, { delimiter: ';' });
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `leads-1122-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const activeFilterCount = ['status', 'source', 'seller', 'department', 'from', 'to']
    .filter((k) => filters[k as keyof LeadFilters]).length;

  return (
    <>
      <div className="views" role="tablist">
        {(Object.keys(VIEW_LABELS) as InboxView[]).map((v) => (
          <button key={v} role="tab" aria-selected={filters.view === v}
            className={`chip ${filters.view === v ? 'selected' : ''}`} onClick={() => update({ view: v })}>
            {VIEW_LABELS[v]}
          </button>
        ))}
      </div>

      <div className="row" style={{ marginBottom: 10 }}>
        <input type="search" placeholder="Buscar por teléfono, nombre, negocio o mail" aria-label="Buscar"
          value={searchText} onChange={(e) => setSearchText(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
        <button onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>
          Filtros{activeFilterCount ? ` (${activeFilterCount})` : ''}
        </button>
      </div>

      {showFilters && (
        <div className="card filters">
          <div>
            <label htmlFor="f-status">Estado</label>
            <select id="f-status" value={filters.status} onChange={(e) => update({ status: e.target.value })}>
              <option value="">Todos</option>
              {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="f-source">Origen</label>
            <select id="f-source" value={filters.source} onChange={(e) => update({ source: e.target.value })}>
              <option value="">Todos</option>
              {sources.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="f-seller">Vendedor</label>
            <select id="f-seller" value={filters.seller} onChange={(e) => update({ seller: e.target.value })}>
              <option value="">Todos</option>
              <option value="none">Sin vendedor</option>
              {sellers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="f-dep">Departamento</label>
            <select id="f-dep" value={filters.department} onChange={(e) => update({ department: e.target.value })}>
              <option value="">Todos</option>
              {DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="f-from">Desde</label>
            <input id="f-from" type="date" value={filters.from} onChange={(e) => update({ from: e.target.value })} />
          </div>
          <div>
            <label htmlFor="f-to">Hasta</label>
            <input id="f-to" type="date" value={filters.to} onChange={(e) => update({ to: e.target.value })} />
          </div>
          {activeFilterCount > 0 && (
            <button className="btn-ghost" onClick={() => update({ status: '', source: '', seller: '', department: '', from: '', to: '' })}>
              Limpiar filtros
            </button>
          )}
        </div>
      )}

      <div className="row small muted" style={{ marginBottom: 8 }}>
        <span>{loading ? 'Cargando…' : `${total ?? leads.length} lead${total === 1 ? '' : 's'}`}</span>
        <span className="spacer" />
        {isAdmin && <button className="btn-ghost small" onClick={exportCsv}>Exportar CSV</button>}
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {!loading && leads.length === 0 && !error && (
        <div className="card muted">
          {filters.view === 'to_write' ? 'No hay leads nuevos esperando mensaje. 🎉' : 'No hay leads con estos filtros.'}
        </div>
      )}

      <ul className="lead-list only-mobile">
        {leads.map((l) => (
          <li key={l.id}>
            <Link to={`/lead/${l.id}`} className="lead-item">
              <div className="row">
                <span className="title">{l.business_name || l.contact_name || formatPhone(l.phone_e164) || l.email}</span>
                <span className="spacer" />
                <StatusBadge status={l.status} />
              </div>
              <div className="meta">
                {[formatPhone(l.phone_e164), sourceLabel(l.primary_source), timeAgo(l.first_touch_at)].filter(Boolean).join(' · ')}
              </div>
              {(l.seller_id || l.touchpoint_count > 1) && (
                <div className="meta">
                  {l.seller_id && <>Vendedor: {sellerName(l.seller_id)} </>}
                  {l.touchpoint_count > 1 && <>· Entró {l.touchpoint_count} veces</>}
                </div>
              )}
            </Link>
          </li>
        ))}
      </ul>

      <div className="card only-desktop table-wrap" hidden={leads.length === 0}>
        <table className="data">
          <thead>
            <tr>
              <th>Ingreso</th><th>Negocio / contacto</th><th>Teléfono</th><th>Origen</th>
              <th>Estado</th><th>Vendedor</th><th>Depto.</th>
            </tr>
          </thead>
          <tbody>
            {leads.map((l) => (
              <tr key={l.id}>
                <td>{fmtDate(l.first_touch_at)}</td>
                <td>
                  <Link to={`/lead/${l.id}`}>{l.business_name || l.contact_name || l.email || 'Sin nombre'}</Link>
                  {l.business_name && l.contact_name && <div className="small muted">{l.contact_name}</div>}
                </td>
                <td>{formatPhone(l.phone_e164)}</td>
                <td>
                  {sourceLabel(l.primary_source)}
                  {l.primary_sub_source && <div className="small muted">{l.primary_sub_source}</div>}
                </td>
                <td><StatusBadge status={l.status} /></td>
                <td>{sellerName(l.seller_id)}</td>
                <td>{l.department}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {total !== null && leads.length < total && (
        <button className="btn-block" onClick={() => setLimit((n) => n + PAGE)} disabled={loading}>
          Ver más ({total - leads.length} restantes)
        </button>
      )}

      <Link to="/nuevo" className="btn btn-primary fab">+ Cargar lead</Link>
    </>
  );
}
