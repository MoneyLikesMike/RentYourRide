import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View, useColorScheme } from 'react-native';
import { useReduceMotion } from '../ui/useRiseIn';

const CARD_W = 270;
const CARD_H = 330;
const SHIMMER_MS = 1400;

function Bone({ style, night }) {
  return <View style={[style, { backgroundColor: night ? 'rgba(254,255,255,0.10)' : 'rgba(255,255,255,0.75)' }]} />;
}

function SkeletonCard({ night, reduce, width }) {
  const sweep = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduce) return undefined;
    const loop = Animated.loop(
      Animated.timing(sweep, {
        toValue: 1,
        duration: SHIMMER_MS,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, sweep]);

  const travel = typeof width === 'number' ? width : CARD_W;
  const translateX = sweep.interpolate({
    inputRange: [0, 1],
    outputRange: [-travel, travel],
  });

  return (
    <View
      style={[
        styles.card,
        {
          width: width || CARD_W,
          backgroundColor: night ? '#24403F' : '#E9F4F3',
        },
      ]}
    >
      <Bone night={night} style={styles.heart} />
      <Bone night={night} style={styles.barWide} />
      <Bone night={night} style={styles.barShort} />
      {reduce ? null : (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.shimmer,
            { backgroundColor: night ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.45)', transform: [{ translateX }] },
          ]}
        />
      )}
    </View>
  );
}

function Strip({ night, reduce }) {
  return (
    <View style={styles.strip}>
      <View style={styles.head}>
        <View style={[styles.titleBar, { backgroundColor: night ? '#24403F' : '#E9F4F3' }]} />
        <View style={[styles.seeBar, { backgroundColor: night ? '#24403F' : '#E9F4F3' }]} />
      </View>
      <View style={styles.row}>
        <SkeletonCard night={night} reduce={reduce} />
        <SkeletonCard night={night} reduce={reduce} />
      </View>
    </View>
  );
}

/** Three Home strips while the first search has nothing cached yet. */
export default function HomeLoadingStrips() {
  const night = useColorScheme() === 'dark';
  const reduce = useReduceMotion();
  return (
    <View accessibilityRole="text" accessibilityLabel="Loading rides">
      <Strip night={night} reduce={reduce} />
      <Strip night={night} reduce={reduce} />
      <Strip night={night} reduce={reduce} />
    </View>
  );
}

/** The same card shape, stacked, while Results is searching with nothing to show. */
export function ResultsLoadingCards() {
  const night = useColorScheme() === 'dark';
  const reduce = useReduceMotion();
  return (
    <View accessibilityRole="text" accessibilityLabel="Loading rides" style={styles.results}>
      <SkeletonCard night={night} reduce={reduce} width="100%" />
      <SkeletonCard night={night} reduce={reduce} width="100%" />
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { marginTop: 22 },
  head: {
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  titleBar: { width: 120, height: 20, borderRadius: 8 },
  seeBar: { width: 54, height: 14, borderRadius: 7 },
  row: { flexDirection: 'row', paddingLeft: 20, gap: 12 },
  card: {
    height: CARD_H,
    borderRadius: 28,
    overflow: 'hidden',
  },
  heart: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  barWide: {
    position: 'absolute',
    left: 16,
    right: 48,
    bottom: 36,
    height: 14,
    borderRadius: 7,
  },
  barShort: {
    position: 'absolute',
    left: 16,
    width: 120,
    bottom: 16,
    height: 12,
    borderRadius: 6,
  },
  shimmer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 80,
  },
  results: { gap: 16 },
});
