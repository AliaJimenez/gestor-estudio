/*
 * Shared class names for buttons and cards, so every screen looks the same.
 * Every interactive element is at least 44px tall (touch target guideline).
 */
export const btn = {
  primary:
    'inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-accent px-6 text-lg font-bold text-accent-ink disabled:opacity-50',
  secondary:
    'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 font-bold text-ink disabled:opacity-50',
  small:
    'inline-flex min-h-11 items-center justify-center rounded-lg border border-line bg-surface px-3 text-sm font-bold text-ink disabled:opacity-50',
  link: 'inline-flex min-h-11 items-center font-bold text-accent underline underline-offset-4',
};

export const card = 'rounded-2xl border border-line bg-surface p-4';

export const input =
  'min-h-12 rounded-xl border border-line bg-surface px-3 text-ink focus-visible:outline-accent';
