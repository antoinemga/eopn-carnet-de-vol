// Composition de la Mission du jour (sprint 1 : maths et instruments).
// Une mission = des étapes (legs) ; chaque étape tire ses items selon l'état, révisions dues en premier.

import { MENTAL, PROBLEMS, SKILLS, makeMathItem, type MathItem, type MathSkill } from '../gen/maths';
import { INST_SKILLS, makeInstItem, type InstItem, type InstSkill } from '../gen/instruments';
import { newSeed } from '../lib/rng';
import { dueRevisions, weakestSkill } from './state';
import type { Etat, Revision } from './types';

export type Duree = 8 | 15 | 25;
export type LegKind = 'calcul' | 'cadrans' | 'problemes';

export interface LegPlan {
  kind: LegKind;
  wp: string;
  name: string;
  what: string;
  pillar: string;
  eopn: string[];
  minutes: number;
  /** calcul : durée du sprint en secondes ; autres : nombre d'items */
  budget: number;
  reviews: Revision[];
}

export const INST_ALL: InstSkill[] = ['alt', 'spd', 'hdg', 'vs', 'turn', 'att'];

export function planMission(duree: Duree, maths: Etat, inst: Etat, today: string): LegPlan[] {
  const dueM = dueRevisions(maths, today);
  const dueI = dueRevisions(inst, today);
  const cfg = {
    8: { sprint: 60, cadrans: 6, problemes: 2 },
    15: { sprint: 90, cadrans: 10, problemes: 4 },
    25: { sprint: 120, cadrans: 14, problemes: 8 },
  }[duree];
  return [
    {
      kind: 'calcul',
      wp: 'WP1 · CALCUL',
      name: 'Sprint de calcul',
      what: `${cfg.sprint} secondes sans calculatrice, au clavier.${dueM.some((r) => MENTAL.includes(r.skill as MathSkill)) ? ' Revanche sur tes erreurs en premier.' : ''}`,
      pillar: 'Maths',
      eopn: ['EOPN-001'],
      minutes: Math.round(cfg.sprint / 60 + 1),
      budget: cfg.sprint,
      reviews: dueM.filter((r) => MENTAL.includes(r.skill as MathSkill)),
    },
    {
      kind: 'cadrans',
      wp: 'WP2 · COCKPIT',
      name: 'Lecture rapide',
      what: `${cfg.cadrans} lectures sur six vrais cadrans, quelques secondes chacune.`,
      pillar: 'Aptitudes',
      eopn: ['EOPN-010', 'EOPN-011'],
      minutes: Math.round(cfg.cadrans * 0.4) + 1,
      budget: cfg.cadrans,
      reviews: dueI,
    },
    {
      kind: 'problemes',
      wp: 'WP3 · PROBLÈMES',
      name: 'Problèmes de vol',
      what: `${cfg.problemes} problèmes chiffrés : vitesse, carburant, conversions.`,
      pillar: 'Maths',
      eopn: ['EOPN-012'],
      minutes: Math.round(cfg.problemes * 0.75) + 1,
      budget: cfg.problemes,
      reviews: dueM.filter((r) => PROBLEMS.includes(r.skill as MathSkill)),
    },
  ];
}

/** Tirage pas à pas : l'échelon d'une compétence évolue pendant la séance (escalier local). */
export class Picker<S extends string> {
  private local: Record<string, number> = {};
  private last: S | undefined;
  private queue: Revision[];
  private etat: Etat;
  private skills: S[];

  constructor(etat: Etat, skills: S[], reviews: Revision[]) {
    this.etat = etat;
    this.skills = skills;
    this.queue = reviews.slice(0, 6); // pas plus de 6 révisions par étape, pour garder du neuf
  }

  echelon(skill: S): number {
    return this.local[skill] ?? this.etat.skills[skill]?.echelon ?? 1;
  }

  update(skill: S, ok: boolean, isReview: boolean): void {
    if (isReview) return;
    const e = this.echelon(skill);
    this.local[skill] = ok ? Math.min(5, e + 0.1) : Math.max(1, e - 0.4);
  }

  next(): { skill: S; echelon: number; seed: number; review: boolean } {
    const r = this.queue.shift();
    if (r) return { skill: r.skill as S, echelon: r.echelon, seed: r.seed, review: true };
    const skill = weakestSkill({ ...this.etat, skills: { ...this.etat.skills, ...this.overrides() } }, this.skills, this.last) as S;
    this.last = skill;
    return { skill, echelon: Math.floor(this.echelon(skill)), seed: newSeed(), review: false };
  }

  private overrides() {
    const o: Etat['skills'] = {};
    for (const [k, v] of Object.entries(this.local)) {
      const base = this.etat.skills[k];
      o[k] = { ...(base ?? { n: 1, justes: 0, recent: [], temps: [], dernierJour: null, echelon: 1 }), echelon: v };
    }
    return o;
  }
}

export function mathItemFor(skill: MathSkill, echelon: number, seed: number): MathItem {
  return makeMathItem(skill, echelon, seed);
}
export function instItemFor(skill: InstSkill, echelon: number, seed: number): InstItem {
  return makeInstItem(skill, echelon, seed);
}

export const skillName = (module: 'maths' | 'instruments', s: string) =>
  module === 'maths' ? SKILLS[s as MathSkill]?.name ?? s : INST_SKILLS[s as InstSkill]?.name ?? s;
