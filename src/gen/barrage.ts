// Générateur « barrage » (spec du fil Épreuves, /mnt/project-files/epreuves/generateurs/barrage.md).
// Une planche par graine ; le nombre de cibles est fixé par construction puis recompté.
// Format du TAMI-C non publié : approximation d'entraînement.

import { makeRng, type Rng } from '../lib/rng';

export const BARRAGE = { name: 'Barrage', eopn: ['EOPN-001'] };

/** Signe de l'échelon 4 : carré, trait à un coin, point central ou non. Encodé « s:<coin>:<point> ». */
export type Coin = 'hd' | 'hg' | 'bd' | 'bg';
export const signe = (coin: Coin, point: boolean) => `s:${coin}:${point ? 1 : 0}`;

export interface Case {
  v: string; // caractère, ou signe « s:… »
  cible: boolean;
  leurre?: string; // étiquette si barrée à tort (barrage-miroir, barrage-regle, barrage-signe)
}

export interface Planche {
  key: string;
  echelon: number;
  seed: number;
  cols: number;
  rows: number;
  cases: Case[];
  consigne: string;
  cibles: string[]; // à rappeler en haut (caractères ou signes)
  dureeS: number;
  nCibles: number;
}

const VOYELLES = 'AEIOUY';
const CONSONNES = 'BCDFGHJKLMNPRSTVWXZ';
const DENSITE = [0.15, 0.15, 0.18, 0.15, 0.12];
const DUREE = [45, 45, 60, 60, 75];
const FAMILLES2: [string, string[]][] = [
  ['E', ['F', 'B', 'P', 'R']],
  ['O', ['Q', 'C', 'D', 'G']],
  ['M', ['N', 'W', 'H', 'K']],
  ['R', ['P', 'B', 'K', 'F']],
];

/** Échelon 5 : chiffre pair placé juste après une voyelle, en lisant ligne par ligne. */
export const estCibleRegle = (seq: string[], i: number) => i > 0 && /[02468]/.test(seq[i]) && VOYELLES.includes(seq[i - 1]);

function positions(rng: Rng, n: number, k: number, ecart = 0): number[] {
  // k positions distinctes ; avec ecart = 1, jamais deux voisines (échelon 5)
  const out = new Set<number>();
  let garde = 0;
  while (out.size < k && garde++ < 10000) {
    const p = rng.int(ecart, n - 1);
    if (out.has(p) || (ecart && (out.has(p - 1) || out.has(p + 1)))) continue;
    out.add(p);
  }
  return [...out];
}

export function makePlanche(echelon: number, seed: number, cols: number, rows: number): Planche {
  const e = Math.max(1, Math.min(5, Math.floor(echelon)));
  const rng = makeRng(seed);
  const n = cols * rows;
  const k = Math.round(DENSITE[e - 1] * n);
  const base = { key: `barrage:${e}:${seed}:${cols}x${rows}`, echelon: e, seed, cols, rows, dureeS: DUREE[e - 1] };
  let cases: Case[];
  let consigne: string;
  let cibles: string[];

  if (e <= 3) {
    let cib: string[];
    let leu: string[];
    let tag: string | undefined;
    if (e === 1) {
      cib = [rng.pick(['K', 'X', 'Z', 'T', 'V'])];
      leu = ['O', 'C', 'S', 'U', 'G'];
    } else if (e === 2) {
      const [c, l] = rng.pick(FAMILLES2);
      cib = [c];
      leu = l;
    } else {
      cib = ['b', 'd'];
      leu = ['p', 'q', 'B', 'D'];
      tag = 'barrage-miroir';
    }
    const T = new Set(positions(rng, n, k));
    cases = Array.from({ length: n }, (_, i) => (T.has(i) ? { v: rng.pick(cib), cible: true } : { v: rng.pick(leu), cible: false, ...(tag ? { leurre: tag } : {}) }));
    consigne = cib.length > 1 ? `Barre chaque ${cib.join(' et chaque ')} minuscule.` : `Barre chaque ${cib[0]}.`;
    cibles = cib;
  } else if (e === 4) {
    const cible = signe('hd', true);
    const leurres = [signe('hg', true), signe('bd', true), signe('bg', true), signe('hd', false), signe('hg', false), signe('bd', false)];
    const T = new Set(positions(rng, n, k));
    cases = Array.from({ length: n }, (_, i) => (T.has(i) ? { v: cible, cible: true } : { v: rng.pick(leurres), cible: false, leurre: 'barrage-signe' }));
    consigne = 'Barre chaque carré qui a son trait en haut à droite ET un point au centre.';
    cibles = [cible];
  } else {
    const T = new Set(positions(rng, n, k, 1));
    const seq: string[] = Array.from({ length: n }, () => (rng.chance(0.5) ? rng.pick((VOYELLES + CONSONNES).split('')) : String(rng.int(0, 9))));
    for (const p of T) {
      seq[p - 1] = rng.pick(VOYELLES.split(''));
      seq[p] = rng.pick(['0', '2', '4', '6', '8']);
    }
    // Réparation : aucune cible par accident.
    for (let i = 1; i < n; i++) if (!T.has(i) && estCibleRegle(seq, i)) seq[i] = rng.pick(['1', '3', '5', '7', '9']);
    cases = seq.map((v, i) => ({ v, cible: T.has(i), ...(T.has(i) ? {} : /\d/.test(v) ? { leurre: 'barrage-regle' } : {}) }));
    consigne = 'Barre chaque chiffre pair placé juste après une voyelle, en lisant ligne par ligne.';
    cibles = ['A4', 'E8', 'U2'];
  }
  return { ...base, cases, consigne, cibles, nCibles: cases.filter((c) => c.cible).length };
}

export interface BarrageBilan {
  J: number;
  O: number;
  F: number;
  rendement: number;
  exactitude: number;
  monte: boolean;
  descend: boolean;
  omissionsParLigne: number[];
  piege?: string;
}

export function corriger(p: Planche, barrees: Set<number>, dureeS: number): BarrageBilan {
  let J = 0;
  let O = 0;
  let F = 0;
  const parLigne = Array.from({ length: p.rows }, () => 0);
  const pieges = new Map<string, number>();
  p.cases.forEach((c, i) => {
    const b = barrees.has(i);
    if (c.cible && b) J++;
    else if (c.cible) {
      O++;
      parLigne[Math.floor(i / p.cols)]++;
    } else if (b) {
      F++;
      if (c.leurre) pieges.set(c.leurre, (pieges.get(c.leurre) ?? 0) + 1);
    }
  });
  const exactitude = J + O ? J / (J + O) : 0;
  const rendement = (J - F) / (Math.max(dureeS, 10) / 60); // plancher de 10 s : un abandon immédiat ne donne pas un rendement absurde
  const piege = [...pieges.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  return { J, O, F, rendement, exactitude, monte: exactitude >= 0.95 && F <= 1, descend: exactitude < 0.8 || F >= 4, omissionsParLigne: parLigne, ...(piege ? { piege } : {}) };
}
