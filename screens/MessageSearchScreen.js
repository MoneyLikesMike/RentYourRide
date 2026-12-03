import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Pressable,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { fonts, radius, spacing, useThemeColors } from '../constants/theme';
import ScreenHeader from '../components/ui/ScreenHeader';
import * as messagingApi from '../services/messagingApi';

const TYPES = [
  { key: 'everything', label: 'Everything' },
  { key: 'photos', label: 'Photos' },
  { key: 'places', label: 'Places' },
];

export default function MessageSearchScreen({ navigation }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [type, setType] = useState('everything');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);

  const runSearch = useCallback(async (q, t) => {
    const trimmed = q.trim();
    if (trimmed.length < 2) {
      setResults([]);
      return;
    }
    setLoading(true);
    try {
      const res = await messagingApi.searchMessages({ q: trimmed, type: t, take: 50 });
      setResults(res?.results || []);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const onChangeQuery = useCallback(
    (text) => {
      setQuery(text);
      runSearch(text, type);
    },
    [runSearch, type],
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Search" onBack={() => navigation.goBack()} />
      <View style={{ paddingHorizontal: spacing.screen, paddingTop: 8 }}>
        <View style={[styles.searchBar, { backgroundColor: colors.fill }]}>
          <Ionicons name="search" size={20} color={colors.textTertiary} />
          <TextInput
            value={query}
            onChangeText={onChangeQuery}
            placeholder="Search people, cars or words"
            placeholderTextColor={colors.textTertiary}
            style={[styles.input, { color: colors.text }]}
            autoFocus
            autoCorrect={false}
          />
        </View>
        <View style={styles.typeRow}>
          {TYPES.map((row) => {
            const active = type === row.key;
            return (
              <Pressable
                key={row.key}
                onPress={() => {
                  setType(row.key);
                  runSearch(query, row.key);
                }}
                style={[
                  styles.typeChip,
                  active
                    ? { backgroundColor: colors.text }
                    : { borderColor: colors.separator, borderWidth: 1 },
                ]}
              >
                <Text style={{ color: active ? colors.onPrimary : colors.text, fontFamily: fonts.heavy, fontSize: 13 }}>
                  {row.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      {loading ? (
        <ActivityIndicator style={{ marginTop: 32 }} color={colors.primary} />
      ) : (
        <FlatList
          data={results}
          keyExtractor={(item) => item.message.id}
          contentContainerStyle={{ paddingBottom: insets.bottom + 24, paddingHorizontal: spacing.screen }}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.hit, { borderBottomColor: colors.separator }]}
              onPress={() =>
                navigation.navigate('ChatThreadScreen', {
                  conversationId: item.conversationId,
                  counterpartName: item.counterpart?.fullName || 'Chat',
                  bookingId: item.bookingId,
                })
              }
            >
              <Text style={[styles.hitName, { color: colors.text }]}>{item.counterpart?.fullName}</Text>
              <Text style={[styles.hitPreview, { color: colors.textSecondary }]} numberOfLines={2}>
                {item.highlight || item.message.text}
              </Text>
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            query.trim().length >= 2 ? (
              <Text style={[styles.empty, { color: colors.textSecondary }]}>No matches</Text>
            ) : (
              <Text style={[styles.empty, { color: colors.textSecondary }]}>Type at least 2 characters</Text>
            )
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    height: 44,
    borderRadius: radius.button,
  },
  input: { flex: 1, fontFamily: fonts.regular, fontSize: 16, paddingVertical: 0 },
  typeRow: { flexDirection: 'row', gap: 8, marginTop: 12, marginBottom: 8 },
  typeChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.button },
  hit: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  hitName: { fontFamily: fonts.heavy, fontSize: 16, marginBottom: 4 },
  hitPreview: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  empty: { textAlign: 'center', marginTop: 40, fontFamily: fonts.regular },
});