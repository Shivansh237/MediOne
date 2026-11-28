import { NativeBiometric } from '@capgo/capacitor-native-biometric';
import { isNative } from './platform';

// The login token lives in the Android Keystore, never in plain storage.
const SERVER = 'medione';

export async function fingerprintAvailable() {
  if (!isNative) return false;
  try {
    const { isAvailable } = await NativeBiometric.isAvailable({ useFallback: true });
    return isAvailable;
  } catch {
    return false;
  }
}

export async function confirmIdentity(reason = 'Confirm it is you') {
  if (!isNative) return true;
  try {
    await NativeBiometric.verifyIdentity({
      reason,
      title: 'MediOne',
      subtitle: reason,
      negativeButtonText: 'Cancel',
      useFallback: true,
    });
    return true;
  } catch {
    return false;
  }
}

export async function saveToken(email, token) {
  if (!isNative) return;
  await NativeBiometric.setCredentials({ username: email, password: token, server: SERVER });
}

export async function readToken() {
  if (!isNative) return null;
  try {
    const { isSaved } = await NativeBiometric.isCredentialsSaved({ server: SERVER });
    if (!isSaved) return null;
    const { password } = await NativeBiometric.getCredentials({ server: SERVER });
    return password || null;
  } catch {
    return null;
  }
}

export async function forgetToken() {
  if (!isNative) return;
  try {
    await NativeBiometric.deleteCredentials({ server: SERVER });
  } catch {
    // already gone
  }
}
