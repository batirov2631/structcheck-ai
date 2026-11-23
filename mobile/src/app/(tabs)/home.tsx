import { StyleSheet, View } from 'react-native';

import { PlaceholderScreen } from '@/components/placeholder-screen';
import { SectionHeader } from '@/components/section-header';
import { ThemedText } from '@/components/themed-text';
import { profileSummary } from '@/profile/profile';
import { useProfile } from '@/profile/profile-context';

/** Главная специалиста. Набор функций автор определит позже. */
export default function HomeScreen() {
  const { profile } = useProfile();
  return (
    <PlaceholderScreen
      header={
        <SectionHeader section="profile">
          <View>
            <ThemedText type="title" style={styles.white}>
              Главная
            </ThemedText>
            {profile && (
              <ThemedText type="smallBold" style={[styles.white, styles.dim]}>
                {profileSummary(profile)}
              </ThemedText>
            )}
          </View>
        </SectionHeader>
      }
      icon="home-outline"
      title="Главная"
      text="Здесь будет быстрый доступ к расчётам и нормам. Пока пользуйтесь вкладками внизу."
    />
  );
}

const styles = StyleSheet.create({
  white: { color: '#FFFFFF' },
  dim: { opacity: 0.85 },
});
