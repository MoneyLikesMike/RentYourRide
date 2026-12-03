import { useAnimatedProps } from 'react-native-reanimated';
import { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { fonts } from '../../constants/theme';
import { useReduceMotion } from '../ui/useRiseIn';
import {
  AnimatedG,
  AnimatedRect,
  DEEP,
  INK,
  MINT,
  SceneFrame,
  TEAL,
  WHITE,
  useStageClocks,
} from './sceneParts';
import { popAt, useSceneClock } from './sceneMotion';
import { sceneCalendarCells } from '../../utils/sceneCalendar';

const GREY = '#C9D3D4';
const SPARKS = [
  { x: 34, y: 40, s: 0.8, color: TEAL, phase: 0 },
  { x: 250, y: 160, s: 0.5, color: TEAL, phase: 0.4 },
];

/** Requested days fade to grey and a calm cross pops. Once, no confetti. */
export default function RequestDeclinedArt({ month = 'DEC', days = [4, 5, 6] }) {
  const reduce = useReduceMotion();
  const stage = useStageClocks();
  const clock = useSceneClock(2400, false, reduce);
  const badgeProps = useAnimatedProps(() => {
    const pop = popAt(clock.now.value, 1300, 600);
    if (clock.reduced.value) return { opacity: 1, transform: [{ scale: 1 }] };
    return { opacity: pop.o, transform: [{ scale: pop.s }] };
  });

  return (
    <SceneFrame spin={stage.spin} tw={stage.tw} sparks={SPARKS}>
      <G>
        <Rect x="74" y="44" width="132" height="116" rx="16" fill={WHITE} />
        <Path d="M74 60 a16 16 0 0 1 16 -16 h100 a16 16 0 0 1 16 16 v6 h-132Z" fill={TEAL} />
        <Rect x="92" y="37" width="6" height="15" rx="3" fill={DEEP} />
        <Rect x="182" y="37" width="6" height="15" rx="3" fill={DEEP} />
        <SvgText x="140" y="60" textAnchor="middle" fontFamily={fonts.heavy} fontSize="10.5" fill={WHITE}>{month}</SvgText>
      </G>
      {sceneCalendarCells(days).map((day, index) => (
        <FadeDay key={`${day}-${index}`} index={index} label={day} on={day !== '' && days.includes(day)} clock={clock} />
      ))}
      <G transform="translate(204 52)">
        <AnimatedG animatedProps={badgeProps}>
          <Circle r="15" fill={INK} stroke={WHITE} strokeWidth={3.5} />
          <Path d="M-5-5l10 10M5-5l-10 10" stroke={WHITE} strokeWidth={3} strokeLinecap="round" />
        </AnimatedG>
      </G>
    </SceneFrame>
  );
}

function FadeDay({ index, label, on, clock }) {
  const col = index % 7;
  const row = Math.floor(index / 7);
  const x = 84 + col * 16.5;
  const y = 82 + row * 32;
  const tealProps = useAnimatedProps(() => {
    if (!on) return { opacity: 0 };
    if (clock.reduced.value) return { opacity: 0 };
    const t = clock.now.value;
    if (t < 600) return { opacity: 1 };
    if (t > 1600) return { opacity: 0 };
    return { opacity: 1 - (t - 600) / 1000 };
  });
  const greyProps = useAnimatedProps(() => {
    if (!on) return { opacity: 0 };
    if (clock.reduced.value) return { opacity: 1 };
    const t = clock.now.value;
    if (t < 600) return { opacity: 0 };
    if (t > 1600) return { opacity: 1 };
    return { opacity: (t - 600) / 1000 };
  });
  return (
    <G>
      <Rect x={x} y={y} width="14" height="24" rx="5" fill={on ? TEAL : MINT} />
      {on ? <AnimatedRect x={x} y={y} width="14" height="24" rx="5" fill={GREY} animatedProps={greyProps} /> : null}
      {on ? <AnimatedRect x={x} y={y} width="14" height="24" rx="5" fill={TEAL} animatedProps={tealProps} /> : null}
      <SvgText x={x + 7} y={y + 16} textAnchor="middle" fontFamily={fonts.heavy} fontSize="8.5" fill={on ? WHITE : '#5E7175'}>{label === '' ? '' : String(label)}</SvgText>
    </G>
  );
}
