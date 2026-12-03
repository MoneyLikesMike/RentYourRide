import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Switch,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ScreenHeader from '../components/ui/ScreenHeader';
import { fonts, radius, spacing, useThemeColors } from '../constants/theme';
import * as messagingApi from '../services/messagingApi';

const KIND_LABELS = {
  booked: 'When a trip is booked',
  day_before: 'Day before pickup (6 PM local)',
  before_return: '2 hours before return',
  after_checkout: '1 hour after check-out',
};

export default function AutomaticMessagesScreen({ navigation }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [autoMessages, setAutoMessages] = useState({});
  const [savedReplies, setSavedReplies] = useState([]);
  const [newTitle, setNewTitle] = useState('');
  const [newText, setNewText] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await messagingApi.getHostMessagingSettings();
      setAutoMessages(data?.autoMessages || {});
      setSavedReplies(Array.isArray(data?.savedReplies) ? data.savedReplies : []);
    } catch (e) {
      Alert.alert('Could not load', e?.message || 'Try again later.');
      navigation.goBack();
    } finally {
      setLoading(false);
    }
  }, [navigation]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const save = useCallback(async () => {
    setSaving(true);
    try {
      const data = await messagingApi.putHostMessagingSettings(autoMessages);
      setAutoMessages(data?.autoMessages || autoMessages);
      Alert.alert('Saved', 'Your automatic messages were updated.');
    } catch (e) {
      Alert.alert('Could not save', e?.message || 'Try again.');
    } finally {
      setSaving(false);
    }
  }, [autoMessages]);

  const updateKind = useCallback((kind, patch) => {
    setAutoMessages((prev) => ({
      ...prev,
      [kind]: { ...prev[kind], ...patch },
    }));
  }, []);

  const addReply = useCallback(async () => {
    if (!newTitle.trim() || !newText.trim()) {
      Alert.alert('Missing fields', 'Add a title and the reply text.');
      return;
    }
    try {
      const data = await messagingApi.createSavedReply({
        title: newTitle.trim(),
        text: newText.trim(),
      });
      setSavedReplies(Array.isArray(data?.savedReplies) ? data.savedReplies : []);
      setNewTitle('');
      setNewText('');
    } catch (e) {
      Alert.alert('Could not add reply', e?.message || 'Try again.');
    }
  }, [newTitle, newText]);

  const removeReply = useCallback((id) => {
    Alert.alert('Delete saved reply?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            const data = await messagingApi.deleteSavedReply(id);
            setSavedReplies(Array.isArray(data?.savedReplies) ? data.savedReplies : []);
          } catch (e) {
            Alert.alert('Could not delete', e?.message || 'Try again.');
          }
        },
      },
    ]);
  }, []);

  if (loading) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Automatic messages" onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: spacing.screen,
          paddingBottom: insets.bottom + 100,
          paddingTop: 8,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[styles.lead, { color: colors.textSecondary }]}>
          These send as you in the trip thread. Placeholders like {'{guest}'}, {'{car}'},{' '}
          {'{pickup_time}'}, {'{address}'}, {'{check_in_instructions}'}, and {'{return_time}'} fill
          in automatically.
        </Text>
        {Object.keys(KIND_LABELS).map((kind) => {
          const row = autoMessages[kind] || { enabled: false, text: '' };
          return (
            <View
              key={kind}
              style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.separator }]}
            >
              <View style={styles.cardHeader}>
                <Text style={[styles.cardTitle, { color: colors.text }]}>{KIND_LABELS[kind]}</Text>
                <Switch
                  value={!!row.enabled}
                  onValueChange={(v) => updateKind(kind, { enabled: v })}
                  trackColor={{ true: colors.primary, false: colors.separator }}
                />
              </View>
              <TextInput
                value={row.text || ''}
                onChangeText={(t) => updateKind(kind, { text: t })}
                multiline
                style={[
                  styles.textArea,
                  {
                    color: colors.text,
                    backgroundColor: colors.fill,
                    borderColor: colors.separator,
                  },
                ]}
                placeholder="Message template"
                placeholderTextColor={colors.textTertiary}
              />
            </View>
          );
        })}

        <Text style={[styles.sectionTitle, { color: colors.text }]}>Saved replies</Text>
        <Text style={[styles.lead, { color: colors.textSecondary }]}>
          Hosts can insert these from the Reply button in a chat.
        </Text>
        {savedReplies.map((r) => (
          <View
            key={r.id}
            style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.separator }]}
          >
            <View style={styles.cardHeader}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>{r.title}</Text>
              <TouchableOpacity onPress={() => removeReply(r.id)} hitSlop={8}>
                <Text style={{ color: colors.error, fontFamily: fonts.heavy }}>Delete</Text>
              </TouchableOpacity>
            </View>
            <Text style={[styles.replyPreview, { color: colors.textSecondary }]}>{r.text}</Text>
          </View>
        ))}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.separator }]}>
          <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 8 }]}>New reply</Text>
          <TextInput
            value={newTitle}
            onChangeText={setNewTitle}
            placeholder="Title"
            placeholderTextColor={colors.textTertiary}
            style={[
              styles.singleField,
              { color: colors.text, backgroundColor: colors.fill, borderColor: colors.separator },
            ]}
          />
          <TextInput
            value={newText}
            onChangeText={setNewText}
            multiline
            placeholder="Reply text"
            placeholderTextColor={colors.textTertiary}
            style={[
              styles.textArea,
              {
                color: colors.text,
                backgroundColor: colors.fill,
                borderColor: colors.separator,
                marginTop: 8,
              },
            ]}
          />
          <TouchableOpacity
            style={[styles.addBtn, { backgroundColor: colors.fill }]}
            onPress={() => void addReply()}
          >
            <Text style={[styles.addBtnText, { color: colors.primary }]}>Add saved reply</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12, backgroundColor: colors.background }]}>
        <TouchableOpacity
          style={[styles.saveBtn, { backgroundColor: colors.primary }]}
          onPress={() => void save()}
          disabled={saving}
        >
          <Text style={[styles.saveBtnText, { color: colors.onPrimary }]}>
            {saving ? 'Saving…' : 'Save'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  lead: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, marginBottom: 16 },
  sectionTitle: { fontFamily: fonts.display, fontSize: 22, marginTop: 8, marginBottom: 6 },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.card,
    padding: spacing.screen,
    marginBottom: 14,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  cardTitle: { fontFamily: fonts.heavy, fontSize: 15, flex: 1, marginRight: 8 },
  replyPreview: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  singleField: {
    height: 48,
    borderRadius: radius.field,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontFamily: fonts.regular,
    fontSize: 15,
  },
  textArea: {
    minHeight: 88,
    borderRadius: radius.field,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    fontFamily: fonts.regular,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  addBtn: {
    marginTop: 10,
    height: 44,
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: { fontFamily: fonts.heavy, fontSize: 15 },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.screen,
    paddingTop: 8,
  },
  saveBtn: {
    height: 54,
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: { fontFamily: fonts.heavy, fontSize: 17 },
});
