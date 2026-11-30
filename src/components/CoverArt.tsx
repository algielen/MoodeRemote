import { Ionicons } from '@expo/vector-icons';
import { Image, StyleSheet, View } from 'react-native';

import { colors } from '../theme';

export function CoverArt({ url, title }: { url?: string; title?: string }) {
  if (!url) {
    return (
      <View style={[styles.cover, styles.placeholder]}>
        <Ionicons name="musical-notes" size={72} color={colors.textMuted} />
      </View>
    );
  }
  return (
    <Image
      source={{ uri: url }}
      style={styles.cover}
      resizeMode="cover"
      accessibilityLabel={title ? `Cover art for ${title}` : 'Cover art'}
    />
  );
}

const styles = StyleSheet.create({
  cover: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 12,
    backgroundColor: colors.surfaceAlt,
  },
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
