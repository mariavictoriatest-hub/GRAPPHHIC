import { lazy, Suspense } from 'react';
import { Navigate, NavLink, Route, Routes, Link } from 'react-router-dom';
import { useSession } from './lib/session';
import { isConfigured, supabase } from './lib/supabase';
import LoginPage from './pages/LoginPage';
import InboxPage from './pages/InboxPage';
import LeadPage from './pages/LeadPage';
import QuickAddPage from './pages/QuickAddPage';
// Admin-only screens load on demand to keep the phone bundle small.
const ImportPage = lazy(() => import('./pages/ImportPage'));
const ConfigPage = lazy(() => import('./pages/ConfigPage'));

export default function App() {
  const { loading, session, profile, isAdmin } = useSession();

  if (!isConfigured) {
    return (
      <div className="center-screen">
        <div className="card login-card">
          <h1>Falta configurar</h1>
          <p>Cargá <code>VITE_SUPABASE_URL</code> y <code>VITE_SUPABASE_ANON_KEY</code> (ver <code>.env.example</code>).</p>
        </div>
      </div>
    );
  }
  if (loading) return <div className="center-screen muted">Cargando…</div>;
  if (!session) return <LoginPage />;
  if (!profile || !profile.active) {
    return (
      <div className="center-screen">
        <div className="card login-card">
          <h1>Sin acceso</h1>
          <p>Tu usuario ({session.user.email}) no tiene acceso activo al CRM. Pedile a Vicky que te habilite.</p>
          <button onClick={() => supabase.auth.signOut()}>Salir</button>
        </div>
      </div>
    );
  }

  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand">CRM 1122</Link>
        <nav>
          <NavLink to="/" end>Bandeja</NavLink>
          <NavLink to="/nuevo">Cargar</NavLink>
          {isAdmin && <NavLink to="/importar">Importar</NavLink>}
          {isAdmin && <NavLink to="/config">Config</NavLink>}
          <a href="#" onClick={(e) => { e.preventDefault(); supabase.auth.signOut(); }}>Salir</a>
        </nav>
      </header>
      <main className="page">
        <Suspense fallback={<p className="muted">Cargando…</p>}>
        <Routes>
          <Route path="/" element={<InboxPage />} />
          <Route path="/nuevo" element={<QuickAddPage />} />
          <Route path="/lead/:id" element={<LeadPage />} />
          {isAdmin && <Route path="/importar" element={<ImportPage />} />}
          {isAdmin && <Route path="/config" element={<ConfigPage />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </main>
    </>
  );
}
