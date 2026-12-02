import { useAnimatedProps } from 'react-native-reanimated';
import { Circle, Ellipse, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { fonts } from '../../constants/theme';
import { useReduceMotion } from '../ui/useRiseIn';
import {
  AnimatedG,
  AnimatedPath,
  CarBody,
  DEEP,
  INK,
  MINT,
  SceneFrame,
  TEAL,
  WHITE,
  Wheels,
  YELLOW,
  useStageClocks,
} from './sceneParts';
import { arcTable, pointAlong, useSceneClock } from './sceneMotion';

const LOOP = 6000;
const DAY_ORDER = [0, 5, 1, 9, 6, 2, 10, 7, 3, 11, 4, 8];
const COIN_ARC = arcTable({ x: 112, y: 92 }, { x: 130, y: 40 }, { x: 170, y: 40 }, { x: 196, y: 84 });
const SPARKS = [
  { x: 26, y: 30, s: 0.9, color: YELLOW, phase: 0 },
  { x: 262, y: 150, s: 0.6, color: TEAL, phase: 0.4 },
  { x: 150, y: 26, s: 0.55, color: YELLOW, phase: 0.7 },
];

/** Days fill, coins hop into the wallet, the amount chip pops, the car drives. 6s loop. */
export default function EarnArt({ amount = '$1,240 a month' }) {
  const reduce = useReduceMotion();
  const stage = useStageClocks();
  const clock = useSceneClock(LOOP, true, reduce);
  const roadProps = useAnimatedProps(() => ({
    strokeDashoffset: clock.reduced.value ? 0 : -((clock.now.value % 900) / 900) * 34,
  }));
  const bobProps = useAnimatedProps(() => {
    if (clock.reduced.value) return { transform: [{ translateY: 0 }] };
    const u = (clock.now.value % 500) / 500;
    const wave = u < 0.5 ? u / 0.5 : 1 - (u - 0.5) / 0.5;
    return { transform: [{ translateY: -2 * wave }] };
  });
  const wheelProps = useAnimatedProps(() => ({
    transform: [{ rotate: `${clock.reduced.value ? 0 : (clock.now.value / 600) * 360}deg` }],
  }));
  const gulpProps = useAnimatedProps(() => {
    if (clock.reduced.value) return { transform: [{ translateX: 206 }, { translateY: 104 }, { scale: 1 }, { translateX: -206 }, { translateY: -104 }] };
    const p = clock.now.value / LOOP;
    const bump = [0.26, 0.44, 0.62].some((mark) => Math.abs(p - mark) < 0.02);
    const scale = bump ? 1.06 : 1;
    return { transform: [{ translateX: 206 }, { translateY: 104 }, { scale }, { translateX: -206 }, { translateY: -104 }] };
  });
  const chipProps = useAnimatedProps(() => {
    if (clock.reduced.value) return { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] };
    const p = clock.now.value / LOOP;
    if (p < 0.64 || p > 0.98) return { opacity: 0, transform: [{ translateY: 8 }, { scale: 0.7 }] };
    const shown = p >= 0.72;
    return { opacity: shown ? 1 : (p - 0.64) / 0.08, transform: [{ translateY: shown ? 0 : 4 }, { scale: shown ? 1 : 0.85 }] };
  });

  return (
    <SceneFrame spin={stage.spin} tw={stage.tw} sparks={SPARKS}>
      <AnimatedPath d="M70 182 H210" stroke={TEAL} strokeWidth={3} strokeLinecap="round" strokeDasharray="18 16" animatedProps={roadProps} />
      <CalendarFrame />
      {DAY_ORDER.slice(0, 9).map((slot, index) => (
        <BookedDay key={slot} slot={slot} index={index} clock={clock} />
      ))}
      <AnimatedG animatedProps={gulpProps}>
        <G transform="rotate(-7 204 73)">
          <Rect x="170" y="56" width="68" height="34" rx="5" fill={MINT} stroke={TEAL} strokeWidth={2} />
        </G>
        <Rect x="160" y="74" width="92" height="64" rx="14" fill={TEAL} />
        <Rect x="160" y="74" width="92" height="16" rx="8" fill={DEEP} opacity={0.5} />
        <Rect x="212" y="96" width="44" height="26" rx="9" fill={DEEP} />
        <Circle cx="226" cy="109" r="4.5" fill={YELLOW} />
      </AnimatedG>
      <G transform="translate(206 36)">
        <AnimatedG animatedProps={chipProps}>
          <Rect x="-58" y="-14" width="116" height="28" rx="14" fill={WHITE} />
          <SvgText x="0" y="5" textAnchor="middle" fontFamily={fonts.heavy} fontSize="12.5" fill={DEEP}>{amount}</SvgText>
        </AnimatedG>
      </G>
      <Ellipse cx="140" cy="177" rx="40" ry="4" fill={INK} opacity={0.1} />
      <AnimatedG animatedProps={bobProps}>
        <G transform="translate(140 178) scale(0.82)">
          <CarBody />
          <Wheels wheelProps={wheelProps} />
        </G>
      </AnimatedG>
      {reduce ? null : [1000, 2100, 3200].map((delay) => (
        <Coin key={delay} delay={delay} clock={clock} />
      ))}
    </SceneFrame>
  );
}

function CalendarFrame() {
  return (
    <G>
      <Rect x="30" y="46" width="100" height="96" rx="16" fill={WHITE} />
      <Path d="M30 62 a16 16 0 0 1 16 -16 h68 a16 16 0 0 1 16 16 v6 h-100Z" fill={TEAL} />
      <Rect x="48" y="39" width="6" height="15" rx="3" fill={DEEP} />
      <Rect x="106" y="39" width="6" height="15" rx="3" fill={DEEP} />
      <SvgText x="80" y="62" textAnchor="middle" fontFamily={fonts.heavy} fontSize="10.5" fill={WHITE}>DEC</SvgText>
      {Array.from({ length: 12 }, (_, i) => {
        const col = i % 4;
        const row = Math.floor(i / 4);
        return <Rect key={i} x={40 + col * 21} y={76 + row * 20} width="16" height="14" rx="4" fill={MINT} />;
      })}
    </G>
  );
}

function BookedDay({ slot, index, clock }) {
  const col = slot % 4;
  const row = Math.floor(slot / 4);
  const x = 40 + col * 21;
  const y = 76 + row * 20;
  const props = useAnimatedProps(() => {
    if (clock.reduced.value) return { opacity: 1, transform: [{ translateX: x + 8 }, { translateY: y + 7 }, { scale: 1 }, { translateX: -(x + 8) }, { translateY: -(y + 7) }] };
    const delay = 250 + index * 320;
    const p = ((clock.now.value - delay + LOOP) % LOOP) / LOOP;
    let opacity = 0;
    let scale = 0.4;
    if (p < 0.04) {
      opacity = 0;
    } else if (p < 0.1) {
      const u = (p - 0.04) / 0.06;
      opacity = u;
      scale = 0.4 + 0.6 * u;
    } else if (p < 0.86) {
      opacity = 1;
      scale = 1;
    } else if (p < 0.94) {
      const u = (p - 0.86) / 0.08;
      opacity = 1 - u;
      scale = 1 - 0.6 * u;
    }
    return {
      opacity,
      transform: [{ translateX: x + 8 }, { translateY: y + 7 }, { scale }, { translateX: -(x + 8) }, { translateY: -(y + 7) }],
    };
  });
  return (
    <AnimatedG animatedProps={props}>
      <Rect x={x} y={y} width="16" height="14" rx="4" fill={TEAL} />
    </AnimatedG>
  );
}

function Coin({ delay, clock }) {
  const props = useAnimatedProps(() => {
    if (clock.reduced.value) return { opacity: 0 };
    const p = ((clock.now.value - delay + LOOP) % LOOP) / LOOP;
    if (p < 0.06 || p > 0.28) return { opacity: 0, transform: [{ translateX: 112 }, { translateY: 92 }, { scale: 0.5 }] };
    const u = Math.min(1, Math.max(0, (p - 0.06) / 0.18));
    const point = pointAlong(COIN_ARC, u);
    const opacity = p < 0.1 ? (p - 0.06) / 0.04 : 1;
    return { opacity, transform: [{ translateX: point.x }, { translateY: point.y }, { scale: 0.5 + 0.5 * Math.min(1, u * 3) }] };
  });
  return (
    <AnimatedG animatedProps={props}>
      <Circle r="10.5" fill={YELLOW} stroke="#D98B33" strokeWidth={1.6} />
      <Circle r="7" fill="none" stroke="#D98B33" strokeWidth={1} />
    </AnimatedG>
  );
}
