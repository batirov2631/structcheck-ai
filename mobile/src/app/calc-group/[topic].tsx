/** Группа расчётов (карточка «Перевод единиц» / «Объём бетона» в «Расчётах»): список с цветными значками. */

import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';

import { ListRow, ListSection } from '@/components/ios-list';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { topicTiles } from '@/calculators/registry';
import { TOPIC_STYLE } from '@/calculators/topic-style';
import { Spacing } from '@/constants/theme';
import { useProfile } from '@/profile/profile-context';

export default function CalcGroupScreen() {
  const { topic } = useLocalSearchParams<{ topic?: string }>();
  const { profile } = useProfile();
  const group = profile ? topicTiles(profile.groupId).find((t) => t.topic.id === topic) : undefined;
  const style = group ? TOPIC_STYLE[group.topic.id] : undefined;

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: group?.topic.name ?? 'Расчёты' }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        {!group && <ThemedText>Группа не найдена.</ThemedText>}
        {group && style && (
          <ListSection description={style.description} tint={style.color}>
            {group.calcs.map((c) => (
              <ListRow
                key={c.id}
                icon={style.icon}
                title={c.title}
                subtitle={c.description}
                onPress={() => router.push({ pathname: '/calc/[id]', params: { id: c.id } })}
              />
            ))}
          </ListSection>
        )}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three },
});
