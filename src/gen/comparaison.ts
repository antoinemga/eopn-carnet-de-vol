// Générateur « comparaison de chaînes » (spec du fil Épreuves, /mnt/project-files/epreuves/generateurs/comparaison.md).
// Une graine tire tout le sprint ; l'item i est déterministe. Approximation d'entraînement : le contenu exact du test n'est pas publié.

import { makeRng, type Rng } from '../lib/rng';

export const COMPARAISON_SKILL = 'comparaison-chaines';
export const COMPARAISON_SKILLS: Record<string, { name: string; eopn: string[] }> = {
  [COMPARAISON_SKILL]: { name: 'Comparaison de chaînes', eopn: ['EOPN-001'] },
};

export type DiffType = 'proche' | 'transposition' | 'omission' | 'tres';
export const DIFF_PIEGE: Record<DiffType, string> = {
  proche: 'comparaison-proche',
  transposition: 'comparaison-transposition',
  omission: 'comparaison-omission',
  tres: 'comparaison-substitution',
};

export interface ComparaisonParams {
  longueur: number;
  types: DiffType[];
  mode: 'paire' | 'liste';
  cibleS: number; // temps cible par item (paire ou liste de 5)
}

export function params(echelon: number): ComparaisonParams {
  switch (Math.max(1, Math.min(5, Math.floor(echelon)))) {
    case 1: return { longueur: 5, types: ['tres'], mode: 'paire', cibleS: 2.5 };
    case 2: return { longueur: 7, types: ['proche'], mode: 'paire', cibleS: 2.5 };
    case 3: return { longueur: 9, types: ['proche', 'transposition'], mode: 'paire', cibleS: 3 };
    case 4: return { longueur: 9, types: ['proche', 'transposition', 'omission'], mode: 'liste', cibleS: 12 };
    default: return { longueur: 12, types: ['proche', 'transposition', 'omission'], mode: 'liste', cibleS: 15 };
  }
}

/** Caractères qui se ressemblent (majuscules et chiffres : les chaînes sont en capitales). */
export const SOSIES: [string, string][] = [
  ['O', '0'], ['I', '1'], ['S', '5'], ['B', '8'], ['Z', '2'], ['G', '6'], ['U', 'V'], ['M', 'N'],
  ['C', 'G'], ['E', 'F'], ['P', 'R'], ['O', 'Q'], ['D', 'O'], ['3', '8'], ['K', 'X'], ['7', '1'],
];
const sosiesDe = (c: string) => SOSIES.flatMap(([a, b]) => (a === c ? [b] : b === c ? [a] : []));
export const sosies = (a: string, b: string) => sosiesDe(a).includes(b);

const LETTRES = 'ABCDEFGHJKLMNPRSTUVWXYZ'; // sans I ni O : ils restent réservés aux pièges O/0, I/1
const CHIFFRES = '0123456789';
const est = (c: string) => /[A-Z0-9]/.test(c);

// Chaînes réalistes (formats seulement : aucune immatriculation, fréquence ou position réelle n'est visée)
const GABARITS: { lg: number; f: (r: Rng) => string }[] = [
  { lg: 6, f: (r) => `F-${tire(r, LETTRES + 'IO', 4)}` }, // immatriculation civile française
  { lg: 7, f: (r) => `1${r.int(18, 36)}.${r.pick(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'])}${r.pick(['00', '05', '10', '15', '25', '30', '35', '40', '50', '55', '60', '65', '75', '80', '85', '90'])}`.slice(0, 7) }, // fréquence de la bande VHF aviation (118 à 137 MHz)
  { lg: 10, f: (r) => `COTAM ${tire(r, CHIFFRES, 4)}` }, // indicatif radio + numéro de vol (exemple de la spec)
  { lg: 10, f: (r) => `N${r.int(41, 51)}°${pad(r.int(0, 59))}'${pad(r.int(0, 59))}"` }, // latitude
  { lg: 11, f: (r) => `${pad(r.int(41, 51))}${pad(r.int(0, 59))}N${pad(r.int(0, 9), 3)}${pad(r.int(0, 59))}${r.pick(['E', 'W'])}` }, // position compacte de plan de vol
];
const pad = (n: number, w = 2) => String(n).padStart(w, '0');
const tire = (r: Rng, alpha: string, n: number) => Array.from({ length: n }, () => r.pick([...alpha])).join('');
const alnum = (r: Rng, n: number) => {
  // code alphanumérique groupé (ex. « 7KX-48QB ») : un tiret au milieu au-delà de 8 caractères
  const brut = Array.from({ length: n }, () => (r.chance(0.5) ? r.pick([...LETTRES, 'O', 'I']) : r.pick([...CHIFFRES])));
  if (n >= 9) brut[Math.floor(n / 2)] = '-';
  return brut.join('');
};

export function chaine(r: Rng, longueur: number): string {
  const proches = GABARITS.filter((g) => Math.abs(g.lg - longueur) <= 1);
  if (proches.length && r.chance(0.6)) return r.pick(proches).f(r);
  return alnum(r, longueur);
}

export interface Diff {
  type: DiffType;
  pos: number; // position dans la chaîne de référence (0 = premier caractère)
}

/** Applique une différence ; null si la chaîne ne s'y prête pas. */
export function alterer(r: Rng, s: string, type: DiffType): { b: string; d: Diff } | null {
  const idx = [...s].map((c, i) => (est(c) ? i : -1)).filter((i) => i >= 0);
  if (type === 'proche') {
    const ok = idx.filter((i) => sosiesDe(s[i]).length > 0);
    if (!ok.length) return null;
    const i = r.pick(ok);
    return { b: s.slice(0, i) + r.pick(sosiesDe(s[i])) + s.slice(i + 1), d: { type, pos: i } };
  }
  if (type === 'tres') {
    const i = r.pick(idx);
    const pool = [.../\d/.test(s[i]) ? CHIFFRES : LETTRES].filter((c) => c !== s[i] && !sosies(c, s[i]));
    return { b: s.slice(0, i) + r.pick(pool) + s.slice(i + 1), d: { type, pos: i } };
  }
  if (type === 'transposition') {
    const ok = idx.filter((i) => est(s[i + 1] ?? '') && s[i] !== s[i + 1]);
    if (!ok.length) return null;
    const i = r.pick(ok);
    return { b: s.slice(0, i) + s[i + 1] + s[i] + s.slice(i + 2), d: { type, pos: i } };
  }
  // omission ou ajout d'un caractère
  const i = r.pick(idx);
  if (r.chance(0.5)) return { b: s.slice(0, i) + s.slice(i + 1), d: { type, pos: i } };
  const c = /\d/.test(s[i]) ? r.pick([...CHIFFRES]) : r.pick([...LETTRES]);
  return { b: s.slice(0, i) + c + s.slice(i), d: { type, pos: i } };
}

export interface Paire {
  a: string;
  b: string;
  diff: Diff | null;
}

function paire(r: Rng, p: ComparaisonParams): Paire {
  const a = chaine(r, p.longueur);
  if (r.chance(0.5)) return { a, b: a, diff: null };
  for (const t of r.shuffle(p.types)) {
    const x = alterer(r, a, t);
    if (x && x.b !== a) return { a, b: x.b, diff: x.d };
  }
  const x = alterer(r, a, 'tres')!; // toute chaîne a au moins un caractère substituable
  return { a, b: x.b, diff: x.d };
}

export interface CompItem {
  paires: Paire[]; // 1 en mode paire, 5 en mode liste
  reponse: string; // 'identiques' | 'differentes' | nombre de paires différentes
}

export interface CompSprint {
  echelon: number;
  seed: number;
  key: string;
  p: ComparaisonParams;
  item: (i: number) => CompItem;
}

export function makeSprint(echelon: number, seed: number): CompSprint {
  const e = Math.max(1, Math.min(5, Math.floor(echelon)));
  const p = params(e);
  const memo = new Map<number, CompItem>();
  const item = (i: number): CompItem => {
    const m = memo.get(i);
    if (m) return m;
    const r = makeRng((seed ^ Math.imul(i + 1, 2654435761)) >>> 0);
    const n = p.mode === 'liste' ? 5 : 1;
    const paires = Array.from({ length: n }, () => paire(r, p));
    const nd = paires.filter((x) => x.diff).length;
    const it = { paires, reponse: p.mode === 'liste' ? String(nd) : nd ? 'differentes' : 'identiques' };
    memo.set(i, it);
    return it;
  };
  return { echelon: e, seed, key: `comparaison:${e}:${seed}`, p, item };
}

/** Étiquette d'erreur d'une réponse fausse. */
export function piege(it: CompItem, rep: string): string | undefined {
  if (rep === it.reponse) return undefined;
  if (it.paires.length === 1) {
    const d = it.paires[0].diff;
    return d ? DIFF_PIEGE[d.type] : 'comparaison-fausse-alarme';
  }
  if (Number(rep) > Number(it.reponse)) return 'comparaison-fausse-alarme';
  // compte trop bas : on attribue au type de différence le plus discret de la liste
  const types = it.paires.flatMap((x) => (x.diff ? [x.diff.type] : []));
  const ordre: DiffType[] = ['proche', 'transposition', 'omission', 'tres'];
  return DIFF_PIEGE[ordre.find((t) => types.includes(t)) ?? 'tres'];
}

/** Mode liste par toucher : réponse exacte si les paires touchées sont exactement les paires différentes. */
export const justeListe = (it: CompItem, sel: number[]) =>
  it.paires.every((p, k) => !!p.diff === sel.includes(k));

/** Étiquette d'une liste fausse en mode toucher : la fausse alarme d'abord, sinon le type de la différence ratée. */
export function piegeListe(it: CompItem, sel: number[]): string | undefined {
  if (justeListe(it, sel)) return undefined;
  if (it.paires.some((p, k) => !p.diff && sel.includes(k))) return 'comparaison-fausse-alarme';
  const ratee = it.paires.find((p, k) => p.diff && !sel.includes(k));
  return ratee?.diff ? DIFF_PIEGE[ratee.diff.type] : undefined;
}

/** Tiers de la chaîne où se trouve la différence : début, milieu, fin. */
export const tiers = (p: Paire) => (p.diff ? Math.min(2, Math.floor((3 * p.diff.pos) / Math.max(1, p.a.length))) : -1);

/** Seuils provisoires (aucun barème officiel) : débit en items justes par minute, d'après le temps cible. */
export function bilan(p: ComparaisonParams, tentes: number, justes: number, dureeS: number) {
  const precision = tentes ? justes / tentes : 0;
  const debit = (justes * 60) / Math.max(1, dureeS);
  const seuil = 60 / p.cibleS;
  return { precision, debit, seuil, monte: precision >= 0.95 && debit >= seuil, descend: tentes >= 5 && precision < 0.85 };
}
