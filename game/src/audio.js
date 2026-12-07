// Tiny synthesized sounds: no audio files, just a WebAudio oscillator and a gain
// envelope. Everything is guarded so a browser without audio (or one that blocks it
// until a gesture) simply plays silent. Sounds start only after the first key or
// click, when the main loop unlocks the context.
export function createAudio() {
  let context = null;
  let unlocked = false;

  function unlock() {
    if (unlocked) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      context = new AC();
      unlocked = true;
    } catch {
      context = null;
    }
  }

  function tone(freq, dur, type, vol, when) {
    if (!context) return;
    try {
      const now = context.currentTime + (when ?? 0);
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain).connect(context.destination);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    } catch {
      // Audio is decoration; never let it break the game.
    }
  }

  return {
    unlock,
    scan() { tone(880, 0.35, 'sine', 0.12); tone(1320, 0.3, 'sine', 0.07, 0.08); },
    pickup() { tone(660, 0.12, 'triangle', 0.1); tone(990, 0.14, 'triangle', 0.08, 0.07); },
    discover() {
      tone(523, 0.22, 'sine', 0.12);
      tone(659, 0.22, 'sine', 0.12, 0.11);
      tone(784, 0.34, 'sine', 0.13, 0.22);
    },
    dock() { tone(392, 0.18, 'triangle', 0.11); tone(523, 0.26, 'triangle', 0.11, 0.12); },
    nullDrive() { tone(1180, 0.14, 'sine', 0.09); tone(760, 0.18, 'sine', 0.08, 0.06); },
    damage() { tone(160, 0.28, 'sawtooth', 0.1); },
    win() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.4, 'sine', 0.12, i * 0.14));
    },
  };
}
