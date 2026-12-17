import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';

import { CloudAccountSection } from '@/components/CloudAccountSection';
import { AppButton } from '@/components/ui/AppButton';
import { AppText } from '@/components/ui/AppText';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Radius, Spacing } from '@/constants/theme';
import { useFinance } from '@/context/FinanceContext';
import {
  listWritableDeviceCalendars,
  type DeviceCalendarOption,
} from '@/services/calendarIntegration';
import { sendTestNotification } from '@/services/notificationsService';
import {
  DEFAULT_OPENROUTER_MODEL,
  loadCoachSecrets,
  saveCoachSecrets,
  testOpenRouterConnection,
} from '@/services/savingsCoach';
import type { ThemePreference } from '@/types/finance';

const DAY_OFFSETS = [
  { days: 0, label: 'No dia' },
  { days: 1, label: '1 dia antes' },
  { days: 3, label: '3 dias antes' },
  { days: 7, label: '7 dias antes' },
];

const HOURS_OPTIONS = [8, 9, 12, 18, 20];

export default function AjustesScreen() {
  const {
    theme,
    settings,
    updateSettings,
    enableNotificationsWithPrompt,
    exportMonthToIcs,
    exportBackup,
    importBackup,
    loadSampleData,
    clearAllData,
  } = useFinance();

  const [calendarModalVisible, setCalendarModalVisible] = useState(false);
  const [deviceCalendars, setDeviceCalendars] = useState<DeviceCalendarOption[]>([]);
  const [loadingCalendars, setLoadingCalendars] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [coachLoaded, setCoachLoaded] = useState(false);
  const [coachKey, setCoachKey] = useState('');
  const [coachModel, setCoachModel] = useState(DEFAULT_OPENROUTER_MODEL);
  const [testingCoach, setTestingCoach] = useState(false);
  const [passwordModal, setPasswordModal] = useState<
    null | {
      mode: 'export' | 'import';
      encryptedFile?: import('@/storage/encryptedBackup').EncryptedBackupFile;
    }
  >(null);
  const [backupPassword, setBackupPassword] = useState('');

  useEffect(() => {
    let active = true;
    loadCoachSecrets().then((secrets) => {
      if (!active) return;
      setCoachKey(secrets.apiKey);
      setCoachModel(secrets.model);
      setCoachLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const toggleDayOffset = (days: number) => {
    const exists = settings.notifyDaysBefore.includes(days);
    const next = exists
      ? settings.notifyDaysBefore.filter((d) => d !== days)
      : [...settings.notifyDaysBefore, days].sort((a, b) => b - a);
    updateSettings({
      notifyDaysBefore: next.length > 0 ? next : [0],
    });
  };

  const handleToggleNotifications = async (enabled: boolean) => {
    if (!enabled) {
      await updateSettings({ notificationsEnabled: false });
      return;
    }
    const granted = await enableNotificationsWithPrompt();
    if (!granted) {
      Alert.alert(
        'Permissão necessária',
        'Para te avisar antes do vencimento, libere as notificações do Contas em Dia nas configurações do celular.'
      );
    }
  };

  const handleTestNotification = async () => {
    try {
      await sendTestNotification();
      Alert.alert(
        'Aviso enviado!',
        'Em 2 segundos vai aparecer uma notificação de teste no seu celular.'
      );
    } catch (err) {
      Alert.alert(
        'Aviso de teste',
        err instanceof Error ? err.message : 'Não foi possível enviar o teste.'
      );
    }
  };

  const handleOpenCalendarPicker = async () => {
    setLoadingCalendars(true);
    try {
      const list = await listWritableDeviceCalendars();
      if (list.length === 0) {
        Alert.alert(
          'Nenhuma agenda encontrada',
          'Verifique se a permissão de agenda foi liberada ou use o botão "Exportar para Agenda (.ics)" abaixo.'
        );
        return;
      }
      setDeviceCalendars(list);
      setCalendarModalVisible(true);
    } catch (err) {
      Alert.alert(
        'Agenda do celular',
        err instanceof Error ? err.message : 'Não foi possível listar as agendas.'
      );
    } finally {
      setLoadingCalendars(false);
    }
  };

  const handleExportIcs = async () => {
    try {
      const count = await exportMonthToIcs();
      if (count === 0) {
        Alert.alert(
          'Tudo pago!',
          'Não há contas ou faturas pendentes neste mês para mandar para a agenda.'
        );
      }
    } catch (err) {
      Alert.alert(
        'Exportar agenda',
        err instanceof Error ? err.message : 'Não foi possível gerar o arquivo.'
      );
    }
  };

  const handleImportBackup = async (
    password?: string,
    encryptedFile?: import('@/storage/encryptedBackup').EncryptedBackupFile
  ) => {
    try {
      const ok = await importBackup(password, encryptedFile);
      if (ok) {
        Alert.alert(
          'Dados restaurados!',
          'Sua cópia de segurança foi carregada com sucesso.'
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message === 'BACKUP_NEEDS_PASSWORD') {
        const encrypted = (
          err as Error & {
            encryptedFile?: import('@/storage/encryptedBackup').EncryptedBackupFile;
          }
        ).encryptedFile;
        setBackupPassword('');
        setPasswordModal({ mode: 'import', encryptedFile: encrypted });
        return;
      }
      Alert.alert(
        'Erro ao restaurar',
        err instanceof Error ? err.message : 'Arquivo inválido.'
      );
    }
  };

  const handleExportPlain = () => {
    exportBackup().catch((e) =>
      Alert.alert(
        'Backup',
        e instanceof Error ? e.message : 'Não foi possível exportar.'
      )
    );
  };

  const handleConfirmPasswordModal = () => {
    const mode = passwordModal?.mode;
    const encryptedFile = passwordModal?.encryptedFile;
    const password = backupPassword;
    setPasswordModal(null);
    if (!mode) return;

    if (mode === 'export') {
      exportBackup({ password })
        .then(() => {
          Alert.alert('Backup criptografado', 'Arquivo gerado com senha.');
        })
        .catch((e: unknown) => {
          Alert.alert(
            'Backup',
            e instanceof Error ? e.message : 'Não foi possível exportar.'
          );
        });
      return;
    }

    void handleImportBackup(password, encryptedFile);
  };

  const handleClearAll = () => {
    Alert.alert(
      'Apagar tudo?',
      'Isso apaga todas as contas, salários, cartões e listas deste aparelho. Quer fazer uma cópia antes?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar tudo',
          style: 'destructive',
          onPress: () => {
            clearAllData();
          },
        },
      ]
    );
  };

  return (
    <ScreenContainer>
      <View>
        <AppText variant="h1">Ajustes e Lembretes</AppText>
        <AppText variant="caption" tone="secondary">
          Configure avisos de vencimento, Google Agenda e tamanho das letras
        </AppText>
      </View>

      {/* Seção 1: Notificações */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.sectionHeader}>
          <Ionicons name="notifications" size={22} color={theme.primary} />
          <AppText variant="h3">Avisos no Celular</AppText>
        </View>

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <AppText variant="bodyBold">Avisar antes de vencer</AppText>
            <AppText variant="caption" tone="secondary">
              Receba alertas de contas e faturas de cartão para nunca pagar juros
            </AppText>
          </View>
          <Switch
            value={settings.notificationsEnabled}
            onValueChange={handleToggleNotifications}
            trackColor={{ false: theme.borderStrong, true: theme.primary }}
          />
        </View>

        {settings.notificationsEnabled ? (
          <>
            <AppText variant="captionBold" tone="secondary">
              Quando quer ser avisado?
            </AppText>
            <View style={styles.chipsRow}>
              {DAY_OFFSETS.map((opt) => {
                const active = settings.notifyDaysBefore.includes(opt.days);
                return (
                  <Pressable
                    key={opt.days}
                    onPress={() => toggleDayOffset(opt.days)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active
                          ? theme.primarySoft
                          : theme.background,
                        borderColor: active ? theme.primary : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="captionBold">{opt.label}</AppText>
                  </Pressable>
                );
              })}
            </View>

            <AppText variant="captionBold" tone="secondary">
              Melhor horário para o aviso:
            </AppText>
            <View style={styles.chipsRow}>
              {HOURS_OPTIONS.map((hour) => {
                const active = settings.notifyHour === hour;
                return (
                  <Pressable
                    key={hour}
                    onPress={() => updateSettings({ notifyHour: hour, notifyMinute: 0 })}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active
                          ? theme.primarySoft
                          : theme.background,
                        borderColor: active ? theme.primary : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="captionBold">
                      {String(hour).padStart(2, '0')}:00
                    </AppText>
                  </Pressable>
                );
              })}
            </View>

            <AppButton
              label="Testar aviso agora"
              icon="flash-outline"
              variant="secondary"
              compact
              onPress={handleTestNotification}
            />
          </>
        ) : null}
      </View>

      {/* Seção 2: Integração com Google Agenda e Calendário */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.sectionHeader}>
          <Ionicons name="calendar" size={22} color={theme.primary} />
          <AppText variant="h3">Google Agenda e Calendário</AppText>
        </View>

        <AppText variant="caption" tone="secondary">
          Conecte com a agenda do celular (inclui sua conta Google Agenda / Gmail
          ou Calendário Apple) ou exporte um arquivo para qualquer agenda.
        </AppText>

        <View
          style={[
            styles.infoLine,
            { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
          ]}
        >
          <AppText variant="caption" tone="secondary">
            Agenda escolhida:{' '}
            <AppText variant="captionBold">
              {settings.preferredCalendarTitle || 'Automática (Google / Padrão)'}
            </AppText>
          </AppText>
        </View>

        <AppButton
          label="Escolher agenda do celular"
          icon="logo-google"
          variant="outline"
          loading={loadingCalendars}
          compact
          onPress={handleOpenCalendarPicker}
        />

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <AppText variant="bodyBold">
              Marcar para salvar na agenda ao criar conta
            </AppText>
            <AppText variant="caption" tone="secondary">
              Já deixa ligada a opção de agenda quando você anota uma conta nova
            </AppText>
          </View>
          <Switch
            value={settings.autoAddToCalendar}
            onValueChange={(val) => updateSettings({ autoAddToCalendar: val })}
            trackColor={{ false: theme.borderStrong, true: theme.primary }}
          />
        </View>

        <AppButton
          label="Exportar contas deste mês (.ics)"
          icon="share-outline"
          variant="secondary"
          compact
          onPress={handleExportIcs}
        />
      </View>

      {/* Seção 3: Visual e Acessibilidade */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.sectionHeader}>
          <Ionicons name="eye-outline" size={22} color={theme.primary} />
          <AppText variant="h3">Aparência e Leitura Fácil</AppText>
        </View>

        <View style={{ gap: 6 }}>
          <AppText variant="captionBold" tone="secondary">
            Seu nome (para a saudação na tela inicial)
          </AppText>
          <TextInput
            value={settings.userName}
            onChangeText={(txt) => updateSettings({ userName: txt })}
            placeholder="Ex: Maria, João (opcional)"
            placeholderTextColor={theme.textMuted}
            style={[
              styles.input,
              {
                backgroundColor: theme.background,
                borderColor: theme.border,
                color: theme.text,
              },
            ]}
          />
        </View>

        <AppText variant="captionBold" tone="secondary">
          Cores da tela:
        </AppText>
        <View style={styles.chipsRow}>
          {(
            [
              { id: 'light', label: 'Claro (Suave)' },
              { id: 'dark', label: 'Escuro' },
              { id: 'system', label: 'Igual ao celular' },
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
                    backgroundColor: active ? theme.primarySoft : theme.background,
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
              Aumenta o tamanho dos textos para ficar mais fácil de ler
            </AppText>
          </View>
          <Switch
            value={settings.largeText}
            onValueChange={(val) => updateSettings({ largeText: val })}
            trackColor={{ false: theme.borderStrong, true: theme.primary }}
          />
        </View>
      </View>

      <CloudAccountSection />

      {/* Seção 4: Cópia de Segurança e Dados */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.sectionHeader}>
          <Ionicons name="shield-checkmark-outline" size={22} color={theme.primary} />
          <AppText variant="h3">Cópia de Segurança (Backup)</AppText>
        </View>

        <AppText variant="caption" tone="secondary">
          Além da nuvem opcional, você pode guardar um arquivo no aparelho,
          Google Drive ou WhatsApp. Prefira a cópia com senha.
        </AppText>

        <AppButton
          label="Salvar cópia (sem senha)"
          icon="download-outline"
          variant="outline"
          compact
          onPress={handleExportPlain}
        />

        <AppButton
          label="Salvar cópia com senha"
          icon="lock-closed-outline"
          variant="outline"
          compact
          onPress={() => {
            setBackupPassword('');
            setPasswordModal({ mode: 'export' });
          }}
        />

        <AppButton
          label="Restaurar cópia salva"
          icon="folder-open-outline"
          variant="outline"
          compact
          onPress={() => {
            void handleImportBackup();
          }}
        />

        <AppButton
          label="Carregar dados de exemplo"
          icon="sparkles-outline"
          variant="secondary"
          compact
          onPress={() => {
            Alert.alert(
              'Carregar exemplos?',
              'Isso substitui os dados atuais por exemplos prontos para testar o app.',
              [
                { text: 'Cancelar', style: 'cancel' },
                { text: 'Carregar', onPress: () => loadSampleData() },
              ]
            );
          }}
        />

        <AppButton
          label="Apagar tudo e começar do zero"
          icon="trash-outline"
          variant="danger"
          compact
          onPress={handleClearAll}
        />
      </View>

      <View
        style={[
          styles.sectionCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Pressable
          onPress={() => setAdvancedOpen((open) => !open)}
          style={styles.sectionHeader}
          accessibilityRole="button"
          accessibilityLabel="Abrir área avançada"
        >
          <Ionicons name="key-outline" size={22} color={theme.textMuted} />
          <AppText variant="h3" style={{ flex: 1 }}>
            Avançado
          </AppText>
          <Ionicons
            name={advancedOpen ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={theme.textMuted}
          />
        </Pressable>

        {advancedOpen ? (
          <>
            <AppText variant="caption" tone="secondary">
              Chave da OpenRouter, só neste aparelho. Ela não entra na cópia de
              segurança. Crie a conta em openrouter.ai, gere uma chave em Keys
              (começa com sk-or-v1-) e cole aqui. O modelo padrão é openrouter/free.
              O plano Google AI Plus não abastece essa chave.
            </AppText>
            <TextInput
              value={coachKey}
              onChangeText={setCoachKey}
              placeholder="sk-or-v1-..."
              placeholderTextColor={theme.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
              style={[
                styles.input,
                { color: theme.text, borderColor: theme.borderStrong },
              ]}
              accessibilityLabel="Chave da OpenRouter"
            />
            <TextInput
              value={coachModel}
              onChangeText={setCoachModel}
              placeholder={DEFAULT_OPENROUTER_MODEL}
              placeholderTextColor={theme.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              style={[
                styles.input,
                { color: theme.text, borderColor: theme.borderStrong },
              ]}
              accessibilityLabel="Modelo da OpenRouter"
            />
            <AppButton
              label="Salvar chave"
              icon="save-outline"
              variant="outline"
              compact
              disabled={!coachLoaded}
              onPress={() => {
                saveCoachSecrets({
                  apiKey: coachKey,
                  model: coachModel,
                })
                  .then(() => {
                    Alert.alert(
                      'Chave salva',
                      'Ela fica só neste aparelho. No Guardar, o botão Me explica usa esse modelo.'
                    );
                  })
                  .catch(() => {
                    Alert.alert('Avançado', 'Não foi possível salvar a chave.');
                  });
              }}
            />
            <AppButton
              label="Testar"
              icon="flash-outline"
              variant="secondary"
              compact
              loading={testingCoach}
              disabled={!coachLoaded}
              onPress={() => {
                setTestingCoach(true);
                saveCoachSecrets({ apiKey: coachKey, model: coachModel })
                  .then(() => testOpenRouterConnection())
                  .then((text) => {
                    Alert.alert('OpenRouter respondeu', text);
                  })
                  .catch((err: unknown) => {
                    Alert.alert(
                      'Teste da OpenRouter',
                      err instanceof Error
                        ? err.message
                        : 'Não deu para falar com a OpenRouter.'
                    );
                  })
                  .finally(() => setTestingCoach(false));
              }}
            />
          </>
        ) : null}
      </View>

      <Modal
        visible={passwordModal !== null}
        animationType="fade"
        transparent
        onRequestClose={() => setPasswordModal(null)}
      >
        <View style={styles.passwordOverlay}>
          <View
            style={[
              styles.passwordCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <AppText variant="h3">
              {passwordModal?.mode === 'export'
                ? 'Senha do backup'
                : 'Desbloquear backup'}
            </AppText>
            <AppText variant="caption" tone="secondary">
              {passwordModal?.mode === 'export'
                ? 'Mínimo de 6 caracteres. Guarde a senha — sem ela não dá para restaurar.'
                : 'Este arquivo está criptografado. Digite a senha usada na exportação.'}
            </AppText>
            <TextInput
              value={backupPassword}
              onChangeText={setBackupPassword}
              placeholder="Senha"
              placeholderTextColor={theme.textMuted}
              secureTextEntry
              autoFocus
              style={[
                styles.input,
                {
                  backgroundColor: theme.background,
                  borderColor: theme.border,
                  color: theme.text,
                },
              ]}
            />
            <View style={styles.passwordActions}>
              <AppButton
                label="Cancelar"
                variant="ghost"
                compact
                onPress={() => setPasswordModal(null)}
              />
              <AppButton
                label={passwordModal?.mode === 'export' ? 'Salvar' : 'Abrir'}
                compact
                onPress={handleConfirmPasswordModal}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal seletor de calendário do dispositivo */}
      <Modal
        visible={calendarModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setCalendarModalVisible(false)}
      >
        <View style={[styles.modalRoot, { backgroundColor: theme.background }]}>
          <View
            style={[
              styles.modalHeader,
              { backgroundColor: theme.surface, borderBottomColor: theme.border },
            ]}
          >
            <AppText variant="h2">Escolher agenda</AppText>
            <Pressable
              onPress={() => setCalendarModalVisible(false)}
              hitSlop={8}
            >
              <Ionicons name="close" size={24} color={theme.text} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.modalBody}>
            {deviceCalendars.map((cal) => {
              const selected = settings.preferredCalendarId === cal.id;
              return (
                <Pressable
                  key={cal.id}
                  onPress={() => {
                    updateSettings({
                      preferredCalendarId: cal.id,
                      preferredCalendarTitle: cal.title,
                    });
                    setCalendarModalVisible(false);
                  }}
                  style={[
                    styles.calOption,
                    {
                      backgroundColor: selected
                        ? theme.primarySoft
                        : theme.surface,
                      borderColor: selected ? theme.primary : theme.border,
                    },
                  ]}
                >
                  <View
                    style={[styles.calDot, { backgroundColor: cal.color }]}
                  />
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyBold">{cal.title}</AppText>
                    <AppText variant="caption" tone="secondary">
                      {cal.subtitle}
                    </AppText>
                  </View>
                  {selected ? (
                    <Ionicons
                      name="checkmark-circle"
                      size={22}
                      color={theme.primary}
                    />
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </Modal>
    </ScreenContainer>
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
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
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
  infoLine: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    minHeight: 46,
  },
  modalRoot: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  modalBody: {
    padding: Spacing.three,
    gap: 10,
  },
  calOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    borderRadius: Radius.md,
    padding: 14,
  },
  passwordOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: Spacing.three,
  },
  passwordCard: {
    borderWidth: 1,
    borderRadius: Radius.xl,
    padding: 16,
    gap: 12,
  },
  passwordActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  calDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
});
