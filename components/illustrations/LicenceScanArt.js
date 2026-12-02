import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { fonts, palette } from '../../constants/theme';
import { useReduceMotion } from '../ui/useRiseIn';

/**
 * Front of a licence, then the back, with a scan line.
 * Reduce Motion holds the front face.
 */
export default function LicenceScanArt() {
  const reduce = useReduceMotion();
  const turn = useSharedValue(0);
  const scan = useSharedValue(0);

  useEffect(() => {
    if (reduce) {
      turn.value = 0;
      scan.value = 0.35;
      return undefined;
    }
    turn.value = withRepeat(withTiming(1, { duration: 2800, easing: Easing.inOut(Easing.cubic) }), -1, true);
    scan.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.quad) }), -1, true);
    return undefined;
  }, [reduce, scan, turn]);

  const frontStyle = useAnimatedStyle(() => ({
    opacity: turn.value < 0.5 ? 1 : 0,
  }));
  const backStyle = useAnimatedStyle(() => ({
    opacity: turn.value >= 0.5 ? 1 : 0,
  }));
  const scanStyle = useAnimatedStyle(() => ({
    opacity: reduce ? 0 : 0.9,
    transform: [{ translateY: -48 + scan.value * 96 }],
  }));

  return (
    <View style={styles.stage}>
      <View style={styles.frame}>
        <Animated.View style={[styles.face, frontStyle]}>
          <View style={styles.photo} />
          <View style={styles.lines}>
            <View style={[styles.line, styles.lineStrong, { width: '80%' }]} />
            <View style={[styles.line, { width: '60%' }]} />
            <View style={[styles.line, { width: '70%' }]} />
            <View style={[styles.line, { width: '45%' }]} />
          </View>
          <Text style={styles.faceLabel}>FRONT</Text>
        </Animated.View>
        <Animated.View style={[styles.face, styles.back, backStyle]}>
          <View style={styles.barcode} />
          <Text style={styles.faceLabel}>BACK</Text>
        </Animated.View>
        <Animated.View pointerEvents="none" style={[styles.scan, scanStyle]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    height: 150,
    borderRadius: 24,
    backgroundColor: palette.nightRoad,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  frame: {
    width: 210,
    height: 132,
  },
  face: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    borderRadius: 14,
    backgroundColor: palette.mint,
    padding: 14,
    flexDirection: 'row',
    gap: 12,
  },
  back: {
    backgroundColor: palette.white,
    flexDirection: 'column',
    justifyContent: 'flex-end',
  },
  photo: {
    width: 54,
    height: 66,
    borderRadius: 8,
    backgroundColor: palette.teal,
    opacity: 0.5,
  },
  lines: {
    flex: 1,
    gap: 8,
    paddingTop: 4,
  },
  line: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#969D9F',
  },
  lineStrong: {
    height: 8,
    borderRadius: 4,
    backgroundColor: palette.nightRoad,
  },
  faceLabel: {
    position: 'absolute',
    left: 14,
    bottom: 10,
    fontFamily: fonts.heavy,
    fontSize: 10,
    letterSpacing: 0.8,
    color: palette.deepTeal,
  },
  barcode: {
    height: 26,
    borderRadius: 4,
    backgroundColor: palette.nightRoad,
    opacity: 0.85,
  },
  scan: {
    position: 'absolute',
    left: 8,
    right: 8,
    top: '50%',
    height: 2,
    backgroundColor: palette.teal,
  },
});
