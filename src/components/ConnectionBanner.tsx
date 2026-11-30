import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../theme';

export function ConnectionBanner({ error, baseUrl }: { error: unknown; baseUrl: string }) {
  if (!error) return null;
  const message = error instanceof Error ? error.message : String(error);
  return (
    <View style={styles.banner}>
      <Text style={styles.text}>
        Cannot reach moOde at {baseUrl} — {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.danger,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
  },
  text: {
    color: colors.accentContrast,
    fontSize: 13,
  },
});
