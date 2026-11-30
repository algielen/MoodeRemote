import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { useMoodeClient } from '../../hooks/useMoode';
import { colors } from '../../theme';

/**
 * Full moOde web UI inside a WebView, used to browse the library and pick
 * media (playlists, albums, radio). Shares the moOde web session.
 */
export default function BrowseScreen() {
  const insets = useSafeAreaInsets();
  const client = useMoodeClient();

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
              Could not load {client.baseUrl} ({errorName}). Check the base URL in Settings —
              Android often cannot resolve .local names, use the IP address instead.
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
});
