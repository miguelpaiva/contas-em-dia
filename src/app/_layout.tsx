import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { Image, View } from 'react-native';

import AppTabs from '@/components/app-tabs';
import { FinanceProvider, useFinance } from '@/context/FinanceContext';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

function RootContent() {
  const { ready, theme } = useFinance();

  useEffect(() => {
    if (ready) {
      SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [ready]);

  if (!ready) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.isDark ? '#0D1411' : '#E6F7F1',
        }}
      >
        <Image
          source={
            theme.isDark
              ? require('../../assets/images/splash-icon-dark.png')
              : require('../../assets/images/splash-icon.png')
          }
          style={{ width: 120, height: 120 }}
          resizeMode="contain"
        />
      </View>
    );
  }

  return (
    <ThemeProvider value={theme.isDark ? DarkTheme : DefaultTheme}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <AppTabs />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <FinanceProvider>
      <RootContent />
    </FinanceProvider>
  );
}
