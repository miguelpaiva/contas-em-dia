import { usePathname, useRouter } from 'expo-router';
import React, { useEffect } from 'react';

import { useAuth } from '@/context/AuthContext';
import { useFinance } from '@/context/FinanceContext';

/**
 * Redireciona para o onboarding na primeira abertura.
 * Quem já tem dados locais, já logou na nuvem, ou está no fluxo de auth, não é bloqueado.
 */
export function OnboardingGate({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { ready, settings, totalDataCount, updateSettings } = useFinance();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;

    const onOnboarding = pathname.includes('onboarding');
    const onAuth = pathname.includes('auth');

    if (settings.onboardingCompleted) return;

    // Upgrade / dados existentes / login na nuvem → pula onboarding
    if (totalDataCount > 0 || user) {
      void updateSettings({ onboardingCompleted: true });
      return;
    }

    if (onOnboarding || onAuth) return;

    router.replace('/onboarding');
  }, [
    ready,
    settings.onboardingCompleted,
    totalDataCount,
    user,
    pathname,
    router,
    updateSettings,
  ]);

  return <>{children}</>;
}
