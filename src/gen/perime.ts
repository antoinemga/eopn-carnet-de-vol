// « Vrai ou périmé ? » (spec du fil 09, 15/12/2026) : le réflexe du jury, « votre information date de quand ? ».
// Une affirmation tirée d'une fiche de révision datée : encore à jour, ou périmée par un changement officiel depuis ?
// Données : 21 changements 2022-2026, tous officiels et sourcés (fil 09), copiés dans src/gen/data/.
// Aucun leurre fabriqué par l'appli : les affirmations « jamais vraies » sont rédigées et relues par le fil 09 (champ leurre),
// chacune contredite par la source du changement lui-même.

import data from './data/changements-2022-2026.json';
import { makeRng } from '../lib/rng';

export const PERIME_SKILL = 'esc-actualite';
/** Date de vérification des données : « aujourd'hui » de l'exercice, jamais la date de l'appareil. */
export const VERIFIE_AU = data.version; // AAAA-MM-JJ

export interface Changement {
  date: string; // AAAA-MM-JJ ou AAAA-MM
  unite: string;
  nature: string;
  avant: string;
  apres: string;
  tolerance: 'jour' | 'mois' | string;
  statut: string;
  sources: string[];
  leurre?: string;
}
export const CHANGEMENTS: Changement[] = data.changements;

/** Natures ouvertes par échelon (spec : 1 sommeil et création ; 2 + appareil ; 3 + code et base ; 4 + le reste). */
const NATURES: Record<number, string[]> = {
  1: ['sommeil', 'creation'],
  2: ['sommeil', 'creation', 'appareil'],
  3: ['sommeil', 'creation', 'appareil', 'code', 'base'],
};
export const naturesDe = (echelon: number): string[] | null => (echelon >= 4 ? null : NATURES[Math.max(1, Math.floor(echelon))]);

export type Cote = 'avant' | 'apres' | 'leurre';
export interface PerimeItem {
  key: string;
  seed: number;
  echelon: number;
  c: Changement;
  index: number;
  cote: Cote;
  affirmation: string;
  /** Mois de la fiche de révision fictive, AAAA-MM. */
  fiche: string;
  attendu: 'a-jour' | 'perime' | 'jamais';
  /** Bonus « dater » après un « Périmé » juste : à l'année (échelon 3-4), au mois (échelon 5). */
  dater: null | 'annee' | 'mois';
}

const mois = (d: string) => {
  const [a, m] = d.split('-').map(Number);
  return a * 12 + (m - 1);
};
const versAm = (n: number) => `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`;
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const moisLisible = (am: string) => `${MOIS[Number(am.slice(5, 7)) - 1]} ${am.slice(0, 4)}`;
export const dateLisible = (d: string) => (d.length > 7 ? `${Number(d.slice(8, 10))} ${moisLisible(d.slice(0, 7))}` : moisLisible(d));

export function makePerime(echelon: number, seed: number): PerimeItem {
  const r = makeRng(seed);
  const e = Math.max(1, Math.min(5, Math.floor(echelon)));
  const natures = naturesDe(e);
  const pool = CHANGEMENTS.map((c, i) => ({ c, i })).filter(({ c }) => !natures || natures.includes(c.nature));
  const { c, i } = r.pick(pool);
  const x = r.next();
  const cote: Cote = c.leurre && x < 0.3 ? 'leurre' : x < 0.65 ? 'avant' : 'apres';
  const m = mois(c.date);
  const fin = mois(VERIFIE_AU);
  // Fiche d'avant : écrite dans les deux ans qui précèdent le changement ; fiche d'après : entre le changement et aujourd'hui.
  // Leurre : fiche de n'importe quand, l'affirmation n'a jamais été vraie.
  const fiche =
    cote === 'avant' ? r.int(Math.max(mois('2021-09'), m - 24), m - 1) : cote === 'apres' ? r.int(Math.min(m + 1, fin), fin) : r.int(mois('2021-09'), fin);
  return {
    key: `esc-perime:${i}:${cote}:${seed}`,
    seed,
    echelon: e,
    c,
    index: i,
    cote,
    affirmation: cote === 'avant' ? c.avant : cote === 'apres' ? c.apres : c.leurre!,
    fiche: versAm(fiche),
    attendu: cote === 'avant' ? 'perime' : cote === 'apres' ? 'a-jour' : 'jamais',
    dater: cote === 'avant' && e >= 3 ? (e >= 5 && c.date.length >= 7 ? 'mois' : 'annee') : null,
  };
}

/** Étiquette du piège quand la réponse est fausse. */
export const piegePerime = (it: PerimeItem, reponse: string): string =>
  it.attendu === 'jamais' ? 'leurre-cru' : reponse === 'jamais' ? 'jamais-a-tort' : it.attendu === 'perime' ? 'info-perimee' : 'sur-correction';

/** Position (0 à 1) d'une date AAAA-MM(-JJ) sur la frise qui va de la fiche à aujourd'hui (bornes élargies au changement). */
export function frise(it: PerimeItem): { debut: number; fin: number; pos: (d: string) => number } {
  const jour = (d: string) => mois(d) + (d.length > 7 ? (Number(d.slice(8, 10)) - 1) / 31 : 0.5);
  const a = Math.min(jour(it.fiche), jour(it.c.date)) - 1;
  const b = jour(VERIFIE_AU) + 0.5;
  return { debut: a, fin: b, pos: (d) => (jour(d) - a) / (b - a) };
}
