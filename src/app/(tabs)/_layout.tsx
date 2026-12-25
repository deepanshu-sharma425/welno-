import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { useWindowDimensions } from 'react-native';
import type { IconName } from '@/data/routines';
import { fonts } from '@/lib/fonts';
import { tap } from '@/lib/haptics';
import { useTheme } from '@/theme';

const tabs: { name: string; title: string; active: IconName; idle: IconName }[] = [
  { name: 'index', title: 'Home', active: 'home', idle: 'home-outline' },
  { name: 'workouts', title: 'Workouts', active: 'barbell', idle: 'barbell-outline' },
  { name: 'recovery', title: 'Recovery', active: 'body', idle: 'body-outline' },
  { name: 'food', title: 'Food', active: 'restaurant', idle: 'restaurant-outline' },
  { name: 'stats', title: 'Stats', active: 'stats-chart', idle: 'stats-chart-outline' },
  { name: 'profile', title: 'Profile', active: 'person', idle: 'person-outline' },
];

export default function TabLayout() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  return (
    <Tabs
      screenListeners={{ tabPress: tap }}
      screenOptions={{
        headerShown: false,
        freezeOnBlur: true, // Hidden tabs do no work.
        tabBarActiveTintColor: colors.ink,
        tabBarInactiveTintColor: colors.muted,
        // Six labels have to fit on phones only 320 wide.
        tabBarLabelStyle: { ...fonts.semibold, fontSize: Math.min(11, width / 35), lineHeight: 15, letterSpacing: -0.1, marginHorizontal: 0 },
        tabBarIconStyle: { height: 22 }, // The usual 28 cuts off the tail of a “y” below it.
        tabBarLabelPosition: 'below-icon',
        tabBarStyle: { backgroundColor: colors.surface, borderTopWidth: 0, elevation: 0 },
      }}
    >
      {tabs.map(({ name, title, active, idle }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarIcon: ({ focused }) => (
              <Ionicons name={focused ? active : idle} size={22} color={focused ? colors.ink : colors.muted} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
