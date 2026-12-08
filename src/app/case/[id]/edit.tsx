import { useLocalSearchParams } from 'expo-router';
import { CaseEditor } from '@/features/cases/screens';
export default function Route() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CaseEditor key={id} id={id} />;
}

