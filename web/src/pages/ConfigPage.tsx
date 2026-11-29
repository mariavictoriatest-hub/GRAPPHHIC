import { useEffect, useState, type FormEvent } from 'react';
import { formatPhone, normalizePhone } from '../lib/phone';
import { useSession } from '../lib/session';
import { errorMessage, supabase, type Profile } from '../lib/supabase';
import { norm } from '../lib/importCsv';

type Tab = 'sellers' | 'sources' | 'users' | 'settings';
const TABS: Record<Tab, string> = { sellers: 'Vendedores', sources: 'Orígenes', users: 'Usuarios', settings: 'Ajustes' };

export default function ConfigPage() {
  const [tab, setTab] = useState<Tab>('sellers');
  return (
    <>
      <h1>Config</h1>
      <div className="tabs" role="tablist">
        {(Object.keys(TABS) as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={`chip ${tab === t ? 'selected' : ''}`} onClick={() => setTab(t)}>
            {TABS[t]}
          </button>
        ))}
      </div>
      {tab === 'sellers' && <SellersTab />}
      {tab === 'sources' && <SourcesTab />}
      {tab === 'users' && <UsersTab />}
      {tab === 'settings' && <SettingsTab />}
    </>
  );
}

function SellersTab() {
  const { sellers, reloadCatalogs } = useSession();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const normalized = normalizePhone(phone);

  async function add(e: FormEvent) {
    e.preventDefault();
    if (phone && !normalized) return setError('El teléfono no es válido.');
    const { error } = await supabase.from('sellers').insert({ name: name.trim(), phone_e164: normalized?.e164 ?? null });
    if (error) return setError(errorMessage(error));
    setName(''); setPhone(''); setError(null);
    reloadCatalogs();
  }

  async function update(id: string, fields: Record<string, unknown>) {
    const { error } = await supabase.from('sellers').update(fields).eq('id', id);
    if (error) setError(errorMessage(error));
    reloadCatalogs();
  }

  return (
    <div className="card">
      <p className="small muted">El teléfono de cada vendedor se va a usar para detectar solo a quién derivó la Jefa cuando conectemos WhatsApp.</p>
      {error && <div className="alert alert-error">{error}</div>}
      <form className="row" onSubmit={add} style={{ marginBottom: 12 }}>
        <input placeholder="Nombre" value={name} onChange={(e) => setName(e.target.value)} required style={{ flex: 2, minWidth: 160 }} />
        <input placeholder="Teléfono" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} style={{ flex: 1, minWidth: 140 }} />
        <button className="btn-primary" disabled={!name.trim()}>Agregar</button>
      </form>
      <div className="table-wrap">
        <table className="data">
          <thead><tr><th>Nombre</th><th>Teléfono</th><th>Activo</th></tr></thead>
          <tbody>
            {sellers.map((s) => (
              <tr key={s.id}>
                <td>
                  <input defaultValue={s.name} aria-label="Nombre"
                    onBlur={(e) => e.target.value.trim() && e.target.value !== s.name && update(s.id, { name: e.target.value.trim() })} />
                </td>
                <td>
                  <input defaultValue={formatPhone(s.phone_e164)} type="tel" aria-label="Teléfono"
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      const n = normalizePhone(v);
                      if (!v) update(s.id, { phone_e164: null });
                      else if (n && n.e164 !== s.phone_e164) update(s.id, { phone_e164: n.e164 });
                      else if (!n) setError(`Teléfono no válido para ${s.name}`);
                    }} />
                </td>
                <td>
                  <input type="checkbox" checked={s.active} aria-label="Activo" style={{ width: 24, minHeight: 24 }}
                    onChange={(e) => update(s.id, { active: e.target.checked })} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SourcesTab() {
  const { sources, reloadCatalogs } = useSession();
  const [label, setLabel] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function add(e: FormEvent) {
    e.preventDefault();
    const key = norm(label).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    if (!key) return;
    const { error } = await supabase.from('sources').insert({ key, label: label.trim(), sort: 200 });
    if (error) return setError(errorMessage(error));
    setLabel(''); setError(null);
    reloadCatalogs();
  }

  async function update(key: string, fields: Record<string, unknown>) {
    const { error } = await supabase.from('sources').update(fields).eq('key', key);
    if (error) setError(errorMessage(error));
    reloadCatalogs();
  }

  return (
    <div className="card">
      <p className="small muted">Los orígenes que aparecen en la carga rápida y en los filtros. Los desactivados dejan de ofrecerse pero se conservan en los leads viejos.</p>
      {error && <div className="alert alert-error">{error}</div>}
      <form className="row" onSubmit={add} style={{ marginBottom: 12 }}>
        <input placeholder="Nuevo origen (ej. Feria)" value={label} onChange={(e) => setLabel(e.target.value)} style={{ flex: 1 }} />
        <button className="btn-primary" disabled={!label.trim()}>Agregar</button>
      </form>
      <table className="data">
        <thead><tr><th>Nombre</th><th>Activo</th></tr></thead>
        <tbody>
          {sources.map((s) => (
            <tr key={s.key}>
              <td>
                <input defaultValue={s.label} aria-label="Nombre"
                  onBlur={(e) => e.target.value.trim() && e.target.value !== s.label && update(s.key, { label: e.target.value.trim() })} />
              </td>
              <td>
                <input type="checkbox" checked={s.active} aria-label="Activo" style={{ width: 24, minHeight: 24 }}
                  onChange={(e) => update(s.key, { active: e.target.checked })} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function UsersTab() {
  const { profile: me } = useSession();
  const [users, setUsers] = useState<Profile[]>([]);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<'ventas' | 'admin'>('ventas');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => supabase.from('profiles').select('*').order('created_at').then(({ data }) => setUsers((data ?? []) as Profile[]));
  useEffect(() => { load(); }, []);

  async function invite(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.functions.invoke('invite-user', {
      body: { email: email.trim().toLowerCase(), full_name: name.trim(), role, redirect_to: window.location.origin },
    });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: `No se pudo invitar: ${errorMessage(error)}` });
    setMsg({ ok: true, text: `Listo: le llegó un mail a ${email} para entrar.` });
    setEmail(''); setName('');
    load();
  }

  async function update(id: string, fields: Partial<Profile>) {
    const { error } = await supabase.from('profiles').update(fields).eq('id', id);
    if (error) setMsg({ ok: false, text: errorMessage(error) });
    load();
  }

  return (
    <div className="card">
      {msg && <div className={`alert ${msg.ok ? 'alert-ok' : 'alert-error'}`}>{msg.text}</div>}
      <form onSubmit={invite} className="row" style={{ marginBottom: 12 }}>
        <input type="email" placeholder="Mail" value={email} onChange={(e) => setEmail(e.target.value)} required style={{ flex: 2, minWidth: 180 }} />
        <input placeholder="Nombre" value={name} onChange={(e) => setName(e.target.value)} style={{ flex: 1, minWidth: 120 }} />
        <select value={role} onChange={(e) => setRole(e.target.value as 'ventas' | 'admin')} style={{ width: 'auto' }} aria-label="Rol">
          <option value="ventas">Ventas</option>
          <option value="admin">Admin</option>
        </select>
        <button className="btn-primary" disabled={busy || !email}>{busy ? 'Invitando…' : 'Invitar'}</button>
      </form>
      <p className="small muted"><strong>Ventas</strong>: bandeja, fichas y carga. <strong>Admin</strong>: además importar, exportar, borrar leads y Config.</p>
      <div className="table-wrap">
        <table className="data">
          <thead><tr><th>Usuario</th><th>Rol</th><th>Activo</th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.full_name || '—'}<div className="small muted">{u.email}</div></td>
                <td>
                  <select value={u.role} disabled={u.id === me?.id} aria-label="Rol"
                    onChange={(e) => update(u.id, { role: e.target.value as Profile['role'] })} style={{ width: 'auto' }}>
                    <option value="ventas">Ventas</option>
                    <option value="admin">Admin</option>
                  </select>
                </td>
                <td>
                  <input type="checkbox" checked={u.active} disabled={u.id === me?.id} aria-label="Activo" style={{ width: 24, minHeight: 24 }}
                    onChange={(e) => update(u.id, { active: e.target.checked })} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SettingsTab() {
  const [stale, setStale] = useState('15');
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    supabase.from('app_settings').select('value').eq('key', 'stale_assigned_days').maybeSingle()
      .then(({ data }) => data && setStale(String(data.value)));
  }, []);
  async function save() {
    const n = Math.max(1, Math.min(365, Number(stale) || 15));
    await supabase.from('app_settings').upsert({ key: 'stale_assigned_days', value: n, updated_at: new Date().toISOString() });
    setStale(String(n));
    setSaved(true);
  }
  return (
    <div className="card" style={{ maxWidth: 420 }}>
      <div className="field">
        <label htmlFor="stale">Días para considerar “asignado sin resultado”</label>
        <input id="stale" type="number" min={1} max={365} value={stale} onChange={(e) => { setStale(e.target.value); setSaved(false); }} />
      </div>
      <button className="btn-primary" onClick={save}>Guardar</button>
      {saved && <span className="small muted" style={{ marginLeft: 8 }}>Guardado.</span>}
    </div>
  );
}
