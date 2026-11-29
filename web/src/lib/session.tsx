import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, type Profile, type Seller, type Source } from './supabase';

interface SessionState {
  loading: boolean;
  session: Session | null;
  profile: Profile | null;
  isAdmin: boolean;
  sources: Source[];
  sellers: Seller[];
  sourceLabel: (key: string | null | undefined) => string;
  sellerName: (id: string | null | undefined) => string;
  reloadCatalogs: () => Promise<void>;
}

const Ctx = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [sources, setSources] = useState<Source[]>([]);
  const [sellers, setSellers] = useState<Seller[]>([]);

  const reloadCatalogs = useCallback(async () => {
    const [src, sel] = await Promise.all([
      supabase.from('sources').select('*').order('sort'),
      supabase.from('sellers').select('*').order('name'),
    ]);
    if (src.data) setSources(src.data as Source[]);
    if (sel.data) setSellers(sel.data as Seller[]);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (!data.session) setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) {
      setProfile(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
      if (cancelled) return;
      setProfile((data as Profile) ?? null);
      if (data?.active) await reloadCatalogs();
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [session, reloadCatalogs]);

  const sourceLabel = useCallback(
    (key: string | null | undefined) => (key ? sources.find((s) => s.key === key)?.label ?? key : 'Sin origen'),
    [sources],
  );
  const sellerName = useCallback(
    (id: string | null | undefined) => (id ? sellers.find((s) => s.id === id)?.name ?? '—' : ''),
    [sellers],
  );

  return (
    <Ctx.Provider
      value={{
        loading, session, profile, isAdmin: profile?.role === 'admin' && profile.active,
        sources, sellers, sourceLabel, sellerName, reloadCatalogs,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useSession(): SessionState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession outside SessionProvider');
  return v;
}
