// Générateur « poste multitâche » (spec du fil Épreuves, /mnt/project-files/epreuves/generateurs/multitache.md).
// EOPN-013 (attention multitâche, officiel ; nom « T3A » et contenu rapportés par des sources secondaires seulement).
// Approximation d'entraînement : poursuite, jauges, calcul, priorité qui change. La graine fixe tout : un essai se rejoue à l'identique.

import { makeRng, type Rng } from '../lib/rng';

export const MULTI_SKILL = 'multitache';
export const MULTI = { nom: 'Multitâche', eopn: ['EOPN-013'] };

export type Tache = 'poursuite' | 'jauges' | 'calcul';
export const NOM_TACHE: Record<Tache, string> = { poursuite: 'poursuite', jauges: 'jauges', calcul: 'calcul' };

export interface Calc {
  t: number; // apparition (s)
  texte: string;
  choix: number[];
  juste: number; // index
}
export interface Segment {
  t: number; // début de la dérive (s)
  v: number; // vitesse de l'aiguille (pleine échelle par seconde, signée)
}
export interface EssaiMulti {
  key: string;
  echelon: number;
  seed: number;
  dureeS: number;
  cible: { x: { f: number; p: number; a: number }[]; y: { f: number; p: number; a: number }[] };
  jauges: Segment[][]; // par jauge, segments de dérive
  calculs: Calc[];
  calcFenetreS: number; // temps pour répondre
  priorites: { t: number; tache: Tache }[];
  leurres: number[]; // instants où le voyant leurre clignote (2 s)
  rouge: number; // seuil de la zone rouge (|aiguille|)
}

const DUREE = [60, 60, 90, 90, 90];
const RYTHME = [1, 1, 1.35, 1.35, 1.7];

function sinus(r: Rng, k: number) {
  return [0, 1, 2].map((i) => ({ f: (0.04 + r.next() * 0.07) * k * (1 + i * 0.6), p: r.next() * Math.PI * 2, a: [0.5, 0.3, 0.2][i] }));
}

function calcul(r: Rng, t: number): Calc {
  let a: number, b: number, res: number, texte: string;
  if (r.chance(0.5)) {
    a = r.int(12, 59);
    b = r.int(11, 39);
    if (r.chance(0.5)) ((res = a + b), (texte = `${a} + ${b}`));
    else {
      if (b > a) [a, b] = [b, a];
      res = a - b;
      texte = `${a} − ${b}`;
    }
  } else {
    a = r.int(3, 9);
    b = r.int(4, 9);
    res = a * b;
    texte = `${a} × ${b}`;
  }
  const leurres = new Set<number>();
  for (const d of r.shuffle([1, -1, 2, -2, 10, -10, 3])) {
    if (leurres.size >= 2) break;
    if (res + d > 0) leurres.add(res + d);
  }
  const choix = r.shuffle([res, ...leurres]);
  return { t, texte, choix, juste: choix.indexOf(res) };
}

export function makeMultiEssai(echelon: number, seed: number): EssaiMulti {
  const e = Math.max(1, Math.min(5, Math.round(echelon)));
  const r = makeRng((seed ^ 0x6b43a9b5 ^ (e * 104729)) >>> 0);
  const dureeS = DUREE[e - 1];
  const k = RYTHME[e - 1];
  const nJ = e <= 2 ? 2 : 4;
  const jauges = Array.from({ length: nJ }, () => {
    const segs: Segment[] = [];
    for (let t = r.next() * 2; t < dureeS; t += 3 + r.next() * 5) segs.push({ t, v: (r.chance(0.5) ? 1 : -1) * (0.06 + r.next() * 0.1) * k });
    segs[0].t = 0;
    return segs;
  });
  const pas = e === 2 ? 12 : e <= 4 ? 10 : 8;
  const calculs = e === 1 ? [] : Array.from({ length: Math.floor((dureeS - 4) / pas) }, (_, i) => calcul(r, 4 + i * pas + r.next() * 2));
  const taches: Tache[] = e === 1 ? ['poursuite', 'jauges'] : ['poursuite', 'jauges', 'calcul'];
  const p0 = r.pick(taches);
  const priorites = [{ t: 0, tache: p0 }];
  if (e === 4) priorites.push({ t: r.int(40, 50), tache: r.pick(taches.filter((x) => x !== p0)) });
  if (e === 5) {
    const p1 = r.pick(taches.filter((x) => x !== p0));
    priorites.push({ t: r.int(28, 36), tache: p1 }, { t: r.int(58, 66), tache: r.pick(taches.filter((x) => x !== p1)) });
  }
  const leurres = e === 5 ? [20, 50, 75] : [];
  return {
    key: `multitache:${e}:${seed}`,
    echelon: e,
    seed,
    dureeS,
    cible: { x: sinus(r, k), y: sinus(r, k) },
    jauges,
    calculs,
    calcFenetreS: pas - 1.5,
    priorites,
    leurres,
    rouge: 0.75,
  };
}

/** Position de la cible, chaque axe dans [-1, 1]. */
export function cible(es: EssaiMulti, t: number): [number, number] {
  const f = (s: { f: number; p: number; a: number }[]) => s.reduce((v, o) => v + o.a * Math.sin(2 * Math.PI * o.f * t + o.p), 0) * 0.9;
  return [f(es.cible.x), f(es.cible.y)];
}

/** Vitesse de dérive d'une jauge à l'instant t. */
export function deriveJauge(es: EssaiMulti, j: number, t: number): number {
  const segs = es.jauges[j];
  let v = segs[0].v;
  for (const s of segs) if (s.t <= t) v = s.v;
  return v;
}

export const prioriteA = (es: EssaiMulti, t: number): Tache => {
  let p = es.priorites[0].tache;
  for (const x of es.priorites) if (x.t <= t) p = x.tache;
  return p;
};

// ---------- Mesures et score ----------

export interface Mesures {
  echantillons: { t: number; err: number }[]; // erreur de poursuite en part de la largeur de la zone
  rouges: { t: number; rt: number }[]; // entrées en zone rouge et temps de réaction (rt = 5 si non traitée en 5 s)
  reponses: { t: number; ok: boolean; ms: number | null }[]; // un par calcul affiché (ms null : pas de réponse)
  leurreTouche: number;
}

export interface ScoreMulti {
  poursuite: number; // 0..1
  jauges: number;
  calcul: number | null;
  compose: number;
  errMoy: number; // %
  surCible: number; // part du temps sous 8 %
  rtMoy: number | null; // s
  nonTraites: number;
  calcJustes: number;
  calcTotal: number;
  piege?: string;
  ok: boolean;
  monte: boolean;
  descend: boolean;
}

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const sP = (e: { err: number }[]) => (e.length ? clamp(1 - e.reduce((s, x) => s + x.err, 0) / e.length / 0.25) : 1);
const sJ = (r: { rt: number }[]) => (r.length ? clamp(1 - r.reduce((s, x) => s + x.rt, 0) / r.length / 5) : 1);
const sC = (c: { ok: boolean }[]) => (c.length ? c.filter((x) => x.ok).length / c.length : null);

export function scorer(es: EssaiMulti, m: Mesures): ScoreMulti {
  const taches: Tache[] = es.calculs.length ? ['poursuite', 'jauges', 'calcul'] : ['poursuite', 'jauges'];
  // score composé : par période de priorité, 50 % pour la tâche prioritaire (60 % s'il n'y a que deux tâches), le reste partagé
  const bornes = [...es.priorites.map((p) => p.t), es.dureeS];
  let compose = 0;
  for (let i = 0; i < es.priorites.length; i++) {
    const [a, b] = [bornes[i], bornes[i + 1]];
    const dans = <T extends { t: number }>(x: T[]) => x.filter((v) => v.t >= a && v.t < b);
    const sc: Record<Tache, number | null> = { poursuite: sP(dans(m.echantillons)), jauges: sJ(dans(m.rouges)), calcul: sC(dans(m.reponses)) };
    const prio = es.priorites[i].tache;
    const actives = taches.filter((t) => sc[t] !== null);
    const wP = actives.length === 2 ? 0.6 : 0.5;
    const wA = (1 - wP) / Math.max(1, actives.length - 1);
    let s = 0, w = 0;
    for (const t of actives) {
      const p = t === prio ? wP : wA;
      s += p * sc[t]!;
      w += p;
    }
    compose += (w ? s / w : 0) * ((b - a) / es.dureeS);
  }
  // priorité ignorée : dans les 15 s qui suivent un changement, la nouvelle priorité est négligée plus de 5 s
  let piege: string | undefined;
  for (const ch of es.priorites.slice(1)) {
    const f = <T extends { t: number }>(x: T[]) => x.filter((v) => v.t >= ch.t && v.t < ch.t + 15);
    const neglige =
      ch.tache === 'jauges'
        ? f(m.rouges).some((x) => x.rt >= 5)
        : ch.tache === 'calcul'
          ? f(m.reponses).some((x) => !x.ok)
          : f(m.echantillons).filter((x) => x.err > 0.2).length * 0.1 > 5;
    if (neglige) piege = 'multitache-priorite';
  }
  if (m.leurreTouche > 0) piege = 'multitache-leurre';
  const errMoy = m.echantillons.length ? (m.echantillons.reduce((s, x) => s + x.err, 0) / m.echantillons.length) * 100 : 0;
  const calcJustes = m.reponses.filter((x) => x.ok).length;
  const c = Math.max(0, compose - 0.1 * m.leurreTouche);
  return {
    poursuite: sP(m.echantillons),
    jauges: sJ(m.rouges),
    calcul: sC(m.reponses),
    compose: c,
    errMoy,
    surCible: m.echantillons.length ? m.echantillons.filter((x) => x.err < 0.08).length / m.echantillons.length : 0,
    rtMoy: m.rouges.length ? m.rouges.reduce((s, x) => s + x.rt, 0) / m.rouges.length : null,
    nonTraites: m.rouges.filter((x) => x.rt >= 5).length,
    calcJustes,
    calcTotal: m.reponses.length,
    piege,
    ok: c >= 0.7,
    monte: c >= 0.8 && !piege,
    descend: c < 0.55,
  };
}
