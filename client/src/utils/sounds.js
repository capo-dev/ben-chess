/**
 * Procedural sound effects via Web Audio API.
 * No audio files required — all sounds are synthesised on the fly.
 */

let ctx = null;

function getCtx() {
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (_) {
      return null;
    }
  }
  // Resume on user interaction (browsers suspend AudioContext by default)
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

/**
 * Play a single synthesised tone.
 * @param {number} freq      - Hz
 * @param {number} dur       - seconds
 * @param {OscillatorType} type
 * @param {number} vol       - 0..1 peak gain
 * @param {number} delayMs   - start delay in milliseconds
 */
function note(freq, dur, type = 'sine', vol = 0.25, delayMs = 0) {
  const ac = getCtx();
  if (!ac) return;

  setTimeout(() => {
    try {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.connect(gain);
      gain.connect(ac.destination);

      osc.type = type;
      osc.frequency.value = freq;

      const t = ac.currentTime;
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.start(t);
      osc.stop(t + dur);
    } catch (_) {}
  }, delayMs);
}

export const sounds = {
  /** Quiet click for a quiet piece move */
  move() {
    note(480, 0.08, 'sine', 0.18);
  },

  /** Two-hit thud for captures */
  capture() {
    note(280, 0.06, 'square', 0.22);
    note(190, 0.12, 'triangle', 0.14, 55);
  },

  /** Alert chime when a king enters check */
  check() {
    note(640, 0.07, 'sine', 0.28);
    note(820, 0.14, 'sine', 0.22, 75);
  },

  /** Ascending triad on game end */
  gameEnd() {
    note(523, 0.25, 'sine', 0.28);        // C5
    note(659, 0.25, 'sine', 0.28, 220);   // E5
    note(784, 0.45, 'sine', 0.28, 440);   // G5
  },
};
