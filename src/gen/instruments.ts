// Lecture rapide d'instruments (EOPN-011) et attitude d'après les instruments (EOPN-010).
// Les cadrans suivent les conventions des instruments réels : altimètre à trois aiguilles, anémomètre
// à arcs colorés, variomètre en centaines de ft/min, conservateur de cap à rose tournante.

import { makeRng } from '../lib/rng';
import { fmtNum } from '../lib/day';

export type InstSkill = 'alt' | 'spd' | 'hdg' | 'vs' | 'turn' | 'att' | 'cadran-flash';

export const INST_SKILLS: Record<InstSkill, { name: string; eopn: string[] }> = {
  alt: { name: 'Altimètre', eopn: ['EOPN-011'] },
  spd: { name: 'Anémomètre', eopn: ['EOPN-011'] },
  hdg: { name: 'Cap', eopn: ['EOPN-011'] },
  vs: { name: 'Variomètre', eopn: ['EOPN-011'] },
  turn: { name: 'Sens du virage', eopn: ['EOPN-010', 'EOPN-011'] },
  att: { name: 'Attitude', eopn: ['EOPN-010'] },
  'cadran-flash': { name: 'Cadran fantôme', eopn: ['EOPN-011'] },
};

/** Durée d'affichage du tableau complet pour le cadran fantôme, par échelon (spec du fil Épreuves). */
export const FLASH_S = [3, 2, 1.5, 1.1, 0.8];
const SOUS: Exclude<InstSkill, 'cadran-flash'>[] = ['alt', 'spd', 'hdg', 'vs', 'turn', 'att'];

export interface FlightState {
  alt: number; // ft
  spd: number; // kt
  hdg: number; // degrés
  vs: number; // ft/min
  bank: number; // degrés, positif à droite
  pitch: number; // degrés, positif nez haut
}

export interface InstItem {
  key: string;
  skill: InstSkill;
  echelon: number;
  seed: number;
  st: FlightState;
  focus: 'alt' | 'asi' | 'hdg' | 'vsi' | 'tc' | 'ai' | null; // cadran à lire, mis en évidence
  prompt: string;
  answerText: string;
  choices: string[];
  why: string;
  limitS: number; // temps conseillé
  flashS?: number; // cadran fantôme : le tableau s'affiche ce temps puis s'éteint avant la question
  sous?: InstSkill; // cadran fantôme : cadran réellement interrogé
}

export const fmtAlt = (a: number) => `${fmtNum(Math.round(a))} ft`;
export const pad3 = (h: number) => `${String(((Math.round(h) % 360) + 360) % 360).padStart(3, '0')}°`;

/** Assiette cohérente avec la vitesse verticale et la vitesse (approximation petits angles). */
export function pitchFor(vs: number, spd: number): number {
  const s = Math.max(-0.26, Math.min(0.26, vs / (spd * 101.27)));
  return Math.round(Math.asin(s) * 1800 / Math.PI) / 10;
}

/** Taux de virage en degrés par seconde pour une inclinaison et une vitesse données. */
export function turnRate(bank: number, spd: number): number {
  return (1091 * Math.tan((bank * Math.PI) / 180)) / Math.max(spd, 40);
}

export function makeInstItem(skill: InstSkill, echelon: number, seed: number): InstItem {
  const e = Math.max(1, Math.min(5, Math.round(echelon)));
  if (skill === 'cadran-flash') {
    // Cadran fantôme : tout le tableau, aucun cadran mis en évidence, question tirée après l'extinction.
    const sous = SOUS[makeRng(seed ^ 0x2c1b3c6d).int(0, SOUS.length - 1)];
    const it = makeInstItem(sous, e, seed);
    return {
      ...it,
      key: `inst:cadran-flash:${e}:${seed}`,
      skill: 'cadran-flash',
      focus: null,
      sous,
      flashS: FLASH_S[e - 1],
      limitS: it.limitS,
      prompt: it.prompt.replace('Quelle altitude ?', 'Quelle était l’altitude ?').replace('Quelle vitesse indiquée ?', 'Quelle était la vitesse indiquée ?').replace('Quel cap ?', 'Quel était le cap ?').replace('Que fait l’avion verticalement ?', 'Que faisait l’avion verticalement ?').replace('Dans quel sens vire-t-il ?', 'Dans quel sens virait-il ?').replace('Quelle est l’attitude de l’avion ?', 'Quelle était l’attitude de l’avion ?'),
      why: `Le tableau est resté ${String(FLASH_S[e - 1]).replace('.', ',')} s. ${it.why} Méthode : un balayage en T (horizon au centre, puis anémomètre, altimètre, cap), sans s'arrêter sur un cadran.`,
    };
  }
  const rng = makeRng(seed ^ (e * 40503) ^ 0x5bd1e995);
  const altMax = [9_990, 9_990, 19_990, 29_990, 39_990][e - 1];
  const st: FlightState = {
    alt: rng.step(e <= 2 ? 500 : 200, altMax, e <= 2 ? 100 : 20),
    spd: rng.step(60, 200, 5),
    hdg: rng.step(0, 355, e <= 2 ? 10 : 5),
    vs: rng.step(-15, 15, 1) * 100,
    bank: rng.pick([-30, -20, -10, 10, 20, 30]),
    pitch: 0,
  };
  st.pitch = pitchFor(st.vs, st.spd);
  const limitS = [12, 10, 8, 6.5, 5][e - 1];
  const key = `inst:${skill}:${e}:${seed}`;
  const base = { key, skill, echelon: e, seed, st, limitS };

  if (skill === 'alt') {
    const a = st.alt;
    const near = e >= 3;
    const fit = (x: number) => (x > altMax ? x - 2 * (x - a) : x < 0 ? -x : x); // reste dans l'échelle du cadran
    // Piège réel : inverser les aiguilles (lire la grande comme les milliers).
    const hund = Math.floor((a % 1000) / 100);
    const thou = Math.floor(a / 1000) % 10;
    const swapped = Math.floor(a / 10_000) * 10_000 + hund * 1000 + thou * 100 + (a % 100);
    const candidates = [
      fit(a + 1000),
      swapped,
      near ? fit(a + 100) : fit(a + 500),
      e >= 4 ? fit(a + 10_000) : fit(a - 1000),
      fit(a + 200),
      fit(a + 2000),
      fit(a - 500),
    ];
    const pool: number[] = [a];
    for (const c of candidates) if (c !== a && c >= 0 && c <= altMax && !pool.includes(c) && pool.length < 4) pool.push(c);
    const opts = rng.shuffle(pool).map(fmtAlt);
    const k = Math.floor(a / 1000);
    return {
      ...base,
      focus: 'alt',
      prompt: 'Quelle altitude ?',
      answerText: fmtAlt(a),
      choices: opts,
      why:
        (a >= 10_000 ? `L'aiguille fine à triangle indique ${Math.floor(a / 10_000)} × 10 000 ft. ` : '') +
        `La petite aiguille indique les milliers : ${fmtNum(k * 1000)} ft. La grande, les centaines : + ${fmtNum(a % 1000)} ft.`,
    };
  }
  if (skill === 'spd') {
    const v = st.spd;
    const d = e >= 3 ? 5 : 10;
    return {
      ...base,
      focus: 'asi',
      prompt: 'Quelle vitesse indiquée ?',
      answerText: `${v} kt`,
      choices: rng.shuffle([v, v + d, v - d, v + 2 * d].map((x) => `${x} kt`)),
      why: `Graduations tous les 5 kt, chiffres tous les 20 kt. L'aiguille est sur ${v} kt.`,
    };
  }
  if (skill === 'hdg') {
    const h = st.hdg;
    const d = e >= 3 ? 10 : 30;
    return {
      ...base,
      focus: 'hdg',
      prompt: 'Quel cap ?',
      answerText: pad3(h),
      choices: rng.shuffle(Array.from(new Set([h, h + 180, h + d, h - d].map((x) => pad3(x))))),
      why: `On lit la rose sous l'index en haut du cadran. Les chiffres sont en dizaines de degrés : 3 = 030°, 21 = 210°. Ici ${pad3(h)}.`,
    };
  }
  if (skill === 'vs') {
    if (st.vs === 0) {
      st.vs = 800;
      st.pitch = pitchFor(st.vs, st.spd);
    }
    const up = st.vs > 0;
    const mag = Math.abs(st.vs);
    const ans = `${up ? 'Monte' : 'Descend'} ${fmtNum(mag)} ft/min`;
    return {
      ...base,
      focus: 'vsi',
      prompt: 'Que fait l’avion verticalement ?',
      answerText: ans,
      choices: rng.shuffle([
        ans,
        `${up ? 'Descend' : 'Monte'} ${fmtNum(mag)} ft/min`,
        `${up ? 'Monte' : 'Descend'} ${fmtNum(mag + (e >= 3 ? 200 : 500))} ft/min`,
        'Palier',
      ]),
      why: `Aiguille ${up ? 'au-dessus' : 'au-dessous'} du 0 : l'avion ${up ? 'monte' : 'descend'}. Le chiffre lu est en centaines de ft/min : ${mag / 100} = ${fmtNum(mag)} ft/min.`,
    };
  }
  if (skill === 'turn') {
    const right = st.bank > 0;
    return {
      ...base,
      focus: 'tc',
      prompt: 'Dans quel sens vire-t-il ?',
      answerText: right ? 'À droite' : 'À gauche',
      choices: ['À gauche', 'À droite', 'Ailes à plat', 'Impossible à dire'],
      why: `La maquette de l'indicateur de virage penche vers la ${right ? 'droite' : 'gauche'}. Sur l'horizon artificiel, la ligne d'horizon s'abaisse du côté opposé au virage.`,
    };
  }
  // att : attitude complète d'après l'horizon artificiel (EOPN-010)
  st.vs = rng.pick([-1200, -800, 800, 1200]);
  st.pitch = pitchFor(st.vs, st.spd) * (e >= 3 ? 1 : 1.6);
  const nez = st.pitch > 0 ? 'Nez haut' : 'Nez bas';
  const cote = st.bank > 0 ? 'inclinaison à droite' : 'inclinaison à gauche';
  const ans = `${nez}, ${cote}`;
  const all = ['Nez haut, inclinaison à droite', 'Nez haut, inclinaison à gauche', 'Nez bas, inclinaison à droite', 'Nez bas, inclinaison à gauche'];
  return {
    ...base,
    focus: 'ai',
    prompt: 'Quelle est l’attitude de l’avion ?',
    answerText: ans,
    choices: rng.shuffle(all),
    why: `La maquette est fixe, c'est l'horizon qui bouge. ${st.pitch > 0 ? "La ligne d'horizon passe sous la maquette, on voit plus de ciel : nez haut." : "La ligne d'horizon passe au-dessus de la maquette, on voit plus de terre : nez bas."} Horizon qui penche vers la ${st.bank > 0 ? 'gauche' : 'droite'} : l'avion est incliné à ${st.bank > 0 ? 'droite' : 'gauche'}.`,
  };
}
