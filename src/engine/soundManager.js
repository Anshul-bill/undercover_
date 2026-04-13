/**
 * @module soundManager
 * Web Audio API synthesized sound effects — no audio files needed.
 * Lazy AudioContext creation for browser autoplay policy compliance.
 */

let ctx = null;

function getCtx() {
    if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (ctx.state === 'suspended') {
        ctx.resume();
    }
    return ctx;
}

// --- Sound synthesis helpers ---

function osc(ac, type, freq, start, dur, gain = 0.3) {
    const t = Math.max(start, ac.currentTime); // never schedule in the past
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + dur);
}

function noise(ac, start, dur, gain = 0.15) {
    const t = Math.max(start, ac.currentTime); // never schedule in the past
    const bufSize = ac.sampleRate * dur;
    const buf = ac.createBuffer(1, bufSize, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    const g = ac.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(g).connect(ac.destination);
    src.start(t);
    src.stop(t + dur);
}

// --- Sound definitions ---

const sounds = {
    tap() {
        const ac = getCtx();
        const t = ac.currentTime;
        osc(ac, 'sine', 800, t, 0.05, 0.15);
        noise(ac, t, 0.03, 0.08);
    },

    swoosh() {
        const ac = getCtx();
        const t = ac.currentTime;
        const o = ac.createOscillator();
        const g = ac.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(300, t);
        o.frequency.exponentialRampToValueAtTime(1200, t + 0.15);
        g.gain.setValueAtTime(0.1, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
        o.connect(g).connect(ac.destination);
        o.start(t);
        o.stop(t + 0.15);
        noise(ac, t, 0.1, 0.06);
    },

    pop() {
        const ac = getCtx();
        const t = ac.currentTime;
        osc(ac, 'sine', 600, t, 0.04, 0.2);
        osc(ac, 'sine', 900, t + 0.02, 0.06, 0.15);
    },

    tick() {
        const ac = getCtx();
        const t = ac.currentTime;
        osc(ac, 'square', 1000, t, 0.05, 0.25);
    },

    alarm() {
        const ac = getCtx();
        const t = ac.currentTime;
        osc(ac, 'square', 880, t, 0.18, 0.35);
        osc(ac, 'square', 1100, t + 0.2, 0.18, 0.35);
    },

    vote() {
        const ac = getCtx();
        const t = ac.currentTime;
        osc(ac, 'sine', 400, t, 0.06, 0.25);
        noise(ac, t, 0.05, 0.12);
        osc(ac, 'sine', 500, t + 0.04, 0.06, 0.15);
    },

    reveal() {
        const ac = getCtx();
        const t = ac.currentTime;
        osc(ac, 'sine', 523, t, 0.15, 0.2);
        osc(ac, 'sine', 659, t + 0.1, 0.15, 0.2);
        osc(ac, 'sine', 784, t + 0.2, 0.2, 0.25);
    },

    revealDark() {
        const ac = getCtx();
        const t = ac.currentTime;
        osc(ac, 'sawtooth', 150, t, 0.3, 0.12);
        osc(ac, 'sine', 200, t, 0.5, 0.15);
        osc(ac, 'sine', 120, t + 0.2, 0.3, 0.1);
    },

    eliminate() {
        const ac = getCtx();
        const t = ac.currentTime;
        const o = ac.createOscillator();
        const g = ac.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(500, t);
        o.frequency.exponentialRampToValueAtTime(100, t + 0.4);
        g.gain.setValueAtTime(0.25, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
        o.connect(g).connect(ac.destination);
        o.start(t);
        o.stop(t + 0.4);
        noise(ac, t, 0.15, 0.1);
    },

    victory() {
        const ac = getCtx();
        const t = ac.currentTime;
        const notes = [523, 659, 784, 1047];
        notes.forEach((freq, i) => {
            osc(ac, 'sine', freq, t + i * 0.15, 0.25, 0.2);
            osc(ac, 'triangle', freq, t + i * 0.15, 0.25, 0.1);
        });
    },

    confetti() {
        const ac = getCtx();
        const t = ac.currentTime;
        for (let i = 0; i < 5; i++) {
            const freq = 1200 + Math.random() * 2000;
            osc(ac, 'sine', freq, t + i * 0.04, 0.08, 0.06);
        }
        noise(ac, t, 0.2, 0.08);
    },

    wrongElimination() {
        const audio = new Audio('/sounds/wrong_elimination.mp3');
        audio.play().catch(() => {});
    },
};

// --- Public API ---

export function playSound(name) {
    try {
        sounds[name]?.();
    } catch {
        // Silently fail if audio context is blocked
    }
}

/** Pre-warm AudioContext from a user gesture so it's running for later non-gesture calls. */
export function warmUpAudio() {
    try { getCtx(); } catch { /* noop */ }
}
