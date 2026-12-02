import { useEffect, useRef } from 'react';
import { Animated, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { fonts, useThemeColors } from '../../constants/theme';
import { PRIVACY_URL, TERMS_URL } from '../../constants/legalLinks';
import { useReduceMotion } from './useRiseIn';

function openUrl(url) {
  Linking.openURL(url).catch(() => {});
}

/**
 * Required terms row. The box and the sentence toggle. The two links open the website.
 * `labelSize` is 14 on Create account and 15 on the terms sheet.
 * Pass `children` for a different sentence (Review and request adds the cancellation policy).
 */
export default function TermsCheckbox({
  checked,
  onChange,
  labelSize = 14,
  accessibilityLabel,
  children,
}) {
  const colors = useThemeColors();
  const reduce = useReduceMotion();
  const pop = useRef(new Animated.Value(checked ? 1 : 0)).current;

  useEffect(() => {
    if (reduce) {
      pop.setValue(checked ? 1 : 0);
      return undefined;
    }
    Animated.spring(pop, {
      toValue: checked ? 1 : 0,
      speed: 20,
      bounciness: 8,
      useNativeDriver: true,
    }).start();
    return undefined;
  }, [checked, pop, reduce]);

  const toggle = () => onChange(!checked);

  return (
    <View
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={
        accessibilityLabel || 'I agree to the Terms of Service and Privacy Policy'
      }
      style={styles.row}
    >
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        testID="terms-checkbox"
        onPress={toggle}
        hitSlop={10}
        style={[
          styles.box,
          {
            backgroundColor: checked ? colors.primary : colors.surface,
            borderColor: checked ? colors.primary : colors.checkboxBorder,
          },
        ]}
      >
        <Animated.View style={{ opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}>
          <Svg width={14} height={14} viewBox="0 0 24 24">
            <Path
              d="M5 12.5l4.5 4.5L19 7.5"
              fill="none"
              stroke={colors.onPrimary}
              strokeWidth={3.2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </Animated.View>
      </Pressable>
      <Text style={[styles.label, { color: colors.textSecondary, fontSize: labelSize, lineHeight: labelSize + 6 }]}>
        {children || (
          <>
            <Text onPress={toggle}>I agree to the </Text>
            <Text
              accessibilityRole="link"
              onPress={() => openUrl(TERMS_URL)}
              style={[styles.link, { color: colors.link, fontSize: labelSize }]}
            >
              Terms of Service
            </Text>
            <Text onPress={toggle}> and </Text>
            <Text
              accessibilityRole="link"
              onPress={() => openUrl(PRIVACY_URL)}
              style={[styles.link, { color: colors.link, fontSize: labelSize }]}
            >
              Privacy Policy
            </Text>
            <Text onPress={toggle}>.</Text>
          </>
        )}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  box: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  label: {
    flex: 1,
    fontFamily: fonts.semibold,
  },
  link: {
    fontFamily: fonts.heavy,
  },
});
