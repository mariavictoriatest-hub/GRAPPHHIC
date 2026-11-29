import { useState, type FormEvent } from 'react';
import { errorMessage, supabase } from '../lib/supabase';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      // Only invited users can enter: no self sign-up.
      options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
    });
    setBusy(false);
    if (error) {
      setError(
        error.message.toLowerCase().includes('signups not allowed')
          ? 'Ese mail no está habilitado. Pedile a Vicky que te invite.'
          : errorMessage(error),
      );
    } else setSent(true);
  }

  return (
    <div className="center-screen">
      <form className="card login-card" onSubmit={submit}>
        <h1>CRM 1122</h1>
        {sent ? (
          <div className="alert alert-ok">
            Te mandamos un link a <strong>{email}</strong>. Abrilo desde este mismo dispositivo para entrar.
          </div>
        ) : (
          <>
            <p className="muted">Entrás con un link que te llega por mail. No hay contraseña.</p>
            {error && <div className="alert alert-error">{error}</div>}
            <div className="field">
              <label htmlFor="email">Tu mail</label>
              <input id="email" type="email" inputMode="email" autoComplete="email" required
                value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <button className="btn-primary btn-block btn-lg" disabled={busy || !email}>
              {busy ? 'Enviando…' : 'Mandarme el link'}
            </button>
          </>
        )}
      </form>
    </div>
  );
}
