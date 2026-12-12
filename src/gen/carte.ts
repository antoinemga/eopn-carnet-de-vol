// Exercices sur la carte de France : localiser une base, l'identifier, naviguer entre deux bases.
// Sert la culture du terrain (EOPN-019, 020) et l'arithmétique en situation (EOPN-001, 012).
// Chaque valeur est calculée à partir des coordonnées embarquées : rien n'est saisi à la main.

import { BASES, type BaseAerienne } from '../geo/carte-data';
import { KM_PAR_NM, distanceNm, rose, routeVraie } from '../geo/nav';
import { fmtNum } from '../lib/day';
import { makeRng, type Rng } from '../lib/rng';

/** Convergence des méridiens en Lambert-93 (n ≈ 0,7256, méridien central 3° E), arrondie ; null sous 2°. */
export function convergence(lon: number): number | null {
  const g = 0.7256 * (lon - 3);
  return Math.abs(g) < 2 ? null : Math.round(Math.abs(g));
}

export type CarteSkill = 'loc' | 'ident' | 'dist' | 'cap' | 'temps';

export const CARTE_SKILLS: Record<CarteSkill, { name: string; eopn: string[] }> = {
  loc: { name: 'Placer une base', eopn: ['EOPN-019', 'EOPN-020'] },
  ident: { name: 'Reconnaître une base', eopn: ['EOPN-019', 'EOPN-020'] },
  dist: { name: 'Estimer une distance', eopn: ['EOPN-001', 'EOPN-012'] },
  cap: { name: 'Estimer une route', eopn: ['EOPN-012'] },
  temps: { name: 'Temps et carburant', eopn: ['EOPN-001', 'EOPN-012'] },
};
export const CARTE_ALL: CarteSkill[] = ['loc', 'ident', 'dist', 'cap', 'temps'];

export interface CarteItem {
  key: string;
  skill: CarteSkill;
  echelon: number;
  seed: number;
  mode: 'pin' | 'qcm';
  prompt: string;
  /** Ce que la carte montre pendant la question */
  show: { dots: boolean; highlight?: string; route?: [string, string] };
  target?: BaseAerienne;
  answerText: string;
  choices?: string[];
  toleranceKm?: number;
  why: string;
  limitS: number;
}

export const nomBase = (b: BaseAerienne) => `BA ${b.num} ${b.nom}`;
const km = (a: BaseAerienne, b: BaseAerienne) => distanceNm(a, b) * KM_PAR_NM;
const ang = (x: number) => ((Math.round(x) % 360) + 360) % 360;
const fmtCap = (x: number) => `${String(ang(x)).padStart(3, '0')}°`;

function distinct(answer: string, candidates: string[], filler: () => string): string[] {
  const out = [answer];
  for (const c of candidates) if (!out.includes(c) && out.length < 4) out.push(c);
  let guard = 0;
  while (out.length < 4 && guard++ < 50) {
    const c = filler();
    if (!out.includes(c)) out.push(c);
  }
  return out;
}

/** Repère pour expliquer une position : la base la plus proche, avec distance et direction. */
function repere(t: BaseAerienne): string {
  const other = BASES.filter((b) => b.id !== t.id).sort((p, q) => km(t, p) - km(t, q))[0];
  return `${nomBase(t)} est à environ ${fmtNum(Math.round(km(other, t) / 10) * 10)} km ${rose(routeVraie(other, t))} de la ${nomBase(other)}.`;
}

function pair(rng: Rng, minNm: number): [BaseAerienne, BaseAerienne] {
  for (let i = 0; i < 100; i++) {
    const a = rng.pick(BASES);
    const b = rng.pick(BASES);
    if (a.id !== b.id && distanceNm(a, b) >= minNm) return [a, b];
  }
  return [BASES[0], BASES[BASES.length - 1]];
}

export function makeCarteItem(skill: CarteSkill, echelon: number, seed: number): CarteItem {
  const e = Math.max(1, Math.min(5, Math.round(echelon)));
  const rng = makeRng(seed ^ (e * 69069) ^ 0x2c1b3c6d);
  const base = { key: `carte:${skill}:${e}:${seed}`, skill, echelon: e, seed };

  if (skill === 'loc') {
    const t = rng.pick(BASES);
    const tol = [110, 80, 60, 45, 30][e - 1];
    return {
      ...base,
      mode: 'pin',
      prompt: `Touche l'emplacement de la ${nomBase(t)}.`,
      show: { dots: e <= 2 },
      target: t,
      answerText: nomBase(t),
      toleranceKm: tol,
      why: `${repere(t)} Tolérance à ton échelon : ${tol} km.`,
      limitS: [14, 12, 10, 9, 8][e - 1],
    };
  }

  if (skill === 'ident') {
    const t = rng.pick(BASES);
    const others = BASES.filter((b) => b.id !== t.id);
    // Aux échelons hauts, les leurres sont les bases voisines : il faut vraiment connaître la carte.
    const pool = e >= 3 ? others.sort((p, q) => km(t, p) - km(t, q)).slice(0, 5) : rng.shuffle(others);
    const choices = rng.shuffle(distinct(nomBase(t), rng.shuffle(pool).map(nomBase), () => nomBase(rng.pick(others))));
    return {
      ...base,
      mode: 'qcm',
      prompt: 'Quelle base est signalée sur la carte ?',
      show: { dots: e <= 3, highlight: t.id },
      target: t,
      answerText: nomBase(t),
      choices,
      why: repere(t),
      limitS: [12, 10, 9, 8, 7][e - 1],
    };
  }

  const [a, b] = pair(rng, e <= 2 ? 120 : 60);
  const dNm = distanceNm(a, b);
  const c = routeVraie(a, b);

  if (skill === 'dist') {
    const step = e <= 2 ? 10 : 5;
    const r = (x: number) => Math.max(step, Math.round(x / step) * step);
    const fmt = (x: number) => `${fmtNum(r(x))} NM`;
    const spread = [0.3, 0.25, 0.2, 0.15, 0.12][e - 1];
    const choices = rng.shuffle(
      distinct(fmt(dNm), [fmt(dNm * KM_PAR_NM), fmt(dNm * (1 + spread)), fmt(dNm * (1 - spread)), fmt(dNm / KM_PAR_NM)], () => fmt(dNm * (1 + rng.int(-4, 4) / 10))),
    );
    return {
      ...base,
      mode: 'qcm',
      prompt: `Quelle distance, en milles nautiques, de la ${nomBase(a)} à la ${nomBase(b)} ?`,
      show: { dots: true, route: [a.id, b.id] },
      answerText: fmt(dNm),
      choices,
      why: `${fmtNum(Math.round(dNm * KM_PAR_NM))} km, soit ${fmtNum(Math.round(dNm))} NM (1 NM = 1,852 km). Repère : la barre d'échelle mesure 100 NM. Piège : la valeur en km affichée en NM.`,
      limitS: [16, 14, 12, 10, 9][e - 1],
    };
  }

  if (skill === 'cap') {
    const step = e <= 2 ? 10 : 5;
    const r = (x: number) => fmtCap(Math.round(ang(x) / step) * step);
    const lure = [c + 180, 360 - c, c + 90, c - 90, c + (e >= 4 ? 20 : 40), c - (e >= 4 ? 20 : 40)];
    const pool = e >= 4 ? [lure[0], lure[4], lure[5], lure[1]] : [lure[0], lure[1], lure[2], lure[3]];
    const choices = rng.shuffle(distinct(r(c), pool.map(r), () => r(c + rng.pick([-60, -30, 30, 60]))));
    return {
      ...base,
      mode: 'qcm',
      prompt: `Quelle route vraie pour aller de la ${nomBase(a)} à la ${nomBase(b)} ?`,
      show: { dots: true, route: [a.id, b.id] },
      answerText: r(c),
      choices,
      why: `La ${nomBase(b)} est ${rose(c)} : route vraie d'environ ${fmtCap(c)}. Nord = 000°, est = 090°, sud = 180°, ouest = 270°. Piège : la route inverse, ${fmtCap(c + 180)}, sert au retour.${convergence(a.lon) ? ` Sur cette carte (Lambert-93), le haut n'est le nord vrai qu'au méridien 3° E : au départ, l'écart est d'environ ${convergence(a.lon)}°. La réponse attendue est la route vraie.` : ''}`,
      limitS: [14, 12, 10, 9, 8][e - 1],
    };
  }

  // Temps de vol, puis carburant aux échelons hauts
  const v = rng.pick(e <= 2 ? [240, 300, 360, 480] : [180, 270, 330, 420, 450]);
  const d = Math.max(30, Math.round(dNm / 5) * 5);
  const tMin = (d / v) * 60;
  if (e >= 4 && rng.chance(0.5)) {
    const conso = rng.pick([25, 30, 40, 45, 60]);
    const fuel = Math.round(tMin * conso);
    const f = (x: number) => `${fmtNum(Math.round(x / 10) * 10)} kg`;
    const choices = rng.shuffle(distinct(f(fuel), [f(fuel * KM_PAR_NM), f((d / v) * conso), f(fuel * 1.25), f(fuel * 0.8)], () => f(fuel * (1 + rng.int(-3, 3) / 10))));
    return {
      ...base,
      mode: 'qcm',
      prompt: `De la ${nomBase(a)} à la ${nomBase(b)} : ${fmtNum(d)} NM à ${v} kt, en consommant ${conso} kg par minute. Quel carburant pour le trajet ?`,
      show: { dots: true, route: [a.id, b.id] },
      answerText: f(fuel),
      choices,
      why: `${v} kt = ${fmtNum(v / 60, v % 60 ? 1 : 0)} NM par minute, donc ${fmtNum(d)} NM prennent ${fmtNum(tMin, tMin % 1 ? 1 : 0)} min ; × ${conso} kg = ${fmtNum(fuel)} kg. Piège : diviser par la vitesse en heures sans repasser en minutes.`,
      limitS: [30, 28, 26, 24, 22][e - 1],
    };
  }
  const fm = (x: number) => `${fmtNum(Math.round(x))} min`;
  const choices = rng.shuffle(distinct(fm(tMin), [fm(tMin * KM_PAR_NM), fm((d / v) * 100), fm(tMin * 1.3), fm(tMin * 0.75)], () => fm(tMin + rng.pick([-8, -5, 5, 8]))));
  return {
    ...base,
    mode: 'qcm',
    prompt: `De la ${nomBase(a)} à la ${nomBase(b)} : ${fmtNum(d)} NM à ${v} kt. Combien de temps de vol ?`,
    show: { dots: true, route: [a.id, b.id] },
    answerText: fm(tMin),
    choices,
    why: `${v} kt = ${fmtNum(v / 60, v % 60 ? 1 : 0)} NM par minute. ${fmtNum(d)} ÷ ${fmtNum(v / 60, v % 60 ? 1 : 0)} ≈ ${fmtNum(Math.round(tMin))} min. Piège : écrire 0,5 h comme 50 min au lieu de 30.`,
    limitS: [24, 22, 20, 18, 16][e - 1],
  };
}

/** Écart en km entre un point touché (coordonnées de la carte, en km) et la base visée. */
export function ecartKm(target: BaseAerienne, x: number, y: number): number {
  return Math.hypot(target.x - x, target.y - y); // Lambert-93 est conforme : à cette échelle, 1 unité ≈ 1 km
}
