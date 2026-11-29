import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';
import {
  CHANNEL_LABELS, DEPARTMENTS, DISCARD_REASONS, NO_SALE_REASONS, STATUS_LABELS, STATUS_NEEDS_REASON,
  STATUS_ORDER, fmtDateTime, timeAgo, type LeadStatus,
} from '../lib/labels';
import { formatPhone, normalizePhone, whatsappLink } from '../lib/phone';
import { useSession } from '../lib/session';
import {
  errorMessage, supabase, type Lead, type MergeSuggestion, type Profile, type StatusChange, type Touchpoint,
} from '../lib/supabase';

type EditableKey = 'business_name' | 'contact_name' | 'email' | 'phone_e164' | 'department' | 'locality' | 'rubro' | 'notes';
const EDITABLE: EditableKey[] = ['business_name', 'contact_name', 'email', 'phone_e164', 'department', 'locality', 'rubro', 'notes'];

interface Suggestion extends MergeSuggestion { other: Lead | null }

export default function LeadPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { sources, sellers, sourceLabel, sellerName, isAdmin } = useSession();

  const [lead, setLead] = useState<Lead | null>(null);
  const [touchpoints, setTouchpoints] = useState<Touchpoint[]>([]);
  const [history, setHistory] = useState<StatusChange[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [people, setPeople] = useState<Profile[]>([]);
  const [draft, setDraft] = useState<Partial<Record<EditableKey, string>>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reasonFor, setReasonFor] = useState<LeadStatus | null>(null);
  const [pickSeller, setPickSeller] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    const [l, t, h, s, p] = await Promise.all([
      supabase.from('leads').select('*').eq('id', id).maybeSingle(),
      supabase.from('touchpoints').select('*').eq('lead_id', id).order('occurred_at'),
      supabase.from('status_history').select('*').eq('lead_id', id).order('changed_at'),
      supabase.from('merge_suggestions').select('*').eq('status', 'pending').or(`lead_id.eq.${id},candidate_id.eq.${id}`),
      supabase.from('profiles').select('id, email, full_name, role, active'),
    ]);
    if (l.error) setError(errorMessage(l.error));
    setLead((l.data as Lead) ?? null);
    setTouchpoints((t.data ?? []) as Touchpoint[]);
    setHistory((h.data ?? []) as StatusChange[]);
    setPeople((p.data ?? []) as Profile[]);
    const sugg = (s.data ?? []) as MergeSuggestion[];
    const otherIds = sugg.map((x) => (x.lead_id === id ? x.candidate_id : x.lead_id));
    const others = otherIds.length ? (await supabase.from('leads').select('*').in('id', otherIds)).data ?? [] : [];
    setSuggestions(sugg.map((x) => ({
      ...x, other: (others as Lead[]).find((o) => o.id === (x.lead_id === id ? x.candidate_id : x.lead_id)) ?? null,
    })));
    setDraft({});
    setLoading(false);
  }, [id]);

  useEffect(() => {
    load();
    if (id) supabase.rpc('log_lead_view', { p_lead_id: id });
  }, [id, load]);

  const timeline = useMemo(() => {
    const items: { at: string; kind: 'touch' | 'status'; t?: Touchpoint; h?: StatusChange }[] = [
      ...touchpoints.map((t) => ({ at: t.occurred_at, kind: 'touch' as const, t })),
      ...history.map((h) => ({ at: h.changed_at, kind: 'status' as const, h })),
    ];
    return items.sort((a, b) => b.at.localeCompare(a.at));
  }, [touchpoints, history]);

  if (loading) return <p className="muted">Cargando…</p>;
  if (!lead) return <div className="card">No encontré este lead. <Link to="/">Volver a la bandeja</Link></div>;

  const personName = (uid: string | null) => {
    if (!uid) return 'Automático';
    const p = people.find((x) => x.id === uid);
    return p?.full_name || p?.email || 'Usuario';
  };
  const value = (k: EditableKey) => draft[k] ?? lead[k] ?? '';
  const dirty = Object.keys(draft).length > 0;

  async function patch(fields: Partial<Lead>, okMsg?: string) {
    setError(null);
    const { error } = await supabase.from('leads').update(fields).eq('id', lead!.id);
    if (error) { setError(errorMessage(error)); return false; }
    if (okMsg) setNotice(okMsg);
    await load();
    return true;
  }

  async function saveData() {
    const fields: Record<string, string | null> = {};
    for (const k of EDITABLE) {
      if (!(k in draft)) continue;
      const v = (draft[k] ?? '').trim();
      fields[k] = v || null;
    }
    if ('phone_e164' in fields && fields.phone_e164) {
      const n = normalizePhone(fields.phone_e164);
      if (!n) return setError('El teléfono no es válido.');
      fields.phone_e164 = n.e164;
    }
    if ('email' in fields && fields.email) fields.email = fields.email.toLowerCase();
    await patch(fields as Partial<Lead>, 'Datos guardados.');
  }

  function chooseStatus(s: LeadStatus) {
    if (s === lead!.status) return;
    if (STATUS_NEEDS_REASON.includes(s)) return setReasonFor(s);
    if (s === 'assigned' && !lead!.seller_id) return setPickSeller(true);
    patch({ status: s, status_reason: null }, `Estado: ${STATUS_LABELS[s]}.`);
  }

  async function correctOrigin(tp: Touchpoint, source: string) {
    const { error } = await supabase.from('touchpoints').update({ source }).eq('id', tp.id);
    if (error) return setError(errorMessage(error));
    setNotice('Origen corregido.');
    load();
  }

  async function merge(s: Suggestion) {
    if (!s.other) return;
    const { error } = await supabase.rpc('merge_leads', { keep_id: lead!.id, drop_id: s.other.id });
    if (error) return setError(errorMessage(error));
    setNotice('Leads unificados en esta ficha.');
    load();
  }

  async function dismiss(s: Suggestion) {
    await supabase.from('merge_suggestions').update({ status: 'dismissed', resolved_at: new Date().toISOString() }).eq('id', s.id);
    load();
  }

  async function remove() {
    const { error } = await supabase.rpc('delete_lead_completely', { p_lead_id: lead!.id });
    if (error) return setError(errorMessage(error));
    navigate('/', { replace: true });
  }

  const title = lead.business_name || lead.contact_name || formatPhone(lead.phone_e164) || lead.email || 'Lead';

  return (
    <>
      <div className="row" style={{ marginBottom: 6 }}>
        <button className="btn-ghost small" onClick={() => navigate(-1)}>← Volver</button>
      </div>
      <div className="card">
        <div className="row">
          <h1 style={{ margin: 0 }}>{title}</h1>
          <span className="spacer" />
          <StatusBadge status={lead.status} />
        </div>
        <p className="muted small" style={{ marginTop: 6 }}>
          {sourceLabel(lead.primary_source)}
          {lead.primary_sub_source ? ` · ${lead.primary_sub_source}` : ''} · ingresó {timeAgo(lead.first_touch_at)}
          {lead.touchpoint_count > 1 ? ` · entró ${lead.touchpoint_count} veces` : ''}
          {lead.is_imported ? ' · importado de la planilla' : ''}
        </p>
        {lead.phone_e164 && (
          <div className="row">
            <a className="btn btn-primary" href={whatsappLink(lead.phone_e164)} target="_blank" rel="noreferrer">WhatsApp</a>
            <a className="btn" href={`tel:${lead.phone_e164}`}>Llamar</a>
            <span className="muted">{formatPhone(lead.phone_e164)}</span>
          </div>
        )}
      </div>

      {notice && <div className="alert alert-ok" onClick={() => setNotice(null)}>{notice}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      {suggestions.map((s) => s.other && (
        <div key={s.id} className="alert alert-warn">
          <strong>¿Es el mismo comercio?</strong>{' '}
          {s.reason === 'email' ? 'Tiene el mismo mail que' : 'Tiene un nombre parecido a'}{' '}
          <Link to={`/lead/${s.other.id}`}>{s.other.business_name || s.other.contact_name || formatPhone(s.other.phone_e164)}</Link>
          {s.other.phone_e164 && ` (${formatPhone(s.other.phone_e164)})`}.
          <div className="row" style={{ marginTop: 8 }}>
            <button onClick={() => merge(s)}>Unificar en esta ficha</button>
            <button className="btn-ghost" onClick={() => dismiss(s)}>No es el mismo</button>
          </div>
        </div>
      ))}

      <div className="grid-2">
        <div>
          <div className="card">
            <h2>Estado</h2>
            <div className="status-grid">
              {STATUS_ORDER.map((s) => (
                <button key={s} className={s === lead.status ? 'current' : ''} aria-pressed={s === lead.status}
                  onClick={() => chooseStatus(s)}>
                  {STATUS_LABELS[s]}
                </button>
              ))}
            </div>
            {lead.status_reason && <p className="small muted" style={{ marginTop: 8 }}>Motivo: {lead.status_reason}</p>}
            <div className="field" style={{ marginTop: 12 }}>
              <label htmlFor="seller">Vendedor</label>
              <select id="seller" value={lead.seller_id ?? ''}
                onChange={(e) => patch({ seller_id: e.target.value || null }, e.target.value ? 'Vendedor asignado.' : 'Vendedor quitado.')}>
                <option value="">Sin vendedor</option>
                {sellers.filter((s) => s.active || s.id === lead.seller_id).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          </div>

          <div className="card">
            <h2>Datos</h2>
            <div className="field">
              <label htmlFor="d-business">Nombre del negocio</label>
              <input id="d-business" value={value('business_name')} onChange={(e) => setDraft({ ...draft, business_name: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="d-contact">Contacto</label>
              <input id="d-contact" value={value('contact_name')} onChange={(e) => setDraft({ ...draft, contact_name: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="d-phone">Teléfono</label>
              <input id="d-phone" type="tel" value={value('phone_e164')} onChange={(e) => setDraft({ ...draft, phone_e164: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="d-email">Email</label>
              <input id="d-email" type="email" value={value('email')} onChange={(e) => setDraft({ ...draft, email: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="d-rubro">Rubro</label>
              <input id="d-rubro" value={value('rubro')} onChange={(e) => setDraft({ ...draft, rubro: e.target.value })} />
            </div>
            <div className="row">
              <div className="field" style={{ flex: 1, minWidth: 140 }}>
                <label htmlFor="d-dep">Departamento</label>
                <select id="d-dep" value={value('department')} onChange={(e) => setDraft({ ...draft, department: e.target.value })}>
                  <option value="">—</option>
                  {DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
                </select>
              </div>
              <div className="field" style={{ flex: 1, minWidth: 140 }}>
                <label htmlFor="d-loc">Localidad</label>
                <input id="d-loc" value={value('locality')} onChange={(e) => setDraft({ ...draft, locality: e.target.value })} />
              </div>
            </div>
            <div className="field">
              <label htmlFor="d-notes">Notas</label>
              <textarea id="d-notes" value={value('notes')} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
            </div>
            <div className="row">
              <button className="btn-primary" disabled={!dirty} onClick={saveData}>Guardar datos</button>
              {dirty && <button className="btn-ghost" onClick={() => setDraft({})}>Descartar cambios</button>}
            </div>
          </div>
        </div>

        <div>
          <div className="card">
            <h2>Historial</h2>
            <ul className="timeline">
              {timeline.map((item) =>
                item.kind === 'touch' && item.t ? (
                  <li key={`t-${item.t.id}`}>
                    <div><strong>Ingreso:</strong> {sourceLabel(item.t.source)} <span className="muted small">({CHANNEL_LABELS[item.t.channel] ?? item.t.channel})</span></div>
                    {(item.t.sub_source || item.t.campaign_name || item.t.ad_name) && (
                      <div className="small muted">
                        {[item.t.sub_source, item.t.campaign_name, item.t.adset_name, item.t.ad_name].filter(Boolean).join(' › ')}
                      </div>
                    )}
                    {Object.keys(item.t.details ?? {}).length > 0 && (
                      <details className="small">
                        <summary>Respuestas / datos extra</summary>
                        <ul>
                          {Object.entries(item.t.details).map(([k, v]) => <li key={k}><strong>{k}:</strong> {String(v)}</li>)}
                        </ul>
                      </details>
                    )}
                    <div className="small muted">{fmtDateTime(item.t.occurred_at)}</div>
                    {(item.t.source === 'direct' || item.t.source === 'other') && (
                      <select aria-label="Corregir origen" value="" onChange={(e) => e.target.value && correctOrigin(item.t!, e.target.value)}
                        style={{ marginTop: 6, minHeight: 36, padding: '4px 8px' }}>
                        <option value="">Corregir origen…</option>
                        {sources.filter((s) => s.active && s.key !== item.t!.source).map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                      </select>
                    )}
                  </li>
                ) : item.h ? (
                  <li key={`h-${item.h.id}`} className="status">
                    <div>
                      {item.h.from_status ? <>{STATUS_LABELS[item.h.from_status]} → </> : 'Creado como '}
                      <strong>{STATUS_LABELS[item.h.to_status]}</strong>
                      {item.h.to_status === 'assigned' && item.h.seller_id && <> ({sellerName(item.h.seller_id)})</>}
                    </div>
                    {item.h.reason && <div className="small">Motivo: {item.h.reason}</div>}
                    <div className="small muted">{fmtDateTime(item.h.changed_at)} · {personName(item.h.changed_by)}</div>
                  </li>
                ) : null,
              )}
            </ul>
          </div>

          {isAdmin && (
            <div className="card">
              <h2>Datos personales</h2>
              <p className="small muted">Borra el lead completo: datos, ingresos e historial (derecho de supresión, Ley 18.331). No se puede deshacer.</p>
              <button className="btn-danger" onClick={() => setConfirmDelete(true)}>Borrar lead</button>
            </div>
          )}
        </div>
      </div>

      {reasonFor && (
        <ReasonModal status={reasonFor} onClose={() => setReasonFor(null)}
          onConfirm={async (reason) => {
            if (await patch({ status: reasonFor, status_reason: reason }, `Estado: ${STATUS_LABELS[reasonFor]}.`)) setReasonFor(null);
          }} />
      )}

      {pickSeller && (
        <Modal title="¿A qué vendedor?" onClose={() => setPickSeller(false)}>
          <div className="stack">
            {sellers.filter((s) => s.active).map((s) => (
              <button key={s.id} className="btn-block btn-lg"
                onClick={async () => { if (await patch({ seller_id: s.id }, `Asignado a ${s.name}.`)) setPickSeller(false); }}>
                {s.name}
              </button>
            ))}
            {sellers.filter((s) => s.active).length === 0 && <p className="muted">No hay vendedores cargados. Agregalos en Config.</p>}
          </div>
        </Modal>
      )}

      {confirmDelete && (
        <DeleteModal name={title} onClose={() => setConfirmDelete(false)} onConfirm={remove} />
      )}
    </>
  );
}

function ReasonModal({ status, onClose, onConfirm }: { status: LeadStatus; onClose: () => void; onConfirm: (r: string) => void }) {
  const options = status === 'discarded' ? DISCARD_REASONS : NO_SALE_REASONS;
  const [other, setOther] = useState('');
  const [picked, setPicked] = useState('');
  const reason = picked === 'Otro' ? other.trim() : picked;
  return (
    <Modal title={`${STATUS_LABELS[status]}: ¿por qué?`} onClose={onClose}>
      <div className="chips" style={{ marginBottom: 10 }}>
        {options.map((o) => (
          <button key={o} className={`chip ${picked === o ? 'selected' : ''}`} onClick={() => setPicked(o)}>{o}</button>
        ))}
      </div>
      {picked === 'Otro' && (
        <div className="field">
          <label htmlFor="reason-other">Motivo</label>
          <input id="reason-other" value={other} onChange={(e) => setOther(e.target.value)} autoFocus />
        </div>
      )}
      <button className="btn-primary btn-block btn-lg" disabled={!reason} onClick={() => onConfirm(reason)}>Confirmar</button>
    </Modal>
  );
}

function DeleteModal({ name, onClose, onConfirm }: { name: string; onClose: () => void; onConfirm: () => void }) {
  const [typed, setTyped] = useState('');
  return (
    <Modal title="Borrar lead" onClose={onClose}>
      <p>Vas a borrar <strong>{name}</strong> y todo su historial. Escribí <strong>BORRAR</strong> para confirmar.</p>
      <div className="field">
        <input value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Confirmación" autoFocus />
      </div>
      <button className="btn-danger btn-block btn-lg" disabled={typed.trim().toUpperCase() !== 'BORRAR'} onClick={onConfirm}>
        Borrar definitivamente
      </button>
    </Modal>
  );
}
