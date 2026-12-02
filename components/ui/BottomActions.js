import { useEffect, useId, useRef } from 'react';
import { Animated, Easing, Keyboard, Platform, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing, useThemeColors } from '../../constants/theme';

/**
 * Pinned actions. The top 24pt fades from transparent to the screen background.
 * The bar lifts with the keyboard so screens do not add their own avoiding view.
 */
export default function BottomActions({ children, style }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, spacing.bottomInset);
  const gradientId = useId().replace(/:/g, '');
  const shift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const animateTo = (toValue, event) => {
      Animated.timing(shift, {
        toValue,
        duration: event.duration || 250,
        easing: Platform.OS === 'ios' ? easingFor(event.easing) : Easing.out(Easing.ease),
        useNativeDriver: true,
      }).start();
    };

    const onShow = (event) => {
      const lift = Math.max(0, event.endCoordinates.height - insets.bottom);
      animateTo(-lift, event);
    };
    const onHide = (event) => animateTo(0, event);

    const showSub = Keyboard.addListener(showEvent, onShow);
    const hideSub = Keyboard.addListener(hideEvent, onHide);
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [insets.bottom, shift]);

  return (
    <Animated.View style={[styles.wrap, { paddingBottom: bottom, transform: [{ translateY: shift }] }, style]}>
      <View style={styles.fade} pointerEvents="none">
        <Svg width="100%" height={24}>
          <Defs>
            <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.background} stopOpacity="0" />
              <Stop offset="1" stopColor={colors.background} stopOpacity="1" />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="24" fill={`url(#${gradientId})`} />
        </Svg>
      </View>
      <View style={[styles.solid, { backgroundColor: colors.background }]}>
        <View style={styles.actions}>{children}</View>
      </View>
    </Animated.View>
  );
}

function easingFor(name) {
  switch (name) {
    case 'easeIn':
      return Easing.in(Easing.ease);
    case 'easeOut':
      return Easing.out(Easing.ease);
    case 'easeInEaseOut':
      return Easing.inOut(Easing.ease);
    case 'linear':
      return Easing.linear;
    default:
      return Easing.bezier(0.17, 0.59, 0.4, 0.77);
  }
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 50,
  },
  fade: {
    height: 24,
  },
  solid: {
    paddingTop: 4,
    paddingHorizontal: spacing.screen,
  },
  actions: {
    gap: spacing.buttonGap,
  },
});
