// Journal d'EXEMPLE pour la maquette du tableau de préparation : 35 jours simulés, graine fixe.
// Il ne décrit pas Antoine. Il sert à voir les jauges dans tous leurs états (solide, fragile, aucune, hors appli).

import type { Module, Revision, Tentative } from '../../../src/engine/types';
import { addDays } from '../../../src/lib/day';

export const AUJOURDHUI = '2026-12-15';

interface Profil {
  module: Module;
  skill: string;
  nom: string;
  eopn: string[];
  /** échelon au début, puis à la fin de la période */
  de: number;
  a: number;
  reussite: number;
  /** probabilité d'une séance ce jour-là */
  frequence: number;
  /** dernier jour pratiqué, en jours avant aujourd'hui */
  arret?: number;
  pieges?: string[];
  parSeance?: number;
}

const PROFILS: Profil[] = [
  { module: 'maths', skill: 'mul', nom: 'Multiplications', eopn: ['EOPN-001', 'EOPN-012'], de: 2.4, a: 3.6, reussite: 0.82, frequence: 0.7 },
  { module: 'maths', skill: 'pct', nom: 'Pourcentages', eopn: ['EOPN-001', 'EOPN-012'], de: 2, a: 2.6, reussite: 0.74, frequence: 0.45 },
  {
    module: 'maths',
    skill: 'temps',
    nom: 'Temps de vol',
    eopn: ['EOPN-001', 'EOPN-012'],
    de: 1.8,
    a: 2.2,
    reussite: 0.58,
    frequence: 0.5,
    pieges: ['minutes-centiemes', 'minutes-centiemes', 'oubli-vent'],
  },
  { module: 'instruments', skill: 'alt', nom: 'Altimètre', eopn: ['EOPN-010', 'EOPN-011'], de: 2.6, a: 3.9, reussite: 0.86, frequence: 0.6 },
  { module: 'instruments', skill: 'turn', nom: 'Sens du virage', eopn: ['EOPN-010', 'EOPN-011'], de: 2.2, a: 3.1, reussite: 0.79, frequence: 0.5 },
  {
    module: 'instruments',
    skill: 'pilotage-hud',
    nom: 'Pilotage tête haute',
    eopn: ['EOPN-015', 'EOPN-010'],
    de: 1.4,
    a: 2.3,
    reussite: 0.7,
    frequence: 0.35,
    parSeance: 3,
  },
  { module: 'carte', skill: 'loc', nom: 'Placer une base', eopn: ['EOPN-020'], de: 3, a: 4.3, reussite: 0.88, frequence: 0.4 },
  { module: 'carte', skill: 'dist', nom: 'Estimer une distance', eopn: ['EOPN-001', 'EOPN-012'], de: 2, a: 2.5, reussite: 0.66, frequence: 0.3 },
  { module: 'banque', skill: 'suites-nombres', nom: 'Suites de nombres', eopn: ['EOPN-001'], de: 2.5, a: 3.4, reussite: 0.8, frequence: 0.4 },
  { module: 'banque', skill: 'an-temps', nom: 'Temps verbaux', eopn: ['EOPN-002'], de: 2.6, a: 2.9, reussite: 0.76, frequence: 0.25, arret: 7 },
  { module: 'banque', skill: 'an-vocab', nom: 'Vocabulaire aéronautique', eopn: ['EOPN-002'], de: 2.2, a: 2.4, reussite: 0.72, frequence: 0.2, arret: 7 },
  { module: 'banque', skill: 'multitache', nom: 'Multitâche', eopn: ['EOPN-013'], de: 1.2, a: 1.6, reussite: 0.6, frequence: 0.12, parSeance: 2 },
  {
    module: 'banque',
    skill: 'esc-actualite',
    nom: 'Actualité des escadrons',
    eopn: ['EOPN-020', 'EOPN-017'],
    de: 3.2,
    a: 3.8,
    reussite: 0.84,
    frequence: 0.35,
  },
  {
    module: 'banque',
    skill: 'oral-motivation',
    nom: 'Oral de motivation',
    eopn: ['EOPN-019', 'EOPN-017', 'EOPN-018'],
    de: 2,
    a: 2.6,
    reussite: 0.7,
    frequence: 0.15,
    parSeance: 2,
  },
];

export const NOMS: Record<string, string> = Object.fromEntries(PROFILS.map((p) => [`${p.module}:${p.skill}`, p.nom]));
NOMS['banque:palonnier'] = 'Palonnier';
NOMS['banque:salle-operations'] = 'Salle d’opérations';

/** Ce que l'appli lancerait pour calibrer une épreuve jamais mesurée. */
export const CALIBRAGE: Record<string, string[]> = {
  'EOPN-009': ['banque:palonnier'],
  'EOPN-014': ['banque:salle-operations'],
};

function graine(s: number) {
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

export function journalExemple(): { tentatives: Tentative[]; dues: Revision[] } {
  const r = graine(20261215);
  const out: Tentative[] = [];
  const jours = 35;
  for (let i = jours - 1; i >= 0; i--) {
    const jour = addDays(AUJOURDHUI, -i);
    if (i > 0 && r() < 0.18) continue; // jours sans séance
    const base = Date.UTC(+jour.slice(0, 4), +jour.slice(5, 7) - 1, +jour.slice(8, 10), 18, 0);
    let k = 0;
    for (const p of PROFILS) {
      if (p.arret !== undefined && i < p.arret) continue;
      if (r() > p.frequence) continue;
      const progres = (jours - 1 - i) / (jours - 1);
      const n = p.parSeance ?? 5 + Math.floor(r() * 6);
      for (let j = 0; j < n; j++) {
        const echelon = Math.round((p.de + (p.a - p.de) * progres + (r() - 0.5) * 0.4) * 10) / 10;
        const juste = r() < p.reussite;
        out.push({
          id: `ex-${jour}-${k}`,
          ts: base + k * 20_000,
          module: p.module,
          skill: p.skill,
          itemKey: `${p.skill}:${Math.round(echelon)}:${k}`,
          eopn: p.eopn,
          format: 'saisie',
          echelon: Math.max(1, Math.min(5, echelon)),
          seed: k,
          reponse: '',
          resultat: juste ? 'juste' : 'faux',
          tempsMs: 4000 + Math.round(r() * 6000),
          revision: false,
          piege: !juste && p.pieges ? p.pieges[Math.floor(r() * p.pieges.length)] : undefined,
        });
        k++;
      }
    }
  }
  const due = (module: Module, skill: string, n: number): Revision[] =>
    Array.from({ length: n }, (_, i) => ({
      itemKey: `${skill}:r${i}`,
      module,
      skill,
      echelon: 2,
      seed: i,
      dueDay: addDays(AUJOURDHUI, -i % 2),
      intervalle: 2,
      echecs: 1,
    }));
  return { tentatives: out, dues: [...due('maths', 'temps', 5), ...due('instruments', 'turn', 2)] };
}

/** Libellés des pièges, pour la phrase « Piège récurrent ». */
export const PIEGES: Record<string, string> = {
  'minutes-centiemes': 'lire 1,5 h comme 1 h 50',
  'oubli-vent': 'oublier le vent dans le temps de vol',
};
