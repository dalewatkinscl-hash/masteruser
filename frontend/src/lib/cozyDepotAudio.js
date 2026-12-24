/**
 * Gentle, cozy Web Audio synthesizer for Country Lion Depot.
 * Unlocks gracefully on first pointer/key interaction.
 */

let ctx = null;
let muted = false;

function getCtx() {
  if (muted || typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!ctx) {
    try {
      ctx = new Ctx();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function tone(c, freq, startOffset, duration, {
  type = 'triangle',
  gain = 0.08,
  endFreq = null,
} = {}) {
  const osc = c.createOscillator();
  const amp = c.createGain();
  osc.type = type;
  const t0 = c.currentTime + startOffset;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq != null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + duration);
  }
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.014);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(amp);
  amp.connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

export function setDepotMuted(next) {
  muted = Boolean(next);
}

export function isDepotMuted() {
  return muted;
}

/** Warm wooden marimba pop when placing a building, tree, or road. */
export function playPlace() {
  const c = getCtx();
  if (!c) return;
  tone(c, 330, 0, 0.12, { type: 'sine', gain: 0.11, endFreq: 210 });
  tone(c, 520, 0.03, 0.14, { type: 'triangle', gain: 0.07, endFreq: 490 });
}

/** Cheerful two-note bell/harp chime when collecting route fares or milestones. */
export function playCollect() {
  const c = getCtx();
  if (!c) return;
  tone(c, 587.33, 0, 0.24, { type: 'sine', gain: 0.09 }); // D5
  tone(c, 880, 0.075, 0.34, { type: 'triangle', gain: 0.085 }); // A5
  tone(c, 1174.66, 0.15, 0.42, { type: 'sine', gain: 0.05 }); // D6
}

/** Soft, friendly double coach horn toot on dispatch. */
export function playDispatch() {
  const c = getCtx();
  if (!c) return;
  tone(c, 220, 0, 0.13, { type: 'triangle', gain: 0.065, endFreq: 214 });
  tone(c, 277.18, 0, 0.13, { type: 'sine', gain: 0.05 });
  tone(c, 220, 0.17, 0.18, { type: 'triangle', gain: 0.065, endFreq: 212 });
  tone(c, 277.18, 0.17, 0.18, { type: 'sine', gain: 0.05 });
}

/** Warm sunlit major-9th acoustic arpeggio on advancing an Era. */
export function playEraUp() {
  const c = getCtx();
  if (!c) return;
  const notes = [261.63, 329.63, 392.0, 493.88, 587.33, 783.99];
  notes.forEach((n, i) => {
    tone(c, n, i * 0.075, 0.55, { type: i % 2 === 0 ? 'triangle' : 'sine', gain: 0.07 });
  });
}

/** Soft earthy rustle + chime when claiming a new meadow tile. */
export function playExpand() {
  const c = getCtx();
  if (!c) return;
  tone(c, 196, 0, 0.14, { type: 'sine', gain: 0.09, endFreq: 262 });
  tone(c, 392, 0.06, 0.28, { type: 'triangle', gain: 0.065 });
}

/** Gentle polish sparkle sound. */
export function playPolish() {
  const c = getCtx();
  if (!c) return;
  tone(c, 740, 0, 0.18, { type: 'sine', gain: 0.06 });
  tone(c, 987.77, 0.06, 0.24, { type: 'sine', gain: 0.055 });
  tone(c, 1318.5, 0.12, 0.3, { type: 'sine', gain: 0.045 });
}
