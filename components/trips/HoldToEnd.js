import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, Animated, Pressable, StyleSheet, Text } from 'react-native';
import * as Haptics from 'expo-haptics';
import Svg, { Circle } from 'react-native-svg';
import { fonts, palette, useThemeColors } from '../../constants/theme';

const SIZE = 150;
const RADIUS = 68;
const CIRC = 2 * Math.PI * RADIUS;
const HOLD_MS = 1400;

function buzz(kind) {
  const run = kind === 'success'
    ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  Promise.resolve(run).catch(() => {});
}

/** Ink circle. The yellow ring fills while the finger stays down. */
export default function HoldToEnd({ onEnd, disabled }) {
  const colors = useThemeColors();
  const progress = useRef(new Animated.Value(0)).current;
  const [offset, setOffset] = useState(CIRC);
  const [reader, setReader] = useState(false);
  const finished = useRef(false);
  const holding = useRef(false);

  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled().then(setReader).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setReader);
    return () => sub?.remove();
  }, []);

  useEffect(() => {
    const id = progress.addListener(({ value }) => setOffset(CIRC * (1 - value)));
    return () => progress.removeListener(id);
  }, [progress]);

  const finish = () => {
    if (finished.current || disabled) return;
    finished.current = true;
    buzz('success');
    onEnd?.();
  };

  const confirming = useRef(false);

  const confirm = () => {
    if (disabled || finished.current || confirming.current) return;
    confirming.current = true;
    holding.current = false;
    progress.stopAnimation();
    progress.setValue(0);
    Alert.alert('End your trip?', undefined, [
      { text: 'Cancel', style: 'cancel', onPress: () => { confirming.current = false; } },
      { text: 'End trip', onPress: finish },
    ]);
  };

  const fromTouch = (event) => {
    const native = event?.nativeEvent;
    const count = native?.touches?.length || native?.changedTouches?.length || 0;
    return count > 0;
  };

  const start = (event) => {
    if (reader || !fromTouch(event)) {
      confirm();
      return;
    }
    if (disabled || finished.current) return;
    holding.current = true;
    buzz('light');
    progress.stopAnimation();
    Animated.timing(progress, {
      toValue: 1,
      duration: HOLD_MS,
      useNativeDriver: false,
    }).start(({ finished: done }) => {
      if (done && holding.current) finish();
    });
  };

  const release = () => {
    if (!holding.current || finished.current) return;
    holding.current = false;
    progress.stopAnimation((value) => {
      if (value >= 1) return;
      Animated.timing(progress, {
        toValue: 0,
        duration: 200,
        useNativeDriver: false,
      }).start();
    });
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Hold to end trip"
      accessibilityActions={[{ name: 'activate', label: 'End trip' }]}
      onAccessibilityAction={(event) => {
        if (event?.nativeEvent?.actionName === 'activate') confirm();
      }}
      onPress={() => { if (reader) confirm(); }}
      onPressIn={start}
      onPressOut={release}
      style={[styles.button, { backgroundColor: colors.dark, opacity: disabled ? 0.45 : 1 }]}
    >
      <Svg width={SIZE} height={SIZE} style={StyleSheet.absoluteFill}>
        <Circle cx={75} cy={75} r={RADIUS} fill="none" stroke="rgba(254,255,255,0.15)" strokeWidth={6} />
        <Circle
          cx={75}
          cy={75}
          r={RADIUS}
          fill="none"
          stroke={palette.yellow}
          strokeWidth={6}
          strokeLinecap="round"
          strokeDasharray={`${CIRC} ${CIRC}`}
          strokeDashoffset={offset}
          transform="rotate(-90 75 75)"
        />
      </Svg>
      <Text style={[styles.label, { color: colors.onDark }]}>Hold to{'\n'}end trip</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: fonts.heavy,
    fontSize: 16,
    lineHeight: 20,
    textAlign: 'center',
  },
});
