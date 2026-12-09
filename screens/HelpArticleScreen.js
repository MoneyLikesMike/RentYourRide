import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import ScreenHeader from '../components/ui/ScreenHeader';
import Button from '../components/ui/Button';
import { fonts, palette, radius, shadow, spacing, type, useThemeColors } from '../constants/theme';
import { parseArticleBody } from '../utils/helpArticleBody';

function RichText({ runs, style, boldStyle }) {
  const parts = Array.isArray(runs) && runs.length ? runs : [{ type: 'text', text: '' }];
  return (
    <Text style={style}>
      {parts.map((run, i) =>
        run.type === 'bold' ? (
          <Text key={`r-${i}`} style={boldStyle}>{run.text}</Text>
        ) : (
          <Text key={`r-${i}`}>{run.text}</Text>
        ),
      )}
    </Text>
  );
}

export default function HelpArticleScreen({ navigation }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const route = useRoute();
  const article = route.params?.article;
  const topicTitle = route.params?.topicTitle || article?.category || 'Help';
  const [vote, setVote] = useState(null);
  const blocks = parseArticleBody(article?.body || article?.summary || '');
  const boldStyle = { fontFamily: fonts.bold, color: colors.text };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[type.link, { color: palette.teal }]}>{topicTitle}</Text>
        <Text style={[type.screenTitleCompact, { color: colors.text }]}>{article?.title}</Text>
        {(() => {
          const raw = (article?.summary || '').trim();
          if (!raw) return null;
          const blurb = raw.startsWith('help-topic:')
            ? raw.split('\n').slice(1).join('\n').trim()
            : raw;
          if (!blurb) return null;
          return (
            <Text style={[type.body, { color: colors.textMuted }]}>{blurb}</Text>
          );
        })()}

        <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
          {blocks.map((block, index) => {
            if (block.type === 'h2') {
              return (
                <RichText
                  key={`h-${index}`}
                  runs={block.runs}
                  style={[type.buttonSmall, { color: colors.text, marginTop: 8 }]}
                  boldStyle={boldStyle}
                />
              );
            }
            if (block.type === 'bullets') {
              return (
                <View key={`b-${index}`} style={styles.bullets}>
                  {block.items.map((item, itemIndex) => (
                    <View key={`bi-${itemIndex}`} style={styles.bulletRow}>
                      <Text style={{ color: palette.teal }}>•</Text>
                      <RichText
                        runs={item.runs || [{ type: 'text', text: item.text || item }]}
                        style={[type.body, { color: colors.text, flex: 1 }]}
                        boldStyle={boldStyle}
                      />
                    </View>
                  ))}
                </View>
              );
            }
            return (
              <RichText
                key={`p-${index}`}
                runs={block.runs}
                style={[type.body, { color: colors.text }]}
                boldStyle={boldStyle}
              />
            );
          })}
        </View>

        <View style={[styles.feedback, { backgroundColor: colors.tinted }]}>
          <Text style={[type.buttonSmall, { color: colors.text }]}>Was this helpful?</Text>
          <View style={styles.feedbackBtns}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setVote('yes')}
              style={[
                styles.feedbackBtn,
                { backgroundColor: colors.surface, borderColor: colors.separator },
                vote === 'yes' && { borderColor: palette.teal },
              ]}
            >
              <Text style={[type.linkSmall, { color: colors.text }]}>Yes</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setVote('no')}
              style={[
                styles.feedbackBtn,
                { backgroundColor: colors.surface, borderColor: colors.separator },
                vote === 'no' && { borderColor: palette.teal },
              ]}
            >
              <Text style={[type.linkSmall, { color: colors.text }]}>No</Text>
            </Pressable>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('MessageUsScreen', { prefilledTopic: topicTitle })}
          style={[styles.card, shadow.card, styles.messageRow, { backgroundColor: colors.surface }]}
        >
          <Ionicons name="chatbubble-outline" size={22} color={palette.teal} />
          <Text style={[type.body, { color: colors.text, flex: 1 }]}>Still need help? Message us about this</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingHorizontal: spacing.screen, paddingTop: 4, gap: spacing.sectionGap },
  card: { borderRadius: radius.card, padding: 18, gap: 12 },
  bullets: { gap: 8 },
  bulletRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  feedback: { borderRadius: radius.card, padding: 16, gap: 10 },
  feedbackBtns: { flexDirection: 'row', gap: 10 },
  feedbackBtn: {
    borderWidth: 1,
    borderRadius: radius.button,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  messageRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});