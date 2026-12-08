import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';
import { authenticateAsync, hasHardwareAsync, isEnrolledAsync } from 'expo-local-authentication';
import { getItemAsync, setItemAsync, WHEN_UNLOCKED_THIS_DEVICE_ONLY } from 'expo-secure-store';

type PinCredential = { hash: string; salt: string; failures: number; until: number };
export type LockConfig = { pin?: PinCredential; biometrics: boolean };

const key = 'casedairy.lock.v1';
const disabled: LockConfig = { biometrics: false };

export async function readLock(): Promise<LockConfig> {
  const value = await getItemAsync(key);
  return value ? JSON.parse(value) as LockConfig : disabled;
}
export async function writeLock(config: LockConfig) {
  await setItemAsync(key, JSON.stringify(config), { keychainAccessible: WHEN_UNLOCKED_THIS_DEVICE_ONLY });
}

const hashPin = (pin: string, salt: string) => digestStringAsync(CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);

export async function newPin(pin: string): Promise<PinCredential> {
  if (!/^\d{6,12}$/.test(pin)) throw new Error('Use a PIN of 6 to 12 digits.');
  const salt = randomUUID();
  return { salt, hash: await hashPin(pin, salt), failures: 0, until: 0 };
}

export async function verifyPin(pin: string): Promise<boolean> {
  const config = await readLock();
  const stored = config.pin;
  if (!stored) return false;
  if (stored.until > Date.now()) throw new Error(`Try again in ${Math.ceil((stored.until - Date.now()) / 1000)} seconds.`);
  const candidate = await hashPin(pin, stored.salt);
  let difference = 0;
  for (let index = 0; index < stored.hash.length; index++) {
    difference |= stored.hash.charCodeAt(index) ^ candidate.charCodeAt(index);
  }
  if (difference === 0) {
    await writeLock({ ...config, pin: { ...stored, failures: 0, until: 0 } });
    return true;
  }
  const failures = stored.failures + 1;
  const delay = failures >= 5 ? Math.min(300, 15 * 2 ** (failures - 5)) : 0;
  await writeLock({ ...config, pin: { ...stored, failures, until: Date.now() + delay * 1000 } });
  return false;
}

export async function biometricAvailable() {
  return await hasHardwareAsync() && await isEnrolledAsync();
}
export async function verifyBiometrics() {
  const result = await authenticateAsync({
    promptMessage: 'Unlock CaseDairy', disableDeviceFallback: true, biometricsSecurityLevel: 'strong', cancelLabel: 'Cancel',
  });
  return result.success;
}

