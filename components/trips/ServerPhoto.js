import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { fonts, useThemeColors } from '../../constants/theme';
import { resolveMediaUrl } from '../../utils/mediaUrl';

/** A condition photo from the server. A failed address shows Photo missing. */
export default function ServerPhoto({ uri, style }) {
  const colors = useThemeColors();
  const resolved = resolveMediaUrl(typeof uri === 'string' ? uri : uri?.uri || uri?.url || '');
  const [missing, setMissing] = useState(!resolved);
  if (missing) {
    return (
      <View style={[style, styles.missing, { backgroundColor: colors.fill }]}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>Photo missing</Text>
      </View>
    );
  }
  return (
    <Image
      source={{ uri: resolved }}
      style={style}
      resizeMode="cover"
      onError={() => setMissing(true)}
    />
  );
}

const styles = StyleSheet.create({
  missing: { alignItems: 'center', justifyContent: 'center', padding: 6 },
  label: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16, textAlign: 'center' },
});
