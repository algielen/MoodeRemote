import { Ionicons } from '@expo/vector-icons';

import { StyleSheet, View } from 'react-native';

import type { ConnectionState } from '../hooks/useMoode';

import { colors } from '../theme';

export type { ConnectionState };

/**
 * Always-rendered connection indicator (fixed-size box, so showing/hiding the
 * state never shifts the layout). The error detail is kept in the
 * accessibility label.
 */
export function ConnectionStatusIcon({
  state,
  baseUrl,
  error,
}: {
  state: ConnectionState;
  baseUrl: string;
  error?: unknown;
}) {
  const iconName =
    state === 'online' ? 'cloud-done-outline' : state === 'offline' ? 'cloud-offline-outline' : 'cloud-outline';
  const color = state === 'online' ? colors.success : state === 'offline' ? colors.danger : colors.textMuted;
  const message = error instanceof Error ? error.message : error ? String(error) : undefined;
  const label =
    state === 'offline'
      ? `Cannot reach moOde at ${baseUrl}${message ? ` — ${message}` : ''}`
      : state === 'online'
        ? `Connected to moOde at ${baseUrl}`
        : `Connecting to moOde at ${baseUrl}…`;
  return (
    <View style={styles.box} accessibilityRole="image" accessibilityLabel={label}>
      <Ionicons name={iconName} size={18} color={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
