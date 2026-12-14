/* Short sounds and vibrations for right and wrong answers (only after a tap, so browsers allow them). */

let ctx: AudioContext | null = null;

function tone(freqs: number[]) {
  try {
    ctx ??= new AudioContext();
    const t0 = ctx.currentTime;
    freqs.forEach((f, i) => {
      const o = ctx!.createOscillator();
      const g = ctx!.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      const t = t0 + i * 0.09;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.connect(g).connect(ctx!.destination);
      o.start(t);
      o.stop(t + 0.17);
    });
  } catch {
    // No audio available: the visual feedback is enough.
  }
}

const buzz = (pattern: number | number[]) => {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Vibration is optional.
  }
};

export const feedback = {
  good: () => {
    tone([660, 880, 1175]);
    buzz(30);
  },
  miss: () => {
    tone([330, 247]);
    buzz([60, 40, 60]);
  },
  pair: () => tone([880]),
  win: () => {
    tone([523, 659, 784, 1047]);
    buzz([40, 30, 40, 30, 80]);
  },
};
