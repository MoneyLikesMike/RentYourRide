import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { palette } from '../../constants/theme';

/** Soft circle used by the full-screen states. The icon names the situation. */
export default function StateArt({ name, badge }) {
  return (
    <View style={styles.wrap}>
      <View style={styles.glow} />
      <View style={styles.circle}>
        <Ionicons name={name} size={58} color={palette.teal} />
        {badge ? (
          <View style={styles.badge}>
            <Ionicons name={badge} size={16} color={palette.white} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: 168,
    height: 168,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glow: {
    position: 'absolute',
    width: 168,
    height: 168,
    borderRadius: 84,
    backgroundColor: palette.mint,
    opacity: 0.45,
  },
  circle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: palette.mint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: palette.teal,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: palette.white,
  },
});
