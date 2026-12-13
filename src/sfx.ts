// Tiny retro sound effects made with the Web Audio API (no audio files).
let ctx: AudioContext | null = null;
let muted = false;

function ac(): AudioContext | null {
  if (muted) return null;
  try {
    if (!ctx) ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, dur: number, type: OscillatorType = 'square', vol = 0.06, slideTo?: number) {
  const a = ac();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, a.currentTime);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, a.currentTime + dur);
  g.gain.setValueAtTime(vol, a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
  o.connect(g).connect(a.destination);
  o.start();
  o.stop(a.currentTime + dur);
}

export const sfx = {
  jump: () => tone(300, 0.15, 'square', 0.05, 600),
  attack: () => tone(700, 0.07, 'square', 0.04, 350),
  hit: () => tone(160, 0.2, 'sawtooth', 0.07, 60),
  enemyHit: () => tone(500, 0.06, 'square', 0.04, 250),
  kill: () => tone(220, 0.25, 'triangle', 0.08, 880),
  power: () => { tone(523, 0.1); setTimeout(() => tone(659, 0.1), 90); setTimeout(() => tone(784, 0.18), 180); },
  select: () => tone(880, 0.06, 'square', 0.04),
  confirm: () => { tone(660, 0.08); setTimeout(() => tone(990, 0.12), 80); },
  wrong: () => tone(140, 0.3, 'sawtooth', 0.07, 90),
  lifeLost: () => { tone(440, 0.2, 'triangle', 0.08, 220); setTimeout(() => tone(220, 0.4, 'triangle', 0.08, 110), 200); },
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.16, 'square', 0.06), i * 130)),
  boom: () => tone(90, 0.35, 'sawtooth', 0.09, 40),
  toggleMute: () => (muted = !muted),
  isMuted: () => muted,
};
