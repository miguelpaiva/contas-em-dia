import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';

import { appAlert } from '@/components/ui/appDialog';

import {
  CATEGORIES,
  EXPENSE_TYPE_OPTIONS,
  INCOME_TYPE_OPTIONS,
} from '@/constants/categories';
import { Radius, Spacing } from '@/constants/theme';
import { useFinance } from '@/context/FinanceContext';
import type {
  CategoryId,
  EntryItem,
  ExpenseType,
  IncomeType,
  TransactionKind,
} from '@/types/finance';
import {
  buildSafeDueDate,
  computeCardStatementMonth,
  getTodayDateKey,
  parseDateKey,
} from '@/utils/dates';
import { splitInstallments } from '@/utils/financeRules';
import {
  formatCentsForInput,
  formatCurrencyCents,
  formatDateWithYearBr,
  formatMonthYearLabel,
  parseBrazilianCurrencyToCents,
} from '@/utils/format';

import { AppButton } from './ui/AppButton';
import { AppText } from './ui/AppText';

interface EntryFormModalProps {
  visible: boolean;
  initialKind?: TransactionKind;
  initialExpenseType?: ExpenseType;
  initialCardId?: string;
  editingEntry?: EntryItem | null;
  onClose: () => void;
  onRequestNewCard?: () => void;
}

const EXPENSE_CATEGORY_LIST: CategoryId[] = [
  'casa',
  'contas',
  'mercado',
  'cartao',
  'saude',
  'transporte',
  'celular',
  'familia',
  'lazer',
  'outros',
];

const INCOME_CATEGORY_LIST: CategoryId[] = [
  'salario',
  'extra',
  'beneficio',
  'outros',
];

export function EntryFormModal({
  visible,
  initialKind = 'expense',
  initialExpenseType = 'bill',
  initialCardId,
  editingEntry,
  onClose,
  onRequestNewCard,
}: EntryFormModalProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      {visible ? (
        <EntryFormContent
          key={
            editingEntry?.id ??
            `${initialKind}_${initialExpenseType}_${initialCardId ?? ''}`
          }
          initialKind={initialKind}
          initialExpenseType={initialExpenseType}
          initialCardId={initialCardId}
          editingEntry={editingEntry}
          onClose={onClose}
          onRequestNewCard={onRequestNewCard}
        />
      ) : null}
    </Modal>
  );
}

function EntryFormContent({
  initialKind = 'expense',
  initialExpenseType = 'bill',
  initialCardId,
  editingEntry,
  onClose,
  onRequestNewCard,
}: Omit<EntryFormModalProps, 'visible'>) {
  const {
    theme,
    currentMonth,
    cards,
    settings,
    createEntry,
    updateEntry,
  } = useFinance();

  const isEditing = Boolean(editingEntry);
  const initialExpenseOption =
    EXPENSE_TYPE_OPTIONS.find((o) => o.value === initialExpenseType) ??
    EXPENSE_TYPE_OPTIONS[0];
  const initialDefaultDue = buildSafeDueDate(currentMonth, new Date().getDate());

  const [kind, setKind] = useState<TransactionKind>(
    () => editingEntry?.kind ?? initialKind
  );
  const [expenseType, setExpenseType] = useState<ExpenseType>(
    () => editingEntry?.expenseType ?? initialExpenseType
  );
  const [incomeType, setIncomeType] = useState<IncomeType>(
    () => editingEntry?.incomeType ?? 'salary'
  );
  const [title, setTitle] = useState(() => editingEntry?.title ?? '');
  const [amountText, setAmountText] = useState(() =>
    editingEntry ? formatCentsForInput(editingEntry.amountCents) : ''
  );
  const [category, setCategory] = useState<CategoryId>(() => {
    if (editingEntry) return editingEntry.category;
    return initialKind === 'income'
      ? 'salario'
      : initialExpenseOption.defaultCategory;
  });
  const [dueDate, setDueDate] = useState(
    () => editingEntry?.dueDate ?? initialDefaultDue
  );
  const [dayText, setDayText] = useState(() =>
    String(parseDateKey(editingEntry?.dueDate ?? initialDefaultDue).getDate())
  );
  const [isMonthly, setIsMonthly] = useState(() => {
    if (editingEntry) return editingEntry.frequency === 'monthly';
    return initialKind === 'income' ? true : initialExpenseOption.defaultMonthly;
  });
  const [isPaid, setIsPaid] = useState(() => {
    if (editingEntry) return editingEntry.isPaid;
    return initialKind === 'expense' && initialExpenseType === 'single';
  });
  const [paidWithCard, setPaidWithCard] = useState(
    () => Boolean(editingEntry?.paidWithCardId)
  );
  const [cardId, setCardId] = useState<string | null>(
    () =>
      editingEntry?.paidWithCardId ??
      editingEntry?.cardId ??
      initialCardId ??
      cards[0]?.id ??
      null
  );
  const [installments, setInstallments] = useState(
    () =>
      editingEntry?.paidWithCardInstallments ??
      editingEntry?.installmentTotal ??
      1
  );
  const [notes, setNotes] = useState(() => editingEntry?.notes ?? '');
  const [addToCalendar, setAddToCalendar] = useState(() =>
    editingEntry
      ? false
      : initialKind === 'expense' &&
        settings.autoAddToCalendar &&
        initialExpenseType !== 'single' &&
        initialExpenseType !== 'card'
  );
  const [updateFutureRecurring, setUpdateFutureRecurring] = useState(true);
  const [saving, setSaving] = useState(false);

  const activeTypeMeta = useMemo(() => {
    if (kind === 'income') {
      return (
        INCOME_TYPE_OPTIONS.find((o) => o.value === incomeType) ??
        INCOME_TYPE_OPTIONS[0]
      );
    }
    return (
      EXPENSE_TYPE_OPTIONS.find((o) => o.value === expenseType) ??
      EXPENSE_TYPE_OPTIONS[0]
    );
  }, [kind, incomeType, expenseType]);

  const parsedCents = parseBrazilianCurrencyToCents(amountText);
  const selectedCard = cards.find((c) => c.id === cardId) ?? null;

  const cardPreviewText = useMemo(() => {
    if (kind !== 'expense' || expenseType !== 'card' || !selectedCard) return null;
    const statementMonth = computeCardStatementMonth(
      dueDate,
      selectedCard.closingDay,
      selectedCard.dueDay
    );
    const firstDue = buildSafeDueDate(statementMonth, selectedCard.dueDay);
    if (installments > 1 && parsedCents && parsedCents > 0) {
      const parts = splitInstallments(parsedCents, installments);
      return `${installments}x de ${formatCurrencyCents(parts[0])} • 1ª parcela vence em ${formatDateWithYearBr(firstDue)} (${formatMonthYearLabel(statementMonth)})`;
    }
    return `Entra na fatura de ${formatMonthYearLabel(statementMonth)} (vence dia ${formatDateWithYearBr(firstDue)})`;
  }, [kind, expenseType, selectedCard, dueDate, installments, parsedCents]);

  const handleSelectKind = (nextKind: TransactionKind) => {
    setKind(nextKind);
    if (nextKind === 'income') {
      const opt =
        INCOME_TYPE_OPTIONS.find((o) => o.value === incomeType) ??
        INCOME_TYPE_OPTIONS[0];
      setCategory(opt.defaultCategory);
      setIsMonthly(opt.defaultMonthly);
      setIsPaid(false);
    } else {
      const opt =
        EXPENSE_TYPE_OPTIONS.find((o) => o.value === expenseType) ??
        EXPENSE_TYPE_OPTIONS[0];
      setCategory(opt.defaultCategory);
      setIsMonthly(opt.defaultMonthly);
      setIsPaid(expenseType === 'single');
    }
  };

  const handleSelectExpenseType = (next: ExpenseType) => {
    setExpenseType(next);
    const opt = EXPENSE_TYPE_OPTIONS.find((o) => o.value === next);
    if (opt) {
      setCategory(opt.defaultCategory);
      setIsMonthly(opt.defaultMonthly);
    }
    if (next === 'card') {
      setIsMonthly(false);
      setIsPaid(false);
      if (!cardId && cards.length > 0) setCardId(cards[0].id);
    } else if (next === 'single') {
      setIsPaid(true);
    } else {
      setIsPaid(false);
    }
  };

  const handleSelectIncomeType = (next: IncomeType) => {
    setIncomeType(next);
    const opt = INCOME_TYPE_OPTIONS.find((o) => o.value === next);
    if (opt) {
      setCategory(opt.defaultCategory);
      setIsMonthly(opt.defaultMonthly);
    }
  };

  const handleQuickAddAmount = (deltaReais: number) => {
    const current = parsedCents ?? 0;
    const next = current + deltaReais * 100;
    setAmountText(formatCentsForInput(next));
  };

  const handleDayInput = (txt: string) => {
    const digits = txt.replace(/\D/g, '').slice(0, 2);
    setDayText(digits);
    const num = Number(digits);
    if (num >= 1 && num <= 31) {
      setDueDate(buildSafeDueDate(currentMonth, num));
    }
  };

  const handlePickPresetDay = (day: number) => {
    setDayText(String(day));
    setDueDate(buildSafeDueDate(currentMonth, day));
  };

  const handlePickTodayOrTomorrow = (offsetDays: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    const iso = getTodayDateKey(d);
    setDueDate(iso);
    setDayText(String(d.getDate()));
  };

  const handleSave = async () => {
    if (!title.trim()) {
      appAlert(
        'Falta um nome',
        'Escreva um nome fácil para lembrar depois (ex: Conta de Luz, Salário, Mercado).'
      );
      return;
    }

    if (parsedCents === null || parsedCents <= 0) {
      appAlert(
        'Falta o valor',
        'Digite quanto custou ou quanto entrou (por exemplo: 150,00).'
      );
      return;
    }

    if (!isEditing && kind === 'expense' && expenseType === 'card' && !cardId) {
      appAlert(
        'Escolha um cartão',
        'Cadastre ou selecione o cartão dessa compra.'
      );
      return;
    }

    const payingBillWithCard =
      !isEditing &&
      kind === 'expense' &&
      expenseType !== 'card' &&
      isPaid &&
      paidWithCard;

    if (payingBillWithCard && !cardId) {
      appAlert(
        'Escolha um cartão',
        'Selecione o cartão que você usou para pagar essa conta.'
      );
      return;
    }

    setSaving(true);
    try {
      if (editingEntry) {
        await updateEntry(editingEntry, {
          title: title.trim(),
          amountCents: parsedCents,
          category,
          dueDate,
          isPaid,
          notes,
          updateFutureRecurring: Boolean(editingEntry.recurringId && updateFutureRecurring),
        });
        onClose();
        return;
      }

      const result = await createEntry({
        kind,
        title: title.trim(),
        amountCents: parsedCents,
        category,
        incomeType: kind === 'income' ? incomeType : null,
        expenseType: kind === 'expense' ? expenseType : null,
        dueDate,
        isMonthly: kind === 'expense' && expenseType === 'card' ? false : isMonthly,
        isPaid,
        cardId: kind === 'expense' && expenseType === 'card' ? cardId : null,
        installments: kind === 'expense' && expenseType === 'card' ? installments : 1,
        paidWithCardId: payingBillWithCard ? cardId : null,
        paidWithCardInstallments: payingBillWithCard ? installments : undefined,
        notes,
        addToCalendar: payingBillWithCard ? false : addToCalendar,
      });

      onClose();
      if (result.calendarMessage) {
        appAlert('Tudo salvo!', result.calendarMessage);
      }
    } catch (err) {
      appAlert(
        'Ops, algo deu errado',
        err instanceof Error ? err.message : 'Não foi possível salvar.'
      );
    } finally {
      setSaving(false);
    }
  };

  const availableCategories =
    kind === 'income' ? INCOME_CATEGORY_LIST : EXPENSE_CATEGORY_LIST;

  return (
    <KeyboardAvoidingView
      style={[styles.modalRoot, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
        <View
          style={[
            styles.header,
            { backgroundColor: theme.surface, borderBottomColor: theme.border },
          ]}
        >
          <AppText variant="h2">
            {isEditing
              ? 'Editar anotação'
              : kind === 'income'
              ? 'Anotar dinheiro que entrou'
              : 'Anotar conta ou gasto'}
          </AppText>
          <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8}>
            <Ionicons name="close" size={24} color={theme.text} />
          </Pressable>
        </View>

        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
        >
          {/* Passo 1: Gasto ou Dinheiro que entrou */}
          {!isEditing ? (
            <View style={styles.section}>
              <AppText variant="bodyBold">1. O que você quer anotar?</AppText>
              <View style={styles.kindRow}>
                <Pressable
                  onPress={() => handleSelectKind('expense')}
                  style={[
                    styles.kindCard,
                    {
                      backgroundColor:
                        kind === 'expense' ? theme.expenseSoft : theme.surface,
                      borderColor:
                        kind === 'expense' ? theme.expense : theme.border,
                    },
                  ]}
                >
                  <Ionicons
                    name="arrow-up-circle"
                    size={26}
                    color={kind === 'expense' ? theme.expense : theme.textMuted}
                  />
                  <AppText
                    variant="bodyBold"
                    style={{
                      color: kind === 'expense' ? theme.expense : theme.text,
                    }}
                  >
                    Gasto ou Conta
                  </AppText>
                  <AppText variant="caption" tone="secondary">
                    Algo para pagar ou que já gastei
                  </AppText>
                </Pressable>

                <Pressable
                  onPress={() => handleSelectKind('income')}
                  style={[
                    styles.kindCard,
                    {
                      backgroundColor:
                        kind === 'income' ? theme.incomeSoft : theme.surface,
                      borderColor:
                        kind === 'income' ? theme.income : theme.border,
                    },
                  ]}
                >
                  <Ionicons
                    name="arrow-down-circle"
                    size={26}
                    color={kind === 'income' ? theme.income : theme.textMuted}
                  />
                  <AppText
                    variant="bodyBold"
                    style={{
                      color: kind === 'income' ? theme.income : theme.text,
                    }}
                  >
                    Dinheiro que Entrou
                  </AppText>
                  <AppText variant="caption" tone="secondary">
                    Salário, bico, venda ou benefício
                  </AppText>
                </Pressable>
              </View>
            </View>
          ) : null}

          {/* Passo 2: Tipo simples */}
          {!isEditing ? (
            <View style={styles.section}>
              <AppText variant="bodyBold">
                2. Qual tipo combina melhor?
              </AppText>
              <View style={styles.typeList}>
                {(kind === 'expense'
                  ? EXPENSE_TYPE_OPTIONS
                  : INCOME_TYPE_OPTIONS
                ).map((opt) => {
                  const selected =
                    kind === 'expense'
                      ? expenseType === opt.value
                      : incomeType === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() =>
                        kind === 'expense'
                          ? handleSelectExpenseType(opt.value as ExpenseType)
                          : handleSelectIncomeType(opt.value as IncomeType)
                      }
                      style={[
                        styles.typeItem,
                        {
                          backgroundColor: selected
                            ? theme.primarySoft
                            : theme.surface,
                          borderColor: selected ? theme.primary : theme.border,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.typeIcon,
                          {
                            backgroundColor: selected
                              ? theme.primary
                              : theme.surfaceSubtle,
                          },
                        ]}
                      >
                        <Ionicons
                          name={opt.icon as keyof typeof Ionicons.glyphMap}
                          size={18}
                          color={selected ? theme.onPrimary : theme.textSecondary}
                        />
                      </View>
                      <View style={styles.flex}>
                        <AppText variant="bodyBold">{opt.label}</AppText>
                        <AppText variant="caption" tone="secondary">
                          {opt.hint}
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
              </View>
            </View>
          ) : null}

          {/* Passo 3: Nome fácil + sugestões rápidas */}
          <View style={styles.section}>
            <AppText variant="bodyBold">
              {isEditing ? 'Nome da conta ou gasto' : '3. Como quer chamar?'}
            </AppText>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder={
                kind === 'income'
                  ? 'Ex: Salário do mês'
                  : 'Ex: Conta de Luz, Aluguel, Mercado...'
              }
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                  color: theme.text,
                },
              ]}
            />
            {!isEditing ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsRow}
              >
                {activeTypeMeta.suggestions.map((sug) => (
                  <Pressable
                    key={sug}
                    onPress={() => setTitle(sug)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor:
                          title === sug ? theme.primarySoft : theme.surface,
                        borderColor:
                          title === sug ? theme.primary : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="captionBold">{sug}</AppText>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}
          </View>

          {/* Passo 4: Valor */}
          <View style={styles.section}>
            <AppText variant="bodyBold">
              {kind === 'income' ? 'Quanto entrou?' : 'Qual é o valor?'}
            </AppText>
            <View
              style={[
                styles.moneyBox,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <AppText variant="h2" tone="secondary">
                R$
              </AppText>
              <TextInput
                value={amountText}
                onChangeText={setAmountText}
                keyboardType="decimal-pad"
                placeholder="0,00"
                placeholderTextColor={theme.textMuted}
                style={[styles.moneyInput, { color: theme.text }]}
              />
            </View>
            <View style={styles.chipsRow}>
              {[10, 20, 50, 100].map((val) => (
                <Pressable
                  key={val}
                  onPress={() => handleQuickAddAmount(val)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <AppText variant="captionBold" tone="primary">
                    + R$ {val}
                  </AppText>
                </Pressable>
              ))}
            </View>
          </View>

          {/* Se for Cartão de Crédito: escolher cartão e parcelas */}
          {!isEditing && kind === 'expense' && expenseType === 'card' ? (
            <View
              style={[
                styles.cardSection,
                {
                  backgroundColor: theme.cardAccentSoft,
                  borderColor: theme.cardAccent,
                },
              ]}
            >
              <AppText variant="bodyBold" style={{ color: theme.cardAccent }}>
                Qual cartão você usou?
              </AppText>

              {cards.length === 0 ? (
                <View style={{ gap: 10 }}>
                  <AppText variant="caption" tone="secondary">
                    Você ainda não cadastrou nenhum cartão. Leva só 10 segundos!
                  </AppText>
                  {onRequestNewCard ? (
                    <AppButton
                      label="Cadastrar meu primeiro cartão"
                      icon="card-outline"
                      compact
                      onPress={() => {
                        onClose();
                        onRequestNewCard();
                      }}
                    />
                  ) : null}
                </View>
              ) : (
                <>
                  <View style={styles.chipsRow}>
                    {cards.map((c) => {
                      const active = c.id === cardId;
                      return (
                        <Pressable
                          key={c.id}
                          onPress={() => setCardId(c.id)}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? c.color : theme.surface,
                              borderColor: active ? c.color : theme.border,
                            },
                          ]}
                        >
                          <AppText
                            variant="captionBold"
                            style={{ color: active ? '#FFFFFF' : theme.text }}
                          >
                            {c.name}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>

                  <AppText variant="bodyBold" style={{ marginTop: 6 }}>
                    Foi em quantas vezes (parcelas)?
                  </AppText>
                  <View style={styles.chipsRow}>
                    {[1, 2, 3, 4, 6, 10, 12].map((n) => {
                      const active = installments === n;
                      return (
                        <Pressable
                          key={n}
                          onPress={() => setInstallments(n)}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active
                                ? theme.cardAccent
                                : theme.surface,
                              borderColor: active
                                ? theme.cardAccent
                                : theme.border,
                            },
                          ]}
                        >
                          <AppText
                            variant="captionBold"
                            style={{ color: active ? '#FFFFFF' : theme.text }}
                          >
                            {n === 1 ? 'À vista (1x)' : `${n}x`}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>

                  {cardPreviewText ? (
                    <AppText variant="captionBold" style={{ color: theme.cardAccent }}>
                      {cardPreviewText}
                    </AppText>
                  ) : null}
                </>
              )}
            </View>
          ) : null}

          {/* Passo 5: Data / Dia de vencimento */}
          <View style={styles.section}>
            <AppText variant="bodyBold">
              {kind === 'income'
                ? 'Que dia esse dinheiro cai?'
                : expenseType === 'card'
                ? 'Que dia você fez a compra?'
                : 'Qual é o dia do vencimento?'}
            </AppText>

            <View style={styles.dateRow}>
              <View style={{ flex: 1, gap: 4 }}>
                <AppText variant="caption" tone="secondary">
                  Dia do mês (1 a 31):
                </AppText>
                <TextInput
                  value={dayText}
                  onChangeText={handleDayInput}
                  keyboardType="number-pad"
                  maxLength={2}
                  style={[
                    styles.dayInput,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                      color: theme.text,
                    },
                  ]}
                />
              </View>
              <View
                style={[
                  styles.datePreviewBox,
                  {
                    backgroundColor: theme.surfaceSubtle,
                    borderColor: theme.border,
                  },
                ]}
              >
                <AppText variant="caption" tone="secondary">
                  Data escolhida:
                </AppText>
                <AppText variant="bodyBold">
                  {formatDateWithYearBr(dueDate)}
                </AppText>
              </View>
            </View>

            <View style={styles.chipsRow}>
              <Pressable
                onPress={() => handlePickTodayOrTomorrow(0)}
                style={[styles.chip, { backgroundColor: theme.surface, borderColor: theme.border }]}
              >
                <AppText variant="captionBold">Hoje</AppText>
              </Pressable>
              <Pressable
                onPress={() => handlePickTodayOrTomorrow(1)}
                style={[styles.chip, { backgroundColor: theme.surface, borderColor: theme.border }]}
              >
                <AppText variant="captionBold">Amanhã</AppText>
              </Pressable>
              {[5, 10, 15, 20, 25].map((d) => (
                <Pressable
                  key={d}
                  onPress={() => handlePickPresetDay(d)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor:
                        Number(dayText) === d ? theme.primarySoft : theme.surface,
                      borderColor:
                        Number(dayText) === d ? theme.primary : theme.border,
                    },
                  ]}
                >
                  <AppText variant="captionBold">Dia {d}</AppText>
                </Pressable>
              ))}
            </View>
          </View>

          {/* Categoria simples */}
          <View style={styles.section}>
            <AppText variant="bodyBold">Categoria (opcional)</AppText>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsRow}
            >
              {availableCategories.map((catId) => {
                const meta = CATEGORIES[catId];
                const active = category === catId;
                return (
                  <Pressable
                    key={catId}
                    onPress={() => setCategory(catId)}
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
                    <Ionicons
                      name={meta.icon as keyof typeof Ionicons.glyphMap}
                      size={15}
                      color={active ? theme.primaryDark : meta.color}
                    />
                    <AppText variant="captionBold">{meta.label}</AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Switches amigáveis */}
          <View
            style={[
              styles.switchCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            {!isEditing && !(kind === 'expense' && expenseType === 'card') ? (
              <View style={styles.switchRow}>
                <View style={styles.flex}>
                  <AppText variant="bodyBold">Repetir todo mês?</AppText>
                  <AppText variant="caption" tone="secondary">
                    O app já cria automaticamente nos próximos meses para você
                  </AppText>
                </View>
                <Switch
                  value={isMonthly}
                  onValueChange={setIsMonthly}
                  trackColor={{ false: theme.borderStrong, true: theme.primary }}
                />
              </View>
            ) : null}

            <View style={styles.switchRow}>
              <View style={styles.flex}>
                <AppText variant="bodyBold">
                  {kind === 'income' ? 'Já caiu na sua conta?' : 'Já foi paga?'}
                </AppText>
                <AppText variant="caption" tone="secondary">
                  {kind === 'income'
                    ? 'Marque se o dinheiro já está com você hoje'
                    : 'Se marcar que já pagou, não te cobramos lembrete'}
                </AppText>
              </View>
              <Switch
                value={isPaid}
                onValueChange={(value) => {
                  setIsPaid(value);
                  if (!value) setPaidWithCard(false);
                }}
                trackColor={{ false: theme.borderStrong, true: theme.primary }}
              />
            </View>

            {!isEditing &&
            kind === 'expense' &&
            isPaid &&
            expenseType !== 'card' ? (
              <View style={styles.switchRow}>
                <View style={styles.flex}>
                  <AppText variant="bodyBold">Paguei no cartão de crédito?</AppText>
                  <AppText variant="caption" tone="secondary">
                    Ex.: boleto no Nubank/PicPay — a conta fica paga e o valor
                    vai para a fatura, sem contar duas vezes
                  </AppText>
                </View>
                <Switch
                  value={paidWithCard}
                  onValueChange={(value) => {
                    setPaidWithCard(value);
                    if (value && !cardId && cards[0]) setCardId(cards[0].id);
                  }}
                  trackColor={{ false: theme.borderStrong, true: theme.cardAccent }}
                />
              </View>
            ) : null}

            {!isEditing &&
            kind === 'expense' &&
            isPaid &&
            paidWithCard &&
            expenseType !== 'card' ? (
              <View
                style={[
                  styles.cardSection,
                  {
                    backgroundColor: theme.cardAccentSoft,
                    borderColor: theme.cardAccent,
                  },
                ]}
              >
                <AppText variant="bodyBold" style={{ color: theme.cardAccent }}>
                  Qual cartão usou para pagar?
                </AppText>
                {cards.length === 0 ? (
                  <View style={{ gap: 10 }}>
                    <AppText variant="caption" tone="secondary">
                      Cadastre um cartão para lançar na fatura.
                    </AppText>
                    {onRequestNewCard ? (
                      <AppButton
                        label="Cadastrar cartão"
                        icon="card-outline"
                        compact
                        onPress={() => {
                          onClose();
                          onRequestNewCard();
                        }}
                      />
                    ) : null}
                  </View>
                ) : (
                  <>
                    <View style={styles.chipsRow}>
                      {cards.map((c) => {
                        const active = c.id === cardId;
                        return (
                          <Pressable
                            key={c.id}
                            onPress={() => setCardId(c.id)}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: active ? c.color : theme.surface,
                                borderColor: active ? c.color : theme.border,
                              },
                            ]}
                          >
                            <AppText
                              variant="captionBold"
                              style={{ color: active ? '#FFFFFF' : theme.text }}
                            >
                              {c.name}
                            </AppText>
                          </Pressable>
                        );
                      })}
                    </View>
                    <AppText variant="bodyBold" style={{ marginTop: 6 }}>
                      À vista ou parcelado?
                    </AppText>
                    <View style={styles.chipsRow}>
                      {[1, 2, 3, 4, 6, 10, 12].map((n) => {
                        const active = installments === n;
                        return (
                          <Pressable
                            key={n}
                            onPress={() => setInstallments(n)}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: active
                                  ? theme.cardAccent
                                  : theme.surface,
                                borderColor: active
                                  ? theme.cardAccent
                                  : theme.border,
                              },
                            ]}
                          >
                            <AppText
                              variant="captionBold"
                              style={{ color: active ? '#FFFFFF' : theme.text }}
                            >
                              {n === 1 ? 'À vista' : `${n}x`}
                            </AppText>
                          </Pressable>
                        );
                      })}
                    </View>
                  </>
                )}
              </View>
            ) : null}

            {!isEditing && kind === 'expense' && !isPaid && expenseType !== 'card' ? (
              <View style={styles.switchRow}>
                <View style={styles.flex}>
                  <AppText variant="bodyBold">
                    Colocar na Agenda do celular?
                  </AppText>
                  <AppText variant="caption" tone="secondary">
                    Salva um alarme no seu Google Agenda / Calendário
                  </AppText>
                </View>
                <Switch
                  value={addToCalendar}
                  onValueChange={setAddToCalendar}
                  trackColor={{ false: theme.borderStrong, true: theme.primary }}
                />
              </View>
            ) : null}

            {isEditing && editingEntry?.recurringId ? (
              <View style={styles.switchRow}>
                <View style={styles.flex}>
                  <AppText variant="bodyBold">
                    Mudar também os próximos meses?
                  </AppText>
                  <AppText variant="caption" tone="secondary">
                    Desligue se quiser ajustar o valor apenas neste mês
                  </AppText>
                </View>
                <Switch
                  value={updateFutureRecurring}
                  onValueChange={setUpdateFutureRecurring}
                  trackColor={{ false: theme.borderStrong, true: theme.primary }}
                />
              </View>
            ) : null}
          </View>

          {/* Observação */}
          <View style={styles.section}>
            <AppText variant="bodyBold">Alguma observação? (opcional)</AppText>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Ex: Pagar no Pix para Dona Maria"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                  color: theme.text,
                },
              ]}
            />
          </View>
        </ScrollView>

        <View
          style={[
            styles.footer,
            { backgroundColor: theme.surface, borderTopColor: theme.border },
          ]}
        >
          <AppButton
            label={isEditing ? 'Salvar alterações' : 'Salvar agora'}
            icon="checkmark-circle"
            loading={saving}
            onPress={handleSave}
          />
        </View>
      </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  closeBtn: {
    padding: 4,
  },
  body: {
    padding: Spacing.three,
    gap: 20,
    paddingBottom: 32,
  },
  section: {
    gap: 8,
  },
  kindRow: {
    flexDirection: 'row',
    gap: 10,
  },
  kindCard: {
    flex: 1,
    borderRadius: Radius.lg,
    borderWidth: 2,
    padding: 14,
    gap: 6,
  },
  typeList: {
    gap: 8,
  },
  typeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    borderRadius: Radius.md,
    padding: 12,
  },
  typeIcon: {
    width: 38,
    height: 38,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    minHeight: 48,
  },
  moneyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    minHeight: 58,
  },
  moneyInput: {
    flex: 1,
    fontSize: 26,
    fontWeight: '700',
    paddingVertical: 10,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  cardSection: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: 14,
    gap: 10,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 12,
  },
  dayInput: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    minHeight: 48,
  },
  datePreviewBox: {
    flex: 2,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 48,
    justifyContent: 'center',
  },
  switchCard: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: 14,
    gap: 16,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  footer: {
    padding: Spacing.three,
    borderTopWidth: 1,
  },
});
