import type { Session, User } from '@supabase/supabase-js';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Linking } from 'react-native';

import {
  getAuthRedirectUrl,
  getSupabase,
  isSupabaseConfigured,
} from '@/services/supabaseClient';

type AuthContextValue = {
  configured: boolean;
  ready: boolean;
  session: Session | null;
  user: User | null;
  sendMagicLink: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  handleAuthUrl: (url: string) => Promise<boolean>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function extractParamsFromUrl(url: string): {
  code?: string;
  access_token?: string;
  refresh_token?: string;
  token_hash?: string;
  type?: string;
} {
  try {
    const normalized = url.includes('#')
      ? url.replace('#', '?').replace('??', '?')
      : url;
    const parsed = new URL(normalized);
    return {
      code: parsed.searchParams.get('code') ?? undefined,
      access_token: parsed.searchParams.get('access_token') ?? undefined,
      refresh_token: parsed.searchParams.get('refresh_token') ?? undefined,
      token_hash: parsed.searchParams.get('token_hash') ?? undefined,
      type: parsed.searchParams.get('type') ?? undefined,
    };
  } catch {
    return {};
  }
}

async function exchangeAuthUrl(url: string): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase) return false;

  const existing = await supabase.auth.getSession();
  if (existing.data.session) return true;

  const params = extractParamsFromUrl(url);

  if (params.code) {
    const { error } = await supabase.auth.exchangeCodeForSession(params.code);
    if (error) throw error;
    return true;
  }

  if (params.token_hash) {
    const type =
      (params.type as 'email' | 'signup' | 'magiclink' | 'invite' | 'recovery') ||
      'email';
    const { error } = await supabase.auth.verifyOtp({
      token_hash: params.token_hash,
      type,
    });
    if (error) throw error;
    return true;
  }

  if (params.access_token && params.refresh_token) {
    const { error } = await supabase.auth.setSession({
      access_token: params.access_token,
      refresh_token: params.refresh_token,
    });
    if (error) throw error;
    return true;
  }

  return false;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const configured = isSupabaseConfigured();
  const [ready, setReady] = useState(!configured);
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    if (!configured) return;

    const supabase = getSupabase();
    if (!supabase) {
      setReady(true);
      return;
    }

    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setReady(true);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
    });

    const onUrl = ({ url }: { url: string }) => {
      void exchangeAuthUrl(url).catch((err) => {
        console.warn('Falha ao processar link de login:', err);
      });
    };
    const linkingSub = Linking.addEventListener('url', onUrl);
    Linking.getInitialURL().then((url) => {
      if (url) onUrl({ url });
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
      linkingSub.remove();
    };
  }, [configured]);

  const sendMagicLink = useCallback(async (email: string) => {
    const supabase = getSupabase();
    if (!supabase) {
      throw new Error('Conta na nuvem ainda não configurada neste app.');
    }
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !trimmed.includes('@')) {
      throw new Error('Digite um e-mail válido.');
    }
    const { error } = await supabase.auth.signInWithOtp({
      email: trimmed,
      options: {
        emailRedirectTo: getAuthRedirectUrl(),
        shouldCreateUser: true,
      },
    });
    if (error) {
      throw new Error(error.message || 'Não foi possível enviar o link.');
    }
  }, []);

  const signOut = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) {
      throw new Error(error.message || 'Não foi possível sair da conta.');
    }
  }, []);

  const handleAuthUrl = useCallback(async (url: string) => {
    return exchangeAuthUrl(url);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      configured,
      ready,
      session,
      user: session?.user ?? null,
      sendMagicLink,
      signOut,
      handleAuthUrl,
    }),
    [configured, ready, session, sendMagicLink, signOut, handleAuthUrl]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
