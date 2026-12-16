// « Trace ton parcours » (spec du fil 09, 15/12) : les trois parcours publiés par l'AAE, d'après la leçon
// lecon-esc-parcours-formation. Rien n'est inventé : l'hélicoptère n'a qu'une étape officielle sûre (Orange), il n'est pas proposé.

import { BASES } from '../geo/carte-data';
import { makeRng } from '../lib/rng';

export const PARCOURS_SKILL = 'esc-parcours';
export const PARCOURS_NOM = 'Trace ton parcours';

export interface Etape {
  base: string;
  /** Ce qu'on y fait, en une ligne. */
  quoi: string;
  avion: string;
  unite?: string;
  macaron?: boolean;
}

export interface Parcours {
  id: 'transport' | 'chasse' | 'nosa';
  titre: string;
  etapes: Etape[];
  /** Phrase à réciter en 15 s. */
  recit: string;
  sources: string[];
}

export const PARCOURS: Parcours[] = [
  {
    id: 'transport',
    titre: 'Pilote de transport',
    etapes: [
      { base: 'ba701', quoi: 'Formation initiale : théorie, vol à voile, premières heures', avion: 'Cirrus SR20', unite: 'cfami-5-312' },
      { base: 'ba709', quoi: 'Tronc commun d’élève pilote', avion: 'Grob 120', unite: 'eiv-2-12-picardie' },
      { base: 'ba702', quoi: 'École de l’aviation de transport, jusqu’au macaron', avion: 'Xingu', unite: 'eat-319-capitaine-jean-dartigues', macaron: true },
      { base: 'ba123', quoi: 'Escadron de transport 1/61 Touraine', avion: 'A400M', unite: 'et-1-61-touraine' },
    ],
    recit: 'Salon, Cognac, Avord, macaron, Orléans.',
    sources: ['es-aae-parcours-transport-2025', 'es-aae-eat-2026'],
  },
  {
    id: 'chasse',
    titre: 'Pilote de chasse',
    etapes: [
      { base: 'ba709', quoi: 'Tronc commun sur Grob 120, puis École de l’aviation de chasse sur PC-21, jusqu’au macaron', avion: 'Grob 120 puis PC-21', unite: 'eac-315-christian-martell', macaron: true },
      { base: 'ba113', quoi: 'Escadron de chasse 1/4 Gascogne', avion: 'Rafale', unite: 'ec-1-4-gascogne' },
    ],
    recit: 'Cognac, Grob puis PC-21, macaron, Saint-Dizier.',
    sources: ['es-aae-parcours-chasse-2025', 'es-aae-macaronnage-cognac-2025'],
  },
  {
    id: 'nosa',
    titre: 'Navigatrice (NOSA) de Rafale',
    etapes: [
      { base: 'ba701', quoi: 'École de l’air et de l’espace, puis vol sur Cirrus SR22', avion: 'Cirrus SR22' },
      { base: 'ba709', quoi: 'École de l’aviation de chasse, jusqu’au macaron', avion: 'PC-21', unite: 'eac-315-christian-martell', macaron: true },
      { base: 'ba113', quoi: 'Escadron de transformation Rafale 3/4 Aquitaine', avion: 'Rafale', unite: 'etr-3-4-aquitaine' },
    ],
    recit: 'Salon, Cognac, macaron, Saint-Dizier.',
    sources: ['es-aae-parcours-nosa-2025', 'es-aae-macaronnage-cognac-2025'],
  },
];

/** Bases proposées sur la carte, avec ce qui s'y fait vraiment (pour corriger une touche fausse). */
export const ROLE_BASE: Record<string, string> = {
  ba701: 'Salon-de-Provence : formation initiale (CFAMI, Cirrus, planeur) et École de l’air et de l’espace.',
  ba709: 'Cognac : tronc commun sur Grob 120, puis École de l’aviation de chasse sur PC-21.',
  ba702: 'Avord : École de l’aviation de transport (Xingu), pas de chasse.',
  ba115: 'Orange : centre d’instruction des équipages d’hélicoptères (Fennec).',
  ba113: 'Saint-Dizier : Rafale, dont la transformation (ETR 3/4 Aquitaine).',
  ba123: 'Orléans : transport, 61e escadre sur A400M.',
};
export const SOURCES_ROLES = ['es-aae-parcours-transport-2025', 'es-aae-parcours-chasse-2025', 'es-aae-eat-2026', 'es-aae-orange-50ans-2025', 'es-aae-etr-etp-2026'];
export const BASES_CARTE = Object.keys(ROLE_BASE);

const R = 6371;
/** Distance orthodromique entre deux bases (km), statut « calculé ». */
export function distanceKm(a: string, b: string): number {
  const A = BASES.find((x) => x.id === a)!;
  const B = BASES.find((x) => x.id === b)!;
  const r = Math.PI / 180;
  const h = Math.sin(((B.lat - A.lat) * r) / 2) ** 2 + Math.cos(A.lat * r) * Math.cos(B.lat * r) * Math.sin(((B.lon - A.lon) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export interface ParcoursItem {
  key: string;
  echelon: number;
  seed: number;
  p: Parcours;
  /** Échelon 1 : étapes proposées en vrac, à ordonner. */
  vrac: number[] | null;
  macaron: boolean;
  noms: boolean;
  /** Échelon ≥ 4 : choix de l'avion à chaque étape. */
  avions: string[][] | null;
}

export function makeParcours(echelon: number, seed: number, force?: Parcours['id']): ParcoursItem {
  const e = Math.max(1, Math.min(5, Math.round(echelon)));
  const rng = makeRng(seed ^ (e * 0x27d4eb2d));
  const p = (force && PARCOURS.find((x) => x.id === force)) || rng.pick(PARCOURS);
  const tous = [...new Set(PARCOURS.flatMap((x) => x.etapes.map((s) => s.avion)).concat(['Fennec', 'Alphajet', 'A330 Phénix']))];
  const avions =
    e >= 4
      ? p.etapes.map((s) => rng.shuffle([s.avion, ...rng.shuffle(tous.filter((a) => a !== s.avion && !a.includes(s.avion) && !s.avion.includes(a))).slice(0, 2)]))
      : null;
  return {
    key: `${PARCOURS_SKILL}:${p.id}:${e}:${seed}`,
    echelon: e,
    seed,
    p,
    vrac: e === 1 ? rng.shuffle(p.etapes.map((_, i) => i)) : null,
    macaron: e >= 2,
    noms: e <= 2,
    avions,
  };
}
