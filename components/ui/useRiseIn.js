import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing } from 'react-native';
import { motion } from '../../constants/theme';

let cachedReduceMotion = false;
let devReduceMotion = false;

/** Dev UI kit only. Forces the reduced-motion path until cleared. */
export function setDevReduceMotion(on) {
  devReduceMotion = !!on;
}

export function useReduceMotion() {
  const [reduce, setReduce] = useState(devReduceMotion || cachedReduceMotion);

  useEffect(() => {
    let mounted = true;
    const apply = (value) => {
      cachedReduceMotion = !!value;
      if (mounted) setReduce(cachedReduceMotion);
    };
    AccessibilityInfo.isReduceMotionEnabled().then(apply);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', apply);
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  return devReduceMotion || reduce;
}

/**
 * Rise 18pt and fade in. `index` staggers each block by 80ms.
 * Reduce Motion shows the finished position immediately.
 */
export function useRiseIn(index = 0) {
  const reduce = useReduceMotion();
  const progress = useRef(new Animated.Value(reduce ? 1 : 0)).current;

  useEffect(() => {
    if (reduce) {
      progress.setValue(1);
      return undefined;
    }
    progress.setValue(0);
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: motion.rise.duration,
      delay: index * motion.rise.stagger,
      easing: Easing.bezier(...motion.rise.easing),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [index, progress, reduce]);

  return {
    opacity: progress,
    transform: [
      {
        translateY: progress.interpolate({
          inputRange: [0, 1],
          outputRange: [motion.rise.distance, 0],
        }),
      },
    ],
  };
}
