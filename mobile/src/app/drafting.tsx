import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { DisclaimerBanner } from '@/components/disclaimer-banner';
import { FadeInItem, PressableScale } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { GUIDE } from '@/norms/drafting';
import { useProfile } from '@/profile/profile-context';

/** «Оформление чертежей» — список тем памятки. Только для студента. */
export default function DraftingScreen() {
  const theme = useTheme();
  const { profile } = useProfile();

  if (profile?.role !== 'student') {
    return (
      <ThemedView style={styles.container}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
          <ThemedText>Раздел «Оформление чертежей» доступен в режиме студента.</ThemedText>
        </ScrollView>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <DisclaimerBanner text={GUIDE.meta.disclaimer} />

        <ThemedText type="small" themeColor="textSecondary">
          {GUIDE.meta.basis}
        </ThemedText>

        {GUIDE.topics.map((t, i) => (
          <FadeInItem key={t.id} index={i}>
            <PressableScale
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/drafting/[topic]', params: { topic: t.id } })}>
              <ThemedView type="backgroundElement" style={styles.row}>
                <Ionicons
                  name={t.check ? 'checkbox-outline' : 'document-text-outline'}
                  size={24}
                  color={theme.tint}
                />
                <View style={styles.flex}>
                  <ThemedText type="smallBold" style={styles.rowTitle}>
                    {t.title}
                  </ThemedText>
                  {t.standard && (
                    <ThemedText type="small" themeColor="textSecondary">
                      {t.standard}
                    </ThemedText>
                  )}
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
  content: { padding: Spacing.three, gap: Spacing.three },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: 12,
  },
  rowTitle: { fontSize: 16 },
  flex: { flex: 1 },
  pressed: { opacity: 0.6 },
});
