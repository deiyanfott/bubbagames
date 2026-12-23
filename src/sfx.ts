// Tiny retro sound effects made with the Web Audio API (no audio files).
import { errorName, log } from './log';

let ctx: AudioContext | null = null;
let muted = false;

/** Older Safari only has the prefixed constructor, and very old browsers have neither. */
interface AudioWindow {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
}

function ac(): AudioContext | null {
  if (muted) return null;
  // Widening Window to optional members is safe: we only read them and check for undefined.
  const w = window as unknown as AudioWindow;
  const AudioCtor = w.AudioContext ?? w.webkitAudioContext;
  if (!AudioCtor) return null;
  try {
    if (!ctx) {
      const created = new AudioCtor();
      ctx = created;
      log.info('audio', 'context created', { state: created.state });
      // iOS interrupts audio on a home-screen swipe, which is when the touch bug clears.
      created.onstatechange = () => {
        log.info('audio', 'state', { state: created.state });
      };
    }
    if (ctx.state === 'suspended') void resumeContext(ctx);
    return ctx;
  } catch (e) {
    // Web Audio is missing or blocked: play on without sound, but say so once.
    if (!constructionLogged) log.info('audio', 'construction failed', { name: errorName(e) });
    constructionLogged = true;
    return null;
  }
}

let constructionLogged = false;

/** Resumes a suspended context. A rejection only means no sound, so it is logged and dropped. */
async function resumeContext(c: AudioContext) {
  try {
    await c.resume();
  } catch (e) {
    log.warn('audio', 'resume rejected', { name: errorName(e) });
  }
}

/** The audio context state (`running`, `suspended`, `interrupted`, `closed`), or `none`. */
export function audioState(): string {
  return ctx?.state ?? 'none';
}

function tone(
  freq: number,
  dur: number,
  type: OscillatorType = 'square',
  vol = 0.06,
  slideTo?: number,
) {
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
  jump: () => {
    tone(300, 0.15, 'square', 0.05, 600);
  },
  attack: () => {
    tone(700, 0.07, 'square', 0.04, 350);
  },
  hit: () => {
    tone(160, 0.2, 'sawtooth', 0.07, 60);
  },
  enemyHit: () => {
    tone(500, 0.06, 'square', 0.04, 250);
  },
  kill: () => {
    tone(220, 0.25, 'triangle', 0.08, 880);
  },
  power: () => {
    tone(523, 0.1);
    setTimeout(() => {
      tone(659, 0.1);
    }, 90);
    setTimeout(() => {
      tone(784, 0.18);
    }, 180);
  },
  heal: () => {
    // A soft rising chime, unlike the square-wave jingle of the other power-ups.
    tone(659, 0.12, 'sine', 0.08);
    setTimeout(() => {
      tone(880, 0.12, 'sine', 0.08);
    }, 100);
    setTimeout(() => {
      tone(1319, 0.3, 'sine', 0.08);
    }, 200);
  },
  select: () => {
    tone(880, 0.06, 'square', 0.04);
  },
  confirm: () => {
    tone(660, 0.08);
    setTimeout(() => {
      tone(990, 0.12);
    }, 80);
  },
  wrong: () => {
    tone(140, 0.3, 'sawtooth', 0.07, 90);
  },
  lifeLost: () => {
    tone(440, 0.2, 'triangle', 0.08, 220);
    setTimeout(() => {
      tone(220, 0.4, 'triangle', 0.08, 110);
    }, 200);
  },
  win: () => {
    [523, 659, 784, 1046].forEach((f, i) =>
      setTimeout(() => {
        tone(f, 0.16, 'square', 0.06);
      }, i * 130),
    );
  },
  boom: () => {
    tone(90, 0.35, 'sawtooth', 0.09, 40);
  },
  zap: () => {
    // A rising buzz, then a low crackle, for the eel's lurk and the Empress's pulse.
    tone(180, 0.12, 'sawtooth', 0.05, 900);
    setTimeout(() => {
      tone(1200, 0.08, 'square', 0.03, 300);
    }, 90);
  },
  buzz: () => {
    // A thin rising whine for the mosquito's warning.
    tone(320, 0.3, 'sawtooth', 0.035, 620);
  },
  bark: () => {
    // Two low barks for the Baboon King.
    tone(170, 0.14, 'square', 0.08, 90);
    setTimeout(() => {
      tone(150, 0.2, 'square', 0.08, 70);
    }, 150);
  },
  boing: () => {
    // A quick low-to-high bounce for a gumball landing and the marshmallow monster's hop.
    tone(180, 0.18, 'sine', 0.08, 420);
  },
  toggleMute: () => (muted = !muted),
  isMuted: () => muted,
};
