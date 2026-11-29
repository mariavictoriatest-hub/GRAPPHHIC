import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  IMPORT_FIELD_LABELS, columnFor, distinctValues, parseCsv, prepareRows, suggestMapping, suggestSource,
  suggestStatus, type ImportField, type Mapping, type ParsedCsv, type ValueMaps,
} from '../lib/importCsv';
import { STATUS_LABELS, STATUS_ORDER, type LeadStatus } from '../lib/labels';
import { useSession } from '../lib/session';
import { errorMessage, supabase, type IngestResult } from '../lib/supabase';

type Step = 'file' | 'mapping' | 'values' | 'preview' | 'done';
const CHUNK = 100;

async function readFileText(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const utf8 = new TextDecoder('utf-8').decode(buf);
  // Excel on Windows often saves CSV as Latin-1: fall back if UTF-8 shows broken characters.
  return utf8.includes('�') ? new TextDecoder('windows-1252').decode(buf) : utf8;
}

export default function ImportPage() {
  const { sources, sellers, reloadCatalogs } = useSession();
  const [step, setStep] = useState<Step>('file');
  const [fileName, setFileName] = useState('');
  const [csv, setCsv] = useState<ParsedCsv | null>(null);
  const [mapping, setMapping] = useState<Mapping>({});
  const [maps, setMaps] = useState<ValueMaps>({ source: {}, status: {}, seller: {} });
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [running, setRunning] = useState(false);
  const [summary, setSummary] = useState({ created: 0, merged: 0, duplicates: 0, failed: [] as string[] });

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    const parsed = parseCsv(await readFileText(file));
    if (!parsed.headers.length || !parsed.rows.length) return setError('No encontré filas en el archivo. ¿Es un CSV con encabezados?');
    setFileName(file.name);
    setCsv(parsed);
    setMapping(suggestMapping(parsed.headers));
    setStep('mapping');
  }

  function goToValues() {
    if (!csv) return;
    if (!columnFor(mapping, 'phone') && !columnFor(mapping, 'email')) {
      return setError('Tiene que haber una columna de Teléfono o de Email.');
    }
    setError(null);
    const source: Record<string, string> = {};
    for (const v of distinctValues(csv.rows, columnFor(mapping, 'source'))) source[v] = maps.source[v] ?? suggestSource(v);
    const status: Record<string, LeadStatus> = {};
    for (const v of distinctValues(csv.rows, columnFor(mapping, 'status'))) status[v] = maps.status[v] ?? suggestStatus(v);
    const seller: Record<string, string | null> = {};
    for (const v of distinctValues(csv.rows, columnFor(mapping, 'seller'))) {
      if (!v) continue;
      seller[v] = maps.seller[v] ?? sellers.find((s) => s.name.toLowerCase() === v.toLowerCase())?.id ?? null;
    }
    setMaps({ source, status, seller });
    setStep('values');
  }

  async function createSeller(name: string) {
    const { data, error } = await supabase.from('sellers').insert({ name }).select('id').single();
    if (error) return setError(errorMessage(error));
    await reloadCatalogs();
    setMaps((m) => ({ ...m, seller: { ...m.seller, [name]: data.id } }));
  }

  const prepared = useMemo(
    () => (csv && step !== 'file' && step !== 'mapping' ? prepareRows(csv.rows, mapping, maps) : []),
    [csv, mapping, maps, step],
  );
  const valid = prepared.filter((r) => r.payload);
  const withIssues = prepared.filter((r) => r.errors.length || r.warnings.length);

  async function run() {
    setRunning(true);
    setError(null);
    const acc = { created: 0, merged: 0, duplicates: 0, failed: [] as string[] };
    for (let i = 0; i < valid.length; i += CHUNK) {
      const chunk = valid.slice(i, i + CHUNK);
      const { data, error } = await supabase.rpc('ingest_batch', { rows: chunk.map((r) => r.payload) });
      if (error) {
        setError(`Se cortó en la fila ${chunk[0].line}: ${errorMessage(error)}. Podés volver a importar el mismo archivo: lo ya cargado no se duplica.`);
        break;
      }
      (data as (IngestResult | { error: string })[]).forEach((res, j) => {
        if ('error' in res) acc.failed.push(`Fila ${chunk[j].line}: ${res.error}`);
        else if (res.duplicate_event) acc.duplicates++;
        else if (res.created) acc.created++;
        else acc.merged++;
      });
      setProgress(Math.min(valid.length, i + CHUNK));
    }
    setSummary(acc);
    setRunning(false);
    setStep('done');
  }

  const sampleValues = (h: string) =>
    csv!.rows.map((r) => (r[h] ?? '').trim()).filter(Boolean).slice(0, 3).join(' · ');

  return (
    <div className="stack">
      <h1>Importar planilla</h1>
      {error && <div className="alert alert-error">{error}</div>}

      {step === 'file' && (
        <div className="card">
          <p>Subí la planilla en formato <strong>CSV</strong>. En Google Sheets: Archivo → Descargar → CSV. En Excel: Guardar como → CSV.</p>
          <p className="small muted">Nada se guarda hasta el último paso. Si importás dos veces el mismo archivo, no se duplica.</p>
          <input type="file" accept=".csv,text/csv" onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
      )}

      {step === 'mapping' && csv && (
        <div className="card">
          <h2>1. ¿Qué es cada columna?</h2>
          <p className="small muted">{fileName}: {csv.rows.length} filas. Revisá la propuesta y corregí lo que haga falta.</p>
          <div className="table-wrap">
            <table className="data">
              <thead><tr><th>Columna de la planilla</th><th>Ejemplos</th><th>Va a</th></tr></thead>
              <tbody>
                {csv.headers.map((h) => (
                  <tr key={h}>
                    <td><strong>{h}</strong></td>
                    <td className="small muted">{sampleValues(h)}</td>
                    <td style={{ minWidth: 200 }}>
                      <select value={mapping[h]} aria-label={`Destino de ${h}`}
                        onChange={(e) => setMapping({ ...mapping, [h]: e.target.value as ImportField })}>
                        {(Object.keys(IMPORT_FIELD_LABELS) as ImportField[]).map((f) => (
                          <option key={f} value={f}
                            disabled={f !== 'extra' && f !== 'ignore' && f !== mapping[h] && Object.values(mapping).includes(f)}>
                            {IMPORT_FIELD_LABELS[f]}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <button onClick={() => setStep('file')}>Otro archivo</button>
            <button className="btn-primary" onClick={goToValues}>Siguiente</button>
          </div>
        </div>
      )}

      {step === 'values' && csv && (
        <div className="card stack">
          <h2>2. Traducir los valores</h2>
          {Object.keys(maps.source).length > 0 && (
            <div>
              <h3>Origen</h3>
              <ValueTable values={Object.keys(maps.source)}
                render={(v) => (
                  <select value={maps.source[v]} aria-label={`Origen para ${v}`}
                    onChange={(e) => setMaps({ ...maps, source: { ...maps.source, [v]: e.target.value } })}>
                    {sources.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                  </select>
                )} />
            </div>
          )}
          {Object.keys(maps.status).length > 0 && (
            <div>
              <h3>Estado</h3>
              <ValueTable values={Object.keys(maps.status)}
                render={(v) => (
                  <select value={maps.status[v]} aria-label={`Estado para ${v}`}
                    onChange={(e) => setMaps({ ...maps, status: { ...maps.status, [v]: e.target.value as LeadStatus } })}>
                    {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
                  </select>
                )} />
            </div>
          )}
          {Object.keys(maps.seller).length > 0 && (
            <div>
              <h3>Vendedor</h3>
              <ValueTable values={Object.keys(maps.seller)}
                render={(v) => (
                  <div className="row" style={{ flexWrap: 'nowrap' }}>
                    <select value={maps.seller[v] ?? ''} aria-label={`Vendedor para ${v}`}
                      onChange={(e) => setMaps({ ...maps, seller: { ...maps.seller, [v]: e.target.value || null } })}>
                      <option value="">Sin asociar</option>
                      {sellers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                    {!maps.seller[v] && <button onClick={() => createSeller(v)}>Crear</button>}
                  </div>
                )} />
            </div>
          )}
          {!Object.keys(maps.source).length && !Object.keys(maps.status).length && !Object.keys(maps.seller).length && (
            <p className="muted">No hay columnas de origen, estado ni vendedor para traducir.</p>
          )}
          <div className="row">
            <button onClick={() => setStep('mapping')}>Atrás</button>
            <button className="btn-primary" onClick={() => setStep('preview')}>Ver resumen</button>
          </div>
        </div>
      )}

      {step === 'preview' && (
        <div className="card stack">
          <h2>3. Resumen antes de importar</h2>
          <ul>
            <li><strong>{valid.length}</strong> filas se van a importar (marcadas como “importado”).</li>
            <li><strong>{prepared.length - valid.length}</strong> filas se saltean por no tener teléfono ni mail válidos.</li>
            <li><strong>{withIssues.length}</strong> filas tienen avisos (abajo).</li>
          </ul>
          <p className="small muted">Las filas con el mismo teléfono quedan como un solo lead con varios ingresos. Si un teléfono ya existe en el CRM, se suma a ese lead.</p>
          {withIssues.length > 0 && (
            <div className="table-wrap">
              <table className="data">
                <thead><tr><th>Fila</th><th>Aviso</th></tr></thead>
                <tbody>
                  {withIssues.slice(0, 200).map((r) => (
                    <tr key={r.line}>
                      <td>{r.line}</td>
                      <td>
                        {r.errors.map((e) => <div key={e} style={{ color: 'var(--danger)' }}>{e}</div>)}
                        {r.warnings.map((w) => <div key={w} className="muted">{w}</div>)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {withIssues.length > 200 && <p className="small muted">…y {withIssues.length - 200} más.</p>}
            </div>
          )}
          {running && <div className="alert alert-info">Importando… {progress} de {valid.length}</div>}
          <div className="row">
            <button onClick={() => setStep('values')} disabled={running}>Atrás</button>
            <button className="btn-primary" onClick={run} disabled={running || !valid.length}>
              Importar {valid.length} filas
            </button>
          </div>
        </div>
      )}

      {step === 'done' && (
        <div className="card stack">
          <h2>Listo</h2>
          <ul>
            <li><strong>{summary.created}</strong> leads nuevos</li>
            <li><strong>{summary.merged}</strong> filas sumadas a un lead que ya existía</li>
            <li><strong>{summary.duplicates}</strong> filas ya estaban importadas (no se duplicaron)</li>
            <li><strong>{summary.failed.length}</strong> con error</li>
          </ul>
          {summary.failed.length > 0 && (
            <details><summary>Ver errores</summary><ul>{summary.failed.map((f) => <li key={f}>{f}</li>)}</ul></details>
          )}
          <div className="row">
            <Link to="/?view=all" className="btn btn-primary">Ver en la bandeja</Link>
            <button onClick={() => { setStep('file'); setCsv(null); setProgress(0); }}>Importar otro archivo</button>
          </div>
        </div>
      )}
    </div>
  );
}

function ValueTable({ values, render }: { values: string[]; render: (v: string) => JSX.Element }) {
  return (
    <div className="table-wrap">
      <table className="data">
        <tbody>
          {values.map((v) => (
            <tr key={v}>
              <td style={{ width: '45%' }}>{v || <em className="muted">(vacío)</em>}</td>
              <td>{render(v)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
