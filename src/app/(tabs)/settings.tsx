import Constants from 'expo-constants';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { createMoodeClient } from '../../api/client';
import { getStatus } from '../../api/moode';
import { useSettings } from '../../store/settings';
import { colors, spacing } from '../../theme';

const POLL_OPTIONS = [1000, 2000, 5000] as const;

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const baseUrl = useSettings((s) => s.baseUrl);
  const setBaseUrl = useSettings((s) => s.setBaseUrl);
  const pollIntervalMs = useSettings((s) => s.pollIntervalMs);
  const setPollIntervalMs = useSettings((s) => s.setPollIntervalMs);

  const [draft, setDraft] = useState(baseUrl);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);

  const runTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      // Read-only: MPD `status` via the REST API.
      const status = await getStatus(createMoodeClient(draft));
      setTestResult(`Connected — state: ${status.state}, queue: ${status.playlistLength} item(s)`);
    } catch (error) {
      setTestResult(`Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setTesting(false);
    }
  };

  return (
    <ScrollView
      style={[styles.screen, { paddingTop: insets.top + spacing.sm }]}
      contentContainerStyle={styles.content}
    >
      <Text style={styles.heading}>moOde instance</Text>
      <Text style={styles.label}>Base URL</Text>
      <TextInput
        style={styles.input}
        value={draft}
        onChangeText={setDraft}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        placeholder="http://moode.local"
        placeholderTextColor={colors.textMuted}
      />
      <Text style={styles.hint}>
        Android often cannot resolve .local (mDNS) names — in that case use the IP address of
        your moOde player, e.g. http://192.168.1.50
      </Text>
      <View style={styles.row}>
        <Pressable
          style={[styles.button, styles.primaryButton]}
          onPress={() => {
            setBaseUrl(draft);
            setTestResult(null);
          }}
        >
          <Text style={styles.primaryButtonText}>Save</Text>
        </Pressable>
        <Pressable
          style={[styles.button, styles.secondaryButton]}
          onPress={runTest}
          disabled={testing}
        >
          <Text style={styles.secondaryButtonText}>
            {testing ? 'Testing…' : 'Test connection (read-only)'}
          </Text>
        </Pressable>
      </View>
      {testResult ? <Text style={styles.testResult}>{testResult}</Text> : null}

      <Text style={styles.heading}>Status polling</Text>
      <View style={styles.row}>
        {POLL_OPTIONS.map((ms) => (
          <Pressable
            key={ms}
            style={[
              styles.button,
              styles.secondaryButton,
              pollIntervalMs === ms && styles.selectedButton,
            ]}
            onPress={() => setPollIntervalMs(ms)}
          >
            <Text
              style={[styles.secondaryButtonText, pollIntervalMs === ms && styles.selectedText]}
            >
              {ms / 1000}s
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.heading}>About</Text>
      <Text style={styles.hint}>
        MoodeRemote v{Constants.expoConfig?.version ?? '1.0.0'} — controls {baseUrl}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.sm,
  },
  heading: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
    marginTop: spacing.md,
  },
  label: {
    color: colors.textMuted,
    fontSize: 13,
  },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 15,
  },
  hint: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  button: {
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  primaryButton: {
    backgroundColor: colors.accent,
  },
  primaryButtonText: {
    color: colors.accentContrast,
    fontWeight: '600',
  },
  secondaryButton: {
    backgroundColor: colors.surfaceAlt,
  },
  secondaryButtonText: {
    color: colors.text,
  },
  selectedButton: {
    borderColor: colors.accent,
    borderWidth: 1,
  },
  selectedText: {
    color: colors.accent,
    fontWeight: '600',
  },
  testResult: {
    color: colors.textMuted,
    fontSize: 13,
  },
});
