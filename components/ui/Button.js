import { useRef } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { motion, radius, size, type, useThemeColors } from '../../constants/theme';

/**
 * Capsule button. Variants: primary, dark, secondary, outline, danger.
 * Loading keeps the label's width and shows a spinner in its place.
 */
export default function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  loading = false,
  style,
  accessibilityLabel,
  lines = 1,
  testID,
}) {
  const colors = useThemeColors();
  const scale = useRef(new Animated.Value(1)).current;
  const palette = variantColors(colors)[variant] || variantColors(colors).primary;

  const animateTo = (toValue) => {
    Animated.timing(scale, {
      toValue,
      duration: motion.press.duration,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || label}
        accessibilityState={{ disabled: disabled || loading, busy: loading }}
        disabled={disabled || loading}
        onPress={onPress}
        onPressIn={() => animateTo(motion.press.scale)}
        onPressOut={() => animateTo(1)}
        style={[
          styles.button,
          lines > 1 && styles.wrapped,
          {
            backgroundColor: palette.background,
            borderColor: palette.border,
            borderWidth: palette.borderWidth,
            opacity: disabled ? 0.4 : 1,
          },
        ]}
      >
        <View style={styles.content}>
          {icon ? <View style={styles.icon}>{icon}</View> : null}
          <Text
            style={[type.button, styles.label, lines > 1 && styles.wrappedLabel, { color: loading ? 'transparent' : palette.label }]}
            numberOfLines={lines}
            allowFontScaling
            maxFontSizeMultiplier={1.15}
          >
            {label}
          </Text>
          {loading ? (
            <ActivityIndicator color={palette.label} style={styles.spinner} />
          ) : null}
        </View>
      </Pressable>
    </Animated.View>
  );
}

function variantColors(colors) {
  return {
    primary: {
      background: colors.primary,
      label: colors.onPrimary,
      border: colors.primary,
      borderWidth: 0,
    },
    dark: {
      background: colors.dark,
      label: colors.onDark,
      border: colors.dark,
      borderWidth: 0,
    },
    secondary: {
      background: colors.fill,
      label: colors.text,
      border: colors.fill,
      borderWidth: 0,
    },
    outline: {
      background: colors.surface,
      label: colors.text,
      border: colors.separator,
      borderWidth: 1.5,
    },
    danger: {
      background: colors.surface,
      label: colors.error,
      border: colors.separator,
      borderWidth: 1.5,
    },
  };
}

const styles = StyleSheet.create({
  button: {
    height: size.buttonHeight,
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
    overflow: 'visible',
  },
  wrapped: {
    height: undefined,
    minHeight: size.buttonHeight,
    paddingVertical: 12,
  },
  wrappedLabel: {
    flexShrink: 1,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  icon: {
    width: 20,
    height: 20,
    marginRight: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    textAlign: 'center',
    overflow: 'visible',
  },
  spinner: {
    position: 'absolute',
  },
});
