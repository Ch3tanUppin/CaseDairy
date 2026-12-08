import { useLocalSearchParams } from 'expo-router';
import { CaseDetail } from '@/features/cases/screens';
export default function Route() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CaseDetail key={id} id={id} />;
}

