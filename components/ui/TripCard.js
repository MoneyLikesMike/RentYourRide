import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fonts, palette, radius, shadow, useThemeColors } from '../../constants/theme';
import Button from './Button';
import ProgressBar4 from './ProgressBar4';

/**
 * A trip in a list. `size` is "big" (happening now) or "row".
 * Faded trips sit at 50% with the reason underneath.
 */
export default function TripCard({
  size = 'row',
  photo,
  title,
  detail,
  status,
  statusTone = 'solid',
  progress = 0,
  amount,
  note,
  noteTone = 'fill',
  detailColor,
  onPress,
  primary,
  secondary,
  footer,
  titleFont,
  faded = false,
  fadedReason,
  insetPhoto = false,
}) {
  const colors = useThemeColors();
  const source = photoSource(photo);

  if (size === 'big') {
    return (
      <View style={[styles.big, insetPhoto && styles.bigInset, shadow.card, { backgroundColor: colors.surface, opacity: faded ? 0.5 : 1 }]}>
        <View style={[styles.hero, insetPhoto && styles.heroInset]}>
          {source ? (
            <Image source={source} style={[styles.heroImage, insetPhoto && styles.heroImageInset]} />
          ) : (
            <View style={[styles.heroImage, insetPhoto && styles.heroImageInset, styles.heroEmpty]}>
              <Ionicons name="car-sport-outline" size={36} color={palette.teal} />
            </View>
          )}
          {status ? (
            <View
              style={[
                styles.chip,
                statusTone === 'light' && { backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.separator },
              ]}
            >
              {statusTone === 'light' ? <View style={styles.dot} /> : null}
              <Text style={[styles.chipLabel, statusTone === 'light' && { color: colors.textSecondary }]}>{status}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.bigBody}>
          <Text style={[styles.bigTitle, titleFont ? { fontFamily: titleFont, fontSize: 19, lineHeight: 24 } : null, { color: colors.text }]}>{title}</Text>
          {detail ? (
            <Text style={[styles.detail, { color: detailColor || colors.textSecondary }]}>{detail}</Text>
          ) : null}
          <ProgressBar4 current={progress} />
          <View style={styles.actions}>
            {secondary ? (
              <Button label={secondary.label} variant={secondary.variant || 'outline'} onPress={secondary.onPress} style={styles.action} />
            ) : null}
            {primary ? (
              <Button
                label={primary.label}
                variant={primary.variant || 'dark'}
                onPress={primary.onPress}
                style={styles.action}
              />
            ) : null}
          </View>
          {note ? <NotePill label={note} tone={noteTone} /> : null}
          {faded && fadedReason ? (
            <Text style={[styles.reason, { color: colors.textSecondary }]}>{fadedReason}</Text>
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.row, { opacity: faded ? 0.5 : 1 }]}
    >
      {source ? (
        <Image source={source} style={styles.thumb} />
      ) : (
        <View style={[styles.thumb, { backgroundColor: colors.fill }]} />
      )}
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={1}>{title}</Text>
        {detail ? (
          <Text style={[styles.detail, { color: detailColor || colors.textSecondary }]} numberOfLines={2}>{detail}</Text>
        ) : null}
        {note ? <NotePill label={note} tone={noteTone} /> : null}
        {faded && fadedReason ? (
          <Text style={[styles.reason, { color: colors.textSecondary }]} numberOfLines={2}>{fadedReason}</Text>
        ) : null}
        {footer}
      </View>
      {amount ? <Text style={[styles.amount, { color: colors.text }]}>{amount}</Text> : null}
      {status && !amount && !note ? (
        <View style={[styles.rowChip, { backgroundColor: colors.fill }]}>
          <Text style={[styles.rowChipLabel, { color: colors.text }]}>{status}</Text>
        </View>
      ) : null}
      <Text style={[styles.chevron, { color: colors.textTertiary }]}>›</Text>
    </Pressable>
  );
}

function NotePill({ label, tone }) {
  const colors = useThemeColors();
  const background = tone === 'warn' ? palette.yellow : tone === 'mint' ? palette.mint : colors.fill;
  const color = tone === 'warn' ? palette.nightRoad : tone === 'mint' ? palette.deepTeal : colors.textSecondary;
  return (
    <View style={[styles.note, { backgroundColor: background }]}>
      <Text style={[styles.noteLabel, { color }]}>{label}</Text>
    </View>
  );
}

function photoSource(photo) {
  if (!photo) return null;
  if (typeof photo === 'number') return photo;
  if (typeof photo === 'string') return { uri: photo };
  return photo;
}

const styles = StyleSheet.create({
  big: {
    borderRadius: radius.card,
    overflow: 'hidden',
  },
  bigInset: {
    padding: 12,
    overflow: 'visible',
  },
  hero: {
    aspectRatio: 16 / 9,
  },
  heroInset: {
    aspectRatio: undefined,
    height: 170,
    borderRadius: 18,
    overflow: 'hidden',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroImageInset: {
    borderRadius: 18,
  },
  heroEmpty: {
    backgroundColor: palette.mint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    position: 'absolute',
    top: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: palette.teal,
    borderRadius: radius.button,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: palette.teal,
  },
  chipLabel: {
    color: palette.white,
    fontFamily: fonts.heavy,
    fontSize: 13,
  },
  bigBody: {
    padding: 16,
    gap: 10,
  },
  bigTitle: {
    fontFamily: fonts.display,
    fontSize: 22,
    lineHeight: 26,
  },
  detail: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    lineHeight: 18,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  action: {
    flex: 1,
  },
  reason: {
    fontFamily: fonts.semibold,
    fontSize: 13,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  thumb: {
    width: 64,
    height: 64,
    borderRadius: 14,
  },
  note: {
    alignSelf: 'flex-start',
    marginTop: 4,
    borderRadius: radius.button,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  noteLabel: {
    fontFamily: fonts.heavy,
    fontSize: 12,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontFamily: fonts.heavy,
    fontSize: 16,
  },
  amount: {
    fontFamily: fonts.display,
    fontSize: 16,
  },
  rowChip: {
    borderRadius: radius.button,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  rowChipLabel: {
    fontFamily: fonts.heavy,
    fontSize: 12,
  },
  chevron: {
    fontSize: 22,
    lineHeight: 22,
  },
});
