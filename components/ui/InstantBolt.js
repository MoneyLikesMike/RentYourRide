import { Svg, Path } from 'react-native-svg';
import { palette } from '../../constants/theme';

/** Filled instant-book bolt. Yellow is a highlight here, never a button. */
export default function InstantBolt({ size = 20 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden>
      <Path
        d="M13 3L5 14h6l-1 7 8-11h-6z"
        fill={palette.yellow}
        stroke="#D98B33"
        strokeWidth={1.4}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </Svg>
  );
}
