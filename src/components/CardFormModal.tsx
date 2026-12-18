import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { appAlert } from '@/components/ui/appDialog';

import { CARD_COLORS } from '@/constants/categories';
import { Radius, Spacing } from '@/constants/theme';
import { useFinance } from '@/context/FinanceContext';
import type { CreditCard } from '@/types/finance';
import {
  formatCentsForInput,
  parseBrazilianCurrencyToCents,
} from '@/utils/format';

import { AppButton } from './ui/AppButton';
import { AppText } from './ui/AppText';

interface CardFormModalProps {
  visible: boolean;
  editingCard?: CreditCard | null;
  onClose: () => void;
}

export function CardFormModal({
  visible,
  editingCard,
  onClose,
}: CardFormModalProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      {visible ? (
        <CardFormContent
          key={editingCard?.id ?? 'new-card'}
          editingCard={editingCard}
          onClose={onClose}
        />
      ) : null}
    </Modal>
  );
}

function CardFormContent({
  editingCard,
  onClose,
}: Omit<CardFormModalProps, 'visible'>) {
  const { theme, saveCard, deleteCard } = useFinance();

  const [name, setName] = useState(() => editingCard?.name ?? '');
  const [color, setColor] = useState<string>(
    () => editingCard?.color ?? CARD_COLORS[0].hex
  );
  const [closingDay, setClosingDay] = useState(() =>
    editingCard ? String(editingCard.closingDay) : '3'
  );
  const [dueDay, setDueDay] = useState(() =>
    editingCard ? String(editingCard.dueDay) : '10'
  );
  const [limitText, setLimitText] = useState(() =>
    editingCard?.limitCents ? formatCentsForInput(editingCard.limitCents) : ''
  );
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!name.trim()) {
      appAlert(
        'Falta o nome do cartão',
        'Ex: Nubank, Caixa, Itaú, Cartão da Loja...'
      );
      return;
    }

    const cDay = Number(closingDay);
    const dDay = Number(dueDay);
    if (!cDay || cDay < 1 || cDay > 31 || !dDay || dDay < 1 || dDay > 31) {
      appAlert(
        'Dia inválido',
        'Informe um dia entre 1 e 31 para o fechamento e para o vencimento.'
      );
      return;
    }

    const parsedLimit = limitText.trim()
      ? parseBrazilianCurrencyToCents(limitText)
      : null;

    setSaving(true);
    try {
      await saveCard({
        id: editingCard?.id,
        name: name.trim(),
        color,
        closingDay: cDay,
        dueDay: dDay,
        limitCents: parsedLimit,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!editingCard) return;
    appAlert(
      'Excluir cartão?',
      `Quer remover "${editingCard.name}" da sua lista de cartões?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: async () => {
            await deleteCard(editingCard.id);
            onClose();
          },
        },
      ]
    );
  };

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
        <View
          style={[
            styles.header,
            { backgroundColor: theme.surface, borderBottomColor: theme.border },
          ]}
        >
          <AppText variant="h2">
            {editingCard ? 'Editar cartão' : 'Cadastrar cartão de crédito'}
          </AppText>
          <Pressable onPress={onClose} hitSlop={8}>
            <Ionicons name="close" size={24} color={theme.text} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <View style={styles.field}>
            <AppText variant="bodyBold">Nome do cartão</AppText>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Ex: Nubank, Caixa, Itaú, Mercado Pago..."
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
            <View style={styles.chipsRow}>
              {['Nubank', 'Caixa', 'Itaú', 'Santander', 'Banco do Brasil', 'Inter'].map(
                (sug) => (
                  <Pressable
                    key={sug}
                    onPress={() => setName(sug)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor:
                          name === sug ? theme.primarySoft : theme.surface,
                        borderColor:
                          name === sug ? theme.primary : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="captionBold">{sug}</AppText>
                  </Pressable>
                )
              )}
            </View>
          </View>

          <View style={styles.field}>
            <AppText variant="bodyBold">Cor para identificar fácil</AppText>
            <View style={styles.colorsRow}>
              {CARD_COLORS.map((c) => {
                const selected = color === c.hex;
                return (
                  <Pressable
                    key={c.hex}
                    onPress={() => setColor(c.hex)}
                    style={[
                      styles.colorDot,
                      {
                        backgroundColor: c.hex,
                        borderWidth: selected ? 3 : 0,
                        borderColor: theme.text,
                      },
                    ]}
                  >
                    {selected ? (
                      <Ionicons name="checkmark" size={18} color="#FFFFFF" />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View
            style={[
              styles.explainCard,
              { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
            ]}
          >
            <AppText variant="captionBold">Como funcionam os dias?</AppText>
            <AppText variant="caption" tone="secondary">
              • Dia que fecha: é o dia que a fatura fecha (compras depois desse dia vão para o mês seguinte).{'\n'}
              • Dia que vence: é o último dia para pagar a fatura sem juros.
            </AppText>
          </View>

          <View style={styles.twoCols}>
            <View style={styles.colField}>
              <AppText variant="bodyBold">Dia que fecha</AppText>
              <TextInput
                value={closingDay}
                onChangeText={(t) => setClosingDay(t.replace(/\D/g, '').slice(0, 2))}
                keyboardType="number-pad"
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    color: theme.text,
                    textAlign: 'center',
                  },
                ]}
              />
            </View>

            <View style={styles.colField}>
              <AppText variant="bodyBold">Dia que vence</AppText>
              <TextInput
                value={dueDay}
                onChangeText={(t) => setDueDay(t.replace(/\D/g, '').slice(0, 2))}
                keyboardType="number-pad"
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    color: theme.text,
                    textAlign: 'center',
                  },
                ]}
              />
            </View>
          </View>

          <View style={styles.field}>
            <AppText variant="bodyBold">Limite do cartão (opcional)</AppText>
            <TextInput
              value={limitText}
              onChangeText={setLimitText}
              keyboardType="decimal-pad"
              placeholder="Ex: 2000,00"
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

          {editingCard ? (
            <AppButton
              label="Excluir este cartão"
              icon="trash-outline"
              variant="danger"
              onPress={handleDelete}
            />
          ) : null}
        </ScrollView>

        <View
          style={[
            styles.footer,
            { backgroundColor: theme.surface, borderTopColor: theme.border },
          ]}
        >
          <AppButton
            label={editingCard ? 'Salvar cartão' : 'Cadastrar cartão'}
            icon="checkmark-circle"
            loading={saving}
            onPress={handleSave}
          />
        </View>
      </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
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
  body: {
    padding: Spacing.three,
    gap: 18,
    paddingBottom: 32,
  },
  field: {
    gap: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    minHeight: 48,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  colorsRow: {
    flexDirection: 'row',
    gap: 12,
    flexWrap: 'wrap',
  },
  colorDot: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  explainCard: {
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: 12,
    gap: 4,
  },
  twoCols: {
    flexDirection: 'row',
    gap: 12,
  },
  colField: {
    flex: 1,
    gap: 8,
  },
  footer: {
    padding: Spacing.three,
    borderTopWidth: 1,
  },
});
