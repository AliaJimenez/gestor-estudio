/*
 * Browser side effects for phase changes: sound, vibration and notifications.
 * Every function fails silently: an alert that cannot play must never break the timer.
 */

let audioContext: AudioContext | null = null;

/**
 * Browsers only allow sound after a user gesture. Call this from a click handler
 * (e.g. "Empezar enfoque") so later alerts can play.
 */
export function unlockAudio(): void {
  try {
    audioContext ??= new AudioContext();
    if (audioContext.state === 'suspended') void audioContext.resume();
  } catch {
    // No Web Audio support: the alert will be silent.
  }
}

/** Three short tones generated on the fly (no audio file, so it works offline). */
export function playChime(): void {
  try {
    if (!audioContext) return;
    const start = audioContext.currentTime;
    [880, 660, 990].forEach((frequency, i) => {
      const osc = audioContext!.createOscillator();
      const gain = audioContext!.createGain();
      osc.type = 'sine';
      osc.frequency.value = frequency;
      const t = start + i * 0.22;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      osc.connect(gain).connect(audioContext!.destination);
      osc.start(t);
      osc.stop(t + 0.21);
    });
  } catch {
    // ignore
  }
}

export function vibrate(): void {
  try {
    navigator.vibrate?.([250, 120, 250]);
  } catch {
    // ignore
  }
}

/** Asks for notification permission once (only if the user has not decided yet). */
export async function ensureNotificationPermission(): Promise<void> {
  try {
    if ('Notification' in window && Notification.permission === 'default') {
      await Notification.requestPermission();
    }
  } catch {
    // ignore
  }
}

/**
 * Shows a system notification. Android Chrome only allows notifications through a
 * service worker, so that is tried first (available once the PWA is installed).
 */
export async function notify(title: string, body: string): Promise<void> {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) {
      await registration.showNotification(title, { body, tag: 'pomodoro', icon: './favicon.svg' });
      return;
    }
    new Notification(title, { body, tag: 'pomodoro' });
  } catch {
    // ignore
  }
}

export interface AlertOptions {
  sound: boolean;
  vibration: boolean;
  /**
   * Show a system notification from this device. Off when the sync server already sends
   * the same notification as a push, so it does not appear twice.
   */
  notification?: boolean;
}

export function phaseAlert(title: string, body: string, options: AlertOptions): void {
  if (options.sound) playChime();
  if (options.vibration) vibrate();
  if (options.notification !== false) void notify(title, body);
}
