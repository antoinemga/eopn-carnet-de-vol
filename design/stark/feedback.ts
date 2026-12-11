// Retours sonores et haptiques du système « Stark ».
// Désactivés par défaut. Sons synthétisés (Web Audio) : aucun fichier, aucun poids.
// Pendant l'effort chronométré, seuls « juste » et « faux » sont joués.

export type Cue = 'tick' | 'lock' | 'juste' | 'faux' | 'projeter' | 'fin';

export interface FeedbackPrefs {
  son: boolean;
  haptique: boolean;
  volume: number; // 0 à 1, plafonné à 0,6 dans le moteur
}

const KEY = 'eopn.stark.feedback';
let prefs: FeedbackPrefs = { son: false, haptique: false, volume: 0.5 };
try {
  const raw = localStorage.getItem(KEY);
  if (raw) prefs = { ...prefs, ...JSON.parse(raw) };
} catch {
  /* stockage indisponible : on garde les valeurs par défaut */
}

const listeners = new Set<(p: FeedbackPrefs) => void>();
export function getPrefs(): FeedbackPrefs {
  return prefs;
}
export function setPrefs(p: Partial<FeedbackPrefs>): void {
  prefs = { ...prefs, ...p };
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* ignoré */
  }
  listeners.forEach((l) => l(prefs));
}
export function onPrefs(l: (p: FeedbackPrefs) => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

// ---------- Son ----------
let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(c: AudioContext, f: number, t0: number, dur: number, type: OscillatorType, peak: number, f2?: number) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function whoosh(c: AudioContext, t0: number, dur: number, peak: number) {
  const n = Math.floor(c.sampleRate * dur);
  const b = c.createBuffer(1, n, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = c.createBufferSource();
  s.buffer = b;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 1.2;
  f.frequency.setValueAtTime(600, t0);
  f.frequency.exponentialRampToValueAtTime(3200, t0 + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(peak, t0);
  s.connect(f).connect(g).connect(c.destination);
  s.start(t0);
}

function playSound(cue: Cue) {
  const c = audio();
  if (!c) return;
  const v = Math.min(prefs.volume, 1) * 0.6;
  const t = c.currentTime + 0.005;
  switch (cue) {
    case 'tick':
      tone(c, 2400, t, 0.03, 'sine', 0.05 * v);
      break;
    case 'lock':
      tone(c, 880, t, 0.07, 'triangle', 0.12 * v);
      tone(c, 1320, t + 0.06, 0.09, 'triangle', 0.1 * v);
      break;
    case 'juste':
      tone(c, 660, t, 0.16, 'sine', 0.14 * v);
      tone(c, 990, t + 0.07, 0.2, 'sine', 0.11 * v);
      break;
    case 'faux':
      tone(c, 240, t, 0.16, 'triangle', 0.16 * v, 190);
      break;
    case 'projeter':
      whoosh(c, t, 0.26, 0.05 * v);
      tone(c, 520, t + 0.05, 0.18, 'sine', 0.05 * v, 780);
      break;
    case 'fin':
      [523, 659, 784].forEach((f, i) => tone(c, f, t + i * 0.09, 0.3, 'sine', 0.1 * v));
      break;
  }
}

// ---------- Haptique ----------
// Android : Vibration API. iPhone : Safari n'a pas la Vibration API ; repli sur
// l'interrupteur natif <input type="checkbox" switch>, dont la bascule produit
// un retour haptique sur iOS 18 et plus. Astuce non standard : une seule
// impulsion, seulement dans un geste de l'utilisateur, peut disparaître.
const PATTERNS: Record<Cue, number[]> = {
  tick: [6],
  lock: [12],
  juste: [10, 40, 10],
  faux: [30, 50, 30],
  projeter: [8],
  fin: [10, 60, 10, 60, 20],
};
let iosLabel: HTMLLabelElement | null = null;
function iosPulse() {
  if (!iosLabel) {
    const id = 'stark-haptic-switch';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = id;
    input.setAttribute('switch', '');
    const label = document.createElement('label');
    label.htmlFor = id;
    for (const el of [input, label]) {
      el.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;pointer-events:none';
      el.setAttribute('aria-hidden', 'true');
      document.body.appendChild(el);
    }
    iosLabel = label;
  }
  iosLabel.click();
}
function playHaptic(cue: Cue) {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    navigator.vibrate(PATTERNS[cue]);
  } else if (cue !== 'tick') {
    iosPulse();
  }
}

/** Joue un retour. `chrono` = vrai pendant l'effort chronométré (filtre les retours décoratifs). */
export function signal(cue: Cue, chrono = false): void {
  if (chrono && cue !== 'juste' && cue !== 'faux') return;
  if (prefs.son) playSound(cue);
  if (prefs.haptique) playHaptic(cue);
}
