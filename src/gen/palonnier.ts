// Générateur « palonnier » (spec du fil Épreuves, /mnt/project-files/epreuves/generateurs/palonnier.md).
// EOPN-009 : le vrai test se passe aux pieds sur un appareil ; ici, approximation aux mains (Q / M, ou deux pédales tactiles).
// Règle de pilotage utilisée : la bille est à droite, pied à droite (« le pied chasse la bille »).

import { makeRng } from '../lib/rng';

export const PALONNIER_SKILL = 'palonnier';
export const PALONNIER = { nom: 'Palonnier', eopn: ['EOPN-009'] };

export type Cote = -1 | 1;
export interface Signal {
  bille: Cote | 0; // 0 : bille au centre qui clignote, ne pas répondre (échelon 3)
  ecran: 'centre' | 'gauche' | 'droite'; // position de l'indicateur à l'écran (échelons 2-3)
  attenteMs: number; // délai avant le signal
}

export interface EssaiReflexe {
  mode: 'reflexe';
  key: string;
  echelon: number;
  seed: number;
  signaux: Signal[];
  cibleMs: number;
  limiteMs: number; // au-delà : omission
}
export interface EssaiMaintien {
  mode: 'maintien';
  key: string;
  echelon: number;
  seed: number;
  dureeS: number;
  amp: number; // amplitude de la dérive (unités de bille par seconde)
  sinus: { f: number; p: number; a: number }[];
  rafales: { t: number; s: Cote; d: number }[];
  repere: number; // demi-largeur des repères
  gain: number; // vitesse de rappel par le pied
}
export type EssaiPal = EssaiReflexe | EssaiMaintien;

export function makePalEssai(echelon: number, seed: number): EssaiPal {
  const e = Math.max(1, Math.min(5, Math.round(echelon)));
  const r = makeRng((seed ^ 0x3a8f05c5 ^ (e * 6007)) >>> 0);
  const key = `palonnier:${e}:${seed}`;
  if (e <= 3) {
    const signaux: Signal[] = Array.from({ length: 40 }, (_, i) => {
      const nogo = e === 3 && i >= 2 && r.chance(0.3);
      const bille: Cote | 0 = nogo ? 0 : r.chance(0.5) ? 1 : -1;
      let ecran: Signal['ecran'] = 'centre';
      if (e >= 2) {
        // environ 40 % d'incompatibles : indicateur du côté opposé à la bille
        const inc = bille !== 0 && r.chance(0.4);
        ecran = bille === 0 ? r.pick(['gauche', 'droite'] as const) : (bille === 1) !== inc ? 'droite' : 'gauche';
      }
      return { bille, ecran, attenteMs: r.int(700, 1600) };
    });
    return { mode: 'reflexe', key, echelon: e, seed, signaux, cibleMs: e === 1 ? 600 : 650, limiteMs: 1500 };
  }
  const sinus = [0, 1, 2].map((k) => ({ f: 0.05 + r.next() * 0.2, p: r.next() * Math.PI * 2, a: [1, 0.6, 0.4][k] }));
  const rafales = e === 5 ? Array.from({ length: 5 }, (_, k) => ({ t: 8 + k * 10 + r.int(0, 6), s: (r.chance(0.5) ? 1 : -1) as Cote, d: 1.2 + r.next() })) : [];
  return { mode: 'maintien', key, echelon: e, seed, dureeS: 60, amp: e === 4 ? 0.4 : 0.65, sinus, rafales, repere: 0.22, gain: 0.95 };
}

/** Dérive de la bille à l'instant t (unités par seconde), hors action du pied. */
export function derive(es: EssaiMaintien, t: number): number {
  let d = 0;
  for (const s of es.sinus) d += s.a * Math.sin(2 * Math.PI * s.f * t + s.p);
  d *= es.amp / 1.4;
  for (const g of es.rafales) if (t >= g.t && t < g.t + g.d) d += g.s * es.amp * 1.6 * Math.sin((Math.PI * (t - g.t)) / g.d);
  return d;
}

/** Un pas de simulation : le pied du côté de la bille la ramène vers le centre. */
export const pas = (es: EssaiMaintien, b: number, pied: -1 | 0 | 1, t: number, dt: number) => Math.max(-1, Math.min(1, b + (derive(es, t) - es.gain * pied) * dt));

// ---------- Bilans ----------

export interface Reponse {
  pied: -1 | 0 | 1; // 0 : pas de réponse
  ms: number;
}
export interface BilanReflexe {
  justes: number;
  cote: number; // erreurs de côté
  inhibition: number; // réponses aux signaux « ne pas répondre »
  omissions: number;
  incompatiblesRates: number; // erreurs de côté quand l'indicateur était du côté opposé à la bille
  medianeMs: number;
  ok: boolean;
  monte: boolean;
  descend: boolean;
  piege?: string;
}

export function bilanReflexe(es: EssaiReflexe, rep: Reponse[]): BilanReflexe {
  let justes = 0, cote = 0, inhibition = 0, omissions = 0, inc = 0;
  const temps: number[] = [];
  es.signaux.forEach((s, i) => {
    const r = rep[i] ?? { pied: 0, ms: es.limiteMs };
    if (s.bille === 0) {
      if (r.pied !== 0) inhibition++;
      else justes++;
      return;
    }
    if (r.pied === 0) omissions++;
    else if (r.pied === s.bille) (justes++, temps.push(r.ms));
    else {
      cote++;
      if ((s.ecran === 'droite' ? 1 : s.ecran === 'gauche' ? -1 : 0) === -s.bille) inc++;
    }
  });
  temps.sort((a, b) => a - b);
  const medianeMs = temps.length ? temps[Math.floor(temps.length / 2)] : es.limiteMs;
  const n = es.signaux.length;
  const exact = justes / n;
  return {
    justes,
    cote,
    inhibition,
    omissions,
    incompatiblesRates: inc,
    medianeMs,
    ok: exact >= 0.9 && medianeMs <= es.cibleMs * 1.2,
    monte: exact >= 0.95 && medianeMs <= es.cibleMs,
    descend: exact < 0.8 || medianeMs > es.cibleMs * 1.5,
    piege: inhibition >= Math.max(2, cote) ? 'palonnier-inhibition' : cote >= 2 ? 'palonnier-cote' : undefined,
  };
}

export interface BilanMaintien {
  dedans: number; // part du temps dans les repères, 0..1
  ecartMoyen: number;
  ok: boolean;
  monte: boolean;
  descend: boolean;
}
export function bilanMaintien(es: EssaiMaintien, trace: number[]): BilanMaintien {
  const n = Math.max(1, trace.length);
  const dedans = trace.filter((b) => Math.abs(b) <= es.repere).length / n;
  const ecartMoyen = trace.reduce((s, b) => s + Math.abs(b), 0) / n;
  return { dedans, ecartMoyen, ok: dedans >= 0.8, monte: dedans >= 0.85, descend: dedans < 0.6 };
}
