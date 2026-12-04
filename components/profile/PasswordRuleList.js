import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { type, useThemeColors } from '../../constants/theme';

function Rule({ ok, label }) {
  const colors = useThemeColors();
  return (
    <View style={styles.row}>
      <View style={[styles.dot, { backgroundColor: ok ? colors.success : colors.separator }]}>
        {ok ? <Ionicons name="checkmark" size={12} color={colors.surface} /> : null}
      </View>
      <Text style={[type.helper, { color: ok ? colors.success : colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

export default function PasswordRuleList({ newPassword, currentPassword, settingFirst = false }) {
  const lenOk = newPassword.length >= 8;
  const diffOk =
    !settingFirst &&
    currentPassword.length > 0 &&
    newPassword.length > 0 &&
    newPassword !== currentPassword;

  return (
    <View style={styles.wrap}>
      <Rule ok={lenOk} label="At least 8 characters" />
      {!settingFirst ? (
        <Rule ok={diffOk} label="Different from your current password" />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8, marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});