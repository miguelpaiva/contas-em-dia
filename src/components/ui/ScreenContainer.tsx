import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useFinance } from '@/context/FinanceContext';

interface ScreenContainerProps {
  children: React.ReactNode;
  scroll?: boolean;
  bottomPadding?: number;
  refreshControl?: ScrollViewProps['refreshControl'];
}

export function ScreenContainer({
  children,
  scroll = true,
  bottomPadding = 110,
  refreshControl,
}: ScreenContainerProps) {
  const { theme } = useFinance();

  const inner = (
    <View style={[styles.inner, { maxWidth: MaxContentWidth }]}>{children}</View>
  );

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.safe, { backgroundColor: theme.background }]}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {scroll ? (
          <ScrollView
            style={styles.flex}
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: bottomPadding },
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            refreshControl={refreshControl}
          >
            {inner}
          </ScrollView>
        ) : (
          <View style={[styles.flex, styles.staticContent]}>{inner}</View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    alignItems: 'center',
  },
  staticContent: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    alignItems: 'center',
  },
  inner: {
    width: '100%',
    gap: Spacing.three,
  },
});
