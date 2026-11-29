import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { extractPhone, formatPhone, normalizePhone, type SupportedCountry } from '../lib/phone';
import { useSession } from '../lib/session';
import { errorMessage, supabase, type IngestResult } from '../lib/supabase';

const LAST_SOURCE_KEY = 'crm1122.lastSource';

function readLastSource(): string {
  try { return localStorage.getItem(LAST_SOURCE_KEY) ?? ''; } catch { return ''; }
}
function saveLastSource(v: string) {
  try { localStorage.setItem(LAST_SOURCE_KEY, v); } catch { /* private mode */ }
}

export default function QuickAddPage() {
  const { sources, sourceLabel } = useSession();
  const [params] = useSearchParams();
  const phoneRef = useRef<HTMLInputElement>(null);

  // Shared from another app (Android share sheet): pull the number out of the text.
  const shared = useMemo(() => {
    const text = [params.get('title'), params.get('text'), params.get('url')].filter(Boolean).join('\n');
    return text ? extractPhone(text) : null;
  }, [params]);

  const [phone, setPhone] = useState(shared?.e164 ?? '');
  const [country, setCountry] = useState<SupportedCountry>('UY');
  const [source, setSource] = useState(readLastSource);
  const [business, setBusiness] = useState('');
  const [contact, setContact] = useState('');
  const [notes, setNotes] = useState('');
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<(IngestResult & { phone: string; source: string }) | null>(null);

  const normalized = normalizePhone(phone, country);
  const activeSources = sources.filter((s) => s.active);

  useEffect(() => { phoneRef.current?.focus(); }, []);

  async function paste() {
    try {
      const text = await navigator.clipboard.readText();
      const found = extractPhone(text, country);
      setPhone(found ? found.e164 : text.trim());
    } catch {
      phoneRef.current?.focus();
      setError('No pude leer el portapapeles: mantené apretado el campo y elegí "Pegar".');
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!normalized || !source) return;
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.rpc('ingest_touchpoint', {
      p: {
        channel: 'manual',
        phone_e164: normalized.e164,
        source,
        business_name: business || null,
        contact_name: contact || null,
        notes: notes || null,
      },
    });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    saveLastSource(source);
    setResult({ ...(data as IngestResult), phone: normalized.e164, source });
    setPhone('');
    setBusiness('');
    setContact('');
    setNotes('');
    setMore(false);
    phoneRef.current?.focus();
  }

  return (
    <form onSubmit={submit} className="stack" style={{ maxWidth: 560, margin: '0 auto' }}>
      <h1>Cargar lead</h1>

      {result && (
        <div className={`alert ${result.created ? 'alert-ok' : 'alert-info'}`}>
          {result.created ? '✓ Lead nuevo: ' : 'Ya existía: se sumó el ingreso por '}
          {result.created ? formatPhone(result.phone) : sourceLabel(result.source)}.{' '}
          <Link to={`/lead/${result.lead_id}`}>Abrir ficha</Link>
        </div>
      )}
      {error && <div className="alert alert-error">{error}</div>}

      <div>
        <label htmlFor="phone">Teléfono</label>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input id="phone" ref={phoneRef} className="input-big" type="tel" inputMode="tel" autoComplete="off"
            placeholder="099 123 456" value={phone} onChange={(e) => { setPhone(e.target.value); setResult(null); }} />
          <button type="button" onClick={paste} style={{ minHeight: 58 }}>Pegar</button>
        </div>
        <div className="row small" style={{ marginTop: 6 }}>
          {phone && (normalized
            ? <span style={{ color: 'var(--ok)' }}>✓ {formatPhone(normalized.e164)}</span>
            : <span style={{ color: 'var(--danger)' }}>Número no válido</span>)}
          <span className="spacer" />
          <label htmlFor="country" className="small" style={{ margin: 0 }}>Sin prefijo es de</label>
          <select id="country" value={country} onChange={(e) => setCountry(e.target.value as SupportedCountry)}
            style={{ width: 'auto', minHeight: 36, padding: '4px 8px' }}>
            <option value="UY">Uruguay</option>
            <option value="AR">Argentina</option>
            <option value="CL">Chile</option>
          </select>
        </div>
      </div>

      <div>
        <label>¿Por dónde llegó?</label>
        <div className="chips" role="radiogroup">
          {activeSources.map((s) => (
            <button type="button" key={s.key} role="radio" aria-checked={source === s.key}
              className={`chip ${source === s.key ? 'selected' : ''}`} onClick={() => setSource(s.key)}>
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label htmlFor="business">Nombre del negocio (opcional)</label>
        <input id="business" value={business} onChange={(e) => setBusiness(e.target.value)} autoComplete="off" />
      </div>

      {more ? (
        <>
          <div>
            <label htmlFor="contact">Nombre del contacto</label>
            <input id="contact" value={contact} onChange={(e) => setContact(e.target.value)} autoComplete="off" />
          </div>
          <div>
            <label htmlFor="notes">Notas</label>
            <textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </>
      ) : (
        <button type="button" className="btn-ghost" onClick={() => setMore(true)}>+ Más datos</button>
      )}

      <button className="btn-primary btn-block btn-lg" disabled={busy || !normalized || !source}>
        {busy ? 'Guardando…' : 'Guardar'}
      </button>
      {!source && <p className="small muted">Elegí por dónde llegó para poder guardar.</p>}
    </form>
  );
}
