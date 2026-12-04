import React from 'react';
import { View, Text, StyleSheet, Pressable, Modal } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { fonts, radius, spacing, useThemeColors } from '../../constants/theme';

export default function ChatOptionsSheet({
  visible,
  onClose,
  counterpartName,
  carLabel,
  dateRangeLabel,
  muted,
  archived,
  canBlock,
  onTripDetails,
  onToggleMute,
  onToggleArchive,
  onReport,
  onBlock,
}) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const tripMeta = [carLabel, dateRangeLabel].filter(Boolean).join(' · ');
  const name = counterpartName || 'them';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={[styles.scrim, { backgroundColor: colors.scrim }]} onPress={onClose} />
      <View
        style={[
          styles.sheet,
          {
            backgroundColor: colors.surface,
            paddingBottom: insets.bottom + 16,
            borderTopLeftRadius: radius.sheet,
            borderTopRightRadius: radius.sheet,
          },
        ]}
      >
        <View style={[styles.handle, { backgroundColor: colors.separator }]} />
        {counterpartName || tripMeta ? (
          <View style={styles.headerBlock}>
            <Text style={[styles.headerName, { color: colors.text }]} numberOfLines={1}>
              {counterpartName || 'Conversation'}
            </Text>
            {tripMeta ? (
              <Text style={[styles.headerMeta, { color: colors.textSecondary }]} numberOfLines={1}>
                {tripMeta}
              </Text>
            ) : null}
          </View>
        ) : null}

        <Option
          colors={colors}
          icon="calendar-outline"
          label="Trip details"
          onPress={onTripDetails}
        />
        <Option
          colors={colors}
          icon={muted ? 'notifications-outline' : 'notifications-off-outline'}
          label={muted ? 'Unmute this conversation' : 'Mute this conversation'}
          sub="No alerts until you turn them back on."
          onPress={onToggleMute}
        />
        <Option
          colors={colors}
          icon="archive-outline"
          label={archived ? 'Move to inbox' : 'Archive'}
          sub="Moves it out of your list. New messages bring it back."
          onPress={onToggleArchive}
        />
        <Option
          colors={colors}
          icon="flag-outline"
          label="Report a problem"
          sub="Tell us if something here isn't right."
          destructive
          onPress={onReport}
        />
        <Option
          colors={colors}
          icon="hand-left-outline"
          label={`Block ${name.split(' ')[0] || 'this person'}`}
          sub={
            canBlock
              ? "You won't be able to book each other again."
              : 'Only after your trip ends. You won’t be able to book each other again.'
          }
          destructive
          disabled={!canBlock}
          onPress={canBlock ? onBlock : undefined}
        />

        <Text style={[styles.privacy, { color: colors.textTertiary }]}>
          {name.split(' ')[0] || 'They'} isn't told if you mute or archive.
        </Text>
        <Pressable onPress={onClose} style={styles.cancel}>
          <Text style={[styles.cancelText, { color: colors.text }]}>Cancel</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

function Option({ colors, icon, label, sub, onPress, destructive, disabled }) {
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      style={[
        styles.option,
        destructive && { backgroundColor: colors.errorTint },
        disabled && { opacity: 0.45 },
      ]}
    >
      <Ionicons
        name={icon}
        size={22}
        color={destructive ? colors.error : colors.text}
        style={styles.optionIcon}
      />
      <View style={styles.optionBody}>
        <Text
          style={[
            styles.optionText,
            { color: destructive ? colors.error : colors.text },
          ]}
        >
          {label}
        </Text>
        {sub ? (
          <Text style={[styles.optionSub, { color: colors.textSecondary }]}>{sub}</Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1 },
  sheet: { paddingTop: 8, paddingHorizontal: spacing.screen },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 12,
  },
  headerBlock: { alignItems: 'center', marginBottom: 12, paddingHorizontal: 8 },
  headerName: { fontFamily: fonts.heavy, fontSize: 18 },
  headerMeta: { fontFamily: fonts.regular, fontSize: 13, marginTop: 2 },
  option: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: radius.card,
    marginBottom: 6,
  },
  optionIcon: { marginTop: 2, marginRight: 12 },
  optionBody: { flex: 1 },
  optionText: { fontFamily: fonts.heavy, fontSize: 16 },
  optionSub: { fontFamily: fonts.regular, fontSize: 13, marginTop: 2, lineHeight: 18 },
  privacy: {
    fontFamily: fonts.regular,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 4,
  },
  cancel: { paddingVertical: 16, alignItems: 'center' },
  cancelText: { fontFamily: fonts.heavy, fontSize: 17 },
});
