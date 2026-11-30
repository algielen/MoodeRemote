import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { WebView } from 'react-native-webview';

import { useMoodeClient } from '../../hooks/useMoode';
import { colors, spacing } from '../../theme';

/**
 * Full moOde web UI inside a WebView, used to browse the library and pick
 * media (playlists, albums, radio). Shares the moOde web session.
 */
export default function BrowseScreen() {
  const insets = useSafeAreaInsets();
  const client = useMoodeClient();

  if (!client) {
    return (
      <View style={[styles.screen, styles.empty, { paddingTop: insets.top }]}>
        <Text style={styles.loadingText}>Set the moOde address first.</Text>
        <Pressable style={styles.button} onPress={() => router.push('/settings')}>
          <Text style={styles.buttonText}>Open Settings</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <WebView
        source={{ uri: client.baseUrl }}
        style={styles.webview}
        originWhitelist={[`${client.baseUrl}/*`]}
        javaScriptEnabled
        domStorageEnabled
        sharedCookiesEnabled
        startInLoadingState
        allowsBackForwardNavigationGestures
        renderLoading={() => (
          <View style={styles.loading}>
            <ActivityIndicator size="large" color={colors.accent} />
            <Text style={styles.loadingText}>Loading {client.baseUrl} …</Text>
          </View>
        )}
        renderError={(errorName) => (
          <View style={styles.loading}>
            <Text style={styles.loadingText}>
              Could not load {client.baseUrl} ({errorName}). Check the address in Settings.
            </Text>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  webview: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loading: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: colors.background,
    padding: 24,
  },
  loadingText: {
    color: colors.textMuted,
    fontSize: 14,
    textAlign: 'center',
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  button: {
    backgroundColor: colors.accent,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  buttonText: {
    color: colors.accentContrast,
    fontWeight: '600',
  },
});
