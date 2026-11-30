import { useMemo, useState } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';

import { colors } from '../theme';

export function formatTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const minutes = Math.floor(s / 60);
  return `${minutes}:${String(s % 60).padStart(2, '0')}`;
}

interface SliderProps {
  value: number;
  max: number;
  onCommit: (value: number) => void;
  disabled?: boolean;
  showTimes?: boolean;
  accessibilityLabel: string;
}

/** Minimal drag slider: commits the value when the gesture ends. */
export function Slider({
  value,
  max,
  onCommit,
  disabled = false,
  showTimes = false,
  accessibilityLabel,
}: SliderProps) {
  const [width, setWidth] = useState(0);
  const [dragValue, setDragValue] = useState<number | null>(null);
  const fraction = max > 0 ? Math.min(1, Math.max(0, (dragValue ?? value) / max)) : 0;

  const panResponder = useMemo(() => {
    const valueAt = (x: number): number | undefined => {
      if (width <= 0 || max <= 0) return undefined;
      return Math.min(max, Math.max(0, (x / width) * max));
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => !disabled,
      onMoveShouldSetPanResponder: () => !disabled,
      onPanResponderGrant: (e) => {
        const v = valueAt(e.nativeEvent.locationX);
        if (v !== undefined) setDragValue(v);
      },
      onPanResponderMove: (e) => {
        const v = valueAt(e.nativeEvent.locationX);
        if (v !== undefined) setDragValue(v);
      },
      onPanResponderRelease: (e) => {
        const v = valueAt(e.nativeEvent.locationX);
        setDragValue(null);
        if (v !== undefined) onCommit(v);
      },
      onPanResponderTerminate: () => setDragValue(null),
    });
  }, [disabled, max, onCommit, width]);

  return (
    <View style={styles.container}>
      <View
        style={[styles.track, disabled && styles.trackDisabled]}
        onLayout={(e) => {
          setWidth(e.nativeEvent.layout.width);
        }}
        {...panResponder.panHandlers}
        accessibilityLabel={accessibilityLabel}
      >
        <View style={[styles.fill, { width: `${fraction * 100}%` }]} />
        <View style={[styles.thumb, { left: `${fraction * 100}%` }]} />
      </View>
      {showTimes ? (
        <View style={styles.times}>
          <Text style={styles.timeText}>{formatTime(dragValue ?? value)}</Text>
          <Text style={styles.timeText}>{formatTime(max)}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  track: {
    height: 28,
    justifyContent: 'center',
  },
  trackDisabled: {
    opacity: 0.4,
  },
  fill: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.accent,
  },
  thumb: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    marginLeft: -7,
    backgroundColor: colors.text,
  },
  times: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  timeText: {
    color: colors.textMuted,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
});
