import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useFinance } from '@/context/FinanceContext';
import type { ThemePreference } from '@/types/finance';

const STEPS = ['Bem-vindo', 'Aparência', 'Conta', 'Começar'] as const;

export default function OnboardingScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { configured } = useAuth();
  const { theme, settings, updateSettings, loadSampleData } = useFinance();
  const [step, setStep] = useState(0);

  const finish = async (withSample: boolean) => {
    if (withSample) {
      await loadSampleData();
    } else {
      await updateSettings({ onboardingCompleted: true });
    }
    router.replace('/');
  };

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: theme.background,
          paddingTop: insets.top + 12,
          paddingBottom: Math.max(insets.bottom, 16),
        },
      ]}
    >
      <ScrollView contentContainerStyle={styles.body}>
        <AppText variant="captionBold" tone="secondary">
          Passo {step + 1} de {STEPS.length} · {STEPS[step]}
        </AppText>

        {step === 0 ? (
          <View style={styles.block}>
            <Ionicons name="wallet-outline" size={48} color={theme.primary} />
            <AppText variant="h1">Contas em Dia</AppText>
            <AppText variant="body" tone="secondary">
              Organize salários, contas, cartões e metas sem complicação. Seus
              dados ficam neste aparelho. Conta na nuvem é opcional.
            </AppText>
          </View>
        ) : null}

        {step === 1 ? (
          <View style={styles.block}>
            <AppText variant="h2">Deixe do seu jeito</AppText>
            <AppText variant="captionBold" tone="secondary">
              Cores
            </AppText>
            <View style={styles.chipsRow}>
              {(
                [
                  { id: 'light', label: 'Claro' },
                  { id: 'dark', label: 'Escuro' },
                  { id: 'system', label: 'Do sistema' },
                ] as { id: ThemePreference; label: string }[]
              ).map((opt) => {
                const active = settings.themeMode === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => updateSettings({ themeMode: opt.id })}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active
                          ? theme.primarySoft
                          : theme.surface,
                        borderColor: active ? theme.primary : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="captionBold">{opt.label}</AppText>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <AppText variant="bodyBold">Letras maiores</AppText>
                <AppText variant="caption" tone="secondary">
                  Melhor para ler no celular
                </AppText>
              </View>
              <Switch
                value={settings.largeText}
                onValueChange={(val) => updateSettings({ largeText: val })}
                trackColor={{ false: theme.borderStrong, true: theme.primary }}
              />
            </View>
          </View>
        ) : null}

        {step === 2 ? (
          <View style={styles.block}>
            <AppText variant="h2">Conta na nuvem</AppText>
            <AppText variant="body" tone="secondary">
              Opcional. Serve para sincronizar com a PWA no iPhone/Android ou
              outro aparelho. Você pode pular e configurar depois em Ajustes.
            </AppText>
            {configured ? (
              <AppText variant="caption" tone="secondary">
                Depois de entrar, use “Enviar aparelho → nuvem” e “Baixar nuvem →
                aparelho” em Ajustes.
              </AppText>
            ) : (
              <AppText variant="caption" tone="secondary">
                Neste build a nuvem ainda não está ligada. Dá para usar o app
                100% offline.
              </AppText>
            )}
            {Platform.OS === 'web' ? (
              <View
                style={[
                  styles.tip,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                  },
                ]}
              >
                <Ionicons name="phone-portrait-outline" size={20} color={theme.primary} />
                <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
                  No iPhone (Safari): Compartilhar → Adicionar à Tela de Início.
                  No Android (Chrome): menu → Instalar app.
                </AppText>
              </View>
            ) : null}
          </View>
        ) : null}

        {step === 3 ? (
          <View style={styles.block}>
            <AppText variant="h2">Pronto para começar</AppText>
            <AppText variant="body" tone="secondary">
              Pode começar do zero ou carregar exemplos para explorar o app.
            </AppText>
            <AppButton
              label="Começar do zero"
              icon="checkmark-circle-outline"
              onPress={() => {
                void finish(false);
              }}
            />
            <AppButton
              label="Carregar dados de exemplo"
              icon="sparkles-outline"
              variant="secondary"
              onPress={() => {
                void finish(true);
              }}
            />
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        {step > 0 && step < 3 ? (
          <AppButton
            label="Voltar"
            variant="ghost"
            compact
            onPress={() => setStep((s) => s - 1)}
          />
        ) : (
          <View style={{ width: 88 }} />
        )}
        {step < 3 ? (
          <AppButton
            label="Continuar"
            compact
            onPress={() => setStep((s) => Math.min(s + 1, STEPS.length - 1))}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  body: {
    paddingHorizontal: Spacing.three,
    paddingBottom: 24,
    gap: 20,
  },
  block: {
    gap: 14,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  tip: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: 12,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
    gap: 12,
  },
});
