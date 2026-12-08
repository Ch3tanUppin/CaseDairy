import { useLocalSearchParams } from 'expo-router';
import { LetterheadScreen } from '@/features/letterhead/profileScreens';
export default function Route() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <LetterheadScreen key={id} id={id} />;
}

