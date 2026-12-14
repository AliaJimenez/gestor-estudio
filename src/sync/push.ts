import { syncEngine } from './engine';
import { syncServer, useSyncConfig } from './syncConfig';

/*
 * Push notifications from the sync server to this device.
 * The browser creates a subscription (an address only this browser can receive at);
 * we send it to the server, which uses it when a Pomodoro phase or a block ends.
 */

export type PushResult = 'activado' | 'permiso-denegado' | 'no-disponible' | 'error';

export function pushSupported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function keyToBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (base64url.length % 4)) % 4);
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export async function enablePush(): Promise<PushResult> {
  if (!pushSupported() || !syncServer.url) return 'no-disponible';
  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') return 'permiso-denegado';
    const registration = await navigator.serviceWorker.ready;
    const { publicKey } = (await (await fetch(`${syncServer.url}/v1/vapid`)).json()) as { publicKey: string };
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyToBytes(publicKey),
      });
    }
    await syncEngine.request('PUT', `/v1/push/${useSyncConfig.getState().deviceId}`, subscription.toJSON());
    useSyncConfig.setState({ pushEnabled: true });
    syncEngine.scheduleAlerts();
    return 'activado';
  } catch {
    return 'error';
  }
}

export async function disablePush(): Promise<void> {
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    await subscription?.unsubscribe();
    await syncEngine.request('DELETE', `/v1/push/${useSyncConfig.getState().deviceId}`);
  } catch {
    // best effort
  }
  useSyncConfig.setState({ pushEnabled: false });
}

/** Asks the server to notify every linked device now. */
export async function sendTestPush(): Promise<number> {
  const response = await syncEngine.request('POST', '/v1/test-push');
  const { sent } = (await response.json()) as { sent: number };
  return sent;
}
