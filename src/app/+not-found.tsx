import { Link } from 'expo-router';
import { Empty, Screen } from '@/components/ui';

export default function NotFound() {
  return <Screen><Empty title="Page not found" /><Link href="/">Return home</Link></Screen>;
}

