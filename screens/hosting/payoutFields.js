import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Picker } from '@react-native-picker/picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import HostStepHeader from '../../components/ui/HostStepHeader';
import ScreenHeader from '../../components/ui/ScreenHeader';
import TextField from '../../components/ui/TextField';
import { fonts, palette, useThemeColors } from '../../constants/theme';
import { useSaveAndExit } from './hostingSteps';

export const PROVINCES = ['AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'NT', 'NU', 'ON', 'PE', 'QC', 'SK', 'YT'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const YEARS = Array.from({ length: new Date().getFullYear() - 1899 }, (_, index) => 1900 + index);

export function formatDob(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!match) return '';
  const month = MONTHS[Number(match[2]) - 1];
  if (!month) return '';
  return `${month} ${Number(match[3])}, ${match[1]}`;
}

export function isoDob(year, month, day) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function LockIcon({ color }) {
  return <Ionicons name="lock-closed" size={16} color={color || palette.teal} />;
}

export function SecuredByStripe() {
  return (
    <View style={styles.secured}>
      <Ionicons name="lock-closed" size={14} color={palette.teal} />
      <Text style={styles.securedText}>Secured by Stripe</Text>
    </View>
  );
}

export function PayoutHeader({ navigation, inListing, title }) {
  const insets = useSafeAreaInsets();
  const { exit } = useSaveAndExit(navigation, { draftStep: 8 }, { screen: 'HostBookingModeScreen' });
  if (inListing) {
    return (
      <View style={[styles.stepHeader, { paddingTop: insets.top + 8 }]}>
        <HostStepHeader step={8} label="Get paid" onBack={() => navigation.goBack()} onSaveExit={exit} />
      </View>
    );
  }
  return <ScreenHeader title={title} onBack={() => navigation.goBack()} />;
}

export function DobField({ value, onChange }) {
  const colors = useThemeColors();
  const parsed = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(parsed ? Number(parsed[1]) : 1992);
  const [month, setMonth] = useState(parsed ? Number(parsed[2]) : 3);
  const [day, setDay] = useState(parsed ? Number(parsed[3]) : 14);

  return (
    <>
      <TextField
        label="Date of birth"
        value={formatDob(value)}
        editable={false}
        onPress={() => setOpen(true)}
        trailing={<Ionicons name="calendar-outline" size={18} color={colors.textSecondary} />}
      />
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.scrim} onPress={() => setOpen(false)} />
        <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <View style={styles.wheels}>
            <Picker selectedValue={month} onValueChange={setMonth} style={styles.wheel}>
              {MONTHS.map((name, index) => <Picker.Item key={name} label={name} value={index + 1} />)}
            </Picker>
            <Picker selectedValue={day} onValueChange={setDay} style={styles.wheel}>
              {Array.from({ length: 31 }, (_, index) => index + 1).map((number) => (
                <Picker.Item key={number} label={String(number)} value={number} />
              ))}
            </Picker>
            <Picker selectedValue={year} onValueChange={setYear} style={styles.wheel}>
              {YEARS.map((number) => <Picker.Item key={number} label={String(number)} value={number} />)}
            </Picker>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              onChange(isoDob(year, month, day));
              setOpen(false);
            }}
            style={styles.done}
          >
            <Text style={styles.doneText}>Done</Text>
          </Pressable>
        </View>
      </Modal>
    </>
  );
}

export function ProvinceField({ value, onChange }) {
  const colors = useThemeColors();
  const [open, setOpen] = useState(false);
  return (
    <>
      <View style={{ flex: 1 }}>
        <TextField
          label="Province"
          value={value}
          editable={false}
          onPress={() => setOpen(true)}
          trailing={<Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />}
        />
      </View>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.scrim} onPress={() => setOpen(false)} />
        <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <Picker selectedValue={value} onValueChange={onChange}>
            {PROVINCES.map((code) => <Picker.Item key={code} label={code} value={code} />)}
          </Picker>
          <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={styles.done}>
            <Text style={styles.doneText}>Done</Text>
          </Pressable>
        </View>
      </Modal>
    </>
  );
}

export function ChequeDiagram({ transit, institution, account }) {
  const colors = useThemeColors();
  const parts = [
    { label: 'Transit', value: transit || '12345' },
    { label: 'Institution', value: institution || '004' },
    { label: 'Account', value: account || '1234567' },
  ];
  return (
    <View style={[styles.cheque, { backgroundColor: colors.fill }]}>
      <Text style={[styles.chequeTitle, { color: colors.text }]}>Find these on a cheque or in your banking app</Text>
      <View style={[styles.chequeBody, { backgroundColor: colors.surface }]}>
        <Text style={[styles.chequeNumbers, { color: colors.text }]}>
          {`⑆${parts[0].value}⑆ ${parts[1].value} ⑆${parts[2].value}⑆`}
        </Text>
        <View style={styles.chequeLabels}>
          {parts.map((part) => (
            <Text key={part.label} style={styles.chequeLabel}>{part.label}</Text>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  secured: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  securedText: { fontFamily: fonts.heavy, fontSize: 14, color: palette.teal },
  stepHeader: { paddingHorizontal: 16, paddingBottom: 8 },
  scrim: { flex: 1, backgroundColor: 'rgba(23,37,42,0.35)' },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingBottom: 24 },
  wheels: { flexDirection: 'row' },
  wheel: { flex: 1 },
  done: { alignItems: 'center', padding: 12 },
  doneText: { fontFamily: fonts.heavy, fontSize: 16, color: palette.teal },
  cheque: { borderRadius: 16, padding: 14, gap: 10 },
  chequeTitle: { fontFamily: fonts.heavy, fontSize: 15 },
  chequeBody: { borderRadius: 12, padding: 12, gap: 6 },
  chequeNumbers: { fontFamily: fonts.heavy, fontSize: 16, textAlign: 'center' },
  chequeLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  chequeLabel: { fontFamily: fonts.heavy, fontSize: 12, color: palette.teal },
});
