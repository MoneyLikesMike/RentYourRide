import { SvgXml } from 'react-native-svg';
import { SCENE_SVGS } from './sceneSvgs';

/** 280 × 200 viewBox drawn at 310 pt, matching the illustration HTML. */
export const SCENE_W = 310;
export const SCENE_H = Math.round((310 * 200) / 280);

export default function SceneSvg({ name }) {
  const xml = SCENE_SVGS[name];
  if (!xml) return null;
  return <SvgXml xml={xml} width={SCENE_W} height={SCENE_H} />;
}
