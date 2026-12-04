import { useEffect, useState } from 'react';
import { Dimensions, Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../../components/ui/Button';
import HostStepHeader from '../../components/ui/HostStepHeader';
import ScreenHeader from '../../components/ui/ScreenHeader';
import { fonts, palette, type, useThemeColors } from '../../constants/theme';
import { useSaveListingStep } from '../../hooks/useSaveListingStep';
import { navigateToListingsFromRoot } from '../../utils/navigateRootStack';

export const SUGGESTED_DAILY = 59;

export function monthlyEarn(days) {
  const amount = Math.round(days * SUGGESTED_DAILY * 0.75);
  return `$${amount.toLocaleString('en-US')} a month`;
}

export function useSaveAndExit(navigation, patch, options) {
  const { saveStep, saving } = useSaveListingStep();
  const exit = async () => {
    const ok = await saveStep(patch, options);
    if (ok) navigateToListingsFromRoot(navigation);
  };
  return { exit, saving };
}

export function HostingStep({ navigation, step, label, patch, children, footer, resumeScreen, uploadOnExit }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const editing = useRoute().params?.edit === true;
  const { saveStep, saving } = useSaveListingStep();
  const { exit } = useSaveAndExit(navigation, patch, {
    screen: resumeScreen,
    uploadPhotos: !!uploadOnExit,
  });
  const saveEdit = async () => {
    const ok = await saveStep(patch, { screen: resumeScreen, uploadPhotos: !!uploadOnExit });
    if (ok) navigation.goBack();
  };
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const onFrame = (event) => {
      const screenY = event?.endCoordinates?.screenY;
      const windowHeight = Dimensions.get('window').height;
      const height = typeof screenY === 'number' ? Math.max(0, windowHeight - screenY) : 0;
      setKeyboardHeight(height);
    };
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillChangeFrame' : 'keyboardDidShow', onFrame);
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: editing ? 0 : insets.top + 8, marginBottom: keyboardHeight }]}>
      <View style={styles.header}>
        {editing ? (
          <ScreenHeader title="" onBack={() => navigation.goBack()} />
        ) : (
          <HostStepHeader step={step} label={label} onBack={() => navigation.goBack()} onSaveExit={exit} />
        )}
      </View>
      <View style={styles.body}>{children}</View>
      {editing ? (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <Button label="Save" onPress={saveEdit} loading={saving} />
        </View>
      ) : footer ? <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>{footer}</View> : null}
    </View>
  );
}

export function ScreenTitle({ title, subtitle }) {
  const colors = useThemeColors();
  return (
    <View style={styles.titles}>
      <Text style={[type.screenTitle, { color: colors.text }]}>{title}</Text>
      {subtitle ? <Text style={[type.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text> : null}
    </View>
  );
}

export function Chip({ label, selected, onPress }) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: selected ? palette.teal : colors.fill,
        },
      ]}
    >
      <Text style={[styles.chipText, { color: selected ? palette.white : colors.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingHorizontal: 20, paddingBottom: 8 },
  body: { flex: 1 },
  footer: { paddingHorizontal: 20, paddingTop: 8 },
  titles: { gap: 6, marginBottom: 16, marginTop: 16, paddingTop: 6 },
  chip: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  chipText: {
    fontFamily: fonts.heavy,
    fontSize: 14,
  },
});
