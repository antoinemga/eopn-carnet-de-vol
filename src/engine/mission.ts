// Composition de la Mission du jour : calcul, cadrans, carte, problèmes.
// Une mission = des étapes (legs) ; chaque étape tire ses items selon l'état, révisions dues en premier.

import { MENTAL, PROBLEMS, SKILLS, makeMathItem, type MathItem, type MathSkill } from '../gen/maths';
import { INST_SKILLS, makeInstItem, type InstItem, type InstSkill } from '../gen/instruments';
import { CARTE_SKILLS, type CarteSkill } from '../gen/carte';
import { newSeed } from '../lib/rng';
import { REGISTRE } from '../content/registry';
import { SUITE_SKILLS, type SuiteSkill } from '../gen/suites';
import { CODAGE_SKILLS, type CodageSkill } from '../gen/codage';
import { COMPARAISON_SKILLS } from '../gen/comparaison';
import { ROTATION_SKILLS } from '../gen/rotation';
import { MATRICES_SKILLS } from '../gen/matrices';
import { PATRONS_SKILLS } from '../gen/patrons';
import { dueRevisions, weakestSkill } from './state';
import type { Etat, Module, Revision } from './types';

export type Duree = 8 | 15 | 25;
export type LegKind = 'calcul' | 'cadrans' | 'aptitude' | 'carte' | 'problemes';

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
  /** étape « aptitude » : compétence du générateur retenu pour la journée */
  skill?: AptitudeSkill;
}

/** Générateurs à questions courtes, intégrables dans une mission (les sprints longs restent en séance libre). */
export const APTITUDES = {
  matrices: { prefix: 'matrices:', name: 'Matrices', what: 'grilles 3×3 : trouve la case manquante', eopn: ['EOPN-001'], min: 1 },
  'patrons-cube': { prefix: 'patrons:', name: 'Patrons de cube', what: 'plie le patron dans ta tête', eopn: ['EOPN-001'], min: 1 },
  'rotation-mentale': { prefix: 'rotation:', name: 'Rotation mentale', what: 'dis si la figure est seulement tournée ou retournée', eopn: ['EOPN-001', 'EOPN-010'], min: 0.7 },
  'attitude-inverse': { prefix: 'attitude:', name: 'Attitude inverse', what: 'un Rafale vu de l’extérieur, le bon tableau de bord', eopn: ['EOPN-010'], min: 0.6 },
  structuration: { prefix: 'salleops:', name: 'Salle d’opérations', what: 'classe les contacts radar selon les règles', eopn: ['EOPN-014'], min: 1.3 },
} as const;
export type AptitudeSkill = keyof typeof APTITUDES;
const APT_IDS = Object.keys(APTITUDES) as AptitudeSkill[];

/**
 * Générateur du jour : celui qui a le plus de révisions dues ; sinon le moins pratiqué récemment
 * (jamais fait d'abord), à égalité par rotation sur le jour. Même choix toute la journée.
 */
export function aptitudeDuJour(banque: Etat, dues: Revision[], today: string): AptitudeSkill {
  const nDues = (k: AptitudeSkill) => dues.filter((r) => r.itemKey.startsWith(APTITUDES[k].prefix)).length;
  const maxDues = Math.max(...APT_IDS.map(nDues));
  if (maxDues > 0) return APT_IDS.find((k) => nDues(k) === maxDues)!;
  const jour = Math.floor(Date.parse(today) / 86_400_000);
  const rot = APT_IDS.map((k, i) => ({ k, i: (i + jour) % APT_IDS.length, d: banque.skills[k]?.dernierJour ?? '' }));
  rot.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.i - b.i));
  return rot[0].k;
}

export const INST_ALL: InstSkill[] = ['alt', 'spd', 'hdg', 'vs', 'turn', 'att', 'cadran-flash'];

export const CARTE_MISSION: CarteSkill[] = ['loc', 'ident', 'dist', 'cap', 'temps'];

export function planMission(duree: Duree, etats: Record<Module, Etat>, today: string): LegPlan[] {
  const dueM = dueRevisions(etats.maths, today);
  const dueI = dueRevisions(etats.instruments, today);
  const dueC = dueRevisions(etats.carte, today);
  const dueB = dueRevisions(etats.banque, today);
  const apt = aptitudeDuJour(etats.banque, dueB, today);
  const A = APTITUDES[apt];
  const cfg = {
    8: { sprint: 60, cadrans: 5, aptitude: 2, carte: 2, problemes: 2 },
    15: { sprint: 90, cadrans: 8, aptitude: 3, carte: 5, problemes: 4 },
    25: { sprint: 120, cadrans: 12, aptitude: 5, carte: 8, problemes: 7 },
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
      kind: 'aptitude',
      wp: 'WP3 · APTITUDES',
      name: A.name,
      what: `${cfg.aptitude} questions : ${A.what}.${dueB.some((r) => r.itemKey.startsWith(A.prefix)) ? ' Revanche sur tes erreurs en premier.' : ' L’exercice du jour change selon ce que tu as le moins pratiqué.'}`,
      pillar: 'Raisonnement',
      eopn: [...A.eopn],
      minutes: Math.round(cfg.aptitude * A.min) + 1,
      budget: cfg.aptitude,
      reviews: dueB.filter((r) => r.itemKey.startsWith(A.prefix)),
      skill: apt,
    },
    {
      kind: 'carte',
      wp: 'WP4 · CARTE',
      name: 'Navigation',
      what: `${cfg.carte} exercices sur la carte : placer une base, estimer une route, une distance, un temps de vol.`,
      pillar: 'Culture et maths',
      eopn: ['EOPN-012'],
      minutes: Math.round(cfg.carte * 0.5) + 1,
      budget: cfg.carte,
      reviews: dueC,
    },
    {
      kind: 'problemes',
      wp: 'WP5 · PROBLÈMES',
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

export const skillName = (module: Module, s: string) =>
  module === 'banque'
    ? REGISTRE.competences.get(s)?.nom ?? SUITE_SKILLS[s as SuiteSkill]?.name ?? CODAGE_SKILLS[s as CodageSkill]?.name ?? COMPARAISON_SKILLS[s]?.name ?? ROTATION_SKILLS[s]?.name ?? MATRICES_SKILLS[s]?.name ?? PATRONS_SKILLS[s]?.name ?? ({ palonnier: 'Palonnier', multitache: 'Multitâche', poursuite: 'Poursuite en double tâche', 'attitude-inverse': 'Attitude inverse', 'pilotage-hud': 'Pilotage tête haute', 'calcul-tete': 'Calcul de tête du pilote', 'inst-pannes': 'Diagnostic de panne', 'esc-sigles': 'Décodeur de sigles' } as Record<string, string>)[s] ?? s
    : module === 'maths' ? SKILLS[s as MathSkill]?.name ?? s : module === 'carte' ? CARTE_SKILLS[s as CarteSkill]?.name ?? s : INST_SKILLS[s as InstSkill]?.name ?? s;
