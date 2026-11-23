/** Группа расчётов (плитка «Расчётов» с несколькими калькуляторами): список карточек. */

import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { FadeInItem, PressableScale } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { topicTiles } from '@/calculators/registry';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useProfile } from '@/profile/profile-context';

export default function CalcGroupScreen() {
  const theme = useTheme();
  const { topic } = useLocalSearchParams<{ topic?: string }>();
  const { profile } = useProfile();
  const group = profile ? topicTiles(profile.groupId).find((t) => t.topic.id === topic) : undefined;

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: group?.topic.name ?? 'Расчёты' }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        {!group && <ThemedText>Группа не найдена.</ThemedText>}
        {group?.calcs.map((c, i) => (
          <FadeInItem key={c.id} index={i}>
            <PressableScale
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/calc/[id]', params: { id: c.id } })}>
              <ThemedView type="backgroundElement" style={[styles.card, { borderColor: theme.border }]}>
                <View style={[styles.mark, { backgroundColor: theme.calc }]} />
                <View style={styles.flex}>
                  <ThemedText type="smallBold" style={styles.title}>
                    {c.title}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {c.description}
                  </ThemedText>
                </View>
                <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
              </ThemedView>
            </PressableScale>
          </FadeInItem>
        ))}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.three, gap: 10 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: Radius.md, borderWidth: 1 },
  mark: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
  flex: { flex: 1, gap: 2 },
  title: { fontSize: 16, lineHeight: 22 },
});
