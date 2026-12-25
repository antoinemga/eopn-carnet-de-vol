// « Diagnostic de panne » (inst-pannes, spec du fil 08, 15/12/2026) : un tableau qui vit, une panne du circuit
// Pitot-statique ou de la dépression, et la question « quelle panne ? ». Approximation d'entraînement, pas une épreuve.
// Comportements : FAA PHAK chap. 8 (ep-faa-phak-ch8). Formules : atmosphère type, recalculées ici.
// Le vol est joué en accéléré (×8) : un changement d'altitude de 800 ft et plus tient en 12 à 25 s, avec un variomètre
// qui reste dans son échelle (±2 000 ft/min). Tout est précalculé image par image : rejouable à partir de la graine.

import type { FlightState } from './instruments';
import { makeRng } from '../lib/rng';

export const PANNES_SKILL = 'inst-pannes';
export const PANNES = { nom: 'Diagnostic de panne', eopn: ['EOPN-011', 'EOPN-020'] };
export const ACCELERE = 8; // secondes de vol par seconde affichée
export const IPS = 30; // images par seconde du précalcul

// ---------- Atmosphère type ----------
export const ps = (h: number) => 1013.25 * (1 - 6.8756e-6 * h) ** 5.2559; // hPa
export const altDe = (p: number) => (1 - (p / 1013.25) ** (1 / 5.2559)) / 6.8756e-6; // ft
export const qc = (cas: number) => 1013.25 * ((1 + 0.2 * (cas / 661.47) ** 2) ** 3.5 - 1); // hPa
export const casDe = (q: number) => (q <= 0 ? 0 : 661.47 * Math.sqrt(5 * ((q / 1013.25 + 1) ** (2 / 7) - 1))); // kt

export type PanneId = 'pitot-purge-libre' | 'pitot-purge-bouches' | 'statique-bouchee' | 'statique-secours' | 'depression-faible' | 'aucune';
export type Scenario = 'palier' | 'acceleration' | 'montee' | 'descente';

export const NOMS_SCENARIOS: Record<Scenario, string> = { palier: 'palier', acceleration: 'accélération en palier', montee: 'montée', descente: 'descente' };

export const NOMS_PANNES: Record<PanneId, string> = {
  'pitot-purge-libre': 'Prise Pitot bouchée, purge libre',
  'pitot-purge-bouches': 'Prise Pitot et purge bouchées',
  'statique-bouchee': 'Prise statique bouchée',
  'statique-secours': 'Passage sur la prise statique de secours',
  'depression-faible': 'Dépression insuffisante (gyroscopes)',
  aucune: 'Aucune panne',
};
export const CAUSES: Record<PanneId, string> = {
  'pitot-purge-libre':
    'La prise Pitot est bouchée mais son trou de purge reste ouvert : la pression totale s’échappe et retombe à la pression statique. L’anémomètre tombe à zéro ; l’altimètre et le variomètre, branchés sur la statique seule, restent justes.',
  'pitot-purge-bouches':
    'Prise Pitot et purge bouchées : la pression totale est piégée. L’anémomètre se comporte comme un altimètre : il monte en montée, descend en descente, et ne bouge plus si la vitesse change en palier. Altimètre et variomètre restent justes.',
  'statique-bouchee':
    'La prise statique est bouchée : la pression reste celle de l’altitude du blocage. L’altimètre se fige, le variomètre revient à zéro, et l’anémomètre se trompe : trop faible au-dessus de cette altitude, trop fort au-dessous.',
  'statique-secours':
    'La prise statique de secours, souvent dans la cabine, lit une pression un peu plus basse : altimètre et anémomètre lisent un peu trop haut, et le variomètre marque un bref pic de montée. Valeurs illustratives : l’écart réel est dans le manuel de vol de chaque avion.',
  'depression-faible':
    'La dépression est insuffisante : les gyroscopes de l’horizon et du conservateur de cap ralentissent. L’horizon dérive et le cap tourne alors que l’avion vole droit. L’indicateur de virage, électrique, reste juste : c’est lui qu’il faut croire, avec l’altimètre et le variomètre.',
  aucune: 'Aucune panne : les six cadrans racontent le même vol.',
};
/** Panne « jumelle » (même circuit, effet voisin) : toujours parmi les choix. */
const JUMELLE: Record<PanneId, PanneId> = {
  'pitot-purge-libre': 'pitot-purge-bouches',
  'pitot-purge-bouches': 'pitot-purge-libre',
  'statique-bouchee': 'statique-secours',
  'statique-secours': 'statique-bouchee',
  'depression-faible': 'aucune',
  aucune: 'depression-faible',
};
const CIRCUIT: Record<PanneId, 'pitot' | 'statique' | 'gyro' | 'aucun'> = {
  'pitot-purge-libre': 'pitot',
  'pitot-purge-bouches': 'pitot',
  'statique-bouchee': 'statique',
  'statique-secours': 'statique',
  'depression-faible': 'gyro',
  aucune: 'aucun',
};

interface Regle {
  pannes: PanneId[];
  choix: number;
  duree: number; // s affichées
  injection: [number, number] | null; // s affichées ; null = au départ
}
const ECHELONS: Record<number, Regle> = {
  1: { pannes: ['pitot-purge-libre', 'statique-bouchee'], choix: 4, duree: 25, injection: null },
  2: { pannes: ['pitot-purge-libre', 'statique-bouchee', 'pitot-purge-bouches'], choix: 4, duree: 20, injection: null },
  3: { pannes: ['pitot-purge-libre', 'statique-bouchee', 'pitot-purge-bouches', 'aucune', 'statique-secours'], choix: 5, duree: 18, injection: null },
  4: { pannes: ['pitot-purge-libre', 'statique-bouchee', 'pitot-purge-bouches', 'aucune', 'statique-secours', 'depression-faible'], choix: 6, duree: 15, injection: [3, 8] },
  5: { pannes: ['pitot-purge-libre', 'statique-bouchee', 'pitot-purge-bouches', 'aucune', 'statique-secours', 'depression-faible'], choix: 6, duree: 12, injection: [2, 6] },
};

/** Scénarios où chaque panne se voit : une panne qu'aucun cadran ne trahit n'est jamais tirée. */
const DISCERNABLE: Record<PanneId, Scenario[]> = {
  'pitot-purge-libre': ['palier', 'acceleration', 'montee', 'descente'],
  // en palier accéléré, rien d'autre que l'anémomètre ne montre l'accélération : indiscernable sur ces six cadrans
  'pitot-purge-bouches': ['montee', 'descente'],
  'statique-bouchee': ['montee', 'descente'],
  'statique-secours': ['palier', 'montee', 'descente'],
  'depression-faible': ['palier', 'montee', 'descente'],
  aucune: ['palier', 'acceleration', 'montee', 'descente'],
};

export interface Image {
  vrai: FlightState;
  affiche: { asi: FlightState; alt: FlightState; vsi: FlightState; ai: FlightState; hdg: FlightState; tc: FlightState };
}
export interface PanneItem {
  key: string;
  seed: number;
  echelon: number;
  panne: PanneId;
  scenario: Scenario;
  /** Seconde affichée de l'injection. */
  injection: number;
  duree: number;
  images: Image[];
  choix: PanneId[];
  /** Cadrans faux, pour la correction (courbes vraie et affichée). */
  faux: ('asi' | 'alt' | 'vsi' | 'ai' | 'hdg')[];
}

export function makePanne(echelon: number, seed: number): PanneItem {
  const r = makeRng(seed);
  const e = Math.max(1, Math.min(5, Math.floor(echelon)));
  const R = ECHELONS[e];
  const panne = r.pick(R.pannes);
  const scenario = r.pick(DISCERNABLE[panne]);
  // statique de secours : la bascule se voit en vol, jamais au départ ; dépression : au moins 8 s visibles après l'injection
  let inj = R.injection ? r.int(R.injection[0] * 10, R.injection[1] * 10) / 10 : 0;
  if (panne === 'statique-secours' && inj === 0) inj = Math.round(R.duree * (0.25 + 0.15 * r.next()) * 10) / 10;
  if (panne === 'depression-faible') inj = Math.min(inj, R.duree - 8);
  const images = simuler(panne, scenario, R.duree, inj, r.next);
  const choix = choisir(panne, R.choix, r.shuffle);
  const faux = (['asi', 'alt', 'vsi', 'ai', 'hdg'] as const).filter((k) => images.some((im) => ecart(im, k) > SEUIL[k]));
  return { key: `inst-pannes:${panne}:${scenario}:${seed}`, seed, echelon: e, panne, scenario, injection: inj, duree: R.duree, images, choix, faux };
}

const SEUIL = { asi: 3, alt: 25, vsi: 150, ai: 3, hdg: 3 };
export function ecart(im: Image, k: 'asi' | 'alt' | 'vsi' | 'ai' | 'hdg'): number {
  const v = im.vrai;
  const a = im.affiche[k];
  if (k === 'asi') return Math.abs(a.spd - v.spd);
  if (k === 'alt') return Math.abs(a.alt - v.alt);
  if (k === 'vsi') return Math.abs(a.vs - v.vs);
  if (k === 'ai') return Math.max(Math.abs(a.bank - v.bank), Math.abs(a.pitch - v.pitch));
  return Math.abs(((a.hdg - v.hdg + 540) % 360) - 180);
}

function choisir(bonne: PanneId, n: number, shuffle: <T>(a: readonly T[]) => T[]): PanneId[] {
  const toutes = Object.keys(NOMS_PANNES) as PanneId[];
  const autreCircuit = shuffle(toutes.filter((p) => CIRCUIT[p] !== CIRCUIT[bonne] && p !== JUMELLE[bonne] && p !== 'aucune'));
  const out: PanneId[] = [bonne, JUMELLE[bonne], autreCircuit[0]];
  for (const p of shuffle(toutes)) if (out.length < n && !out.includes(p)) out.push(p);
  return shuffle(out.slice(0, n));
}

/** Le vol image par image : état vrai, puis ce que chaque cadran affiche selon la panne. */
export function simuler(panne: PanneId, scenario: Scenario, duree: number, injection: number, alea: () => number): Image[] {
  const n = Math.round(duree * IPS) + 1;
  const dtVol = ACCELERE / IPS; // s de vol par image
  const hdg0 = Math.round(alea() * 36) * 10;
  const h0 = scenario === 'descente' ? 5000 + Math.round(alea() * 20) * 100 : 2500 + Math.round(alea() * 20) * 100;
  const vz = scenario === 'montee' ? 700 + Math.round(alea() * 4) * 50 : scenario === 'descente' ? -(700 + Math.round(alea() * 4) * 50) : 0; // ft/min
  const v0 = scenario === 'montee' ? 85 + Math.round(alea() * 3) * 5 : scenario === 'descente' ? 110 + Math.round(alea() * 3) * 5 : scenario === 'acceleration' ? 90 : 105 + Math.round(alea() * 3) * 5;
  const dv = scenario === 'acceleration' ? 30 + Math.round(alea() * 2) * 5 : 0;
  const pitch = scenario === 'montee' ? 7 : scenario === 'descente' ? -4 : scenario === 'acceleration' ? 0 : 2;
  const derBank = (alea() < 0.5 ? -1 : 1) * (0.5 + alea()); // °/s affichée
  const derHdg = (alea() < 0.5 ? -1 : 1) * (2 + 2 * alea());
  const out: Image[] = [];
  let vsiAff = vz;
  let vsiPanne = vz;
  let bloque: { pt: number; ps: number; h: number } | null = null;
  for (let i = 0; i < n; i++) {
    const t = i / IPS; // s affichée
    const tv = t * ACCELERE; // s de vol
    const h = h0 + (vz * tv) / 60;
    const cas = v0 + (dv ? Math.min(1, t / (duree * 0.6)) * dv : 0);
    const vrai: FlightState = { alt: h, spd: cas, hdg: hdg0, vs: vz, bank: 0, pitch: scenario === 'acceleration' ? pitch - Math.min(1, t / (duree * 0.6)) : pitch };
    // variomètre normal : retard du premier ordre, constante 2 s de vol
    vsiAff += (vz - vsiAff) * (1 - Math.exp(-dtVol / 2));
    const actif = panne !== 'aucune' && t >= injection;
    if (actif && !bloque) bloque = { pt: ps(h) + qc(cas), ps: ps(h), h };
    const depuis = actif ? t - injection : 0; // s affichées
    const base: FlightState = { ...vrai, vs: vsiAff };
    const asi = { ...base };
    const alt = { ...base };
    const vsi = { ...base };
    const ai = { ...base };
    const hd = { ...base };
    if (actif && bloque) {
      if (panne === 'pitot-purge-libre') {
        // la pression totale fuit par la purge et rejoint la statique en 5 s de vol environ
        asi.spd = casDe(qc(cas) * Math.max(0, 1 - (depuis * ACCELERE) / 5));
      } else if (panne === 'pitot-purge-bouches') {
        asi.spd = casDe(bloque.pt - ps(h));
      } else if (panne === 'statique-bouchee') {
        asi.spd = casDe(ps(h) + qc(cas) - bloque.ps);
        alt.alt = bloque.h;
        vsiPanne += (0 - vsiPanne) * (1 - Math.exp(-dtVol / 0.7)); // revient à 0 en environ 2 s de vol
        vsi.vs = vsiPanne;
      } else if (panne === 'statique-secours') {
        const psLu = ps(h) - 1.5;
        asi.spd = casDe(ps(h) + qc(cas) - psLu);
        alt.alt = altDe(psLu);
        // pic de montée bref (+300 ft/min) qui revient à la valeur vraie ; montré sur 1,5 s affichée pour rester visible
        vsi.vs = vsiAff + 300 * Math.exp(-depuis / 0.5);
      } else if (panne === 'depression-faible') {
        ai.bank = derBank * depuis;
        ai.pitch = out.length ? out[Math.max(0, Math.round(injection * IPS))]?.vrai.pitch ?? vrai.pitch : vrai.pitch;
        hd.hdg = (((hdg0 + derHdg * depuis) % 360) + 360) % 360;
      }
    } else vsiPanne = vsiAff;
    out.push({ vrai, affiche: { asi, alt, vsi, ai, hdg: hd, tc: { ...base } } });
  }
  return out;
}

/** Étiquette du piège (spec) quand la réponse est fausse. */
export function piegePanne(bonne: PanneId, choisie: PanneId): string {
  if (CIRCUIT[bonne] === 'pitot' && CIRCUIT[choisie] === 'pitot') return 'pannes-confondues';
  if (bonne === 'depression-faible') return 'fixation';
  if ((CIRCUIT[bonne] === 'pitot' && CIRCUIT[choisie] === 'statique') || (CIRCUIT[bonne] === 'statique' && CIRCUIT[choisie] === 'pitot')) return 'pitot-statique-inverses';
  return 'panne-confondue';
}
