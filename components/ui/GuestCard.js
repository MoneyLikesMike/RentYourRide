import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fonts, palette, radius, useThemeColors } from '../../constants/theme';
import Button from './Button';

/**
 * Guest summary on a booking request or extension request.
 */
export default function GuestCard({
  name,
  initial,
  rating,
  trips,
  joinedYear,
  verified = [],
  message,
  quote,
  metaLine,
  onMessage,
  onProfile,
}) {
  const colors = useThemeColors();
  const letter = initial || (name ? name.charAt(0).toUpperCase() : '?');
  const meta = metaLine || [
    rating != null ? `★ ${rating}` : null,
    trips != null ? `${trips === 1 ? '1 trip' : `${trips} trips`} as a guest` : null,
    joinedYear ? `Joined ${joinedYear}` : null,
  ].filter(Boolean).join(' · ');

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.separator }]}>
      <View style={styles.head}>
        <View style={styles.avatar}>
          <Text style={styles.letter}>{letter}</Text>
        </View>
        <View style={styles.who}>
          <Text style={[styles.name, { color: colors.text }]}>{name}</Text>
          {meta ? <Text style={[styles.meta, { color: colors.textSecondary }]}>{meta}</Text> : null}
        </View>
      </View>
      {verified.length ? (
        <View style={styles.chips}>
          {verified.map((label) => (
            <View key={label} style={[styles.badge, { backgroundColor: colors.tinted }]}>
              <Ionicons name={badgeIcon(label)} size={12} color={palette.teal} />
              <Text style={styles.badgeText}>{label}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {message ? (
        <View style={[styles.bubble, { backgroundColor: colors.fill }]}>
          <Text style={[styles.message, { color: colors.text }]}>{message}</Text>
        </View>
      ) : null}
      {quote ? (
        <View style={styles.quoteBlock}>
          <Text style={[styles.quoteLabel, { color: colors.textSecondary }]}>What hosts say</Text>
          <Text style={[styles.quote, { color: colors.text }]}>{quote}</Text>
        </View>
      ) : null}
      <View style={styles.actions}>
        <Button label="Message" variant="outline" onPress={onMessage} style={styles.action} />
        <Button label="Profile" variant="secondary" onPress={onProfile} style={styles.action} />
      </View>
    </View>
  );
}

function badgeIcon(label) {
  if (/licence/i.test(label)) return 'shield-checkmark';
  if (/phone/i.test(label)) return 'call';
  if (/email/i.test(label)) return 'mail';
  return 'checkmark';
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 14,
    gap: 12,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: palette.mint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letter: {
    fontFamily: fonts.heavy,
    fontSize: 20,
    color: palette.deepTeal,
  },
  who: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontFamily: fonts.heavy,
    fontSize: 18,
  },
  meta: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    lineHeight: 18,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 26,
    paddingHorizontal: 10,
    borderRadius: radius.button,
  },
  badgeText: {
    fontFamily: fonts.heavy,
    fontSize: 12,
    color: palette.teal,
  },
  bubble: {
    borderRadius: 16,
    padding: 12,
  },
  message: {
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 21,
  },
  quoteBlock: {
    gap: 2,
  },
  quoteLabel: {
    fontFamily: fonts.heavy,
    fontSize: 12,
  },
  quote: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    lineHeight: 19,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  action: {
    flex: 1,
  },
});
