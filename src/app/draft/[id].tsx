import { useLocalSearchParams } from 'expo-router';
import { DraftScreen } from '@/features/letterhead/draftScreens';
export default function Route() {
  const { id, caseId } = useLocalSearchParams<{ id: string; caseId?: string }>();
  return <DraftScreen key={id} id={id} caseId={caseId} />;
}

