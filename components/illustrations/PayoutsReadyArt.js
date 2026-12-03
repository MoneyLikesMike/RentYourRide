import { Circle, Path, Rect } from 'react-native-svg';
import { INK, MINT, SceneFrame, TEAL, WHITE, YELLOW, useStageClocks } from './sceneParts';

/** Bank, coins and a check. Reduce Motion holds this finished frame. */
export default function PayoutsReadyArt() {
  const { spin, tw } = useStageClocks();
  return (
    <SceneFrame
      spin={spin}
      tw={tw}
      sparks={[
        { x: 54, y: 48, s: 0.7, phase: 0.1, color: YELLOW },
        { x: 214, y: 42, s: 0.55, phase: 0.45, color: TEAL },
        { x: 230, y: 150, s: 0.45, phase: 0.7, color: YELLOW },
      ]}
    >
      <Rect x={48} y={78} width={86} height={56} rx={10} fill={INK} />
      <Rect x={58} y={90} width={22} height={16} rx={3} fill={YELLOW} />
      <Rect x={58} y={114} width={36} height={6} rx={3} fill={WHITE} opacity={0.7} />
      <Path d="M108 96h16" stroke={WHITE} strokeWidth={2} strokeLinecap="round" />
      <Rect x={132} y={62} width={92} height={78} rx={8} fill={TEAL} />
      <Path d="M124 74h108l-8-16h-92z" fill={TEAL} />
      <Rect x={148} y={86} width={8} height={36} rx={2} fill={WHITE} />
      <Rect x={164} y={86} width={8} height={36} rx={2} fill={WHITE} />
      <Rect x={180} y={86} width={8} height={36} rx={2} fill={WHITE} />
      <Rect x={196} y={86} width={8} height={36} rx={2} fill={WHITE} />
      <Circle cx={206} cy={128} r={14} fill={TEAL} stroke={WHITE} strokeWidth={3} />
      <Path d="M199 128l5 5 10-11" stroke={WHITE} strokeWidth={2.4} fill="none" strokeLinecap="round" />
      <Circle cx={78} cy={58} r={9} fill={YELLOW} />
      <Circle cx={96} cy={46} r={6} fill={YELLOW} />
      <Circle cx={168} cy={46} r={5} fill={MINT} stroke={TEAL} strokeWidth={2} />
    </SceneFrame>
  );
}
