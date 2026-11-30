import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useAndroidNotificationPermission } from '../hooks/useAndroidNotificationPermission';
import { MediaBridgeProvider } from '../media/MediaBridgeProvider';

import { useSettings } from '../store/settings';
import { colors } from '../theme';

/** Sends the user to Settings on first start, until a moOde address is saved. */
function FirstRunGuard() {
  const baseUrl = useSettings((s) => s.baseUrl);
  useEffect(() => {
    if (baseUrl == null) {
      router.replace('/settings');
    }
  }, [baseUrl]);
  return null;
}

export default function RootLayout() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: 1, networkMode: 'always' },
        },
      }),
  );
  useAndroidNotificationPermission();

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <MediaBridgeProvider>
          <FirstRunGuard />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.background },
            }}
          />
          <StatusBar style="light" />
        </MediaBridgeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
