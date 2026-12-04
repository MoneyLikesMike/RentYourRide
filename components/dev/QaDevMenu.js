import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { fonts, palette, radius, useThemeColors } from '../../constants/theme';
import { navigationRef, resetToMainTabs } from '../../navigation/navigationRef';
import { signupRoute } from '../../navigation/signupRoute';
import { expireSessionOnce } from '../../services/sessionGate';
import { QA_ACCOUNTS, qaToolsEnabled } from '../../utils/qaTools';
import { qaForceOffline, setQaForceOffline } from '../../utils/qaOffline';

export function QaAccountList({ onDone }) {
  const colors = useThemeColors();
  const { signInAsQa } = useAuth();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const choose = async (email) => {
    if (busy) return;
    setBusy(email);
    setError('');
    try {
      const data = await signInAsQa(email);
      const next = signupRoute(data?.user);
      if (next === 'phone' && navigationRef.isReady()) {
        navigationRef.reset({ index: 0, routes: [{ name: 'VerifyPhone', params: { resume: true } }] });
      } else if (next !== 'terms') {
        resetToMainTabs();
      }
      onDone?.();
    } catch (err) {
      setError(err?.message || 'Could not sign in');
      setBusy('');
    }
  };

  return (
    <View style={styles.list}>
      {QA_ACCOUNTS.map((account) => (
        <Pressable
          key={account.email}
          accessibilityRole="button"
          accessibilityLabel={account.label}
          onPress={() => choose(account.email)}
          style={[styles.row, { borderColor: colors.separator }]}
        >
          <Text style={[styles.label, { color: colors.text }]}>
            {busy === account.email ? 'Signing in…' : account.label}
          </Text>
          <Text style={[styles.detail, { color: colors.textSecondary }]}>{account.detail}</Text>
        </Pressable>
      ))}
      {error ? <Text style={[styles.detail, { color: colors.error }]}>{error}</Text> : null}
    </View>
  );
}

export function QaWelcomeEntry() {
  const colors = useThemeColors();
  const [open, setOpen] = useState(false);
  if (!qaToolsEnabled()) return null;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="QA accounts"
        onPress={() => setOpen(true)}
      >
        <Text style={[styles.welcomeLink, { color: colors.link }]}>QA accounts</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={[styles.sheet, { backgroundColor: colors.surface }]} onPress={() => {}}>
            <Text style={[styles.title, { color: colors.text }]}>QA accounts</Text>
            <QaAccountList onDone={() => setOpen(false)} />
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

export default function QaDevMenu() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [offline, setOffline] = useState(qaForceOffline());
  if (!qaToolsEnabled()) return null;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="QA menu"
        onPress={() => setOpen(true)}
        style={[styles.fab, { top: insets.top + 8 }]}
      >
        <Text style={styles.fabLabel}>QA</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={[styles.sheet, { backgroundColor: colors.surface }]} onPress={() => {}}>
            <Text style={[styles.title, { color: colors.text }]}>QA accounts</Text>
            <QaAccountList onDone={() => setOpen(false)} />
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setOpen(false);
                signOut();
              }}
              style={[styles.row, { borderColor: colors.separator }]}
            >
              <Text style={[styles.label, { color: colors.text }]}>Sign out to Welcome</Text>
            </Pressable>
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: offline }}
              onPress={() => {
                const next = !offline;
                setOffline(next);
                setQaForceOffline(next);
              }}
              style={[styles.switchRow, { borderColor: colors.separator }]}
            >
              <Text style={[styles.label, { color: colors.text }]}>Simulate offline</Text>
              <Switch
                pointerEvents="none"
                value={offline}
                trackColor={{ true: palette.teal }}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setOpen(false);
                expireSessionOnce();
              }}
              style={styles.row}
            >
              <Text style={[styles.label, { color: colors.text }]}>Force session expired</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 16,
    zIndex: 40,
    backgroundColor: palette.deepTeal,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  fabLabel: { color: palette.white, fontFamily: fonts.heavy, fontSize: 13 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(23,37,42,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    padding: 20,
    paddingBottom: 28,
    gap: 8,
  },
  title: { fontFamily: fonts.heavy, fontSize: 18, marginBottom: 4 },
  list: { gap: 8 },
  row: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 12 },
  switchRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  welcomeLink: { fontFamily: fonts.heavy, fontSize: 15, textAlign: 'center', marginTop: 14 },
  label: { fontFamily: fonts.heavy, fontSize: 16 },
  detail: { fontFamily: fonts.regular, fontSize: 13, marginTop: 2 },
});
