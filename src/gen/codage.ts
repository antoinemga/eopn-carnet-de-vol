// Générateur « codage » (spec du fil Épreuves, /mnt/project-files/epreuves/generateurs/codage.md).
// Une graine tire la clé ET la suite des codes ; le sprint est rejouable à l'identique.
// Contenu exact du TAMI-C non publié : approximation d'entraînement.

import { makeRng, type Rng } from '../lib/rng';

export type CodageSkill = 'codage-symboles' | 'codage-mots';
export const CODAGE_SKILLS: Record<CodageSkill, { name: string; eopn: string[] }> = {
  'codage-symboles': { name: 'Codage symbole-chiffre', eopn: ['EOPN-001'] },
  'codage-mots': { name: 'Codage de mots', eopn: ['EOPN-001'] },
};

/** 20 glyphes au même trait (SVG 24×24, trait 2). */
export const GLYPHES: Record<string, string> = {
  pied: 'M5 19 H19 M12 19 V5',
  arche: 'M6 19 V11 A6 6 0 0 1 18 11 V19',
  coupe: 'M6 5 V13 A6 6 0 0 0 18 13 V5',
  bouche: 'M5 6 H12 A6 6 0 0 1 12 18 H5',
  crochet: 'M19 6 H12 A6 6 0 0 0 12 18 H19',
  toit: 'M5 19 L12 5 L19 19',
  val: 'M5 5 L12 19 L19 5',
  egal: 'M5 9 H19 M5 15 H19',
  croix: 'M6 6 L18 18 M18 6 L6 18',
  plus: 'M12 5 V19 M5 12 H19',
  losange: 'M12 4 L20 12 L12 20 L4 12 Z',
  delta: 'M12 5 L20 19 H4 Z',
  nabla: 'M12 19 L20 5 H4 Z',
  gauche: 'M5 12 L19 4 V20 Z',
  droite: 'M19 12 L5 4 V20 Z',
  rond: 'M12 5 A7 7 0 1 0 12.01 5 Z',
  tdroit: 'M15 4 V20 M5 12 H15',
  tgauche: 'M9 4 V20 M9 12 H19',
  equerre: 'M5 16 V9 H19',
  negation: 'M5 9 H19 V16',
};
const PAIRES: [string, string][] = [
  ['bouche', 'crochet'],
  ['arche', 'coupe'],
  ['toit', 'val'],
  ['delta', 'nabla'],
  ['gauche', 'droite'],
  ['tdroit', 'tgauche'],
  ['equerre', 'negation'],
  ['croix', 'plus'],
];
const SEULS = ['pied', 'egal', 'losange', 'rond'];
export const voisin = (a: string, b: string) => PAIRES.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

const MOTS = ['CAP', 'VOL', 'AILE', 'TOUR', 'AVION', 'RADAR', 'PISTE', 'ROTOR', 'TRAIN', 'DRONE', 'CARTE', 'SOLDE', 'PILOTE', 'HELICE', 'VIRAGE', 'NAVIRE', 'AILERON', 'ESCADRE', 'ALTITUDE', 'PALONNIER'];
const REMPLISSAGE = 'BCDFGHJKMPQSUVWXYZ'.split('');

export interface CodageParams {
  taille: number; // symboles dans la clé
  longueur: [number, number]; // longueur des codes (min, max)
  cachee: boolean; // clé cachée après l'étude
  etudeS: number; // temps d'étude avant le départ (clé cachée)
  cibleS: number; // temps cible par code
}

export function params(skill: CodageSkill, echelon: number): CodageParams {
  const e = Math.max(1, Math.min(5, Math.floor(echelon)));
  if (skill === 'codage-mots') {
    const L: [number, number][] = [[3, 4], [5, 5], [6, 6], [7, 9], [7, 9]];
    return { taille: 8, longueur: L[e - 1], cachee: false, etudeS: 0, cibleS: [3, 4, 5, 6.5, 6][e - 1] };
  }
  return [
    { taille: 6, longueur: [1, 1], cachee: false, etudeS: 0, cibleS: 2.5 },
    { taille: 9, longueur: [1, 1], cachee: false, etudeS: 0, cibleS: 2 },
    { taille: 9, longueur: [3, 3], cachee: false, etudeS: 0, cibleS: 4.5 },
    { taille: 9, longueur: [3, 3], cachee: true, etudeS: 20, cibleS: 4 },
    { taille: 9, longueur: [4, 4], cachee: true, etudeS: 20, cibleS: 5 },
  ][e - 1] as CodageParams;
}

export interface Cle {
  /** symbole (id de glyphe ou lettre) → chiffre 1-9 */
  table: { s: string; d: number }[];
}

/** Clé de symboles : échelons 1-2 sans voisins, 3-5 avec au moins deux paires voisines. */
export function cleSymboles(rng: Rng, echelon: number): Cle {
  const p = params('codage-symboles', echelon);
  let pris: string[];
  if (echelon < 3) {
    const un = PAIRES.map((pr) => rng.pick(pr));
    pris = rng.shuffle([...SEULS, ...un]).slice(0, p.taille);
  } else {
    const deux = rng.shuffle(PAIRES).slice(0, 2).flat();
    const reste = rng.shuffle(Object.keys(GLYPHES).filter((g) => !deux.includes(g))).slice(0, p.taille - 4);
    pris = rng.shuffle([...deux, ...reste]);
  }
  return { table: pris.map((s, i) => ({ s, d: i + 1 })) };
}

/** Clé de lettres pour un mot : ses lettres + remplissage, 8 lettres sur 8 chiffres distincts de 1 à 9. */
export function cleMot(rng: Rng, mot: string): Cle {
  const lettres = [...new Set(mot.split(''))];
  const plus = rng.shuffle(REMPLISSAGE.filter((l) => !lettres.includes(l))).slice(0, 8 - lettres.length);
  const chiffres = rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 8);
  return { table: rng.shuffle([...lettres, ...plus]).map((s, i) => ({ s, d: chiffres[i] })) };
}

export interface CodeItem {
  code: string[]; // symboles à traduire
  reponse: string; // chiffres attendus
  cle: Cle; // clé en vigueur (fixe pour les symboles, propre au mot pour les mots)
}

export interface Sprint {
  skill: CodageSkill;
  echelon: number;
  seed: number;
  key: string;
  p: CodageParams;
  cle: Cle | null; // clé du sprint (symboles) ; null pour les mots
  /** i-ème code du sprint, déterministe */
  code: (i: number) => CodeItem;
}

const coder = (cle: Cle, code: string[]) => code.map((s) => cle.table.find((x) => x.s === s)!.d).join('');

export function makeSprint(skill: CodageSkill, echelon: number, seed: number): Sprint {
  const e = Math.max(1, Math.min(5, Math.floor(echelon)));
  const p = params(skill, e);
  const base = makeRng(seed);
  const cle = skill === 'codage-symboles' ? cleSymboles(base, e) : null;
  const memo = new Map<number, CodeItem>();
  const code = (i: number): CodeItem => {
    const m = memo.get(i);
    if (m) return m;
    const rng = makeRng((seed ^ Math.imul(i + 1, 2654435761)) >>> 0);
    let it: CodeItem;
    if (cle) {
      const prev = i > 0 ? code(i - 1).code.join() : '';
      let c: string[];
      do c = Array.from({ length: p.longueur[0] }, () => rng.pick(cle.table).s);
      while (c.join() === prev);
      it = { code: c, reponse: coder(cle, c), cle };
    } else {
      const choix = MOTS.filter((w) => w.length >= p.longueur[0] && w.length <= p.longueur[1]);
      const mot = rng.pick(choix);
      const k = cleMot(rng, mot);
      it = { code: mot.split(''), reponse: coder(k, mot.split('')), cle: k };
    }
    memo.set(i, it);
    return it;
  };
  return { skill, echelon: e, seed, key: `codage:${skill}:${e}:${seed}`, p, cle, code };
}

/** Étiquette d'erreur : chiffres dans le désordre, ou symbole voisin confondu. */
export function confusion(it: CodeItem, tape: string): string | undefined {
  if (tape === it.reponse) return undefined;
  if (tape.length === it.reponse.length && [...tape].sort().join() === [...it.reponse].sort().join()) return 'codage-ordre';
  for (let j = 0; j < it.code.length; j++) {
    if (tape[j] === it.reponse[j]) continue;
    const pris = it.cle.table.find((x) => String(x.d) === tape[j])?.s;
    if (pris && voisin(pris, it.code[j])) return 'codage-voisin';
  }
  return 'codage-erreur';
}

/** Seuils provisoires (aucun barème officiel) : débit en codes justes par minute, d'après le temps cible. */
export function bilan(p: CodageParams, tentes: number, justes: number, dureeS: number) {
  const precision = tentes ? justes / tentes : 0;
  const debit = (justes * 60) / Math.max(1, dureeS);
  const seuil = 60 / p.cibleS;
  return { precision, debit, seuil, monte: precision >= 0.95 && debit >= seuil, descend: tentes >= 5 && precision < 0.85 };
}
