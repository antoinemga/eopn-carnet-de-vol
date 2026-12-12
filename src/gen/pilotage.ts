// Pilotage tête haute : un vrai exercice de pilotage au vecteur vitesse.
// Objectif d'apprentissage : poser le vecteur vitesse là où l'on veut aller, et appliquer les lois du vol avec anticipation
// (taux de virage = 1 091 × tan φ ÷ V ; vitesse verticale = 101,3 × V × sin γ). Complète la poursuite (EOPN-015, SECPIL)
// et la lecture des instruments (EOPN-010). Approximation d'entraînement : le contenu exact du test n'est pas publié.
//
// Modèle : commandes de vol électriques simplifiées. Le manche commande un taux de roulis et un taux de pente ;
// au neutre, l'inclinaison et la pente sont tenues (comme un avion à commandes électriques), la turbulence les dérange.
// Tout est tiré d'une graine : une mission se rejoue à l'identique et deux scores restent comparables.

import { makeRng, type Rng } from '../lib/rng';

export const PILOTAGE_SKILL = 'pilotage-hud';
export const PILOTAGE = { nom: 'Pilotage tête haute', eopn: ['EOPN-015', 'EOPN-010'] };

export const ROLL_MAX = 60; // °/s, manche en butée
export const PENTE_MAX = 6; // °/s de variation de pente, manche en butée
export const BANK_MAX = 80;
export const GAMMA_MAX = 25;
export const KT_FTS = 1.68781;
const G_KT = 19.07; // g en kt/s
const R = Math.PI / 180;

export interface Avion {
  t: number; // s
  n: number; // position nord, ft
  e: number; // position est, ft
  alt: number; // ft
  hdg: number; // cap, °
  spd: number; // kt
  bank: number; // inclinaison, ° (positif à droite)
  gamma: number; // pente, ° (positif en montée)
  thr: number; // manette, 0 à 1
}

/** Commande : x roulis (+ = à droite), y tangage (+ = manche poussé = piqué), thr manette. Entre −1 et 1. */
export interface Cmd {
  x: number;
  y: number;
  thr: number;
}

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const norm360 = (h: number) => ((h % 360) + 360) % 360;
/** Écart de cap signé, de −180 à 180 : positif si la cible est à droite. */
export const ecartCap = (cible: number, cap: number) => ((((cible - cap) % 360) + 540) % 360) - 180;

export const tauxVirage = (bank: number, spd: number) => (1091 * Math.tan(clamp(bank, -85, 85) * R)) / Math.max(spd, 60);
export const charge = (bank: number, gamma = 0) => Math.cos(gamma * R) / Math.cos(clamp(Math.abs(bank), 0, 85) * R);
export const incidence = (spd: number, n = 1) => (2.5 + 2 * (260 / Math.max(spd, 120)) ** 2) * n;
export const varioFtMin = (spd: number, gamma: number) => 101.27 * spd * Math.sin(gamma * R);

/** Zone morte de 5 % puis courbe exponentielle douce : précis près du neutre, plein débattement en butée. */
export function courbe(u: number) {
  const a = Math.abs(u);
  if (a < 0.05) return 0;
  const v = Math.min(1, (a - 0.05) / 0.95);
  return Math.sign(u) * (0.35 * v + 0.65 * v ** 3);
}

// ---------- Turbulence ----------

export type Sinus = { f: number; p: number; a: number }[];
export interface Turbulence {
  bank: Sinus; // °/s
  gamma: Sinus; // °/s
}
export function turbulence(seed: number, niveau: number): Turbulence {
  const r = makeRng(seed ^ 0x5bd1e995);
  const s = (amp: number): Sinus =>
    [0.11, 0.23, 0.47].map((f, i) => ({ f: f * (0.8 + 0.4 * r.next()), p: r.next() * 2 * Math.PI, a: (amp * [0.6, 0.3, 0.18][i]) * niveau }));
  return { bank: s(7), gamma: s(1.1) };
}
const somme = (s: Sinus, t: number) => s.reduce((acc, k) => acc + k.a * Math.sin(2 * Math.PI * k.f * t + k.p), 0);

/** Avance la simulation de dt secondes. */
export function pas(s: Avion, c: Cmd, dt: number, turb?: Turbulence): Avion {
  const tb = turb ? somme(turb.bank, s.t) : 0;
  const tg = turb ? somme(turb.gamma, s.t) : 0;
  const bank = clamp(s.bank + (clamp(c.x, -1, 1) * ROLL_MAX + tb) * dt, -BANK_MAX, BANK_MAX);
  const gamma = clamp(s.gamma + (-clamp(c.y, -1, 1) * PENTE_MAX + tg) * dt, -GAMMA_MAX, GAMMA_MAX);
  const thr = clamp(c.thr, 0, 1);
  const n = charge(bank, gamma);
  const dV = 14 * thr - 7.7 * (s.spd / 360) ** 2 - 2.4 * (n - 1) - G_KT * Math.sin(gamma * R);
  const spd = clamp(s.spd + dV * dt, 150, 620);
  const alt = s.alt + (varioFtMin(spd, gamma) * dt) / 60;
  const hdg = norm360(s.hdg + tauxVirage(bank, spd) * dt);
  const vh = spd * KT_FTS * Math.cos(gamma * R);
  return {
    t: s.t + dt,
    n: s.n + vh * Math.cos(hdg * R) * dt,
    e: s.e + vh * Math.sin(hdg * R) * dt,
    alt,
    hdg,
    spd,
    bank,
    gamma,
    thr,
  };
}

/** Manette qui équilibre la traînée à la vitesse donnée, en palier et ailes à plat. */
export const manetteEquilibre = (spd: number) => (7.7 * (spd / 360) ** 2) / 14;

// ---------- Anticipation (calculée sur le modèle) ----------

export const REACTION_S = 0.6;
/** Avance en degrés de cap pour finir le virage sur le cap : taux de virage × (réaction + remise à plat à ~2/3 du roulis max). */
export const avanceCap = (bank: number, spd: number) => Math.abs(tauxVirage(bank, spd)) * (REACTION_S + Math.abs(bank) / (ROLL_MAX * 0.66) / 2);
/** Avance en pieds pour finir sur le niveau : vario × (réaction + remise du vecteur à l'horizon à ~2/3 du taux max) ÷ 60. */
export const avanceAlt = (spd: number, gamma: number) => (Math.abs(varioFtMin(spd, gamma)) / 60) * (REACTION_S + Math.abs(gamma) / (PENTE_MAX * 0.66) / 2);

// ---------- Pilote automatique (sert à tracer les couloirs et aux tests) ----------

export interface Consigne {
  hdg?: number;
  alt?: number;
  spd?: number;
  bank?: number; // inclinaison de virage voulue (30° par défaut)
}
export function pilote(s: Avion, c: Consigne): Cmd {
  const bMax = c.bank ?? 30;
  let bankT = 0;
  if (c.hdg !== undefined) {
    const dh = ecartCap(c.hdg, s.hdg);
    // sortie anticipée : l'inclinaison voulue décroît dans la zone d'avance
    const lead = Math.max(1, avanceCap(bMax, s.spd));
    bankT = Math.abs(dh) > lead ? Math.sign(dh) * bMax : (dh / lead) * bMax * 0.6;
  }
  const x = clamp((bankT - s.bank) / 25, -1, 1);
  let gT = 0;
  if (c.alt !== undefined) {
    const da = c.alt - s.alt;
    gT = clamp(da * 0.02, -8, 8);
  }
  const y = clamp(-(gT - s.gamma) / 4, -1, 1);
  let thr = s.thr;
  if (c.spd !== undefined) {
    const n = charge(s.bank, s.gamma);
    thr = clamp((7.7 * (c.spd / 360) ** 2 + 2.4 * (n - 1) + G_KT * Math.sin(s.gamma * R)) / 14 + 0.04 * (c.spd - s.spd), 0, 1);
  }
  return { x, y, thr };
}

// ---------- Missions ----------

export type TypeMission = 'palier' | 'virage' | 'niveau' | 'couloir' | 'consignes';
export interface Cible extends Consigne {
  t0: number; // début, s
  capture: number; // temps laissé pour rejoindre la consigne avant de noter, s
  texte: string; // ex. « CAP 270 · INCLINAISON 30° »
}
export interface Porte {
  n: number;
  e: number;
  alt: number;
  hdg: number; // orientation du couloir
  l: number; // largeur, ft
  h: number; // hauteur, ft
}
export interface Tolerances {
  alt: number; // ft
  hdg: number; // °
  spd: number; // kt
}
export interface Mission {
  i: number;
  type: TypeMission;
  key: string;
  seed: number;
  echelon: number;
  titre: string;
  but: string; // ce qu'on apprend
  loi: string; // la loi à appliquer, avec les chiffres de la mission
  dureeS: number;
  init: Avion;
  cibles: Cible[];
  portes: Porte[];
  tol: Tolerances;
  turb: number; // 0 à 1
  indice: boolean; // indice d'anticipation affiché (échelons 1 et 2)
  script?: (Consigne & { dur: number })[]; // couloir : consignes qui l'ont tracé (vol de démonstration)
}
export interface Seance {
  echelon: number;
  seed: number;
  missions: Mission[];
}

const TOL: Tolerances[] = [
  { alt: 150, hdg: 5, spd: 15 },
  { alt: 150, hdg: 5, spd: 15 },
  { alt: 120, hdg: 4, spd: 12 },
  { alt: 100, hdg: 3, spd: 10 },
  { alt: 100, hdg: 3, spd: 10 },
];
const TURB = [0.25, 0.4, 0.5, 0.7, 0.85];
const pad3 = (h: number) => String(Math.round(norm360(h)) % 360).padStart(3, '0');
const fl = (alt: number) => `NIVEAU ${String(Math.round(alt / 100)).padStart(3, '0')}`;
const fr = (v: number, d = 0) => v.toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: d });

function depart(r: Rng, spd = 360): Avion {
  const alt = r.step(8000, 16000, 1000);
  return { t: 0, n: 0, e: 0, alt, hdg: r.int(0, 35) * 10, spd, bank: 0, gamma: 0, thr: manetteEquilibre(spd) };
}

/** Temps pour tourner de dh degrés à l'inclinaison b, plus une marge pour stabiliser. */
const tVirage = (dh: number, b: number, spd: number) => Math.abs(dh) / Math.abs(tauxVirage(b, spd)) + 2 * b / ROLL_MAX + 6;
/** Temps pour changer d'altitude de da pieds à une pente d'environ 5°, plus une marge. */
const tNiveau = (da: number, spd: number) => Math.abs(da) / (varioFtMin(spd, 5) / 60) + 8;

function palier(i: number, e: number, seed: number): Mission {
  const r = makeRng(seed);
  const init = depart(r, e >= 4 ? 400 : 360);
  const avecV = e >= 2;
  const duree = e === 1 ? 40 : 45;
  const v1 = varioFtMin(init.spd, 1);
  return {
    i, type: 'palier', key: `pilotage:${e}:${seed}`, seed, echelon: e,
    titre: 'Palier sous turbulence',
    but: 'Tenir altitude et cap en gardant le vecteur vitesse posé sur l’horizon, par petites corrections.',
    loi: `À ${init.spd} kt, 1° de pente sous l’horizon fait ${fr(Math.round(v1 / 10) * 10)} ft/min : corrige la pente, pas l’altitude.`,
    dureeS: duree, init,
    cibles: [{ t0: 0, capture: 0, hdg: init.hdg, alt: init.alt, ...(avecV ? { spd: init.spd } : {}), texte: `CAP ${pad3(init.hdg)} · ${fl(init.alt)}${avecV ? ` · ${init.spd} KT` : ''}` }],
    portes: [], tol: TOL[e - 1], turb: TURB[e - 1] + 0.15, indice: e <= 2,
  };
}

function virage(i: number, e: number, seed: number): Mission {
  const r = makeRng(seed);
  const init = depart(r, e >= 4 ? 330 : 360);
  const b = e <= 2 ? 30 : e <= 4 ? 45 : 60;
  const d1 = (r.chance(0.5) ? 1 : -1) * (e === 1 ? r.pick([60, 90]) : r.pick([90, 120, 150]));
  const h1 = norm360(init.hdg + d1);
  const cibles: Cible[] = [{ t0: 0, capture: 0, hdg: init.hdg, alt: init.alt, texte: `CAP ${pad3(init.hdg)} · ${fl(init.alt)}` }];
  let t = 5;
  const c1 = tVirage(d1, b, init.spd);
  cibles.push({ t0: t, capture: c1, hdg: h1, alt: init.alt, bank: b, texte: `CAP ${pad3(h1)} · INCLINAISON ${b}°` });
  t += c1 + 10;
  if (e >= 2) {
    const d2 = -Math.sign(d1) * r.pick([60, 90, 120]);
    const h2 = norm360(h1 + d2);
    const c2 = tVirage(d2, b, init.spd);
    cibles.push({ t0: t, capture: c2, hdg: h2, alt: init.alt, bank: b, texte: `CAP ${pad3(h2)} · INCLINAISON ${b}°` });
    t += c2 + 10;
  }
  const tv = Math.abs(tauxVirage(b, init.spd));
  return {
    i, type: 'virage', key: `pilotage:${e}:${seed}`, seed, echelon: e,
    titre: `Virage au cap à ${b}°`,
    but: 'Incliner franchement, tenir l’inclinaison et l’altitude, puis sortir du virage pile sur le cap.',
    loi: `À ${b}° et ${init.spd} kt, le cap tourne de ${fr(tv, 1)}°/s (1 091 × tan ${b}° ÷ ${init.spd}) et il faut ${fr(charge(b), 2)} G pour tenir le palier. Commence la remise à plat environ ${fr(Math.round(avanceCap(b, init.spd)))}° avant le cap.`,
    dureeS: Math.round(t), init, cibles, portes: [], tol: TOL[e - 1], turb: TURB[e - 1] * 0.6, indice: e <= 2,
  };
}

function niveau(i: number, e: number, seed: number): Mission {
  const r = makeRng(seed);
  const init = depart(r);
  const da = (r.chance(0.5) ? 1 : -1) * (e === 1 ? 2000 : r.pick([2000, 3000, 4000]));
  const a1 = init.alt + da;
  const cibles: Cible[] = [{ t0: 0, capture: 0, hdg: init.hdg, alt: init.alt, texte: `CAP ${pad3(init.hdg)} · ${fl(init.alt)}` }];
  let t = 5;
  let h1 = init.hdg;
  let c = tNiveau(da, init.spd);
  if (e >= 2) {
    const dh = r.pick([60, 90]);
    h1 = norm360(init.hdg + (r.chance(0.5) ? 1 : -1) * dh);
    c = Math.max(c, tVirage(dh, 30, init.spd));
  }
  cibles.push({ t0: t, capture: c, hdg: h1, alt: a1, bank: 30, ...(e >= 4 ? { spd: init.spd } : {}), texte: `${da > 0 ? 'MONTE' : 'DESCENDS'} ${fl(a1)}${h1 !== init.hdg ? ` · CAP ${pad3(h1)}` : ''}` });
  t += c + 12;
  const v5 = varioFtMin(init.spd, 5);
  return {
    i, type: 'niveau', key: `pilotage:${e}:${seed}`, seed, echelon: e,
    titre: da > 0 ? 'Montée et mise en palier' : 'Descente et mise en palier',
    but: 'Choisir une pente, la tenir, puis ramener le vecteur vitesse sur l’horizon avant le niveau pour ne pas le dépasser.',
    loi: `À ${init.spd} kt, 5° de pente donnent ${fr(Math.round(v5 / 100) * 100)} ft/min. À ce vario, commence la mise en palier environ ${fr(Math.round(avanceAlt(init.spd, 5) / 10) * 10)} ft avant le niveau.`,
    dureeS: Math.round(t), init, cibles, portes: [], tol: TOL[e - 1], turb: TURB[e - 1] * 0.6, indice: e <= 2,
  };
}

/** Trace un couloir avec le pilote automatique : chaque porte est donc franchissable. */
export function tracerCouloir(init: Avion, segments: (Consigne & { dur: number })[], tous: number, l: number, h: number): Porte[] {
  let s = { ...init };
  const portes: Porte[] = [];
  const dt = 0.05;
  let t = 0;
  let prochaine = 6;
  for (const seg of segments) {
    const fin = t + seg.dur;
    while (t < fin) {
      s = pas(s, pilote(s, seg), dt);
      t += dt;
      if (t >= prochaine) {
        portes.push({ n: s.n, e: s.e, alt: s.alt, hdg: s.hdg, l, h });
        prochaine += tous;
      }
    }
  }
  return portes;
}

function couloir(i: number, e: number, seed: number): Mission {
  const r = makeRng(seed);
  const init = depart(r);
  const nb = [8, 10, 12, 12, 14][e - 1];
  const [l, h] = [[900, 520], [700, 420], [560, 340], [460, 280], [380, 230]][e - 1];
  const tous = 6.5;
  const seg: (Consigne & { dur: number })[] = [{ dur: 8, hdg: init.hdg, alt: init.alt, spd: 360 }];
  let hd = init.hdg;
  let al = init.alt;
  const nVir = e === 1 ? 1 : e <= 3 ? 2 : 3;
  for (let k = 0; k < nVir; k++) {
    hd = norm360(hd + (r.chance(0.5) ? 1 : -1) * r.pick([45, 60, 90]));
    if (e >= 2 && r.chance(0.6)) al += (r.chance(0.5) ? 1 : -1) * r.pick([1000, 1500]);
    seg.push({ dur: 16, hdg: hd, alt: al, spd: 360, bank: e >= 4 ? 45 : 30 });
  }
  seg.push({ dur: 60, hdg: hd, alt: al, spd: 360 });
  const portes = tracerCouloir(init, seg, tous, l, h).slice(0, nb);
  const dureeS = Math.round(6 + nb * tous + 4);
  return {
    i, type: 'couloir', key: `pilotage:${e}:${seed}`, seed, echelon: e,
    titre: `Couloir de ${nb} portes`,
    but: 'Passer chaque porte au centre en visant avec le vecteur vitesse, pas avec le repère avion : le vecteur montre où l’avion va vraiment.',
    loi: `Portes de ${fr(l)} × ${fr(h)} ft, une toutes les ${fr(tous, 1)} s environ. Entre deux portes, regarde déjà la suivante.`,
    dureeS, init, cibles: [], portes, tol: TOL[e - 1], turb: TURB[e - 1] * 0.5, indice: e <= 2, script: seg,
  };
}

function consignes(i: number, e: number, seed: number): Mission {
  const r = makeRng(seed);
  const init = depart(r);
  const nb = e <= 3 ? 3 : e === 4 ? 4 : 5;
  const cibles: Cible[] = [{ t0: 0, capture: 0, hdg: init.hdg, alt: init.alt, spd: init.spd, texte: `CAP ${pad3(init.hdg)} · ${fl(init.alt)} · ${init.spd} KT` }];
  let t = 6;
  let hd = init.hdg, al = init.alt, sp = init.spd;
  for (let k = 0; k < nb; k++) {
    const quoi = r.pick(e >= 4 ? ['cap', 'alt', 'spd', 'cap+alt', 'cap+spd'] : ['cap', 'alt', 'cap+alt']);
    if (quoi.includes('cap')) hd = norm360(hd + (r.chance(0.5) ? 1 : -1) * r.pick([40, 70, 100]));
    if (quoi.includes('alt')) al = Math.max(4000, al + (r.chance(0.5) ? 1 : -1) * r.pick([1000, 2000]));
    if (quoi.includes('spd')) sp = clamp(sp + (r.chance(0.5) ? 1 : -1) * r.pick([40, 60]), 280, 450);
    const cap = Math.max(tVirage(Math.abs(ecartCap(hd, cibles.at(-1)!.hdg!)), 30, sp), tNiveau(Math.abs(al - cibles.at(-1)!.alt!), sp), quoi.includes('spd') ? 14 : 0);
    cibles.push({ t0: t, capture: cap, hdg: hd, alt: al, spd: sp, bank: 30, texte: `CAP ${pad3(hd)} · ${fl(al)} · ${sp} KT` });
    t += cap + 8;
  }
  return {
    i, type: 'consignes', key: `pilotage:${e}:${seed}`, seed, echelon: e,
    titre: `${nb} consignes du contrôle`,
    but: 'Exécuter des consignes combinées (cap, niveau, vitesse) en partageant le regard : bandes, vecteur vitesse, consigne.',
    loi: 'Change une chose à la fois si tu sens que tu perds le reste : d’abord le cap, puis la pente, puis la manette.',
    dureeS: Math.round(t), init, cibles, portes: [], tol: TOL[e - 1], turb: TURB[e - 1] * 0.6, indice: e <= 2,
  };
}

const FABRIQUES: Record<TypeMission, (i: number, e: number, seed: number) => Mission> = { palier, virage, niveau, couloir, consignes };

export function makeMission(type: TypeMission, e: number, seed: number, i = 0): Mission {
  return FABRIQUES[type](i, clamp(Math.round(e), 1, 5), seed);
}

export const PROGRAMME: TypeMission[][] = [
  ['palier', 'virage', 'niveau', 'couloir'],
  ['palier', 'virage', 'niveau', 'couloir'],
  ['virage', 'niveau', 'couloir', 'consignes'],
  ['palier', 'consignes', 'couloir', 'consignes'],
  ['virage', 'consignes', 'couloir', 'consignes'],
];

export function makeSeance(echelon: number, seed: number): Seance {
  const e = clamp(Math.floor(echelon), 1, 5);
  const r = makeRng(seed);
  return { echelon: e, seed, missions: PROGRAMME[e - 1].map((t, i) => makeMission(t, e, r.int(1, 2 ** 31 - 2), i)) };
}

// ---------- Mesure ----------

export interface Echantillon {
  t: number;
  n: number;
  e: number;
  alt: number;
  hdg: number;
  spd: number;
  bank: number;
  gamma: number;
}
export const echantillon = (s: Avion): Echantillon => ({ t: s.t, n: s.n, e: s.e, alt: s.alt, hdg: s.hdg, spd: s.spd, bank: s.bank, gamma: s.gamma });

export interface Franchissement {
  porte: number;
  t: number;
  lat: number; // ft, + à droite
  vert: number; // ft, + au-dessus
  ok: boolean;
}

/** Franchissement du plan de la porte entre deux états, ou null. */
export function franchir(p: Porte, k: number, a: Avion | Echantillon, b: Avion | Echantillon): Franchissement | null {
  const fx = Math.cos(p.hdg * R), fy = Math.sin(p.hdg * R);
  const da = (a.n - p.n) * fx + (a.e - p.e) * fy;
  const db = (b.n - p.n) * fx + (b.e - p.e) * fy;
  if (!(da < 0 && db >= 0)) return null;
  const u = da / (da - db);
  const n = a.n + (b.n - a.n) * u, e = a.e + (b.e - a.e) * u, alt = a.alt + (b.alt - a.alt) * u;
  const lat = -(n - p.n) * fy + (e - p.e) * fx;
  const vert = alt - p.alt;
  if (Math.abs(lat) > p.l * 3 || Math.abs(vert) > p.h * 3) return { porte: k, t: a.t + (b.t - a.t) * u, lat, vert, ok: false };
  return { porte: k, t: a.t + (b.t - a.t) * u, lat, vert, ok: Math.abs(lat) <= p.l / 2 && Math.abs(vert) <= p.h / 2 };
}

/** Consigne active à l'instant t. */
export const cibleA = (m: Mission, t: number) => {
  let k = 0;
  for (let i = 0; i < m.cibles.length; i++) if (m.cibles[i].t0 <= t) k = i;
  return k;
};

export interface Depassement {
  cible: number;
  grandeur: 'cap' | 'alt' | 'spd';
  valeur: number; // ° ou ft ou kt, au-delà de la consigne
  t: number;
}
export interface BilanPil {
  score: number; // 0 à 1
  ok: boolean;
  tenue: number | null; // part du temps noté dans les tolérances
  ecartAlt: number | null; // ft, moyenne absolue sur le temps noté
  ecartCap: number | null; // °
  depassements: Depassement[];
  portes: { passees: number; total: number; centrage: number } | null;
  sol: boolean;
  /** Instants où il fallait commencer la manœuvre de sortie (anticipation), pour le débriefing. */
  anticipations: { cible: number; grandeur: 'cap' | 'alt'; t: number }[];
  conseil: string;
}

export function bilan(m: Mission, trace: Echantillon[], franch: Franchissement[]): BilanPil {
  const sol = trace.some((s) => s.alt <= 0);
  const depassements: Depassement[] = [];
  const anticipations: BilanPil['anticipations'] = [];
  let noteN = 0, dedans = 0, sAlt = 0, sCap = 0, nAlt = 0, nCap = 0;

  for (let k = 0; k < m.cibles.length; k++) {
    const c = m.cibles[k];
    const fin = k + 1 < m.cibles.length ? m.cibles[k + 1].t0 : m.dureeS;
    const seg = trace.filter((s) => s.t >= c.t0 && s.t < fin);
    if (!seg.length) continue;
    // dépassements et anticipation (consignes qui demandent un changement)
    if (k > 0) {
      for (const g of ['cap', 'alt', 'spd'] as const) {
        const v = g === 'cap' ? c.hdg : g === 'alt' ? c.alt : c.spd;
        const prev = g === 'cap' ? m.cibles[k - 1].hdg : g === 'alt' ? m.cibles[k - 1].alt : m.cibles[k - 1].spd;
        if (v === undefined || prev === undefined) continue;
        const err = (s: Echantillon) => (g === 'cap' ? ecartCap(v, s.hdg) : g === 'alt' ? v - s.alt : v - s.spd);
        const seuil = g === 'cap' ? 2 : g === 'alt' ? 50 : 5;
        const s0 = Math.sign(err(seg[0]));
        if (s0 === 0 || Math.abs(err(seg[0])) < seuil * 2) continue;
        let croise = false, max = 0, tm = 0;
        for (const s of seg) {
          const e = err(s);
          if (!croise && Math.sign(e) !== s0) croise = true;
          if (croise && Math.sign(e) !== s0 && Math.abs(e) > max) (max = Math.abs(e)), (tm = s.t);
        }
        if (max > seuil) depassements.push({ cible: k, grandeur: g, valeur: Math.round(max), t: tm });
        if (g !== 'spd') {
          const a = seg.find((s) => (g === 'cap' ? Math.abs(err(s)) <= avanceCap(c.bank ?? 30, s.spd) : Math.abs(err(s)) <= avanceAlt(s.spd, s.gamma)) && Math.abs(err(s)) > 0);
          if (a) anticipations.push({ cible: k, grandeur: g, t: a.t });
        }
      }
    }
    // tenue après le temps de capture
    for (const s of seg) {
      if (s.t < c.t0 + c.capture) continue;
      noteN++;
      const eA = c.alt !== undefined ? Math.abs(c.alt - s.alt) : 0;
      const eC = c.hdg !== undefined ? Math.abs(ecartCap(c.hdg, s.hdg)) : 0;
      const eV = c.spd !== undefined ? Math.abs(c.spd - s.spd) : 0;
      if (c.alt !== undefined) (sAlt += eA), nAlt++;
      if (c.hdg !== undefined) (sCap += eC), nCap++;
      if (eA <= m.tol.alt && eC <= m.tol.hdg && eV <= m.tol.spd) dedans++;
    }
  }

  let score: number;
  let portes: BilanPil['portes'] = null;
  let tenue: number | null = null;
  if (m.portes.length) {
    const ok = franch.filter((f) => f.ok);
    const centrage = ok.length
      ? ok.reduce((acc, f) => acc + (1 - Math.max(Math.abs(f.lat) / (m.portes[f.porte].l / 2), Math.abs(f.vert) / (m.portes[f.porte].h / 2))), 0) / ok.length
      : 0;
    portes = { passees: ok.length, total: m.portes.length, centrage };
    score = (ok.length / m.portes.length) * (0.75 + 0.25 * centrage);
  } else {
    tenue = noteN ? dedans / noteN : 0;
    // chaque dépassement au-delà de deux tolérances coûte un peu : l'anticipation fait partie du geste
    const pen = depassements.reduce((acc, d) => acc + (d.valeur > 2 * (d.grandeur === 'cap' ? m.tol.hdg : d.grandeur === 'alt' ? m.tol.alt : m.tol.spd) ? 0.05 : 0), 0);
    score = clamp(tenue - pen, 0, 1);
  }
  if (sol) score = 0;
  const res: BilanPil = {
    score, ok: score >= 0.7, tenue,
    ecartAlt: nAlt ? sAlt / nAlt : null, ecartCap: nCap ? sCap / nCap : null,
    depassements, portes, sol, anticipations, conseil: '',
  };
  res.conseil = conseil(m, res, trace, franch);
  return res;
}

function conseil(m: Mission, b: BilanPil, trace: Echantillon[], franch: Franchissement[]): string {
  if (b.sol) return 'Contact avec le sol : en descente, surveille la bande d’altitude et remets le vecteur vitesse sur l’horizon avant le niveau.';
  if (m.portes.length) {
    const rates = franch.filter((f) => !f.ok);
    if (b.portes && b.portes.passees === b.portes.total && b.portes.centrage > 0.6) return 'Couloir propre et centré. À l’échelon suivant, les portes rétrécissent.';
    if (!rates.length && b.portes && b.portes.passees < b.portes.total) return 'Tu as perdu le couloir : dès qu’une porte est passée, pose le vecteur vitesse sur la suivante.';
    const hautBas = rates.filter((f) => Math.abs(f.vert) / m.portes[f.porte].h > Math.abs(f.lat) / m.portes[f.porte].l);
    if (hautBas.length > rates.length / 2) {
      const dessus = hautBas.filter((f) => f.vert > 0).length > hautBas.length / 2;
      return dessus
        ? 'Portes manquées surtout par le dessus : tu corriges trop tard en descente. Pose le vecteur vitesse (le petit avion rond) au centre de la porte suivante dès la précédente passée.'
        : 'Portes manquées surtout par le dessous : vise avec le vecteur vitesse (le petit avion rond), pas avec le repère avion en W. Le vecteur est sous le W d’un angle égal à l’incidence : viser au W fait passer sous la porte.';
    }
    return 'Portes manquées sur le côté : incline plus tôt et moins fort. Le cap tourne tant que les ailes ne sont pas à plat.';
  }
  const d = [...b.depassements].sort((x, y) => y.valeur / tolDe(m, y) - x.valeur / tolDe(m, x))[0];
  if (d && d.valeur > 2 * tolDe(m, d)) {
    const c = m.cibles[d.cible];
    const s = trace.find((x) => x.t >= c.t0) ?? trace[0];
    if (d.grandeur === 'cap') {
      const b2 = c.bank ?? 30;
      return `Cap dépassé de ${d.valeur}° (cible ${String(c.hdg).padStart(3, '0')}). À ${b2}° et ${Math.round(s.spd)} kt, le cap tourne de ${fr(Math.abs(tauxVirage(b2, s.spd)), 1)}°/s : commence la remise à plat environ ${Math.max(1, Math.round(avanceCap(b2, s.spd)))}° avant.`;
    }
    if (d.grandeur === 'alt') return `Niveau dépassé de ${fr(d.valeur)} ft. Remets le vecteur vitesse vers l’horizon avant d’arriver : à 5° de pente, environ ${fr(Math.round(avanceAlt(s.spd, 5) / 10) * 10)} ft avant le niveau.`;
    return `Vitesse dépassée de ${d.valeur} kt : réduis la manette avant d’atteindre la vitesse, l’avion met du temps à se stabiliser.`;
  }
  if (b.tenue !== null && b.tenue < 0.6) {
    const eA = b.ecartAlt ?? 0, eC = b.ecartCap ?? 0;
    const change = m.cibles.length > 1;
    if (change && eC > 3 * m.tol.hdg && eC / m.tol.hdg >= eA / m.tol.alt)
      return `Cap pas rejoint à temps (écart moyen ${fr(eC, 1)}°) : incline franchement jusqu’au triangle laiton de l’échelle d’inclinaison et garde-le. À 30°, le cap ne tourne que de ${fr(Math.abs(tauxVirage(30, m.init.spd)), 1)}°/s.`;
    if (change && eA > 3 * m.tol.alt)
      return `Niveau pas rejoint à temps (écart moyen ${fr(Math.round(eA / 10) * 10)} ft) : prends une pente franche en posant le vecteur vitesse sur le vecteur fantôme laiton, puis ramène-le vers l’horizon en arrivant.`;
    if (eA / m.tol.alt >= eC / m.tol.hdg)
      return `Altitude flottante (écart moyen ${fr(Math.round(eA / 10) * 10)} ft) : regarde le vecteur vitesse, pas la bande d’altitude. Posé sur l’horizon, il garantit le palier ; 1° en dessous fait déjà ${fr(Math.round(varioFtMin(m.init.spd, 1) / 10) * 10)} ft/min.`;
    return `Cap qui dérive (écart moyen ${fr(eC, 1)}°) : la moindre inclinaison fait tourner. Garde les ailes à plat, l’échelle d’inclinaison sur 0.`;
  }
  return b.ok ? 'Tenu dans les tolérances. Continue : petites corrections, souvent.' : 'Encore un peu juste : corrige plus tôt, par petites touches.';
}
const tolDe = (m: Mission, d: Depassement) => (d.grandeur === 'cap' ? m.tol.hdg : d.grandeur === 'alt' ? m.tol.alt : m.tol.spd);

/** Fin de séance : l'échelon monte ou descend d'un demi selon la moyenne des missions. */
export const verdictSeance = (scores: number[]) => {
  const moy = scores.reduce((a, b) => a + b, 0) / Math.max(1, scores.length);
  return { moy, monte: moy >= 0.8, descend: moy < 0.45 };
};
