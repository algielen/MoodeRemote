import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../theme';
import { Slider } from './Slider';

interface VolumeControlProps {
  volume?: number;
  muted: boolean;
  onCommit: (volume: number) => void;
  onToggleMute: () => void;
}

export function VolumeControl({ volume, muted, onCommit, onToggleMute }: VolumeControlProps) {
  const v = volume ?? 0;
  const icon = muted || v === 0 ? 'volume-mute' : v < 50 ? 'volume-low' : 'volume-high';
  return (
    <View style={styles.container}>
      <Pressable
        onPress={onToggleMute}
        accessibilityLabel={muted ? 'Unmute' : 'Mute'}
        style={styles.muteButton}
      >
        <Ionicons name={icon} size={22} color={colors.textMuted} />
      </Pressable>
      <View style={styles.sliderWrap}>
        <Slider
          value={muted ? 0 : v}
          max={100}
          onCommit={onCommit}
          accessibilityLabel="Volume"
        />
      </View>
      <Text style={styles.volumeText}>{muted ? 'Muted' : `${v}`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    width: '100%',
  },
  muteButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sliderWrap: {
    flex: 1,
  },
  volumeText: {
    width: 44,
    textAlign: 'right',
    color: colors.textMuted,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
});
