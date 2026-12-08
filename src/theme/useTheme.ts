import { useColorScheme } from 'react-native';

import { dark, light } from './tokens';

export function useTheme() {
  return useColorScheme() === 'dark' ? dark : light;
}

