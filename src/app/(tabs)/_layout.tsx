import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';

import type { IconName } from '@/components/ui';
import { en } from '@/i18n/en';
import { useTheme } from '@/theme/useTheme';

const tabIcons: Record<string, [IconName, IconName]> = {
  index: ['home-outline', 'home'], cases: ['briefcase-outline', 'briefcase'],
  calendar: ['calendar-outline', 'calendar'], drafts: ['document-text-outline', 'document-text'],
};

export default function TabLayout() {
  const theme = useTheme();
  return <Tabs screenOptions={({ route }) => ({
    headerShown: false,
    tabBarActiveTintColor: theme.text,
    tabBarInactiveTintColor: theme.secondary,
    tabBarStyle: { backgroundColor: theme.surface, borderTopColor: theme.border },
    tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
    tabBarIcon: ({ focused }) => <Ionicons name={tabIcons[route.name][focused ? 1 : 0]}
      color={focused ? theme.text : theme.secondary} size={22} />,
  })}>
    <Tabs.Screen name="index" options={{ title: en.navigation.home }} />
    <Tabs.Screen name="cases" options={{ title: en.navigation.cases }} />
    <Tabs.Screen name="calendar" options={{ title: en.navigation.calendar }} />
    <Tabs.Screen name="drafts" options={{ title: en.navigation.drafts }} />
  </Tabs>;
}

