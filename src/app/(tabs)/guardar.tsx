import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { AppButton } from '@/components/ui/AppButton';
import { appAlert } from '@/components/ui/appDialog';
import { AppText } from '@/components/ui/AppText';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Radius, Spacing } from '@/constants/theme';
import { useFinance } from '@/context/FinanceContext';
import { explainSavings, hasCoachKey } from '@/services/savingsCoach';
import { getSelicRate, type SelicSnapshot } from '@/services/selicRate';
import type { MonthKey, SavingsGoal } from '@/types/finance';
import {
  formatCentsForInput,
  formatCurrencyCents,
  formatMonthShortYear,
  formatShortDateBr,
  parseBrazilianCurrencyToCents,
} from '@/utils/format';
import {
  buildLocalSavingsMessage,
  monthsToReachGoal,
  projectSavingsYield,
  savedCentsForGoal,
  suggestMonthlySavingsCents,
  topExpenseCategories,
} from '@/utils/savingsRules';

const DEADLINE_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export default function GuardarScreen() {
  const {
    theme,
    settings,
    monthSummary,
    monthEntries,
    savingsGoals,
    savingsDeposits,
    saveSavingsGoal,
    deleteSavingsGoal,
    addSavingsDeposit,
    deleteSavingsDeposit,
  } = useFinance();

  const activeGoals = savingsGoals.filter((goal) => !goal.archived);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const goal =
    activeGoals.find((item) => item.id === selectedId) ?? activeGoals[0] ?? null;

  const [goalModal, setGoalModal] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [titleDraft, setTitleDraft] = useState('');
  const [targetDraft, setTargetDraft] = useState('');
  const [deadlineDraft, setDeadlineDraft] = useState('');

  const [amountDraft, setAmountDraft] = useState('');
  const [savingDeposit, setSavingDeposit] = useState(false);

  const [selic, setSelic] = useState<SelicSnapshot | null>(null);
  const [coachReady, setCoachReady] = useState(false);
  const [coachText, setCoachText] = useState<string | null>(null);
  const [coachFromModel, setCoachFromModel] = useState(false);
  const [coachLoading, setCoachLoading] = useState(false);

  useEffect(() => {
    let active = true;
    getSelicRate().then((rate) => {
      if (active) setSelic(rate);
    });
    hasCoachKey().then((ready) => {
      if (active) setCoachReady(ready);
    });
    return () => {
      active = false;
    };
  }, []);

  const suggestedCents = suggestMonthlySavingsCents(
    monthSummary.incomeTotalCents,
    monthSummary.balanceProjectedCents
  );
  const savedCents = goal ? savedCentsForGoal(savingsDeposits, goal.id) : 0;
  const remainingCents = goal ? Math.max(0, goal.targetCents - savedCents) : 0;
  const progress =
    goal && goal.targetCents > 0
      ? Math.min(100, Math.round((savedCents / goal.targetCents) * 100))
      : 0;
  const monthsLeft = goal ? monthsToReachGoal(remainingCents, suggestedCents) : null;

  const localTip = buildLocalSavingsMessage({
    incomeCents: monthSummary.incomeTotalCents,
    balanceProjectedCents: monthSummary.balanceProjectedCents,
    suggestedCents,
    goalTitle: goal?.title ?? null,
    savedCents,
    targetCents: goal?.targetCents ?? 0,
  });

  const projection =
    selic && goal
      ? projectSavingsYield({
          alreadySavedCents: savedCents,
          monthlyDepositCents: suggestedCents,
          annualRatePercent: selic.annualPercent,
          months: 12,
        })
      : null;

  const goalDeposits = goal
    ? savingsDeposits.filter((deposit) => deposit.goalId === goal.id)
    : [];

  const openNewGoal = () => {
    setEditingGoal(null);
    setTitleDraft('');
    setTargetDraft('');
    setDeadlineDraft('');
    setGoalModal(true);
  };

  const openEditGoal = (current: SavingsGoal) => {
    setEditingGoal(current);
    setTitleDraft(current.title);
    setTargetDraft(formatCentsForInput(current.targetCents));
    setDeadlineDraft(current.deadlineMonth ?? '');
    setGoalModal(true);
  };

  const handleSaveGoal = async () => {
    const title = titleDraft.trim();
    const targetCents = parseBrazilianCurrencyToCents(targetDraft);
    const deadline = deadlineDraft.trim();
    if (!title) {
      appAlert('Nome da meta', 'Escreva para que é esse dinheiro. Exemplo: Reserva.');
      return;
    }
    if (targetCents === null || targetCents <= 0) {
      appAlert('Valor da meta', 'Digite quanto você quer juntar. Exemplo: 1000 ou 1.000,00.');
      return;
    }
    if (deadline && !DEADLINE_PATTERN.test(deadline)) {
      appAlert('Prazo', 'Use o mês neste formato: 2027-06. Ou deixe em branco.');
      return;
    }

    const saved = await saveSavingsGoal({
      id: editingGoal?.id,
      title,
      targetCents,
      deadlineMonth: deadline ? (deadline as MonthKey) : null,
    });
    setSelectedId(saved.id);
    setGoalModal(false);
  };

  const handleDeposit = async () => {
    if (!goal) return;
    const typed = amountDraft.trim();
    const amountCents = typed
      ? parseBrazilianCurrencyToCents(typed)
      : suggestedCents;
    if (amountCents === null || amountCents <= 0) {
      appAlert(
        'Quanto guardou',
        'Digite o valor que você separou. Exemplo: 50 ou 50,00.'
      );
      return;
    }
    setSavingDeposit(true);
    try {
      await addSavingsDeposit({ goalId: goal.id, amountCents });
      setAmountDraft('');
    } finally {
      setSavingDeposit(false);
    }
  };

  const handleExplain = async () => {
    if (!goal) return;
    setCoachLoading(true);
    try {
      const result = await explainSavings({
        incomeCents: monthSummary.incomeTotalCents,
        balanceProjectedCents: monthSummary.balanceProjectedCents,
        suggestedCents,
        goalTitle: goal.title,
        savedCents,
        targetCents: goal.targetCents,
        topCategories: topExpenseCategories(monthEntries),
        selicAnnualPercent: selic?.annualPercent ?? null,
      });
      setCoachText(result.text);
      setCoachFromModel(result.fromModel);
      if (!result.fromModel) {
        appAlert(
          'Texto do aparelho',
          'Não deu para usar a OpenRouter agora. A frase de baixo foi calculada aqui.'
        );
      }
    } finally {
      setCoachLoading(false);
    }
  };

  const inputStyle = [
    styles.input,
    {
      color: theme.text,
      borderColor: theme.borderStrong,
      backgroundColor: theme.surface,
      fontSize: settings.largeText ? 17 : 15,
    },
  ];

  return (
    <ScreenContainer>
      <View>
        <AppText variant="captionBold" tone="primary">
          COFRINHO
        </AppText>
        <AppText variant="h1">Guardar</AppText>
        <AppText variant="body" tone="secondary">
          Um lugar para separar dinheiro dentro do app. Não é conta de banco e não
          mexe no que sobra do mês.
        </AppText>
      </View>

      {activeGoals.length === 0 ? (
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <AppText variant="h3">Nenhuma meta ainda</AppText>
          <AppText variant="body" tone="secondary">
            Escolha um nome e um valor. Reserva de emergência é um bom começo.
          </AppText>
          <AppButton label="Criar uma meta" icon="add-circle" onPress={openNewGoal} />
        </View>
      ) : (
        <>
          {activeGoals.length > 1 ? (
            <View style={styles.chipsRow}>
              {activeGoals.map((item) => {
                const selected = item.id === goal?.id;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => setSelectedId(item.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: selected ? theme.primarySoft : theme.surface,
                        borderColor: selected ? theme.primary : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="label" tone={selected ? 'primary' : 'secondary'}>
                      {item.title}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {goal ? (
            <View
              style={[
                styles.card,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View style={styles.rowBetween}>
                <AppText variant="h2">{goal.title}</AppText>
                <Pressable onPress={() => openEditGoal(goal)} hitSlop={8}>
                  <AppText variant="label" tone="primary">
                    Editar
                  </AppText>
                </Pressable>
              </View>
              <AppText variant="hero" style={{ color: theme.primaryDark }}>
                {formatCurrencyCents(savedCents)}
              </AppText>
              <AppText variant="caption" tone="secondary">
                de {formatCurrencyCents(goal.targetCents)}
                {goal.deadlineMonth
                  ? ` • até ${formatMonthShortYear(goal.deadlineMonth)}`
                  : ''}
                {remainingCents === 0 ? ' • meta alcançada' : ''}
              </AppText>
              <View style={[styles.track, { backgroundColor: theme.surfaceSubtle }]}>
                <View
                  style={[
                    styles.fill,
                    { width: `${progress}%`, backgroundColor: theme.primary },
                  ]}
                />
              </View>
              <AppText variant="body" tone="secondary">
                {localTip}
              </AppText>
              {monthsLeft !== null && remainingCents > 0 && suggestedCents > 0 ? (
                <AppText variant="caption" tone="secondary">
                  Sugestão deste mês: {formatCurrencyCents(suggestedCents)}
                </AppText>
              ) : null}

              <TextInput
                value={amountDraft}
                onChangeText={setAmountDraft}
                placeholder={
                  suggestedCents > 0
                    ? formatCentsForInput(suggestedCents)
                    : 'Quanto você separou'
                }
                placeholderTextColor={theme.textMuted}
                keyboardType="decimal-pad"
                style={inputStyle}
                accessibilityLabel="Valor que você guardou"
              />
              <AppButton
                label="Guardei este valor"
                icon="checkmark-circle"
                onPress={handleDeposit}
                loading={savingDeposit}
              />
              {coachReady ? (
                <AppButton
                  label="Me explica"
                  icon="chatbubble-ellipses-outline"
                  variant="secondary"
                  onPress={handleExplain}
                  loading={coachLoading}
                />
              ) : (
                <AppText variant="caption" tone="muted">
                  Para um texto extra, cole a chave em Ajustes, na área Avançado.
                </AppText>
              )}
              {coachText ? (
                <View
                  style={[
                    styles.note,
                    { backgroundColor: theme.primarySoft, borderColor: theme.border },
                  ]}
                >
                  <AppText variant="captionBold" tone="primary">
                    {coachFromModel ? 'Texto da OpenRouter' : 'Texto do aparelho'}
                  </AppText>
                  <AppText variant="body">{coachText}</AppText>
                </View>
              ) : null}
            </View>
          ) : null}

          <View
            style={[
              styles.card,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <AppText variant="h3">Se ficasse rendendo</AppText>
            {projection && projection.stillCents > 0 && selic ? (
              <>
                <AppText variant="body" tone="secondary">
                  Se os {formatCurrencyCents(savedCents)} que você já separou
                  {suggestedCents > 0
                    ? `, mais ${formatCurrencyCents(suggestedCents)} por mês,`
                    : ''}{' '}
                  ficassem rendendo perto da Selic de hoje (
                  {selic.annualPercent.toFixed(2).replace('.', ',')}% ao ano
                  {selic.referenceDate ? `, referência ${selic.referenceDate}` : ''}
                  ), em 12 meses estariam em torno de{' '}
                  {formatCurrencyCents(projection.withRateCents)}, em vez de{' '}
                  {formatCurrencyCents(projection.stillCents)} parados.
                </AppText>
                <AppText variant="caption" tone="muted">
                  É uma estimativa. Na vida real ainda entra imposto, e o dinheiro
                  num banco não rende exatamente a Selic. Isso não abre investimento
                  nenhum.
                </AppText>
              </>
            ) : (
              <AppText variant="body" tone="secondary">
                {selic
                  ? 'Quando houver um valor separado, a conta de 12 meses aparece aqui.'
                  : 'Não deu para consultar a taxa hoje. A conta de rendimento aparece quando a internet trouxer o número do Banco Central.'}
              </AppText>
            )}
          </View>

          {goalDeposits.length > 0 ? (
            <View style={styles.section}>
              <AppText variant="h3">O que você já separou</AppText>
              {goalDeposits.map((deposit) => (
                <View
                  key={deposit.id}
                  style={[
                    styles.depositRow,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyBold">
                      {formatCurrencyCents(deposit.amountCents)}
                    </AppText>
                    <AppText variant="caption" tone="secondary">
                      {formatShortDateBr(deposit.date)}
                    </AppText>
                  </View>
                  <Pressable
                    onPress={() =>
                      appAlert('Tirar este valor?', 'Ele sai só deste cofrinho.', [
                        { text: 'Cancelar', style: 'cancel' },
                        {
                          text: 'Tirar',
                          style: 'destructive',
                          onPress: () => deleteSavingsDeposit(deposit.id),
                        },
                      ])
                    }
                    hitSlop={8}
                    accessibilityLabel="Tirar este valor do cofrinho"
                  >
                    <Ionicons name="trash-outline" size={20} color={theme.danger} />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}

          <View style={styles.actions}>
            <AppButton
              label="Nova meta"
              icon="add"
              variant="outline"
              onPress={openNewGoal}
            />
            {goal ? (
              <AppButton
                label="Arquivar meta"
                icon="archive-outline"
                variant="ghost"
                onPress={() =>
                  appAlert(
                    'Arquivar meta?',
                    'Ela sai da lista. O que você já separou continua salvo no aparelho.',
                    [
                      { text: 'Cancelar', style: 'cancel' },
                      {
                        text: 'Arquivar',
                        onPress: () =>
                          saveSavingsGoal({
                            id: goal.id,
                            title: goal.title,
                            targetCents: goal.targetCents,
                            deadlineMonth: goal.deadlineMonth,
                            archived: true,
                          }),
                      },
                    ]
                  )
                }
              />
            ) : null}
            {goal ? (
              <AppButton
                label="Apagar meta"
                icon="trash-outline"
                variant="danger"
                onPress={() =>
                  appAlert(
                    'Apagar meta?',
                    'Os valores separados desta meta também saem do app.',
                    [
                      { text: 'Cancelar', style: 'cancel' },
                      {
                        text: 'Apagar',
                        style: 'destructive',
                        onPress: () => deleteSavingsGoal(goal.id),
                      },
                    ]
                  )
                }
              />
            ) : null}
          </View>
        </>
      )}

      <Modal
        visible={goalModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setGoalModal(false)}
      >
        <View style={[styles.modalRoot, { backgroundColor: theme.background }]}>
          <View
            style={[
              styles.modalHeader,
              { backgroundColor: theme.surface, borderBottomColor: theme.border },
            ]}
          >
            <AppText variant="h2">{editingGoal ? 'Editar meta' : 'Nova meta'}</AppText>
            <Pressable onPress={() => setGoalModal(false)} hitSlop={8}>
              <Ionicons name="close" size={24} color={theme.text} />
            </Pressable>
          </View>
          <View style={styles.modalBody}>
            <AppText variant="label" tone="secondary">
              Para que é
            </AppText>
            <TextInput
              value={titleDraft}
              onChangeText={setTitleDraft}
              placeholder="Reserva de emergência"
              placeholderTextColor={theme.textMuted}
              style={inputStyle}
            />
            <AppText variant="label" tone="secondary">
              Quanto quer juntar
            </AppText>
            <TextInput
              value={targetDraft}
              onChangeText={setTargetDraft}
              placeholder="1000,00"
              placeholderTextColor={theme.textMuted}
              keyboardType="decimal-pad"
              style={inputStyle}
            />
            <AppText variant="label" tone="secondary">
              Prazo (opcional)
            </AppText>
            <TextInput
              value={deadlineDraft}
              onChangeText={setDeadlineDraft}
              placeholder="2027-06"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="none"
              style={inputStyle}
            />
            <AppButton label="Salvar meta" icon="checkmark" onPress={handleSaveGoal} />
          </View>
        </View>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: Radius.xl,
    padding: 18,
    gap: 10,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  track: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 4,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 46,
  },
  note: {
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: 12,
    gap: 6,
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
  section: {
    gap: 10,
  },
  depositRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: 14,
  },
  actions: {
    gap: 8,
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
});
