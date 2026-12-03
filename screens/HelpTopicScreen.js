import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, Pressable } from 'react-native';
import { useRoute, useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import ScreenHeader from '../components/ui/ScreenHeader';
import { fonts, radius, shadow, spacing, type, palette, useThemeColors } from '../constants/theme';
import { listHelpArticles } from '../services/articlesApi';

export default function HelpTopicScreen({ navigation }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const route = useRoute();
  const topic = route.params?.topic;
  const [query, setQuery] = useState('');
  const [articles, setArticles] = useState([]);

  useFocusEffect(
    useCallback(() => {
      if (!topic?.topicTag) return undefined;
      let cancelled = false;
      (async () => {
        try {
          const rows = await listHelpArticles({ limit: 40, topic: topic.topicTag });
          if (!cancelled) setArticles(Array.isArray(rows) ? rows : []);
        } catch {
          if (!cancelled) setArticles([]);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [topic?.topicTag]),
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return articles;
    return articles.filter(
      (a) => a.title?.toLowerCase().includes(q) || a.summary?.toLowerCase().includes(q),
    );
  }, [articles, query]);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title={topic?.title || 'Help'} onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.search, { backgroundColor: colors.fill }]}>
          <Ionicons name="search" size={20} color={colors.textTertiary} />
          <TextInput
            placeholder="Search help"
            placeholderTextColor={colors.textTertiary}
            value={query}
            onChangeText={setQuery}
            style={[styles.searchInput, { color: colors.text }]}
          />
        </View>

        <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
          {filtered.map((article, index) => (
            <Pressable
              key={article.id || article.slug}
              accessibilityRole="button"
              onPress={() =>
                navigation.navigate('HelpArticleScreen', { article, topicTitle: topic?.title })
              }
              style={[
                styles.row,
                index > 0 && { borderTopColor: colors.separator, borderTopWidth: 1 },
              ]}
            >
              <Text style={[type.body, { color: colors.text, flex: 1 }]}>{article.title}</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
            </Pressable>
          ))}
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('MessageUsScreen')}
          style={[styles.callout, { backgroundColor: colors.tinted }]}
        >
          <Ionicons name="chatbubble-outline" size={20} color={palette.deepTeal} />
          <Text style={[type.helper, { color: colors.textMuted, flex: 1 }]}>
            Can&apos;t find it? Message us and tell us which trip it&apos;s about.
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingHorizontal: spacing.screen, paddingTop: 8, gap: spacing.sectionGap },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.field,
    paddingHorizontal: 14,
    gap: 8,
    minHeight: 48,
  },
  searchInput: { flex: 1, fontFamily: fonts.semibold, fontSize: 16, paddingVertical: 10 },
  card: { borderRadius: radius.card, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 14 },
  callout: {
    flexDirection: 'row',
    gap: 10,
    borderRadius: radius.card,
    padding: 14,
    alignItems: 'flex-start',
  },
});