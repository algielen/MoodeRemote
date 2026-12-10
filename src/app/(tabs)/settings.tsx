import Constants from 'expo-constants';

import { useEffect, useState } from 'react';

import { router } from 'expo-router';

import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { baseUrlError, createMoodeClient } from '../../api/client';

import {
  DEFAULT_MOODE_HOST,
  discoverMoode,
  moodeUrlFromCandidate,
  resolveHost,
  resolveMoodeUrl,
} from '../../api/discovery';

import { getStatus } from '../../api/moode';

import { useNearbyDevicesPermission } from '../../hooks/useNearbyDevicesPermission';

import { useSettings } from '../../store/settings';

import { colors, spacing } from '../../theme';

const POLL_OPTIONS = [1000, 2000, 5000] as const;

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const baseUrl = useSettings((s) => s.baseUrl);
  const setBaseUrl = useSettings((s) => s.setBaseUrl);
  const pollIntervalMs = useSettings((s) => s.pollIntervalMs);
  const setPollIntervalMs = useSettings((s) => s.setPollIntervalMs);

  const [draft, setDraft] = useState(baseUrl ?? '');
  const [testing, setTesting] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [resultIsError, setResultIsError] = useState(false);

  const { check: checkNearbyDevices, request: requestNearbyDevices } = useNearbyDevicesPermission();

  const showResult = (text: string | null, isError: boolean) => {
    setResult(text);
    setResultIsError(isError);
  };

  const runDiscovery = async (silent: boolean) => {
    setDiscovering(true);
    if (!silent) showResult('Searching for moOde on the network…', false);
    try {
      // Android 13+ needs the NEARBY_WIFI_DEVICES runtime permission for mDNS.
      // Only ask from a user gesture (the Discover button) — at mount time the
      // notification permission dialog is also showing and the two can cancel
      // each other.
      if (!silent) await requestNearbyDevices();
      const found = await discoverMoode(6000);
      let url = moodeUrlFromCandidate(found);
      if (!url) {
        // Service browsing found nothing (some networks filter it): try moOde's
        // default mDNS hostname directly with a raw mDNS query.
        const ip = await resolveHost(DEFAULT_MOODE_HOST, 4000);
        if (ip) url = `http://${ip}`;
      }
      if (url) {
        setDraft(url);
        showResult(`Found moOde at ${url} — press Save to use it.`, false);
      } else if (!silent) {
        showResult(
          'No moOde found via mDNS — allow "nearby devices", check you are on the same network, or enter the IP address manually.',
          true,
        );
      }
    } finally {
      setDiscovering(false);
    }
  };

  // On first start (no address saved yet), try to discover moOde automatically —
  // but only if the nearby-devices permission is already granted, so we never pop
  // a permission dialog on top of the first-run notification dialog.
  useEffect(() => {
    if (baseUrl == null && Platform.OS === 'android') {
      const timer = setTimeout(() => {
        void checkNearbyDevices().then((granted) => {
          if (granted) void runDiscovery(true);
        });
      }, 0);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseUrl]);

  const save = async () => {
    const error = baseUrlError(draft);
    if (error) {
      showResult(error, true);
      return;
    }
    setSaving(true);
    try {
      // A .local (mDNS) name is resolved to an IP now, since Android's own resolver
      // cannot be relied on for .local — the saved URL always uses the IP.
      const resolved = await resolveMoodeUrl(draft);
      if (!resolved) {
        showResult(
          `Could not resolve "${draft}" via mDNS — allow "nearby devices", check you are on the same network, or enter the IP address of your moOde player.`,
          true,
        );
        return;
      }
      const wasConfigured = baseUrl != null;
      setBaseUrl(resolved);
      showResult(resolved === draft.trim() ? null : `Resolved to ${resolved} — saved.`, false);
      if (!wasConfigured) router.replace('/');
    } finally {
      setSaving(false);
    }
  };

  const runTest = async () => {
    const error = baseUrlError(draft);
    if (error) {
      showResult(error, true);
      return;
    }
    setTesting(true);
    showResult(null, false);
    try {
      const target = await resolveMoodeUrl(draft);
      if (!target) {
        showResult(`Could not resolve "${draft}" via mDNS — enter the IP address instead.`, true);
        return;
      }
      // Read-only: MPD `status` via the REST API.
      const status = await getStatus(createMoodeClient(target));
      showResult(`Connected — state: ${status.state}, queue: ${status.playlistLength} item(s)`, false);
    } catch (err) {
      showResult(`Failed: ${err instanceof Error ? err.message : String(err)}`, true);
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
        placeholder="http://192.168.1.50"
        placeholderTextColor={colors.textMuted}
        accessibilityLabel="Moode address input"
      />
      <View style={styles.row}>
        {Platform.OS === 'android' ? (
          <Pressable
            style={[styles.button, styles.secondaryButton]}
            onPress={() => void runDiscovery(false)}
            disabled={discovering}
          >
            <Text style={styles.secondaryButtonText}>{discovering ? 'Searching…' : 'Discover'}</Text>
          </Pressable>
        ) : null}
        <Pressable
          style={[styles.button, styles.primaryButton]}
          onPress={() => void save()}
          disabled={saving}
          accessibilityLabel="Save moode address"
        >
          <Text style={styles.primaryButtonText}>{saving ? 'Saving…' : 'Save'}</Text>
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
      {result ? (
        <Text style={[styles.result, resultIsError && styles.resultError]}>{result}</Text>
      ) : null}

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
        MoodeRemote v{Constants.expoConfig?.version ?? '1.0.0'} — controls{' '}
        {baseUrl ?? 'not configured yet'}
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
  result: {
    color: colors.textMuted,
    fontSize: 13,
  },
  resultError: {
    color: colors.danger,
  },
});
