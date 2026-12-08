import { useLocalSearchParams } from 'expo-router';
import { HearingEditor } from '@/features/hearings/screens';
export default function Route() {
  const { id, hearingId } = useLocalSearchParams<{ id: string; hearingId: string }>();
  return <HearingEditor key={hearingId} id={id} hearingId={hearingId} />;
}

