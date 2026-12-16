// Schéma v1 du journal. Toute modification de forme incrémente SCHEMA_VERSION
// et ajoute une migration dans engine/state.ts.

export const SCHEMA_VERSION = 1;

/**
 * Module de progression. « banque » regroupe les items livrés en contenu (content/),
 * suivis par compétence comme les générateurs.
 */
export type Module = 'maths' | 'instruments' | 'carte' | 'banque';
export const MODULES: Module[] = ['maths', 'instruments', 'carte', 'banque'];
export type Contexte = 'mission' | 'libre' | 'revanche' | 'blanc';
export type Resultat = 'juste' | 'faux';

/** Une tentative : une réponse à un item. Jamais modifiée après écriture. */
export interface Tentative {
  id: string;
  ts: number; // horodatage UTC en millisecondes
  module: Module;
  skill: string; // compétence (ex. « mul », « alt »)
  itemKey: string; // identifiant rejouable de l'item (générateur + échelon + graine)
  eopn: string[]; // épreuves servies
  format: Format;
  echelon: number;
  seed: number;
  reponse: string;
  resultat: Resultat;
  tempsMs: number;
  revision: boolean; // vrai si l'item venait de la file de révision
  // Champs facultatifs ajoutés sans changer de version : un journal ancien reste valide.
  confiance?: Confiance; // déclarée avant la correction
  piege?: string; // étiquette de l'erreur commise (leurre choisi), pour repérer les erreurs récurrentes
  ecart?: number; // réponse continue (carte, estimation) : écart dans l'unité de l'item
  auto?: { coches: number; total: number }; // oral : auto-évaluation sur la grille
  /** Sprint chronométré (codage, barrage…) : une tentative résume le sprint ; l'échelon suit ses seuils, pas l'escalier. */
  sprint?: { tentes: number; justes: number; debit: number; monte: boolean; descend: boolean };
}

/** Formats de réponse : ceux des générateurs, puis ceux des banques de contenu (src/content/schema.ts). */
export type Format =
  | 'saisie'
  | 'qcm'
  | 'multi'
  | 'vrai-faux'
  | 'nombre'
  | 'trous'
  | 'erreur'
  | 'reperer'
  | 'association'
  | 'ordre'
  | 'carte'
  | 'lecture'
  | 'oral'
  | 'sprint';

export type Confiance = 'sur' | 'hesitant' | 'hasard';

/** Une séance : un document, écrit par un seul appareil, figé à la clôture. */
export interface Seance {
  id: string;
  schema: number;
  debut: number;
  fin: number | null;
  jour: string; // jour local AAAA-MM-JJ (fin de journée à 4 h)
  tz: number; // décalage local en minutes
  appareil: string;
  contexte: Contexte;
  duree: 8 | 15 | 25 | null; // durée choisie au briefing, pour une mission
  tentatives: Tentative[];
}

/** État d'une compétence, recalculable à partir du journal. */
export interface SkillState {
  echelon: number; // 1 à 5, valeur continue (escalier visant environ 80 % de réussite)
  n: number;
  justes: number;
  recent: Resultat[]; // 20 dernières
  temps: number[]; // 20 derniers temps de réponse justes, en ms
  dernierJour: string | null;
}

/** Item à revoir : une erreur reprogrammée en jours réels. */
export interface Revision {
  itemKey: string;
  module: Module;
  skill: string;
  echelon: number;
  seed: number;
  dueDay: string;
  intervalle: number; // en jours
  echecs: number;
}

/** Instantané d'état d'un module, cache recalculable, jamais une source de vérité. */
export interface Etat {
  module: Module;
  schema: number;
  seances: string[]; // séances déjà intégrées (filigrane)
  skills: Record<string, SkillState>;
  revisions: Record<string, Revision>;
  jours: string[]; // jours locaux avec au moins une tentative dans ce module
}

export interface Reglages {
  theme: 'nuit' | 'jour';
  dureeDefaut: 8 | 15 | 25;
  dernierExport: number | null;
}

export const DEFAULT_REGLAGES: Reglages = { theme: 'nuit', dureeDefaut: 15, dernierExport: null };
