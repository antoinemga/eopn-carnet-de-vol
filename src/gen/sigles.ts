// « Décodeur de sigles » (spec du fil 09, 15/12) : un sigle de l'AAE, une lettre à la fois.
// Source de vérité : content/escadrons/glossaire.json (ids sigle-*). Le développement est lu dans la définition
// (avant les deux-points) et aligné lettre par lettre ; un sigle qui ne s'aligne pas n'est pas proposé.

import type { TTerme, TUnite } from '../content/schema';
import { makeRng, type Rng } from '../lib/rng';

export const SIGLES_SKILL = 'esc-sigles';
export const SIGLES_NOM = 'Décodeur de sigles';
export const SERIE = 10;

export interface Sens {
  /** Mot attendu sous chaque lettre, tel qu'écrit dans le glossaire. */
  mots: string[];
  /** Développement complet (« escadron de ravitaillement en vol et de transport stratégique »). */
  developpe: string;
  /** Unité donnée en exemple (id), quand le glossaire en cite une. */
  unite?: string;
}

export interface Sigle {
  id: string;
  sigle: string;
  sens: Sens[];
  definition: string;
  utile?: string;
  sources: string[];
}

const VIDES = new Set(['de', 'des', 'du', 'en', 'et', 'la', 'le', 'les', 'au', 'aux', 'à', 'pour', 'sur']);
/** Sigles jamais proposés : sens non établi par une source officielle lue (spec du fil 09). */
const EXCLUS = new Set(['ETD']);

export const initiale = (mot: string) =>
  mot
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .charAt(0)
    .toUpperCase();
const nu = (mot: string) => mot.replace(/^[ldLD][’']/, '').replace(/[,;.()«»]/g, '');
const cle = (mot: string) => nu(mot).toLowerCase();

/** Aligne les lettres du sigle sur les mots pleins du développement ; null si une lettre ne trouve pas son mot. */
export function aligner(sigle: string, texte: string): Sens | null {
  const brut = texte.trim().split(/\s+/);
  const mots: string[] = [];
  let i = 0;
  let fin = -1;
  for (const lettre of sigle) {
    while (i < brut.length && VIDES.has(cle(brut[i]))) i++;
    if (i >= brut.length) return null;
    const m = nu(brut[i]);
    if (!m || initiale(m) !== lettre) return null;
    mots.push(m);
    fin = i;
    i++;
  }
  const developpe = brut
    .slice(0, fin + 1)
    .join(' ')
    .replace(/[,;]$/, '');
  return { mots, developpe: developpe.charAt(0).toLowerCase() + developpe.slice(1) };
}

/** Unité citée en exemple : désignation n/m de la définition, sinon première unité active qui porte le sigle, sinon « Ne escadre ». */
function exemple(sigle: string, texte: string, unites: TUnite[]): string | undefined {
  const nm = texte.match(/(\d+\/\d+)/);
  if (nm) {
    const u = unites.find((x) => new RegExp(`(^|\\s)${nm[1]}(\\s|$)`).test(x.designation));
    if (u) return u.id;
  }
  const porte = unites.filter((x) => x.designation.startsWith(`${sigle} `));
  const actif = porte.find((x) => (x.etat ?? 'actif') === 'actif') ?? porte[0];
  if (actif) return actif.id;
  const esc = texte.match(/(\d+)e escadre/);
  if (esc) return unites.find((x) => x.designation.startsWith(`${esc[1]}e escadre`))?.id;
  return undefined;
}

export function lireSigles(termes: TTerme[], unites: TUnite[]): Sigle[] {
  const out: Sigle[] = [];
  for (const t of termes) {
    if (!t.id.startsWith('sigle-') || !/^[A-Z]{2,6}$/.test(t.terme) || EXCLUS.has(t.terme)) continue;
    const sens: Sens[] = [];
    // Sigle à plusieurs sens : « développement » pour le n/m …
    for (const m of t.definition.matchAll(/«\s*([^»]+?)\s*»\s*pour (?:le |la |l’|l')?(\d+\/\d+)/g)) {
      const s = aligner(t.terme, m[1]);
      if (s) sens.push({ ...s, unite: exemple(t.terme, m[2], unites) });
    }
    if (!sens.length) {
      const tete = t.definition.split(/\s*[:.]\s/)[0];
      const s = aligner(t.terme, tete);
      if (s) sens.push({ ...s, unite: exemple(t.terme, t.definition, unites) });
    }
    if (sens.length) out.push({ id: t.id, sigle: t.terme, sens, definition: t.definition, utile: t.utile, sources: t.sources });
  }
  return out;
}

/** Mots plausibles par initiale, pour les leurres (complétés par les mots des autres sigles). */
const LEURRES: Record<string, string[]> = {
  A: ['attaque', 'aérienne', 'aéroporté', 'aviation', 'appui', 'alerte', 'arme'],
  C: ['chasse', 'contrôle', 'centre', 'commandement', 'combat', 'coordination', 'cible'],
  D: ['drones', 'détection', 'défense', 'détachement', 'dissuasion'],
  E: ['escadron', 'escadre', 'école', 'électronique', 'expérimentation', 'équipages', 'entraînement', 'essais'],
  F: ['formation', 'forces', 'flotte'],
  G: ['groupe', 'guerre', 'groupement'],
  H: ['hélicoptères', 'haute', 'hydravions'],
  I: ['instruction', 'initiale', 'intervention', 'interception'],
  M: ['militaire', 'mobile', 'maintenance', 'manœuvre'],
  O: ['opérationnelle', 'opérations', 'observation', 'outre-mer'],
  P: ['Phénix', 'protection', 'patrouille', 'projection'],
  R: ['ravitaillement', 'reconnaissance', 'recherche', 'Rafale', 'renseignement', 'régiment'],
  S: ['stratégique', 'surveillance', 'spéciales', 'sauvetage', 'soutien'],
  T: ['transport', 'transformation', 'transition', 'tactique', 'tir'],
  V: ['vol', 'voilure', 'veille', 'vecteurs'],
};

const NOMS_PROPRES = new Set(['Rafale', 'Phénix']);
export const affiche = (m: string) => (NOMS_PROPRES.has(m) ? m : m.toLowerCase());

export interface LettreItem {
  lettre: string;
  bon: string;
  tuiles: string[];
}

export interface SigleItem {
  key: string;
  echelon: number;
  seed: number;
  s: Sigle;
  sens: Sens;
  lettres: LettreItem[];
  /** Échelon 4-5 : une seule réserve de tuiles pour tout le sigle. */
  melange: string[] | null;
  /** Question de suite (EDCA : « 36, numéro de quoi ? »). */
  suite?: { question: string; choix: string[]; bon: string };
}

/** Les sigles d'usage courant, tirés aux premiers échelons. */
const COURANTS = ['EC', 'ET', 'EH', 'ED', 'ER', 'ETR', 'ERVTS', 'EIV', 'EAC', 'EAT', 'CIEH', 'GC'];

export function piocheDe(tous: Sigle[], e: number): Sigle[] {
  if (e === 1) return tous.filter((s) => COURANTS.includes(s.sigle));
  if (e === 2) return tous.filter((s) => s.sigle.length <= 4);
  return tous;
}

function leurres(rng: Rng, lettre: string, bon: string, pool: Map<string, string[]>, interdits: Set<string>, n: number): string[] {
  const vus = new Set<string>();
  const cands = [...(pool.get(lettre) ?? []), ...(LEURRES[lettre] ?? [])].filter((m) => {
    const k = m.toLowerCase();
    if (vus.has(k) || k === bon.toLowerCase() || interdits.has(k)) return false;
    vus.add(k);
    return true;
  });
  return rng.shuffle(cands).slice(0, n);
}

export function makeSigle(tous: Sigle[], echelon: number, seed: number, force?: string): SigleItem {
  const e = Math.max(1, Math.min(5, Math.round(echelon)));
  const rng = makeRng(seed ^ (e * 0x85ebca6b));
  const pioche = piocheDe(tous, e);
  const s = (force ? tous.find((x) => x.sigle === force) : undefined) ?? rng.pick(pioche.length ? pioche : tous);
  const sens = rng.pick(s.sens);
  // Mots de tous les sigles, par initiale, pour des leurres vraisemblables.
  const pool = new Map<string, string[]>();
  for (const x of tous) for (const v of x.sens) for (const m of v.mots) pool.set(initiale(m), [...(pool.get(initiale(m)) ?? []), affiche(m)]);
  // Un mot juste ailleurs dans le même sigle n'est jamais un leurre (ex. les deux E d'ECE).
  const justes = new Set(sens.mots.map((m) => m.toLowerCase()));
  const lettres: LettreItem[] = sens.mots.map((bon, k) => {
    const lettre = s.sigle[k];
    const autres = new Set([...justes].filter((m) => m !== bon.toLowerCase()));
    // Accord : « stratégique » (escadron) contre « stratégiques » (escadre), piège seulement à l'échelon 5.
    if (/^stratégiques?$/i.test(bon)) for (const v of ['stratégique', 'stratégiques']) if (e < 5) autres.add(v);
    const l = leurres(rng, lettre, bon, pool, autres, 2);
    if (e === 5 && /^stratégiques?$/i.test(bon)) {
      const v = bon.toLowerCase() === 'stratégique' ? 'stratégiques' : 'stratégique';
      if (!l.includes(v)) l[0] = v;
    }
    return { lettre, bon, tuiles: rng.shuffle([bon, ...l]) };
  });
  const melange = e >= 4 ? rng.shuffle(lettres.flatMap((l) => [l.bon, l.tuiles.find((t) => t !== l.bon)!])) : null;
  const suite = s.sigle === 'EDCA' ? { question: '« 36e EDCA Berry » : 36, numéro de quoi ?', choix: rng.shuffle(['de l’escadron', 'de l’escadre', 'de la base aérienne']), bon: 'de l’escadron' } : undefined;
  return { key: `esc-sigles:${s.sigle}:${e}:${seed}`, echelon: e, seed, s, sens, lettres, melange, suite };
}

/** Comparaison d'un mot choisi au mot attendu (casse ignorée). */
export const memeMot = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
