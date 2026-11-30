import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useAndroidNotificationPermission } from '../hooks/useAndroidNotificationPermission';
import { MediaBridgeProvider } from '../media/MediaBridgeProvider';
import { colors } from '../theme';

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
