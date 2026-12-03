import { Circle, Path, Rect } from 'react-native-svg';
import { SceneFrame, TEAL, WHITE, YELLOW, useStageClocks } from './sceneParts';

/** Coins in a bank with a check. Reduce Motion holds this finished frame. */
export default function PayoutsReadyArt() {
  const { spin, tw } = useStageClocks();
  return (
    <SceneFrame spin={spin} tw={tw} sparks={[]}>
      <Rect x={78} y={78} width={124} height={78} rx={16} fill={TEAL} />
      <Rect x={118} y={62} width={44} height={22} rx={6} fill={TEAL} />
      <Circle cx={140} cy={116} r={16} fill={WHITE} />
      <Path d="M132 116l6 6 12-14" stroke={TEAL} strokeWidth={3} fill="none" strokeLinecap="round" />
      <Circle cx={96} cy={58} r={8} fill={YELLOW} />
      <Circle cx={186} cy={52} r={6} fill={YELLOW} />
    </SceneFrame>
  );
}
