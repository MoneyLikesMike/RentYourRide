import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { fonts, palette } from '../../constants/theme';

/** Filled yellow sparkle from the listing design. Same yellow family as the bolt. */
export function Sparkle({ size = 17 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden>
      <Path
        d="M12 2.8c.5 4.6 2.6 6.7 7.2 7.2-4.6.5-6.7 2.6-7.2 7.2-.5-4.6-2.6-6.7-7.2-7.2 4.6-.5 6.7-2.6 7.2-7.2z"
        fill={palette.yellow}
        stroke="#D98B33"
        strokeWidth={1.2}
        strokeLinejoin="round"
      />
      <Path
        d="M19 15.5c.2 1.7 1 2.5 2.7 2.7-1.7.2-2.5 1-2.7 2.7-.2-1.7-1-2.5-2.7-2.7 1.7-.2 2.5-1 2.7-2.7z"
        fill={palette.yellow}
        stroke="#D98B33"
        strokeWidth={1}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Sparkle plus "New host". No pill. White on photos, ink on white cards. */
export default function NewHostMark({ size = 14, color = palette.white, labelSize = 13 }) {
  return (
    <View style={styles.row}>
      <Sparkle size={size} />
      <Text style={[styles.label, { color, fontSize: labelSize, lineHeight: labelSize + 4 }]}>New host</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { fontFamily: fonts.heavy },
});
