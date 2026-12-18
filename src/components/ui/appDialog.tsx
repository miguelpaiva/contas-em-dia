import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Radius, Spacing } from '@/constants/theme';
import { useFinance } from '@/context/FinanceContext';

import { AppButton } from './AppButton';
import { AppText } from './AppText';

export type AppDialogButton = {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
};

type DialogRequest = {
  id: number;
  title: string;
  message?: string;
  buttons: AppDialogButton[];
};

let pushDialog: ((request: Omit<DialogRequest, 'id'>) => void) | null = null;
const pending: Array<Omit<DialogRequest, 'id'>> = [];
let nextId = 1;

export function appAlert(
  title: string,
  message?: string,
  buttons?: AppDialogButton[]
) {
  const request = {
    title,
    message,
    buttons:
      buttons && buttons.length > 0
        ? buttons
        : [{ text: 'OK', style: 'default' as const }],
  };
  if (pushDialog) {
    pushDialog(request);
    return;
  }
  pending.push(request);
}

export function AppDialogHost() {
  const { theme } = useFinance();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [queue, setQueue] = useState<DialogRequest[]>([]);
  const current = queue[0] ?? null;
  const centered = width >= 720;

  useEffect(() => {
    pushDialog = (request) => {
      setQueue((items) => [...items, { ...request, id: nextId++ }]);
    };
    if (pending.length > 0) {
      const queued = pending.splice(0, pending.length);
      setQueue((items) => [
        ...items,
        ...queued.map((request) => ({ ...request, id: nextId++ })),
      ]);
    }
    return () => {
      pushDialog = null;
    };
  }, []);

  if (!current) return null;

  const actions = current.buttons.filter((button) => button.style !== 'cancel');
  const cancels = current.buttons.filter((button) => button.style === 'cancel');

  const dismiss = (button?: AppDialogButton) => {
    setQueue((items) => items.slice(1));
    button?.onPress?.();
  };

  const dismissFromBackdrop = () => {
    const cancel = cancels[0];
    if (cancel) {
      dismiss(cancel);
      return;
    }
    dismiss();
  };

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={dismissFromBackdrop}
    >
      <View
        style={[
          styles.backdrop,
          centered ? styles.backdropCentered : null,
        ]}
      >
        <Pressable
          style={styles.backdropTap}
          onPress={dismissFromBackdrop}
          accessibilityLabel="Fechar"
        />
        <View
          style={[
            styles.sheetWrap,
            centered ? styles.sheetWrapCentered : null,
            { paddingBottom: centered ? 0 : Math.max(insets.bottom, 12) },
          ]}
        >
          <View
            style={[
              styles.sheet,
              centered ? styles.sheetCentered : styles.sheetDocked,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
              },
            ]}
          >
            {centered ? null : (
              <View
                style={[styles.handle, { backgroundColor: theme.borderStrong }]}
              />
            )}
            <AppText variant="h2">{current.title}</AppText>
            {current.message ? (
              <ScrollView
                style={styles.messageScroll}
                contentContainerStyle={styles.messageContent}
                bounces={false}
              >
                <AppText variant="body" tone="secondary">
                  {current.message}
                </AppText>
              </ScrollView>
            ) : null}
            <View style={styles.actions}>
              {actions.map((button, index) => (
                <AppButton
                  key={`${current.id}-action-${index}`}
                  label={button.text}
                  icon={button.icon}
                  variant={
                    button.style === 'destructive'
                      ? 'danger'
                      : actions.length > 1
                        ? 'secondary'
                        : 'primary'
                  }
                  numberOfLines={2}
                  onPress={() => dismiss(button)}
                />
              ))}
              {cancels.map((button, index) => (
                <AppButton
                  key={`${current.id}-cancel-${index}`}
                  label={button.text}
                  icon={button.icon}
                  variant="outline"
                  numberOfLines={2}
                  onPress={() => dismiss(button)}
                />
              ))}
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  backdropCentered: {
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
  },
  backdropTap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  sheetWrap: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    zIndex: 1,
  },
  sheetWrapCentered: {
    paddingHorizontal: 0,
  },
  sheet: {
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.three,
    gap: 10,
  },
  sheetDocked: {
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    borderBottomWidth: 0,
    paddingTop: 8,
  },
  sheetCentered: {
    borderRadius: Radius.xl,
    paddingTop: Spacing.four,
  },
  handle: {
    width: 44,
    height: 5,
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 6,
  },
  messageScroll: {
    maxHeight: 220,
  },
  messageContent: {
    paddingBottom: 2,
  },
  actions: {
    gap: 8,
    marginTop: 6,
  },
});
