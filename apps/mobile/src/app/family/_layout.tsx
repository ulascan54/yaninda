import { Stack } from 'expo-router';

import { brand } from '@/theme/colors';

export default function FamilyLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: brand.cream } }} />;
}
