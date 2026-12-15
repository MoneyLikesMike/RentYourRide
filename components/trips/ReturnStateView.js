import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import BottomActions from '../ui/BottomActions';
import Button from '../ui/Button';
import ScreenHeader from '../ui/ScreenHeader';
import { fonts, palette, radius, shadow, useThemeColors } from '../../constants/theme';
import {
  durationLabel,
  hostLateText,
  lateCardText,
  lateOptions,
  returnCardLine,
} from '../../utils/returnState';

/** The ride row under the header: photo, title, "Hosted by Dana · RYR-1234". */
function RideRow({ photo, title, meta }) {
  const colors = useThemeColors();
  return (
    <View style={styles.rideRow}>
      {photo ? (
        <Image source={{ uri: photo }} style={styles.photo} />
      ) : (
        <View style={[styles.photo, styles.photoEmpty, { backgroundColor: colors.fill }]}>
          <Ionicons name="car-sport-outline" size={26} color={palette.teal} />
        </View>
      )}
      <View style={styles.rideCopy}>
        <Text style={[styles.rideTitle, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.rideMeta, { color: colors.textSecondary }]}>{meta}</Text>
      </View>
    </View>
  );
}

/** Soon and grace: the dark "Return by" card. */
function DarkCard({ state }) {
  const colors = useThemeColors();
  const soon = state.kind === 'soon';
  return (
    <View
      accessibilityRole="summary"
      style={[styles.darkCard, { backgroundColor: colors.returnCard }]}
    >
      <Text style={[styles.darkLabel, { color: colors.onReturnCardMuted }]}>RETURN BY</Text>
      <View style={styles.darkTimeRow}>
        <Text style={[styles.darkTime, { color: colors.onReturnCard }]}>{state.clock}</Text>
        <Text style={[styles.darkLeft, { color: colors.onReturnCard }]}>
          {soon ? `· ${durationLabel(state.minutesLeft)} left` : `· ${durationLabel(state.graceLeft)} of grace left`}
        </Text>
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="How much of the trip has passed"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(state.progress * 100) }}
        style={[styles.bar, { backgroundColor: colors.separator }]}
      >
        <View style={[styles.barFill, { width: `${Math.round(state.progress * 100)}%`, backgroundColor: palette.teal }]} />
      </View>
      <Text style={[styles.darkLine, { color: colors.onReturnCard }]}>{returnCardLine(state)}</Text>
    </View>
  );
}

/** Late guest card and the host's "not returned yet" card share the orange look. */
function LateCard({ kicker, headline, body }) {
  const colors = useThemeColors();
  return (
    <View
      accessibilityRole="alert"
      style={[styles.lateCard, { backgroundColor: colors.lateBg, borderColor: colors.lateBorder }]}
    >
      <View style={styles.lateKickerRow}>
        <Ionicons name="warning-outline" size={20} color={colors.lateInk} />
        <Text style={[styles.lateKicker, { color: colors.lateInk }]}>{kicker}</Text>
      </View>
      <Text style={[styles.lateBig, { color: colors.text }]}>{headline}</Text>
      <Text style={[styles.lateBody, { color: colors.text }]}>{body}</Text>
    </View>
  );
}

/** One tappable row in a white card. */
export function OptionRow({ icon, title, sub, onPress, chevron = true, last }) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, sub].filter(Boolean).join('. ')}
      onPress={onPress}
      style={[styles.row, !last && { borderBottomColor: colors.separator, borderBottomWidth: StyleSheet.hairlineWidth }]}
    >
      <Ionicons name={icon} size={22} color={palette.teal} style={styles.rowIcon} />
      <View style={styles.rowCopy}>
        <Text style={[styles.rowTitle, { color: colors.text }]}>{title}</Text>
        {sub ? <Text style={[styles.rowSub, { color: colors.textSecondary }]}>{sub}</Text> : null}
      </View>
      {chevron ? <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} /> : null}
    </Pressable>
  );
}

function WhiteCard({ children }) {
  const colors = useThemeColors();
  return <View style={[styles.whiteCard, shadow.card, { backgroundColor: colors.surface }]}>{children}</View>;
}

/**
 * Guest trip screen while the return is near or past (design/redesign/09-return-states).
 * soon / grace: the dark card + return spot + message. late: the orange card + "Your options".
 */
export function GuestReturnView({
  state,
  photo,
  title,
  meta,
  host,
  returnSpot,
  onBack,
  onDirections,
  onMessage,
  onExtend,
  onEnd,
}) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const late = state.kind === 'late';
  const lateText = late ? lateCardText(state) : null;
  const options = late ? lateOptions(host, state) : null;
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader onBack={onBack} title="Your trip" accessibilityLabel="Back" />
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 150 }]} showsVerticalScrollIndicator={false}>
        <RideRow photo={photo} title={title} meta={meta} />
        {late ? (
          <>
            <LateCard {...lateText} />
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>Your options</Text>
            <WhiteCard>
              <OptionRow icon="calendar-outline" title={options.extend.title} sub={options.extend.sub} onPress={onExtend} />
              <OptionRow icon="location-outline" title={options.returnNow.title} sub={options.returnNow.sub} onPress={onEnd} last />
            </WhiteCard>
            <Text style={[styles.fine, { color: colors.textSecondary }]}>{options.never}</Text>
          </>
        ) : (
          <>
            <DarkCard state={state} />
            <WhiteCard>
              <OptionRow icon="location-outline" title="Return spot" sub={returnSpot} onPress={onDirections} chevron={false} />
              <OptionRow icon="chatbubble-outline" title={`Message ${host}`} onPress={onMessage} last />
            </WhiteCard>
          </>
        )}
      </ScrollView>
      <BottomActions>
        <View style={styles.buttons}>
          <View style={styles.buttonCell}>
            <Button label="End trip" variant="secondary" onPress={onEnd} />
          </View>
          <View style={styles.buttonCell}>
            <Button label="Extend trip" variant="primary" onPress={onExtend} />
          </View>
        </View>
      </BottomActions>
    </View>
  );
}

/** Host view once the guest is late past the grace period. Rendered above the usual host trip content. */
export function HostLateCard({ guest, ride, state, onMessage, onSupport }) {
  const text = hostLateText(guest, ride, state);
  const colors = useThemeColors();
  return (
    <View>
      <LateCard kicker={text.kicker} headline={text.headline} body={text.body} />
      <WhiteCard>
        <OptionRow icon="chatbubble-outline" title={`Message ${guest}`} onPress={onMessage} />
        <OptionRow icon="information-circle-outline" title="Can’t reach your guest?" sub="Contact support" onPress={onSupport} last />
      </WhiteCard>
      <Text style={[styles.fine, { color: colors.textSecondary }]}>{text.note}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingHorizontal: 24, paddingTop: 8, gap: 16 },
  rideRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 8 },
  photo: { width: 96, height: 72, borderRadius: radius.field },
  photoEmpty: { alignItems: 'center', justifyContent: 'center' },
  rideCopy: { flex: 1 },
  rideTitle: { fontFamily: fonts.heavy, fontSize: 18 },
  rideMeta: { fontFamily: fonts.semibold, fontSize: 14, marginTop: 2 },
  darkCard: { borderRadius: radius.card, padding: 24, gap: 12 },
  darkLabel: { fontFamily: fonts.heavy, fontSize: 13, letterSpacing: 1 },
  darkTimeRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  darkTime: { fontFamily: fonts.display, fontSize: 34, lineHeight: 48 },
  darkLeft: { fontFamily: fonts.heavy, fontSize: 16 },
  bar: { height: 8, borderRadius: radius.button, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: radius.button },
  darkLine: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 22 },
  lateCard: { borderRadius: radius.card, borderWidth: 2, padding: 24, gap: 8 },
  lateKickerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  lateKicker: { fontFamily: fonts.heavy, fontSize: 13, letterSpacing: 1 },
  lateBig: { fontFamily: fonts.display, fontSize: 30, lineHeight: 42 },
  lateBody: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 22 },
  sectionLabel: { fontFamily: fonts.heavy, fontSize: 14, marginTop: 8 },
  whiteCard: { borderRadius: radius.card, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 16 },
  rowIcon: { width: 28, textAlign: 'center' },
  rowCopy: { flex: 1 },
  rowTitle: { fontFamily: fonts.heavy, fontSize: 16 },
  rowSub: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, marginTop: 2 },
  fine: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 20, marginTop: 8 },
  buttons: { flexDirection: 'row', gap: 12 },
  buttonCell: { flex: 1 },
});
