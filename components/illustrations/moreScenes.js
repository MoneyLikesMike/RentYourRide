import { useAnimatedProps } from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { fonts } from '../../constants/theme';
import { useReduceMotion } from '../ui/useRiseIn';
import {
  AnimatedCircle,
  AnimatedG,
  AnimatedPath,
  AnimatedPolygon,
  CarBody,
  CheckMark,
  ConfettiBurst,
  DEEP,
  HostFace,
  INK,
  MINT,
  SceneFrame,
  TEAL,
  WHITE,
  Wheels,
  YELLOW,
  starPoints,
  useStageClocks,
} from './sceneParts';
import { arcTable, ease, pointAlong, popAt, useSceneClock } from './sceneMotion';

const PLANE_PATH = arcTable({ x: 150, y: 76 }, { x: 176, y: 44 }, { x: 204, y: 40 }, { x: 222, y: 56 });
const COIN_PATH = arcTable({ x: 214, y: 104 }, { x: 196, y: 40 }, { x: 140, y: 44 }, { x: 112, y: 104 });
const PHOTO_PATH = arcTable({ x: 120, y: 92 }, { x: 140, y: 30 }, { x: 190, y: 30 }, { x: 214, y: 96 });

/** The "+N days" pill on the extension scenes: the real day count, wider when the word is plural. */
function plusDaysLabel(days) {
  const n = Math.max(1, Math.round(Number(days) || 1));
  const wide = n !== 1 || n >= 10;
  return { label: `+${n} day${n === 1 ? '' : 's'}`, half12: wide ? 28 : 22, half13: wide ? 34 : 30 };
}

function loopUnit(now, delay, period) {
  'worklet';
  if (now < delay) return -1;
  return ((now - delay) % period) / period;
}

/** Digits travel the full calendar window, so the outgoing day is gone before the next one enters. */
const DAY_TRAVEL = 56;

function DayWindow({ oldProps, newProps, fromDay, toDay }) {
  return (
    <G>
      <Defs>
        <ClipPath id="calendar-day">
          <Rect x="52" y="74" width="88" height="68" rx="4" />
        </ClipPath>
      </Defs>
      <G clipPath="url(#calendar-day)">
        <AnimatedG animatedProps={oldProps}>
          <SvgText x="96" y="124" textAnchor="middle" fontFamily={fonts.display} fontSize="40" fill={INK}>{fromDay}</SvgText>
        </AnimatedG>
        <AnimatedG animatedProps={newProps}>
          <SvgText x="96" y="124" textAnchor="middle" fontFamily={fonts.display} fontSize="40" fill={DEEP}>{toDay}</SvgText>
        </AnimatedG>
      </G>
    </G>
  );
}

const STARS = [0, 1, 2, 3, 4].map((i) => {
  const a = ((-60 + i * 30) * Math.PI) / 180;
  return {
    cx: Math.round(140 + 92 * Math.sin(a)),
    cy: Math.round(118 - 78 * Math.cos(a)),
    r: i === 2 ? 15 : 12.5,
    delay: 300 + i * 180,
    tw: 2000 + i * 300,
  };
});

export function ExtensionRequestedArt({ fromDay = '29', toDay = '30', month = 'NOV', days = 1 }) {
  const plus = plusDaysLabel(days);
  const reduce = useReduceMotion();
  const stage = useStageClocks();
  const once = useSceneClock(900, false, reduce);
  const loop = useSceneClock(5000, true, reduce);
  const calProps = useAnimatedProps(() => {
    const pop = popAt(once.now.value, 0, 700);
    return { opacity: pop.o, transform: [{ translateX: 96 }, { translateY: 98 }, { scale: pop.s }, { translateX: -96 }, { translateY: -98 }] };
  });
  const oldProps = useAnimatedProps(() => {
    if (loop.reduced.value) return { opacity: 0, transform: [{ translateY: -DAY_TRAVEL }] };
    const u = loopUnit(loop.now.value, 600, 5000);
    if (u < 0 || u < 0.12) return { opacity: 1, transform: [{ translateY: 0 }] };
    if (u < 0.19) {
      const k = (u - 0.12) / 0.07;
      return { opacity: 1 - k, transform: [{ translateY: -DAY_TRAVEL * k }] };
    }
    if (u < 0.9) return { opacity: 0, transform: [{ translateY: -DAY_TRAVEL }] };
    if (u < 0.95) return { opacity: 0, transform: [{ translateY: -DAY_TRAVEL }] };
    const k = (u - 0.95) / 0.05;
    return { opacity: k, transform: [{ translateY: -DAY_TRAVEL * (1 - k) }] };
  });
  const newProps = useAnimatedProps(() => {
    if (loop.reduced.value) return { opacity: 1, transform: [{ translateY: 0 }] };
    const u = loopUnit(loop.now.value, 600, 5000);
    if (u < 0 || u < 0.19) return { opacity: 0, transform: [{ translateY: DAY_TRAVEL }] };
    if (u < 0.26) {
      const k = (u - 0.19) / 0.07;
      return { opacity: k, transform: [{ translateY: DAY_TRAVEL * (1 - k) }] };
    }
    if (u < 0.9) return { opacity: 1, transform: [{ translateY: 0 }] };
    const k = Math.min(1, (u - 0.9) / 0.05);
    return { opacity: 1 - k, transform: [{ translateY: DAY_TRAVEL * k }] };
  });
  const plusProps = useAnimatedProps(() => {
    if (loop.reduced.value) return { opacity: 1, transform: [{ scale: 1 }] };
    const u = loopUnit(loop.now.value, 600, 5000);
    if (u < 0 || u < 0.16) return { opacity: 0, transform: [{ scale: 0.4 }] };
    if (u < 0.26) {
      const y = ease(u, 0.16, 0.1, 0.34, 1.56, 0.64, 1);
      return { opacity: Math.min(1, y), transform: [{ scale: 0.4 + 0.6 * y }] };
    }
    if (u < 0.9) return { opacity: 1, transform: [{ scale: 1 }] };
    return { opacity: 1 - (u - 0.9) / 0.1, transform: [{ scale: 1 - 0.6 * ((u - 0.9) / 0.1) }] };
  });
  const hostProps = useAnimatedProps(() => {
    const pop = popAt(once.now.value, 200, 700);
    return { opacity: pop.o, transform: [{ scale: pop.s }] };
  });
  const planeProps = useAnimatedProps(() => {
    if (loop.reduced.value) return { opacity: 0 };
    const u = loopUnit(loop.now.value, 600, 5000);
    if (u < 0.3 || u > 0.62) return { opacity: 0, transform: [{ translateX: 150 }, { translateY: 76 }] };
    const dist = u < 0.34 ? 0 : Math.min(1, (u - 0.34) / 0.24);
    const eased = ease(dist, 0, 1, 0.45, 0.05, 0.35, 1);
    const pt = pointAlong(PLANE_PATH, eased);
    let o = 1;
    if (u < 0.34) o = (u - 0.3) / 0.04;
    if (u > 0.58) o = 1 - (u - 0.58) / 0.04;
    const angle = Math.atan2(56 - 76, 222 - 150) * (180 / Math.PI);
    return { opacity: o, transform: [{ translateX: pt.x }, { translateY: pt.y }, { rotate: `${angle}deg` }] };
  });
  const trailProps = useAnimatedProps(() => {
    const u = loop.reduced.value ? 0.5 : loopUnit(loop.now.value, 600, 5000);
    const o = u >= 0.36 && u <= 0.6 ? 0.55 : 0.15;
    return { opacity: o };
  });
  const clockProps = useAnimatedProps(() => {
    if (loop.reduced.value) return { opacity: 1, transform: [{ scale: 1 }] };
    const u = loopUnit(loop.now.value, 600, 5000);
    if (u < 0 || u < 0.58) return { opacity: 0, transform: [{ scale: 0.3 }] };
    if (u < 0.66) {
      const k = (u - 0.58) / 0.08;
      return { opacity: k, transform: [{ scale: 0.3 + 0.7 * k }] };
    }
    if (u < 0.94) return { opacity: 1, transform: [{ scale: 1 }] };
    return { opacity: 1 - (u - 0.94) / 0.06, transform: [{ scale: 1 }] };
  });
  const handProps = useAnimatedProps(() => ({
    transform: [{ rotate: `${loop.reduced.value ? 0 : (loop.now.value / 1600) * 360}deg` }],
  }));
  return (
    <SceneFrame spin={stage.spin} tw={stage.tw} sparks={[{ x: 30, y: 60, s: 0.9, color: YELLOW, phase: 0 }, { x: 250, y: 160, s: 0.7, color: TEAL, phase: 0.4 }, { x: 176, y: 26, s: 0.55, color: YELLOW, phase: 0.7 }, { x: 24, y: 160, s: 0.5, color: TEAL, phase: 0.2 }]}>
      <AnimatedPath d="M150 76 C 176 44, 204 40, 222 56" fill="none" stroke={TEAL} strokeWidth={2} strokeLinecap="round" strokeDasharray="2 7" animatedProps={trailProps} />
      <AnimatedG animatedProps={calProps}>
        <Rect x="46" y="44" width="100" height="108" rx="18" fill={WHITE} />
        <Path d="M46 62 a18 18 0 0 1 18 -18 h64 a18 18 0 0 1 18 18 v8 h-100Z" fill={TEAL} />
        <Rect x="70" y="36" width="7" height="18" rx="3.5" fill={DEEP} />
        <Rect x="115" y="36" width="7" height="18" rx="3.5" fill={DEEP} />
        <SvgText x="96" y="64" textAnchor="middle" fontFamily={fonts.heavy} fontSize="12" fill={WHITE}>{month}</SvgText>
        <DayWindow oldProps={oldProps} newProps={newProps} fromDay={fromDay} toDay={toDay} />
        <G transform="translate(140 146)">
          <AnimatedG animatedProps={plusProps}>
            <Rect x={-plus.half12} y="-12" width={plus.half12 * 2} height="24" rx="12" fill={YELLOW} stroke={WHITE} strokeWidth={3} />
            <SvgText x="0" y="5" textAnchor="middle" fontFamily={fonts.heavy} fontSize="12" fill={INK}>{plus.label}</SvgText>
          </AnimatedG>
        </G>
      </AnimatedG>
      <G transform="translate(236 66)"><AnimatedG animatedProps={hostProps}><Circle r="22" fill={WHITE} /><HostFace /></AnimatedG></G>
      <G transform="translate(254 90)">
        <AnimatedG animatedProps={clockProps}>
          <Circle r="13" fill={YELLOW} stroke={WHITE} strokeWidth={3.5} />
          <Circle r="6.5" fill="none" stroke={INK} strokeWidth={2} />
          <AnimatedG animatedProps={handProps}><Path d="M0 0V-4.2" stroke={INK} strokeWidth={2} strokeLinecap="round" /></AnimatedG>
          <Path d="M0 0h3" stroke={INK} strokeWidth={2} strokeLinecap="round" />
        </AnimatedG>
      </G>
      <AnimatedG animatedProps={planeProps}>
        <Path d="M-10 0 L11 -8.5 L4 9.5 L0 2 Z" fill={TEAL} />
        <Path d="M0 2 L11 -8.5 L-2.5 0.7 Z" fill={DEEP} />
      </AnimatedG>
    </SceneFrame>
  );
}

export function ExtensionApprovedArt({ fromDay = '29', toDay = '30', month = 'NOV', days = 1 }) {
  const plus = plusDaysLabel(days);
  const reduce = useReduceMotion();
  const stage = useStageClocks();
  const clock = useSceneClock(4000, false, reduce, fromDay && toDay ? `${fromDay}-${toDay}` : '');
  const calProps = useAnimatedProps(() => {
    const pop = popAt(clock.now.value, 0, 700);
    return { opacity: pop.o, transform: [{ translateX: 96 }, { translateY: 98 }, { scale: pop.s }, { translateX: -96 }, { translateY: -98 }] };
  });
  const oldProps = useAnimatedProps(() => {
    if (clock.reduced.value || clock.now.value >= 1150) return { opacity: 0, transform: [{ translateY: -DAY_TRAVEL }] };
    if (clock.now.value <= 700) return { opacity: 1, transform: [{ translateY: 0 }] };
    const k = (clock.now.value - 700) / 450;
    return { opacity: 1 - k, transform: [{ translateY: -DAY_TRAVEL * k }] };
  });
  const newProps = useAnimatedProps(() => {
    if (clock.reduced.value || clock.now.value >= 1850) return { opacity: 1, transform: [{ translateY: 0 }] };
    if (clock.now.value < 1150) return { opacity: 0, transform: [{ translateY: DAY_TRAVEL }] };
    const k = Math.min(1, (clock.now.value - 1150) / 700);
    return { opacity: k, transform: [{ translateY: DAY_TRAVEL * (1 - k) }] };
  });
  const plusProps = useAnimatedProps(() => {
    const pop = popAt(clock.now.value, 1200, 600);
    return { opacity: pop.o, transform: [{ scale: pop.s }] };
  });
  const badgeProps = useAnimatedProps(() => {
    const pop = popAt(clock.now.value, 1450, 600);
    return { opacity: pop.o, transform: [{ scale: pop.s }] };
  });
  const tickProps = useAnimatedProps(() => ({ strokeDashoffset: 24 * (1 - ease(clock.now.value, 1750, 400, 0.65, 0, 0.35, 1)) }));
  const wheelProps = useAnimatedProps(() => ({ transform: [{ rotate: '0deg' }] }));
  return (
    <SceneFrame spin={stage.spin} tw={stage.tw} sparks={[{ x: 30, y: 60, s: 0.9, color: YELLOW, phase: 0 }, { x: 250, y: 48, s: 0.7, color: TEAL, phase: 0.4 }, { x: 196, y: 26, s: 0.55, color: YELLOW, phase: 0.7 }, { x: 24, y: 160, s: 0.5, color: TEAL, phase: 0.2 }]}>
      <Path d="M160 167 H262" stroke={TEAL} strokeOpacity={0.25} strokeWidth={2} strokeLinecap="round" strokeDasharray="10 9" />
      <Ellipse cx="214" cy="161" rx="38" ry="4.5" fill={INK} opacity={0.12} />
      <G transform="translate(214 162) scale(0.85)"><CarBody /><Wheels wheelProps={wheelProps} /></G>
      <AnimatedG animatedProps={calProps}>
        <Rect x="46" y="44" width="100" height="108" rx="18" fill={WHITE} />
        <Path d="M46 62 a18 18 0 0 1 18 -18 h64 a18 18 0 0 1 18 18 v8 h-100Z" fill={TEAL} />
        <Rect x="70" y="36" width="7" height="18" rx="3.5" fill={DEEP} />
        <Rect x="115" y="36" width="7" height="18" rx="3.5" fill={DEEP} />
        <SvgText x="96" y="64" textAnchor="middle" fontFamily={fonts.heavy} fontSize="12" fill={WHITE}>{month}</SvgText>
        <DayWindow oldProps={oldProps} newProps={newProps} fromDay={fromDay} toDay={toDay} />
        <G transform="translate(96 168)">
          <AnimatedG animatedProps={plusProps}>
            <Rect x={-plus.half13} y="-13" width={plus.half13 * 2} height="26" rx="13" fill={YELLOW} stroke={WHITE} strokeWidth={3} />
            <SvgText x="0" y="5" textAnchor="middle" fontFamily={fonts.heavy} fontSize="13" fill={INK}>{plus.label}</SvgText>
          </AnimatedG>
        </G>
      </AnimatedG>
      <ConfettiBurst now={clock.now} reduced={clock.reduced} start={1450} cx={144} cy={50} />
      <G transform="translate(144 50)">
        <AnimatedG animatedProps={badgeProps}>
          <Circle r="17" fill={TEAL} stroke={WHITE} strokeWidth={4} />
          <CheckMark tickProps={tickProps} />
        </AnimatedG>
      </G>
    </SceneFrame>
  );
}

export function ExtensionDeclinedArt({ fromDay = '29', month = 'NOV', returnLabel, toDay }) {
  const reduce = useReduceMotion();
  const stage = useStageClocks();
  const clock = useSceneClock(3200, false, reduce);
  const calProps = useAnimatedProps(() => {
    const pop = popAt(clock.now.value, 0, 700);
    return { opacity: pop.o, transform: [{ translateX: 96 }, { translateY: 98 }, { scale: pop.s }, { translateX: -96 }, { translateY: -98 }] };
  });
  const shakeProps = useAnimatedProps(() => {
    const t = clock.now.value;
    if (clock.reduced.value || t < 1600 || t > 2100) return { transform: [{ translateX: 0 }] };
    const u = (t - 1600) / 500;
    const x = u < 0.2 ? -4 * (u / 0.2) : u < 0.4 ? -4 + 8 * ((u - 0.2) / 0.2) : u < 0.6 ? 4 - 7 * ((u - 0.4) / 0.2) : u < 0.8 ? -3 + 5 * ((u - 0.6) / 0.2) : 2 * (1 - (u - 0.8) / 0.2);
    return { transform: [{ translateX: x }] };
  });
  const tryProps = useAnimatedProps(() => {
    if (clock.reduced.value) return { opacity: 0, transform: [{ translateY: 18 }] };
    const t = clock.now.value;
    if (t < 700) return { opacity: 0, transform: [{ translateY: 18 }] };
    const u = Math.min(1, (t - 700) / 1000);
    if (u < 0.45) {
      const k = u / 0.45;
      return { opacity: 0.55 * k, transform: [{ translateY: 18 - 12 * k }] };
    }
    const k = (u - 0.45) / 0.55;
    return { opacity: 0.55 * (1 - k), transform: [{ translateY: 6 + 12 * k }] };
  });
  const badgeProps = useAnimatedProps(() => {
    const pop = popAt(clock.now.value, 1900, 600);
    return { opacity: pop.o, transform: [{ scale: pop.s }] };
  });
  const pinProps = useAnimatedProps(() => {
    const pop = popAt(clock.now.value, 2200, 600);
    return { opacity: pop.o, transform: [{ scale: pop.s }] };
  });
  return (
    <SceneFrame spin={stage.spin} tw={stage.tw} sparks={[{ x: 30, y: 60, s: 0.9, color: YELLOW, phase: 0 }, { x: 250, y: 160, s: 0.7, color: TEAL, phase: 0.4 }, { x: 196, y: 30, s: 0.55, color: YELLOW, phase: 0.7 }, { x: 24, y: 160, s: 0.5, color: TEAL, phase: 0.2 }]}>
      <AnimatedG animatedProps={calProps}>
        <Rect x="46" y="44" width="100" height="108" rx="18" fill={WHITE} />
        <Path d="M46 62 a18 18 0 0 1 18 -18 h64 a18 18 0 0 1 18 18 v8 h-100Z" fill={TEAL} />
        <Rect x="70" y="36" width="7" height="18" rx="3.5" fill={DEEP} />
        <Rect x="115" y="36" width="7" height="18" rx="3.5" fill={DEEP} />
        <SvgText x="96" y="64" textAnchor="middle" fontFamily={fonts.heavy} fontSize="12" fill={WHITE}>{month}</SvgText>
        <G>
          <Defs>
            <ClipPath id="declined-day">
              <Rect x="52" y="74" width="88" height="68" rx="4" />
            </ClipPath>
          </Defs>
          <G clipPath="url(#declined-day)">
            <AnimatedG animatedProps={shakeProps}>
              <SvgText x="96" y="124" textAnchor="middle" fontFamily={fonts.display} fontSize="40" fill={INK}>{fromDay}</SvgText>
            </AnimatedG>
            {toDay ? (
              <AnimatedG animatedProps={tryProps}>
                <SvgText x="96" y="124" textAnchor="middle" fontFamily={fonts.display} fontSize="40" fill={DEEP}>{toDay}</SvgText>
              </AnimatedG>
            ) : null}
          </G>
        </G>
      </AnimatedG>
      <G transform="translate(212 104)">
        <AnimatedG animatedProps={pinProps}>
          <Rect x="-46" y="-24" width="92" height="48" rx="16" fill={WHITE} />
          <Circle cx="-26" r="12" fill={MINT} />
          <Path d="M-26 -6v6l4 3" fill="none" stroke={DEEP} strokeWidth={2.4} strokeLinecap="round" />
          <SvgText x="-8" y="-3" fontFamily={fonts.heavy} fontSize="11" fill="#5B6B70">Return</SvgText>
          <SvgText x="-8" y="12" fontFamily={fonts.heavy} fontSize="13" fill={INK}>{returnLabel || `${month.slice(0, 1)}${month.slice(1).toLowerCase()} ${fromDay}`}</SvgText>
        </AnimatedG>
      </G>
      <G transform="translate(144 50)">
        <AnimatedG animatedProps={badgeProps}>
          <Circle r="17" fill={INK} stroke={WHITE} strokeWidth={4} />
          <Path d="M-5.5-5.5l11 11M5.5-5.5l-11 11" stroke={WHITE} strokeWidth={3.4} strokeLinecap="round" />
        </AnimatedG>
      </G>
    </SceneFrame>
  );
}

export function RefundArt() {
  const reduce = useReduceMotion();
  const stage = useStageClocks();
  const once = useSceneClock(2200, false, reduce);
  const loop = useSceneClock(4800, true, reduce);
  const rcProps = useAnimatedProps(() => {
    const pop = popAt(once.now.value, 0, 700);
    return { opacity: pop.o, transform: [{ translateX: 216 }, { translateY: 100 }, { scale: pop.s }, { translateX: -216 }, { translateY: -100 }] };
  });
  const cardProps = useAnimatedProps(() => {
    const pop = popAt(once.now.value, 150, 700);
    return { opacity: pop.o, transform: [{ translateX: 98 }, { translateY: 113 }, { scale: pop.s }, { translateX: -98 }, { translateY: -113 }] };
  });
  const bumpProps = useAnimatedProps(() => {
    if (loop.reduced.value) return { transform: [{ scale: 1 }] };
    const u = (loop.now.value % 4800) / 4800;
    const hit = (u > 0.26 && u < 0.32) || (u > 0.38 && u < 0.44) || (u > 0.48 && u < 0.54);
    return { transform: [{ scale: hit ? 1.05 : 1 }] };
  });
  const glowProps = useAnimatedProps(() => {
    if (loop.reduced.value) return { opacity: 0 };
    const u = (loop.now.value % 4800) / 4800;
    let o = 0;
    if (u >= 0.22 && u < 0.34) o = 0.5 * ((u - 0.22) / 0.12);
    else if (u >= 0.34 && u < 0.6) o = 0.5;
    else if (u >= 0.6 && u < 0.8) o = 0.5 * (1 - (u - 0.6) / 0.2);
    return { opacity: o };
  });
  const badgeProps = useAnimatedProps(() => {
    const pop = popAt(once.now.value, 1600, 600);
    return { opacity: pop.o, transform: [{ scale: pop.s }] };
  });
  const arrowProps = useAnimatedProps(() => {
    if (loop.reduced.value) return { transform: [{ translateX: 0 }] };
    const u = (loop.now.value % 1600) / 1600;
    const x = u < 0.5 ? -4 * (u / 0.5) : -4 * (1 - (u - 0.5) / 0.5);
    return { transform: [{ translateX: x }] };
  });
  return (
    <SceneFrame spin={stage.spin} tw={stage.tw} sparks={[{ x: 30, y: 60, s: 0.9, color: YELLOW, phase: 0 }, { x: 256, y: 166, s: 0.6, color: TEAL, phase: 0.4 }, { x: 150, y: 26, s: 0.55, color: YELLOW, phase: 0.7 }, { x: 26, y: 160, s: 0.5, color: TEAL, phase: 0.2 }]}>
      <AnimatedG animatedProps={rcProps}>
        <Path d="M188 46 h56 v110 l-7 -5 -7 5 -7 -5 -7 5 -7 -5 -7 5 -7 -5 -7 5Z" fill={WHITE} />
        <Rect x="198" y="60" width="36" height="5" rx="2.5" fill={MINT} />
        <Rect x="198" y="74" width="26" height="5" rx="2.5" fill={MINT} />
        <Rect x="198" y="88" width="32" height="5" rx="2.5" fill={MINT} />
        <Rect x="198" y="112" width="36" height="16" rx="8" fill={MINT} />
        <SvgText x="216" y="124" textAnchor="middle" fontFamily={fonts.heavy} fontSize="10" fill={DEEP}>REFUND</SvgText>
      </AnimatedG>
      <G transform="translate(170 64)"><AnimatedG animatedProps={arrowProps}><Path d="M10 0 H-8 M-2 -6 L-8 0 L-2 6" fill="none" stroke={TEAL} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" opacity={0.7} /></AnimatedG></G>
      <AnimatedG animatedProps={cardProps}>
        <AnimatedG animatedProps={bumpProps}>
          <AnimatedEllipseGlow glowProps={glowProps} />
          <Rect x="40" y="76" width="116" height="74" rx="14" fill={TEAL} />
          <Rect x="40" y="92" width="116" height="14" fill={DEEP} opacity={0.55} />
          <Rect x="54" y="116" width="22" height="16" rx="4" fill={YELLOW} />
          <Rect x="84" y="128" width="30" height="5" rx="2.5" fill={WHITE} opacity={0.7} />
          <Rect x="118" y="128" width="20" height="5" rx="2.5" fill={WHITE} opacity={0.7} />
        </AnimatedG>
      </AnimatedG>
      <G transform="translate(150 80)">
        <AnimatedG animatedProps={badgeProps}>
          <Circle r="16" fill={WHITE} stroke={TEAL} strokeWidth={3} />
          <Path d="M-7 .5l4.6 4.6L7.5-5" fill="none" stroke={TEAL} strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round" />
        </AnimatedG>
      </G>
      {[0, 550, 1100].map((delay) => <HopCoin key={delay} delay={delay} loop={loop} />)}
    </SceneFrame>
  );
}

function AnimatedEllipseGlow({ glowProps }) {
  return <AnimatedCircle cx="98" cy="112" r="36" fill={YELLOW} animatedProps={glowProps} />;
}

function HopCoin({ delay, loop }) {
  const props = useAnimatedProps(() => {
    if (loop.reduced.value) return { opacity: 0 };
    const u = loopUnit(loop.now.value, delay, 4800);
    if (u < 0 || u < 0.04 || u > 0.3) return { opacity: 0, transform: [{ translateX: 214 }, { translateY: 104 }, { scale: 0.6 }] };
    let dist = 0;
    let o = 1;
    let s = 1;
    if (u < 0.09) {
      o = (u - 0.04) / 0.05;
      s = 0.6 + 0.4 * o;
    } else if (u < 0.26) dist = (u - 0.09) / 0.17;
    else {
      dist = 1;
      o = 1 - (u - 0.26) / 0.04;
      s = 1 - 0.4 * (1 - o);
    }
    const pt = pointAlong(COIN_PATH, dist);
    return { opacity: o, transform: [{ translateX: pt.x }, { translateY: pt.y }, { scale: s }] };
  });
  return (
    <AnimatedG animatedProps={props}>
      <Circle r="10.5" fill={YELLOW} stroke="#D98B33" strokeWidth={1.6} />
      <SvgText y="4" textAnchor="middle" fontFamily={fonts.heavy} fontSize="12" fill="#8A5A1C">$</SvgText>
    </AnimatedG>
  );
}

export function ReportSentArt() {
  const reduce = useReduceMotion();
  const stage = useStageClocks();
  const once = useSceneClock(900, false, reduce);
  const loop = useSceneClock(5000, true, reduce);
  const camProps = useAnimatedProps(() => {
    const pop = popAt(once.now.value, 0, 700);
    return { opacity: pop.o, transform: [{ translateX: 86 }, { translateY: 114 }, { scale: pop.s }, { translateX: -86 }, { translateY: -114 }] };
  });
  const shieldProps = useAnimatedProps(() => {
    const pop = popAt(once.now.value, 150, 700);
    return { opacity: pop.o, transform: [{ translateX: 214 }, { translateY: 100 }, { scale: pop.s }, { translateX: -214 }, { translateY: -100 }] };
  });
  const pressProps = useAnimatedProps(() => {
    const u = loop.reduced.value ? -1 : loopUnit(loop.now.value, 600, 5000);
    const down = u > 0.05 && u < 0.12;
    return { transform: [{ translateY: down ? 2 : 0 }] };
  });
  const flashProps = useAnimatedProps(() => {
    if (loop.reduced.value) return { opacity: 0 };
    const u = loopUnit(loop.now.value, 600, 5000);
    let o = 0;
    if (u >= 0.06 && u < 0.09) o = (u - 0.06) / 0.03;
    else if (u >= 0.09 && u < 0.16) o = 1 - (u - 0.09) / 0.07;
    return { opacity: o };
  });
  const photoProps = useAnimatedProps(() => {
    if (loop.reduced.value) return { opacity: 0 };
    const u = loopUnit(loop.now.value, 600, 5000);
    if (u < 0.12 || u > 0.52) return { opacity: 0, transform: [{ translateX: 120 }, { translateY: 92 }, { scale: 0.5 }] };
    let dist = 0;
    let o = 1;
    let s = 1;
    let rot = -6;
    if (u < 0.18) {
      const k = (u - 0.12) / 0.06;
      o = k;
      s = 0.5 + 0.5 * k;
      rot = -6 * k;
    } else if (u < 0.46) {
      dist = (u - 0.18) / 0.28;
      s = 1 - 0.2 * dist;
      rot = -6 + 14 * dist;
    } else {
      dist = 1;
      o = 1 - (u - 0.46) / 0.06;
      s = 0.8 - 0.4 * (1 - o);
      rot = 8;
    }
    const pt = pointAlong(PHOTO_PATH, dist);
    return { opacity: o, transform: [{ translateX: pt.x }, { translateY: pt.y }, { rotate: `${rot}deg` }, { scale: s }] };
  });
  const okProps = useAnimatedProps(() => {
    if (loop.reduced.value) return { opacity: 1, transform: [{ scale: 1 }] };
    const u = loopUnit(loop.now.value, 600, 5000);
    if (u < 0 || u < 0.48) return { opacity: 0, transform: [{ scale: 0.3 }] };
    if (u < 0.56) {
      const k = (u - 0.48) / 0.08;
      return { opacity: k, transform: [{ scale: 0.3 + 0.7 * k }] };
    }
    if (u < 0.94) return { opacity: 1, transform: [{ scale: 1 }] };
    return { opacity: 1 - (u - 0.94) / 0.06, transform: [{ scale: 1 }] };
  });
  const rippleProps = useAnimatedProps(() => {
    if (loop.reduced.value) return { opacity: 0, transform: [{ scale: 0.8 }] };
    const u = loopUnit(loop.now.value, 600, 5000);
    if (u < 0.48 || u > 0.72) return { opacity: 0, transform: [{ scale: 0.8 }] };
    const k = (u - 0.48) / 0.24;
    return { opacity: 0.55 * (1 - k), transform: [{ scale: 1 + 0.6 * k }] };
  });
  return (
    <SceneFrame spin={stage.spin} tw={stage.tw} sparks={[{ x: 30, y: 54, s: 0.9, color: YELLOW, phase: 0 }, { x: 256, y: 160, s: 0.6, color: TEAL, phase: 0.4 }, { x: 160, y: 22, s: 0.55, color: YELLOW, phase: 0.7 }, { x: 26, y: 166, s: 0.5, color: TEAL, phase: 0.2 }]}>
      <Path d="M120 92 C 140 30, 190 30, 214 96" fill="none" stroke={TEAL} strokeWidth={2} strokeLinecap="round" strokeDasharray="2 7" opacity={0.35} />
      <AnimatedG animatedProps={shieldProps}>
        <AnimatedCircle cx="214" cy="96" r="34" fill="none" stroke={TEAL} strokeWidth={2} animatedProps={rippleProps} />
        <Path d="M214 58 l32 12 v24 c0 22 -14 36 -32 44 c-18 -8 -32 -22 -32 -44 v-24Z" fill={WHITE} />
        <Path d="M214 66 l24 9 v19 c0 17 -10 28 -24 34 c-14 -6 -24 -17 -24 -34 v-19Z" fill={MINT} />
        <G transform="translate(214 98)">
          <AnimatedG animatedProps={okProps}>
            <Circle r="14" fill={TEAL} />
            <Path d="M-6 .5l4 4L6.5-4.5" fill="none" stroke={WHITE} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
          </AnimatedG>
        </G>
      </AnimatedG>
      <AnimatedG animatedProps={camProps}>
        <Rect x="34" y="78" width="104" height="72" rx="16" fill={INK} />
        <AnimatedG animatedProps={pressProps}><Rect x="52" y="70" width="22" height="12" rx="4" fill={INK} /></AnimatedG>
        <Path d="M74 78 l6 -10 h28 l6 10Z" fill={INK} />
        <Circle cx="86" cy="114" r="24" fill={DEEP} />
        <Circle cx="86" cy="114" r="16" fill={TEAL} />
        <Circle cx="86" cy="114" r="8" fill={INK} />
        <Circle cx="81" cy="109" r="3" fill={WHITE} opacity={0.8} />
        <Circle cx="124" cy="92" r="4" fill={YELLOW} />
        <AnimatedCircle cx="124" cy="92" r="20" fill={YELLOW} animatedProps={flashProps} />
      </AnimatedG>
      <AnimatedG animatedProps={photoProps}>
        <Rect x="-16" y="-13" width="32" height="26" rx="5" fill={WHITE} stroke={TEAL} strokeWidth={2} />
        <Path d="M-12 9 l8-9 6 6 4-4 6 7Z" fill={TEAL} />
        <Circle cx="8" cy="-5" r="3" fill={YELLOW} />
      </AnimatedG>
    </SceneFrame>
  );
}

export function ReviewSentArt() {
  const reduce = useReduceMotion();
  const stage = useStageClocks();
  const once = useSceneClock(4000, false, reduce);
  const beat = useSceneClock(1600, true, reduce);
  const cardProps = useAnimatedProps(() => {
    const pop = popAt(once.now.value, 0, 700);
    return { opacity: pop.o, transform: [{ translateX: 140 }, { translateY: 131 }, { scale: pop.s }, { translateX: -140 }, { translateY: -131 }] };
  });
  const heartProps = useAnimatedProps(() => {
    const pop = popAt(once.now.value, 1500, 600);
    return { opacity: pop.o, transform: [{ scale: pop.s }] };
  });
  const beatProps = useAnimatedProps(() => {
    if (beat.reduced.value || once.now.value < 2200) return { transform: [{ scale: 1 }] };
    const u = (beat.now.value % 1600) / 1600;
    let s = 1;
    if (u < 0.15) s = 1 + 0.15 * (u / 0.15);
    else if (u < 0.3) s = 1.15 - 0.11 * ((u - 0.15) / 0.15);
    else if (u < 0.4) s = 1.04 - 0.04 * ((u - 0.3) / 0.1);
    return { transform: [{ scale: s }] };
  });
  return (
    <SceneFrame spin={stage.spin} tw={stage.tw} sparks={[{ x: 30, y: 150, s: 0.9, color: TEAL, phase: 0 }, { x: 256, y: 166, s: 0.6, color: YELLOW, phase: 0.4 }, { x: 140, y: 182, s: 0.5, color: TEAL, phase: 0.7 }]}>
      <AnimatedG animatedProps={cardProps}>
        <Rect x="70" y="96" width="140" height="70" rx="18" fill={WHITE} />
        <Circle cx="98" cy="122" r="12" fill={MINT} />
        <Circle cx="98" cy="119" r="4.5" fill={DEEP} />
        <Path d="M90 130 c1-5 4-7 8-7 s7 2 8 7 a12 12 0 0 1 -16 0Z" fill={DEEP} />
        <Rect x="118" y="114" width="66" height="6" rx="3" fill={MINT} />
        <Rect x="118" y="126" width="46" height="6" rx="3" fill={MINT} />
        <Rect x="86" y="144" width="108" height="6" rx="3" fill="#E7EBEB" />
      </AnimatedG>
      {STARS.map((star) => <ReviewStar key={star.delay} star={star} once={once} />)}
      <ConfettiBurst now={once.now} reduced={once.reduced} start={1500} cx={140} cy={50} />
      <G transform="translate(206 150)">
        <AnimatedG animatedProps={heartProps}>
          <AnimatedG animatedProps={beatProps}>
            <Circle r="16" fill={TEAL} stroke={WHITE} strokeWidth={3.5} />
            <Path d="M0 6 C-8 0 -8 -6 -4 -7 C-2 -7.6 -.6 -6.4 0 -5 C.6 -6.4 2 -7.6 4 -7 C8 -6 8 0 0 6Z" fill={WHITE} />
          </AnimatedG>
        </AnimatedG>
      </G>
    </SceneFrame>
  );
}

function ReviewStar({ star, once }) {
  const props = useAnimatedProps(() => {
    const born = once.reduced.value || once.now.value >= star.delay + 550;
    const pop = popAt(once.now.value, star.delay, 550);
    let s = born ? 1 : pop.s / 1;
    let rot = born ? 0 : -40 * (1 - Math.min(1, pop.o));
    if (!once.reduced.value && once.now.value > star.tw) {
      const u = ((once.now.value - star.tw) % 2800) / 2800;
      const wave = u < 0.5 ? u / 0.5 : (1 - u) / 0.5;
      s *= 1 + 0.12 * wave;
    }
    return {
      opacity: born ? 1 : pop.o,
      transform: [{ translateX: star.cx }, { translateY: star.cy }, { rotate: `${rot}deg` }, { scale: Math.max(0.2, s) }, { translateX: -star.cx }, { translateY: -star.cy }],
    };
  });
  return <AnimatedPolygon points={starPoints(star.cx, star.cy, star.r)} fill={YELLOW} stroke="#E0952F" strokeWidth={1.4} animatedProps={props} />;
}

export function HostTripClosedArt({ amount = '+$123' }) {
  const reduce = useReduceMotion();
  const stage = useStageClocks();
  const once = useSceneClock(2000, false, reduce);
  const loop = useSceneClock(4600, true, reduce);
  const walletProps = useAnimatedProps(() => {
    const pop = popAt(once.now.value, 0, 700);
    return { opacity: pop.o, transform: [{ translateX: 140 }, { translateY: 120 }, { scale: pop.s }, { translateX: -140 }, { translateY: -120 }] };
  });
  const gulpProps = useAnimatedProps(() => {
    if (loop.reduced.value) return { transform: [{ scale: 1 }] };
    const u = (loop.now.value % 4600) / 4600;
    const hit = (u > 0.22 && u < 0.26) || (u > 0.44 && u < 0.48) || (u > 0.66 && u < 0.7);
    return { transform: [{ scale: hit ? 1.05 : 1 }] };
  });
  const chipProps = useAnimatedProps(() => {
    if (once.reduced.value || once.now.value >= 1800) return { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] };
    if (once.now.value < 1200) return { opacity: 0, transform: [{ translateY: 6 }, { scale: 0.7 }] };
    const y = ease(once.now.value, 1200, 600, 0.34, 1.56, 0.64, 1);
    return { opacity: Math.min(1, y), transform: [{ translateY: 6 * (1 - y) }, { scale: 0.7 + 0.3 * y }] };
  });
  const badgeProps = useAnimatedProps(() => {
    const pop = popAt(once.now.value, 500, 600);
    return { opacity: pop.o, transform: [{ scale: pop.s }] };
  });
  return (
    <SceneFrame spin={stage.spin} tw={stage.tw} sparks={[{ x: 44, y: 60, s: 1, color: YELLOW, phase: 0 }, { x: 242, y: 46, s: 0.7, color: TEAL, phase: 0.4 }, { x: 60, y: 150, s: 0.5, color: YELLOW, phase: 0.7 }, { x: 244, y: 140, s: 0.5, color: TEAL, phase: 0.2 }]}>
      {[{ x: 112, delay: 0 }, { x: 140, delay: 1000 }, { x: 126, delay: 2000 }].map((coin) => (
        <DropCoin key={coin.delay} coin={coin} loop={loop} />
      ))}
      <AnimatedG animatedProps={walletProps}>
        <AnimatedG animatedProps={gulpProps}>
          <Rect x="104" y="70" width="74" height="34" rx="5" fill={MINT} stroke={TEAL} strokeWidth={2} transform="rotate(-7 140 86)" />
          <Circle cx="141" cy="84" r="7" fill="none" stroke={TEAL} strokeWidth={2} transform="rotate(-7 140 86)" />
          <Rect x="82" y="86" width="116" height="78" rx="16" fill={TEAL} />
          <Rect x="82" y="86" width="116" height="20" rx="10" fill={DEEP} opacity={0.5} />
          <Rect x="150" y="112" width="52" height="30" rx="10" fill={DEEP} />
          <Circle cx="166" cy="127" r="5" fill={YELLOW} />
        </AnimatedG>
      </AnimatedG>
      {amount ? (
        <G transform="translate(140 52)">
          <AnimatedG animatedProps={chipProps}>
            <Rect x={-Math.max(38, String(amount).length * 5 + 16)} y="-14" width={Math.max(76, String(amount).length * 10 + 32)} height="28" rx="14" fill={WHITE} />
            <SvgText x="0" y="5" textAnchor="middle" fontFamily={fonts.heavy} fontSize="14" fill={DEEP}>{amount}</SvgText>
          </AnimatedG>
        </G>
      ) : null}
      <G transform="translate(196 158)">
        <AnimatedG animatedProps={badgeProps}>
          <Circle r="16" fill={WHITE} stroke={TEAL} strokeWidth={3} />
          <Path d="M-7 .5l4.6 4.6L7.5-5" fill="none" stroke={TEAL} strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round" />
        </AnimatedG>
      </G>
    </SceneFrame>
  );
}

function DropCoin({ coin, loop }) {
  const props = useAnimatedProps(() => {
    if (loop.reduced.value) return { opacity: 0 };
    const u = loopUnit(loop.now.value, coin.delay, 4600);
    if (u < 0 || u > 0.26) return { opacity: 0, transform: [{ translateX: coin.x }, { translateY: 34 }] };
    let o = 1;
    let y = 80;
    if (u < 0.06) {
      o = u / 0.06;
      y = 80 - 46 * (1 - o);
    } else if (u < 0.22) y = 80 - 46 * (1 - (u - 0.06) / 0.16);
    else {
      o = 1 - (u - 0.22) / 0.04;
      y = 84;
    }
    return { opacity: o, transform: [{ translateX: coin.x }, { translateY: y }] };
  });
  return (
    <AnimatedG animatedProps={props}>
      <Circle r="11" fill={YELLOW} stroke="#D98B33" strokeWidth={1.6} />
      <SvgText y="4" textAnchor="middle" fontFamily={fonts.heavy} fontSize="12" fill="#8A5A1C">$</SvgText>
    </AnimatedG>
  );
}
