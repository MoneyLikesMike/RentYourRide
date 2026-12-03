import { useAnimatedProps } from 'react-native-reanimated';
import { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { fonts } from '../../constants/theme';
import { useReduceMotion } from '../ui/useRiseIn';
import {
  AnimatedG,
  ConfettiBurst,
  DEEP,
  INK,
  MINT,
  SceneFrame,
  TEAL,
  WHITE,
  YELLOW,
  useStageClocks,
} from './sceneParts';
import { arcTable, pointAlong, popAt, useSceneClock } from './sceneMotion';
import { sceneCalendarCells } from '../../utils/sceneCalendar';

const KEY_ARC = arcTable({ x: 160, y: 120 }, { x: 180, y: 70 }, { x: 196, y: 60 }, { x: 216, y: 70 });
const SPARKS = [
  { x: 24, y: 36, s: 0.9, color: YELLOW, phase: 0 },
  { x: 256, y: 160, s: 0.6, color: TEAL, phase: 0.4 },
  { x: 196, y: 24, s: 0.55, color: YELLOW, phase: 0.7 },
];

/** Trip days fill, keys fly to the guest, a check pops, confetti once. */
export default function RequestAcceptedArt({ month = 'DEC', days = [4, 5, 6], initial = '' }) {
  const reduce = useReduceMotion();
  const stage = useStageClocks();
  const clock = useSceneClock(3600, false, reduce);
  const guestProps = useAnimatedProps(() => {
    const pop = popAt(clock.now.value, 300, 700);
    if (clock.reduced.value) return { opacity: 1, transform: [{ scale: 1 }] };
    return { opacity: pop.o, transform: [{ translateX: 226 }, { translateY: 74 }, { scale: pop.s }, { translateX: -226 }, { translateY: -74 }] };
  });
  const badgeProps = useAnimatedProps(() => {
    const pop = popAt(clock.now.value, 2200, 600);
    if (clock.reduced.value) return { opacity: 1, transform: [{ scale: 1 }] };
    return { opacity: pop.o, transform: [{ scale: pop.s }] };
  });
  const keyProps = useAnimatedProps(() => {
    if (clock.reduced.value) return { opacity: 0 };
    const t = clock.now.value;
    if (t < 1200 || t > 2300) return { opacity: 0 };
    const u = Math.min(1, (t - 1200) / 1000);
    const point = pointAlong(KEY_ARC, u);
    return { opacity: u < 0.08 ? u / 0.08 : 1, transform: [{ translateX: point.x }, { translateY: point.y }] };
  });

  return (
    <SceneFrame spin={stage.spin} tw={stage.tw} sparks={SPARKS}>
      <MonthFrame x={36} y={44} month={month} />
      {sceneCalendarCells(days).map((day, index) => {
        const on = day !== '' && days.includes(day);
        const order = on ? days.indexOf(day) : 0;
        return (
          <CalDay
            key={`${day}-${index}`}
            index={index}
            label={day}
            on={on}
            delay={500 + order * 200}
            clock={clock}
            originX={46}
          />
        );
      })}
      <AnimatedG animatedProps={guestProps}>
        <Circle cx="226" cy="74" r="24" fill={WHITE} />
        <Circle cx="226" cy="74" r="20" fill="#F6C9A0" />
        <SvgText x="226" y="81" textAnchor="middle" fontFamily={fonts.heavy} fontSize="18" fill={INK}>{initial || 'A'}</SvgText>
      </AnimatedG>
      <G transform="translate(244 98)">
        <AnimatedG animatedProps={badgeProps}>
          <Circle r="13" fill={TEAL} stroke={WHITE} strokeWidth={3.5} />
          <Path d="M-6 .5l4 4L6.5-4.5" fill="none" stroke={WHITE} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
        </AnimatedG>
      </G>
      {reduce ? null : (
        <AnimatedG animatedProps={keyProps}>
          <Circle r="6" fill={YELLOW} stroke={INK} strokeWidth={1.4} />
          <Circle r="2" fill={WHITE} />
          <Path d="M5.5 0h8.5M11 0v3.2" stroke={INK} strokeWidth={2} strokeLinecap="round" />
        </AnimatedG>
      )}
      {reduce ? null : (
        <ConfettiBurst now={clock.now} reduced={clock.reduced} start={2200} cx={226} cy={70} />
      )}
    </SceneFrame>
  );
}

export function MonthFrame({ x, y, month }) {
  const w = 132;
  return (
    <G>
      <Rect x={x} y={y} width={w} height="116" rx="16" fill={WHITE} />
      <Path d={`M${x} ${y + 16} a16 16 0 0 1 16 -16 h${w - 32} a16 16 0 0 1 16 16 v6 h-${w}Z`} fill={TEAL} />
      <Rect x={x + 18} y={y - 7} width="6" height="15" rx="3" fill={DEEP} />
      <Rect x={x + w - 24} y={y - 7} width="6" height="15" rx="3" fill={DEEP} />
      <SvgText x={x + w / 2} y={y + 16} textAnchor="middle" fontFamily={fonts.heavy} fontSize="10.5" fill={WHITE}>{month}</SvgText>
    </G>
  );
}

function CalDay({ index, label, on, delay, clock, originX }) {
  const col = index % 7;
  const row = Math.floor(index / 7);
  const x = originX + col * 16.5;
  const y = 82 + row * 32;
  const props = useAnimatedProps(() => {
    if (!on) return { opacity: 1, transform: [{ scale: 1 }] };
    if (clock.reduced.value) {
      return { opacity: 1, transform: [{ translateX: x + 7 }, { translateY: y + 12 }, { scale: 1 }, { translateX: -(x + 7) }, { translateY: -(y + 12) }] };
    }
    const pop = popAt(clock.now.value, delay, 400);
    return {
      opacity: pop.o,
      transform: [{ translateX: x + 7 }, { translateY: y + 12 }, { scale: 0.3 + 0.7 * pop.s }, { translateX: -(x + 7) }, { translateY: -(y + 12) }],
    };
  });
  return (
    <G>
      <AnimatedG animatedProps={props}>
        <Rect x={x} y={y} width="14" height="24" rx="5" fill={on ? TEAL : MINT} />
        <SvgText x={x + 7} y={y + 16} textAnchor="middle" fontFamily={fonts.heavy} fontSize="8.5" fill={on ? WHITE : '#5E7175'}>{label === '' ? '' : String(label)}</SvgText>
      </AnimatedG>
    </G>
  );
}
