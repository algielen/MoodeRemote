import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import type { PlaybackState } from '../api/schemas';
import { colors } from '../theme';

interface TransportControlsProps {
  state: PlaybackState;
  pending: boolean;
  onToggle: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onStop: () => void;
}

export function TransportControls({
  state,
  pending,
  onToggle,
  onPrevious,
  onNext,
  onStop,
}: TransportControlsProps) {
  const playing = state === 'play';
  return (
    <View style={styles.row}>
      <Pressable
        style={styles.button}
        onPress={onPrevious}
        disabled={pending}
        accessibilityLabel="Previous"
      >
        <Ionicons name="play-skip-back" size={26} color={colors.text} />
      </Pressable>
      <Pressable
        style={[styles.button, styles.playButton]}
        onPress={onToggle}
        disabled={pending}
        accessibilityLabel={playing ? 'Pause' : 'Play'}
      >
        <Ionicons name={playing ? 'pause' : 'play'} size={34} color={colors.accentContrast} />
      </Pressable>
      <Pressable
        style={styles.button}
        onPress={onNext}
        disabled={pending}
        accessibilityLabel="Next"
      >
        <Ionicons name="play-skip-forward" size={26} color={colors.text} />
      </Pressable>
      <Pressable
        style={styles.button}
        onPress={onStop}
        disabled={pending}
        accessibilityLabel="Stop"
      >
        <Ionicons name="stop" size={24} color={colors.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 28,
  },
  button: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
  },
  playButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.accent,
  },
});
