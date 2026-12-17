import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Alert, Platform, StyleSheet, TextInput, View } from 'react-native';

import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { Radius } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useFinance } from '@/context/FinanceContext';

function formatCloudDate(iso: string | null): string {
  if (!iso) return 'Nenhuma cópia na nuvem ainda';
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}

function confirmAction(title: string, message: string): boolean {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
      return window.confirm(`${title}\n\n${message}`);
    }
    return true;
  }
  return true;
}

export function CloudAccountSection() {
  const { configured, user, sendMagicLink, signOut } = useAuth();
  const {
    theme,
    cloudBackupUpdatedAt,
    pushToCloud,
    pullFromCloud,
    refreshCloudMeta,
  } = useFinance();

  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [statusTone, setStatusTone] = useState<'ok' | 'error'>('ok');

  const notify = (title: string, message: string, tone: 'ok' | 'error' = 'ok') => {
    setStatusTone(tone);
    setStatusMessage(`${title}: ${message}`);
    if (Platform.OS === 'web') {
      console[tone === 'error' ? 'error' : 'info'](`[Contas] ${title}: ${message}`);
      return;
    }
    Alert.alert(title, message);
  };

  const runPush = async () => {
    setSyncing(true);
    setStatusMessage(null);
    try {
      const updatedAt = await pushToCloud();
      notify(
        'Pronto',
        `Dados enviados para a nuvem (${formatCloudDate(updatedAt)}).`
      );
    } catch (err: unknown) {
      notify(
        'Nuvem',
        err instanceof Error ? err.message : 'Falha ao enviar.',
        'error'
      );
    } finally {
      setSyncing(false);
    }
  };

  const runPull = async () => {
    setSyncing(true);
    setStatusMessage(null);
    try {
      const ok = await pullFromCloud();
      if (!ok) {
        notify(
          'Nuvem vazia',
          'Ainda não há cópia na sua conta. Envie os dados deste aparelho primeiro.',
          'error'
        );
        return;
      }
      notify('Pronto', 'Dados da nuvem carregados neste aparelho.');
    } catch (err: unknown) {
      notify(
        'Nuvem',
        err instanceof Error ? err.message : 'Falha ao baixar.',
        'error'
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleSendLink = async () => {
    setSending(true);
    setStatusMessage(null);
    try {
      await sendMagicLink(email);
      notify(
        'Link enviado',
        'Confira a caixa de entrada (e o spam). Abra o link no MESMO navegador desta página (copie a URL do e-mail se o app de e-mail abrir outro). Depois você deve cair em Ajustes já logado.'
      );
    } catch (err) {
      notify(
        'Conta na nuvem',
        err instanceof Error ? err.message : 'Não foi possível enviar o link.',
        'error'
      );
    } finally {
      setSending(false);
    }
  };

  const handlePush = () => {
    if (Platform.OS === 'web') {
      if (
        !confirmAction(
          'Enviar para a nuvem?',
          'Isso substitui a cópia salva na sua conta pelos dados deste aparelho.'
        )
      ) {
        return;
      }
      void runPush();
      return;
    }

    Alert.alert(
      'Enviar para a nuvem?',
      'Isso substitui a cópia salva na sua conta pelos dados deste aparelho.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Enviar', onPress: () => void runPush() },
      ]
    );
  };

  const handlePull = () => {
    if (Platform.OS === 'web') {
      if (
        !confirmAction(
          'Baixar da nuvem?',
          'Isso substitui os dados deste aparelho pela cópia da sua conta.'
        )
      ) {
        return;
      }
      void runPull();
      return;
    }

    Alert.alert(
      'Baixar da nuvem?',
      'Isso substitui os dados deste aparelho pela cópia da sua conta.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Baixar',
          style: 'destructive',
          onPress: () => void runPull(),
        },
      ]
    );
  };

  const statusBanner =
    statusMessage != null ? (
      <View
        style={[
          styles.infoLine,
          {
            backgroundColor:
              statusTone === 'error' ? theme.dangerSoft : theme.primarySoft,
            borderColor: statusTone === 'error' ? theme.danger : theme.primary,
          },
        ]}
      >
        <AppText variant="caption" tone={statusTone === 'error' ? 'danger' : 'secondary'}>
          {statusMessage}
        </AppText>
      </View>
    ) : null;

  return (
    <View
      style={[
        styles.sectionCard,
        { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    >
      <View style={styles.sectionHeader}>
        <Ionicons name="cloud-outline" size={22} color={theme.primary} />
        <AppText variant="h3">Conta na nuvem (opcional)</AppText>
      </View>

      <AppText variant="caption" tone="secondary">
        Entre com um link no e-mail para sincronizar entre celular e a versão web
        (PWA). Sem conta, tudo continua só neste aparelho.
      </AppText>

      {!configured ? (
        <View
          style={[
            styles.infoLine,
            { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
          ]}
        >
          <AppText variant="caption" tone="secondary">
            A nuvem ainda não está configurada neste build. Defina
            EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_ANON_KEY (veja
            .env.example) e rode a migration em supabase/migrations.
          </AppText>
        </View>
      ) : user ? (
        <>
          <View
            style={[
              styles.infoLine,
              { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
            ]}
          >
            <AppText variant="caption" tone="secondary">
              Conectado como{' '}
              <AppText variant="captionBold">{user.email ?? user.id}</AppText>
            </AppText>
            <AppText variant="caption" tone="secondary">
              Última cópia na nuvem: {formatCloudDate(cloudBackupUpdatedAt)}
            </AppText>
          </View>

          {statusBanner}

          <AppButton
            label="Enviar aparelho → nuvem"
            icon="cloud-upload-outline"
            variant="outline"
            compact
            loading={syncing}
            onPress={handlePush}
          />
          <AppButton
            label="Baixar nuvem → aparelho"
            icon="cloud-download-outline"
            variant="outline"
            compact
            loading={syncing}
            onPress={handlePull}
          />
          <AppButton
            label="Atualizar status"
            icon="refresh-outline"
            variant="ghost"
            compact
            onPress={() => {
              refreshCloudMeta()
                .then(() => {
                  notify('Status', 'Consulta à nuvem atualizada.');
                })
                .catch((err: unknown) => {
                  notify(
                    'Nuvem',
                    err instanceof Error ? err.message : 'Falha ao consultar.',
                    'error'
                  );
                });
            }}
          />
          <AppButton
            label="Sair da conta"
            icon="log-out-outline"
            variant="secondary"
            compact
            onPress={() => {
              signOut().catch((err: unknown) => {
                notify(
                  'Conta',
                  err instanceof Error ? err.message : 'Não foi possível sair.',
                  'error'
                );
              });
            }}
          />
        </>
      ) : (
        <>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="seu@email.com"
            placeholderTextColor={theme.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            style={[
              styles.input,
              {
                backgroundColor: theme.background,
                borderColor: theme.border,
                color: theme.text,
              },
            ]}
            accessibilityLabel="E-mail para login"
          />
          <AppButton
            label="Receber link de entrada"
            icon="mail-outline"
            variant="outline"
            compact
            loading={sending}
            onPress={handleSendLink}
          />
          {statusBanner}
          {Platform.OS === 'web' ? (
            <AppText variant="caption" tone="secondary">
              No iPhone: abra o link do e-mail no Safari. Depois use Compartilhar →
              Adicionar à Tela de Início para instalar a PWA.
            </AppText>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionCard: {
    borderWidth: 1,
    borderRadius: Radius.xl,
    padding: 16,
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  infoLine: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 4,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    minHeight: 46,
  },
});
