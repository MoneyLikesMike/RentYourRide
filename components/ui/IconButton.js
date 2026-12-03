import { useRef } from 'react';
import { Animated, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { motion, radius, size, useThemeColors } from '../../constants/theme';

const ICONS = {
  back: 'chevron-back',
  close: 'close',
};

/**
 * 40pt circle. `icon` is "back" or "close", or a custom Ionicons name.
 */
export default function IconButton({
  icon = 'back',
  onPress,
  accessibilityLabel,
}) {
  const colors = useThemeColors();
  const name = ICONS[icon] || icon;
  const label = accessibilityLabel || (icon === 'close' ? 'Close' : 'Back');
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (toValue) => {
    Animated.timing(scale, {
      toValue,
      duration: motion.press.duration,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Animated.View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[styles.wrap, { transform: [{ scale }] }]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        onPressIn={() => animateTo(0.94)}
        onPressOut={() => animateTo(1)}
        hitSlop={8}
        style={[styles.button, { backgroundColor: colors.fill }]}
      >
        <Ionicons name={name} size={20} color={colors.text} importantForAccessibility="no" />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: size.iconButton,
    height: size.iconButton,
    alignSelf: 'flex-start',
  },
  button: {
    width: size.iconButton,
    height: size.iconButton,
    borderRadius: radius.circle,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
