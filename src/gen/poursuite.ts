// Générateur « poursuite en double tâche » (spec du fil Épreuves, /mnt/project-files/epreuves/generateurs/poursuite.md).
// EOPN-015 (SECPIL) : le vrai test se passe en cabine avec manche et palonnier. Approximation : manche virtuel en commande
// de vitesse, palonnier pour centrer la bille (la glissade pousse le réticule de côté), calcul mental, alarme à ignorer.
// Une séance = 8 essais de 50 s aux phases progressives ; on juge la progression (pente de l'erreur sur les 8 essais).

import { makeRng, type Rng } from '../lib/rng';

export const POURSUITE_SKILL = 'poursuite';
export const POURSUITE = { nom: 'Poursuite en double tâche', eopn: ['EOPN-015'] };

export interface CalcP {
  t: number;
  texte: string;
  choix: number[];
  juste: number;
}
export interface EssaiP {
  n: number; // 1..8
  key: string;
  seed: number;
  dureeS: number;
  palonnier: boolean;
  calcul: boolean;
  alarme: boolean;
  sinus: { x: { f: number; p: number; a: number }[]; y: { f: number; p: number; a: number }[] };
  rythme: number; // amplitude de la modulation du temps (échelon 5 : changements de rythme)
  inertie: number; // constante de temps du réticule (s), 0 = aucune
  glissade: { f: number; p: number; a: number }[]; // dérive de la bille
  calculs: CalcP[];
  calcFenetreS: number;
  alarmes: number[];
}
export interface SeanceP {
  echelon: number;
  seed: number;
  essais: EssaiP[];
}

export const PHASES = [
  'Poursuite au manche seule',
  'Poursuite au manche seule',
  'Plus la bille à centrer au palonnier',
  'Plus la bille à centrer au palonnier',
  'Plus le calcul mental',
  'Plus le calcul mental',
  'Plus une alarme à ignorer',
  'Plus une alarme à ignorer',
];

const VITESSE = [0.6, 0.85, 0.85, 1.15, 1.15];
const NSIN = [1, 2, 3, 3, 3];

function operation(r: Rng, e: number): { texte: string; res: number } {
  if (e === 1) {
    const a = r.int(5, 30), b = r.int(4, 49 - a);
    return { texte: `${a} + ${b}`, res: a + b };
  }
  if (e === 2) {
    const a = r.int(20, 70), b = r.int(8, 29);
    return r.chance(0.5) ? { texte: `${a} + ${b}`, res: a + b } : { texte: `${a} − ${b}`, res: a - b };
  }
  if (e === 3) {
    const a = r.int(3, 9), b = r.int(3, 9);
    return { texte: `${a} × ${b}`, res: a * b };
  }
  const k = r.int(0, 2);
  if (k === 0) {
    const a = r.int(24, 89), b = r.int(13, 59);
    return { texte: `${a} + ${b}`, res: a + b };
  }
  if (k === 1) {
    const a = r.int(41, 98), b = r.int(13, 39);
    return { texte: `${a} − ${b}`, res: a - b };
  }
  const a = r.int(12, 29), b = r.int(3, 6);
  return { texte: `${a} × ${b}`, res: a * b };
}

export function makeSeance(echelon: number, seed: number): SeanceP {
  const e = Math.max(1, Math.min(5, Math.round(echelon)));
  const essais = Array.from({ length: 8 }, (_, i) => {
    const s = (seed + i * 7919) >>> 0;
    const r = makeRng((s ^ 0x9e3779b9 ^ (e * 65599)) >>> 0);
    const v = VITESSE[e - 1];
    const sin = () => Array.from({ length: NSIN[e - 1] }, (_, k) => ({ f: (0.07 + r.next() * 0.06) * v * (1 + k * 0.7), p: r.next() * Math.PI * 2, a: [1, 0.55, 0.35][k] }));
    const n = i + 1;
    const calcul = n >= 5;
    const pas = e === 5 ? 6 : 8;
    const calculs: CalcP[] = calcul
      ? Array.from({ length: Math.floor(44 / pas) }, (_, k) => {
          const o = operation(r, e);
          const leurres = new Set<number>();
          for (const d of r.shuffle([1, -1, 2, -2, 10, -10])) if (leurres.size < 2 && o.res + d > 0) leurres.add(o.res + d);
          const choix = r.shuffle([o.res, ...leurres]);
          return { t: 4 + k * pas + r.next(), texte: o.texte, choix, juste: choix.indexOf(o.res) };
        })
      : [];
    return {
      n,
      key: `poursuite:${e}:${s}`,
      seed: s,
      dureeS: 50,
      palonnier: n >= 3,
      calcul,
      alarme: n >= 7,
      sinus: { x: sin(), y: sin() },
      rythme: e === 5 ? 1.2 : 0,
      inertie: e === 4 ? 0.22 : e === 5 ? 0.45 : 0,
      glissade: [0, 1].map((k) => ({ f: 0.04 + r.next() * 0.08, p: r.next() * Math.PI * 2, a: [0.3, 0.18][k] * (e >= 4 ? 1.4 : 1) })),
      calculs,
      calcFenetreS: pas - 1,
      alarmes: n >= 7 ? [r.int(10, 20), r.int(28, 40)] : [],
    };
  });
  return { echelon: e, seed, essais };
}

/** Position de la cible, chaque axe dans [-0.85, 0.85]. */
export function cibleP(es: EssaiP, t: number): [number, number] {
  const tw = t + (es.rythme ? es.rythme * Math.sin((2 * Math.PI * t) / 12) : 0);
  const f = (s: { f: number; p: number; a: number }[]) => {
    const tot = s.reduce((v, o) => v + o.a, 0);
    return (s.reduce((v, o) => v + o.a * Math.sin(2 * Math.PI * o.f * tw + o.p), 0) / tot) * 0.85;
  };
  return [f(es.sinus.x), f(es.sinus.y)];
}

/** Dérive de la bille (glissade), en unités de bille par seconde. */
export const glissade = (es: EssaiP, t: number) => (es.palonnier ? es.glissade.reduce((v, o) => v + o.a * Math.sin(2 * Math.PI * o.f * t + o.p), 0) : 0);

export const VMAX = 1.5; // vitesse maximale du réticule (demi-zones par seconde)
export const GAIN_PAL = 0.8;
export const POUSSEE = 0.55; // la glissade pousse le réticule de côté

/** Un pas de simulation : manche en vitesse (avec inertie éventuelle), bille et palonnier. */
export function pasP(es: EssaiP, s: { x: number; y: number; vx: number; vy: number; b: number }, manche: [number, number], pied: -1 | 0 | 1, t: number, dt: number) {
  const b = Math.max(-1, Math.min(1, s.b + (glissade(es, t) - GAIN_PAL * pied) * dt));
  const cx = manche[0] * VMAX + b * POUSSEE, cy = manche[1] * VMAX;
  const k = es.inertie ? Math.min(1, dt / es.inertie) : 1;
  const vx = s.vx + (cx - s.vx) * k, vy = s.vy + (cy - s.vy) * k;
  return { x: Math.max(-1, Math.min(1, s.x + vx * dt)), y: Math.max(-1, Math.min(1, s.y + vy * dt)), vx, vy, b };
}

// ---------- Mesures ----------

export interface MesuresP {
  err: number[]; // distance réticule-cible en part de la largeur de la zone, toutes les 100 ms
  bille: number[]; // |bille|, toutes les 100 ms (essais avec palonnier)
  calc: { ok: boolean }[];
  alarme: number;
}
export interface BilanP {
  rms: number; // erreur quadratique moyenne (part de la largeur)
  surCible: number;
  billeCentree: number | null;
  calcJustes: number;
  calcTotal: number;
  alarme: number;
  ok: boolean;
  piege?: string;
}
export function bilanEssai(es: EssaiP, m: MesuresP): BilanP {
  const n = Math.max(1, m.err.length);
  const rms = Math.sqrt(m.err.reduce((s, x) => s + x * x, 0) / n);
  const surCible = m.err.filter((x) => x < 0.06).length / n;
  const billeCentree = es.palonnier ? m.bille.filter((b) => b <= 0.25).length / Math.max(1, m.bille.length) : null;
  const calcJustes = m.calc.filter((c) => c.ok).length;
  const calcOk = !es.calcul || calcJustes >= Math.ceil((2 / 3) * Math.max(1, m.calc.length));
  return { rms, surCible, billeCentree, calcJustes, calcTotal: m.calc.length, alarme: m.alarme, ok: rms < 0.12 && calcOk && m.alarme === 0 && (billeCentree ?? 1) >= 0.6, piege: m.alarme ? 'poursuite-alarme' : undefined };
}

/** Pente de la droite de régression (erreur en fonction du numéro d'essai). Négative = progression. */
export function pente(v: number[]): number {
  const n = v.length;
  if (n < 2) return 0;
  const mx = (n - 1) / 2, my = v.reduce((s, x) => s + x, 0) / n;
  let num = 0, den = 0;
  v.forEach((y, i) => ((num += (i - mx) * (y - my)), (den += (i - mx) ** 2)));
  return num / den;
}
