import { Redirect, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { useAuth } from '@/context/AuthContext';
import { useFinance } from '@/context/FinanceContext';

/**
 * Destino do magic link (web e deep link nativo).
 * Troca o código/token por sessão e volta para Ajustes.
 */
export default function AuthCallbackScreen() {
  const { handleAuthUrl, user } = useAuth();
  const { theme, updateSettings } = useFinance();
  const params = useLocalSearchParams();
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function run() {
      try {
        const search =
          Platform.OS === 'web' && typeof window !== 'undefined'
            ? `${window.location.origin}${window.location.pathname}${window.location.search}${window.location.hash}`
            : '';
        const qs = new URLSearchParams();
        for (const [key, value] of Object.entries(params)) {
          if (typeof value === 'string') qs.set(key, value);
          else if (Array.isArray(value) && typeof value[0] === 'string') qs.set(key, value[0]);
        }
        const fallback = search || `contasemdia://auth/callback?${qs.toString()}`;
        const ok = await handleAuthUrl(fallback);
        if (!ok) {
          throw new Error(
            'Não foi possível concluir o login. Peça um link novo em Ajustes e abra no mesmo navegador em que solicitou.'
          );
        }
        await updateSettings({ onboardingCompleted: true });
        if (active) setDone(true);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Falha no login.';
        const friendly = message.includes('PKCE') || message.includes('code verifier')
          ? 'O link precisa ser aberto no mesmo navegador em que você pediu o e-mail (não use outro app/aba anônima). Peça um link novo em Ajustes.'
          : message;
        if (active) setError(friendly);
      }
    }

    run();
    return () => {
      active = false;
    };
  }, [handleAuthUrl, params, updateSettings]);

  // Se a sessão já foi detectada pelo client (detectSessionInUrl), segue
  useEffect(() => {
    if (user && !done && !error) {
      void updateSettings({ onboardingCompleted: true }).then(() => setDone(true));
    }
  }, [user, done, error, updateSettings]);

  if (error) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          backgroundColor: theme.background,
          gap: 12,
        }}
      >
        <AppText variant="h2">Não deu para entrar</AppText>
        <AppText variant="body" tone="secondary" style={{ textAlign: 'center' }}>
          {error}
        </AppText>
        <Redirect href="/ajustes" />
      </View>
    );
  }

  if (done) {
    return <Redirect href="/ajustes" />;
  }

  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.background,
        gap: 12,
      }}
    >
      <ActivityIndicator color={theme.primary} />
      <AppText variant="body" tone="secondary">
        Entrando na sua conta…
      </AppText>
    </View>
  );
}
