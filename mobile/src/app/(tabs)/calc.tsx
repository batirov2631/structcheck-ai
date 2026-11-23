import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { FadeInItem, PressableScale } from '@/components/motion';
import { TabScreenScroll } from '@/components/tab-screen-scroll';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { catalogFor, type TopicGroup } from '@/calculators/registry';
import type { CalculatorDef } from '@/calculators/types';
import { groupName } from '@/profile/profile';
import { useProfile } from '@/profile/profile-context';

/** Каталог калькуляторов: сначала для группы пользователя, ниже — общие. */
export default function CalcCatalogScreen() {
  const { profile } = useProfile();
  if (profile === null) return null;

  const { forGroup, general } = catalogFor(profile.groupId);

  return (
    <ThemedView style={styles.container}>
      <TabScreenScroll contentContainerStyle={styles.content}>
        <ThemedText type="smallBold" style={styles.blockTitle}>
          Инструменты
        </ThemedText>
        <FadeInItem>
          <ToolCard
            icon="document-attach-outline"
            title="Фото в PDF"
            description="Снимите страницы камерой или возьмите из галереи — получится один PDF"
            onPress={() => router.push('/scan')}
          />
        </FadeInItem>

        {forGroup.length > 0 && (
          <>
            <ThemedText type="smallBold" style={styles.blockTitle}>
              Для группы {groupName(profile)}
            </ThemedText>
            <Topics groups={forGroup} />
          </>
        )}

        <ThemedText type="smallBold" style={styles.blockTitle}>
          Общие
        </ThemedText>
        <Topics groups={general} />

        <ThemedText type="small" themeColor="textSecondary" style={styles.footer}>
          Здесь расчёты без норм: сопромат, геометрия, перевод единиц. Расчёты по нормам РК появятся,
          когда будут проверенные тексты документов. Все результаты — предварительные, не заменяют
          проверку инженером.
        </ThemedText>
      </TabScreenScroll>
    </ThemedView>
  );
}

function Topics({ groups }: { groups: TopicGroup[] }) {
  return (
    <>
      {groups.map((g) => (
        <View key={g.topic.id} style={styles.topic}>
          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.topicTitle}>
            {g.topic.name}
          </ThemedText>
          {g.calcs.map((c, i) => (
            <FadeInItem key={c.id} index={i}>
              <CalcCard calc={c} />
            </FadeInItem>
          ))}
        </View>
      ))}
    </>
  );
}

function ToolCard({
  icon,
  title,
  description,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <PressableScale accessibilityRole="button" onPress={onPress}>
      <ThemedView type="backgroundElement" style={styles.card}>
        <Ionicons name={icon} size={26} color={theme.tint} />
        <View style={styles.flex}>
          <ThemedText type="smallBold" style={styles.cardTitle}>
            {title}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {description}
          </ThemedText>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
      </ThemedView>
    </PressableScale>
  );
}

function CalcCard({ calc }: { calc: CalculatorDef }) {
  const theme = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/calc/[id]', params: { id: calc.id } })}>
      <ThemedView type="backgroundElement" style={styles.card}>
        <View style={styles.flex}>
          <ThemedText type="smallBold" style={styles.cardTitle}>
            {calc.title}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {calc.description}
          </ThemedText>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
      </ThemedView>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three },
  blockTitle: { fontSize: 20, lineHeight: 28 },
  topic: { gap: Spacing.two },
  topicTitle: { textTransform: 'uppercase', fontSize: 12, letterSpacing: 0.5 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: 12,
  },
  cardTitle: { fontSize: 16 },
  flex: { flex: 1, gap: 2 },
  footer: { marginTop: Spacing.two },
  pressed: { opacity: 0.6 },
});
