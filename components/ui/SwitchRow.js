import { cloneElement, isValidElement, useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { fonts, palette, useThemeColors } from '../../constants/theme';
import { useReduceMotion } from './useRiseIn';

/**
 * Icon, title, one detail line, and a teal switch.
 * `children` opens underneath with a 200ms height animation when the switch is on.
 * `iconSize` is "tile" (48, radius 14) or "box" (40, radius 12).
 */
export default function SwitchRow({
  icon,
  title,
  detail,
  value,
  onValueChange,
  switchLabel,
  children,
  iconSize = 'tile',
}) {
  const colors = useThemeColors();
  const reduce = useReduceMotion();
  const night = colors.background === palette.nightRoad;
  const iconColor = night ? palette.teal : colors.text;
  const paintedIcon = isValidElement(icon) ? cloneElement(icon, { color: iconColor }) : icon;
  const measured = useSharedValue(0);
  const [contentHeight, setContentHeight] = useState(0);
  const open = useSharedValue(value ? 1 : 0);
  const tile = iconSize === 'tile';

  useEffect(() => {
    open.value = withTiming(value ? 1 : 0, { duration: reduce ? 0 : 200 });
  }, [open, reduce, value]);

  useEffect(() => {
    if (contentHeight > 0) measured.value = contentHeight;
  }, [contentHeight, measured]);

  const revealStyle = useAnimatedStyle(() => ({
    height: measured.value * open.value,
    opacity: open.value,
  }));

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <View
          style={[
            tile ? styles.tile : styles.box,
            { backgroundColor: colors.tinted },
          ]}
        >
          {paintedIcon}
        </View>
        <View style={styles.text}>
          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
          {detail ? (
            <Text style={[styles.detail, { color: colors.textSecondary }]}>{detail}</Text>
          ) : null}
        </View>
        <Switch
          accessibilityLabel={switchLabel || title}
          value={value}
          onValueChange={onValueChange}
          trackColor={{ false: colors.separator, true: palette.teal }}
          thumbColor={palette.white}
        />
      </View>
      {children ? (
        <View>
          {contentHeight === 0 ? (
            <View
              style={styles.measure}
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              onLayout={(event) => {
                const next = event.nativeEvent.layout.height;
                if (next > 0) setContentHeight(next);
              }}
            >
              {children}
            </View>
          ) : null}
          <Animated.View style={[styles.reveal, revealStyle]}>
            {contentHeight > 0 ? (
              <View
                style={styles.revealInner}
                onLayout={(event) => {
                  const next = Math.ceil(event.nativeEvent.layout.height);
                  if (next > contentHeight) setContentHeight(next);
                }}
              >
                {children}
              </View>
            ) : null}
          </Animated.View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  tile: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  box: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: fonts.heavy,
    fontSize: 16,
  },
  detail: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    lineHeight: 18,
  },
  measure: {
    position: 'absolute',
    left: 0,
    right: 0,
    opacity: 0,
  },
  reveal: {
    overflow: 'hidden',
  },
  revealInner: {
    paddingTop: 4,
  },
});
