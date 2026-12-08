import { requireOptionalNativeModule } from 'expo';
import { Directory, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

export const privateData = new Directory(Paths.document, 'CaseDairy');
export const attachments = new Directory(privateData, 'attachments');

const nativeStorage = Platform.OS === 'ios'
  ? requireOptionalNativeModule<{ excludeFromBackup(uri: string): Promise<void> }>('CaseStorage')
  : null;
export async function prepareStorage() {
  privateData.create({ idempotent: true, intermediates: true });
  if (Platform.OS === 'ios') {
    if (!nativeStorage) throw new Error('Install the CaseDairy iOS build to open its private storage.');
    await nativeStorage.excludeFromBackup(privateData.uri);
  }
  attachments.create({ idempotent: true, intermediates: true });
}

