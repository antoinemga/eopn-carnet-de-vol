// Générateur « salle d'opérations » (spec du fil Épreuves, /mnt/project-files/epreuves/generateurs/salle-operations.md).
// Une carte de règles, des contacts radar : trouver le prioritaire ou tout classer. Le classement attendu vient d'une clé de tri
// calculée à partir des règles ; un item où deux contacts restent à égalité est rejeté.
// EOPN-014 (structuration d'informations) ; contenu exact non publié : approximation d'entraînement.

import { makeRng, type Rng } from '../lib/rng';

export const SALLEOPS_SKILL = 'structuration';
export const SALLEOPS_SKILLS: Record<string, { name: string; eopn: string[] }> = {
  [SALLEOPS_SKILL]: { name: 'Structuration et priorités', eopn: ['EOPN-014'] },
};

export type TypeContact = 'drone' | 'navire' | 'avion de ligne' | 'hélicoptère' | 'chasseur';
export type Ident = 'hostile' | 'inconnu' | 'ami';
export interface Contact {
  id: string;
  type: TypeContact;
  ident: Ident;
  dist: number; // NM
  sens: 'approche' | 'eloigne';
  vit: number; // kt
  cap: number; // relèvement sur le radar, en degrés (décor : aucune règle ne s'en sert)
}

export type RegleId = 'R1' | 'R2' | 'R3' | 'R4' | 'R5';
export const REGLES: Record<RegleId, string> = {
  R1: 'Hostile avant inconnu, inconnu avant ami.',
  R2: 'À rang égal, le plus proche d’abord.',
  R3: 'Un contact qui s’éloigne recule d’un rang.',
  R4: 'Exception : tout contact à moins de 5 NM passe en tête.',
  R5: 'À rang égal, le premier arrivé d’abord : temps = distance ÷ vitesse × 60 (minutes). Un contact qui s’éloigne n’arrive pas : il passe après les autres de son rang.',
};

const RANG: Record<Ident, number> = { hostile: 0, inconnu: 1, ami: 2 };
export const minutes = (c: Contact) => (c.sens === 'eloigne' ? Infinity : Math.round((c.dist / c.vit) * 60));

/** Rang selon les règles actives (plus petit = plus prioritaire). */
export function rang(c: Contact, r: RegleId[]): number {
  if (r.includes('R4') && c.dist < 5) return -1;
  return (r.includes('R1') ? RANG[c.ident] : 0) + (r.includes('R3') && c.sens === 'eloigne' ? 1 : 0);
}
const departage = (c: Contact, r: RegleId[]) => (r.includes('R5') ? minutes(c) : r.includes('R2') ? c.dist : 0);

/** Classement stable (ordre de départ : alphabétique) selon les règles données. */
export function classer(cs: Contact[], r: RegleId[]): string[] {
  return [...cs]
    .sort((a, b) => a.id.localeCompare(b.id))
    .sort((a, b) => rang(a, r) - rang(b, r) || departage(a, r) - departage(b, r))
    .map((c) => c.id);
}
/** Vrai si deux contacts restent à égalité après toutes les règles. */
export function egalite(cs: Contact[], r: RegleId[]): boolean {
  const k = cs.map((c) => `${rang(c, r)}|${departage(c, r)}`);
  return new Set(k).size < k.length;
}

export interface Etape {
  regle: string;
  ordre: string[];
}
/** Le tri rejoué règle par règle : exception d'abord, puis règle principale, puis départage. */
export function etapes(cs: Contact[], r: RegleId[]): Etape[] {
  const out: Etape[] = [{ regle: 'Départ : ordre des fiches', ordre: classer(cs, []) }];
  const acc: RegleId[] = [];
  for (const id of ['R4', 'R1', 'R3', 'R2', 'R5'] as RegleId[]) {
    if (!r.includes(id)) continue;
    acc.push(id);
    out.push({ regle: `${id} · ${REGLES[id]}`, ordre: classer(cs, acc) });
  }
  return out;
}

export interface MajSo {
  textes: string[]; // « C identifié hostile »…
  ids: string[];
  contacts: Contact[];
  attendu: string[];
  etapes: Etape[];
}

export interface SoItem {
  key: string;
  skill: string;
  echelon: number;
  seed: number;
  regles: RegleId[];
  contacts: Contact[];
  tache: 'prioritaire' | 'classement';
  attendu: string[];
  etapes: Etape[];
  maj?: MajSo;
  limitS: number;
  explication: string;
}

const N = [4, 5, 6, 6, 7];
const LIMITE = [20, 40, 50, 60, 90];
const R_ECH: RegleId[][] = [['R1', 'R2'], ['R1', 'R2'], ['R1', 'R2', 'R3'], ['R1', 'R2', 'R3', 'R4'], ['R1', 'R3', 'R4', 'R5']];
const VITESSES: Record<TypeContact, number[]> = {
  drone: [60, 120, 180],
  navire: [15, 20, 30],
  'avion de ligne': [240, 300, 360, 420, 480],
  hélicoptère: [60, 120],
  chasseur: [360, 420, 480, 540],
};
const TYPES = Object.keys(VITESSES) as TypeContact[];

function contactAleatoire(r: Rng, id: string, e: number): Contact {
  const type = r.pick(TYPES);
  const ident: Ident = type === 'avion de ligne' ? r.pick(['ami', 'inconnu'] as const) : r.pick(['hostile', 'hostile', 'inconnu', 'inconnu', 'ami'] as const);
  const vit = r.pick(VITESSES[type]);
  const sens = e >= 3 && r.chance(0.3) ? 'eloigne' : 'approche';
  let dist: number;
  if (e === 5 && sens === 'approche') {
    // temps entier en minutes : distance = temps × vitesse ÷ 60
    const ts = Array.from({ length: 30 }, (_, k) => k + 1).filter((t) => Number.isInteger((t * vit) / 60) && (t * vit) / 60 <= 60 && (t * vit) / 60 >= 3);
    dist = (r.pick(ts) * vit) / 60;
  } else dist = r.int(e >= 4 ? 2 : 6, 60);
  return { id, type, ident, dist, sens, vit, cap: r.int(0, 359) };
}

const memes = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

function valide(cs: Contact[], e: number, rg: RegleId[]): boolean {
  if (egalite(cs, rg)) return false;
  if (new Set(cs.map((c) => c.dist)).size < cs.length) return false;
  const juste = classer(cs, rg);
  const sans = (id: RegleId) => classer(cs, rg.filter((x) => x !== id));
  if (e === 1) {
    const top = cs.filter((c) => rang(c, rg) === rang(cs.find((x) => x.id === juste[0])!, rg));
    if (top.length < 2) return false; // le départage par la distance doit servir
  }
  if (e <= 3 && cs.some((c) => c.dist < 5)) return false;
  if (e >= 3 && memes(sans('R3'), juste)) return false; // R3 doit changer l'ordre
  if (e >= 4) {
    const proches = cs.filter((c) => c.dist < 5).length;
    if (proches < 1 || proches > 2 || memes(sans('R4'), juste)) return false;
  }
  if (e === 5) {
    const parDistance = classer(cs, [...rg.filter((x) => x !== 'R5'), 'R2']);
    if (memes(parDistance, juste)) return false; // le calcul de temps doit compter
    if (cs.filter((c) => c.sens === 'eloigne').length > 2) return false;
  }
  return true;
}

function majAleatoire(r: Rng, cs: Contact[], rg: RegleId[]): MajSo | null {
  const avant = classer(cs, rg);
  for (let k = 0; k < 40; k++) {
    const nv = cs.map((c) => ({ ...c }));
    const textes: string[] = [];
    const ids: string[] = [];
    const choix = r.shuffle(nv).slice(0, 2);
    for (const c of choix) {
      const opts: (() => string | null)[] = [
        () => (c.ident === 'inconnu' && c.type !== 'avion de ligne' ? ((c.ident = 'hostile'), `${c.id} identifié hostile`) : null),
        () => (c.ident === 'inconnu' ? ((c.ident = 'ami'), `${c.id} identifié ami`) : null),
        () => (c.sens === 'eloigne' ? ((c.sens = 'approche'), `${c.id} fait demi-tour : il s’approche`) : null),
        () => {
          if (c.sens !== 'approche' || c.dist < 5) return null;
          const d = [2, 3, 4].map((x) => x).find((x) => !nv.some((o) => o.dist === x));
          if (d === undefined) return null;
          c.dist = d;
          return `${c.id} à ${d} NM`;
        },
      ];
      const t = r
        .shuffle(opts)
        .map((f) => f())
        .find((x) => x);
      if (!t) break;
      textes.push(t);
      ids.push(c.id);
    }
    if (textes.length < 2) continue;
    if (egalite(nv, rg) || nv.filter((c) => c.dist < 5).length > 3) continue;
    const apres = classer(nv, rg);
    if (memes(apres, avant)) continue;
    if (nv.some((c) => c.sens === 'approche' && !Number.isInteger((c.dist / c.vit) * 60))) continue;
    return { textes, ids, contacts: nv, attendu: apres, etapes: etapes(nv, rg) };
  }
  return null;
}

const LETTRES = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export function makeSoItem(echelon: number, seed: number): SoItem {
  const e = Math.max(1, Math.min(5, Math.round(echelon)));
  const r = makeRng((seed ^ 0x51ed270b ^ (e * 7919)) >>> 0);
  const rg = R_ECH[e - 1];
  for (let essai = 0; essai < 400; essai++) {
    const debut = r.int(0, LETTRES.length - N[e - 1]);
    const cs = Array.from({ length: N[e - 1] }, (_, i) => contactAleatoire(r, LETTRES[debut + i], e));
    // relèvements répartis par secteurs : deux plots ne se recouvrent pas sur le radar
    const secteurs = r.shuffle(cs.map((_, i) => i));
    cs.forEach((c, i) => (c.cap = Math.round((secteurs[i] * 360) / cs.length + r.int(5, Math.floor(360 / cs.length) - 5)) % 360));
    if (!valide(cs, e, rg)) continue;
    const maj = e === 5 ? majAleatoire(r, cs, rg) : undefined;
    if (maj === null) continue;
    const attendu = classer(cs, rg);
    return {
      key: `salleops:${e}:${seed}`,
      skill: SALLEOPS_SKILL,
      echelon: e,
      seed,
      regles: rg,
      contacts: cs,
      tache: e === 1 ? 'prioritaire' : 'classement',
      attendu,
      etapes: etapes(cs, rg),
      ...(maj ? { maj } : {}),
      limitS: LIMITE[e - 1],
      explication: `${e === 1 ? `Prioritaire : ${attendu[0]}.` : `Classement : ${attendu.join(', ')}.`}${maj ? ` Après la mise à jour : ${maj.attendu.join(', ')}.` : ''}${e === 5 ? ' Temps d’arrivée détaillés sous chaque tri.' : ''} Méthode : applique d’abord l’exception, puis la règle principale, puis les départages.`,
    };
  }
  throw new Error(`salleops: échec de génération ${e}:${seed}`);
}

/** Étiquette de l'erreur : quelle règle explique l'ordre donné ? */
export function piegeSo(cs: Contact[], rg: RegleId[], donne: string[]): string | undefined {
  const juste = classer(cs, rg);
  if (memes(donne, juste)) return undefined;
  if (donne.length === 1) {
    const c = cs.find((x) => x.id === donne[0])!;
    const t = cs.find((x) => x.id === juste[0])!;
    if (rg.includes('R4') && t.dist < 5 && c.dist >= 5) return 'structuration-exception';
    return rang(c, rg) === rang(t, rg) ? (rg.includes('R5') ? 'structuration-temps' : 'structuration-distance') : undefined;
  }
  const sans = (id: RegleId) => classer(cs, rg.filter((x) => x !== id));
  if (rg.includes('R4') && memes(donne, sans('R4'))) return 'structuration-exception';
  if (rg.includes('R3') && memes(donne, sans('R3'))) return 'structuration-eloigne';
  if (rg.includes('R5') && memes(donne, classer(cs, [...rg.filter((x) => x !== 'R5'), 'R2']))) return 'structuration-temps';
  const rangs = (o: string[]) => o.map((id) => rang(cs.find((c) => c.id === id)!, rg)).join(',');
  if (rangs(donne) === rangs(juste)) return rg.includes('R5') ? 'structuration-temps' : 'structuration-distance';
  return undefined;
}
