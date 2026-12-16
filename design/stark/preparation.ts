// Tableau de préparation : calcul pur, sans React, à copier tel quel dans src/engine/preparation.ts.
// Entrée : le journal (tentatives) et les révisions dues. Sortie : une jauge par épreuve du référentiel EOPN.
// Tout est déterministe et explicable : aucune IA, aucun chiffre qui ne se recalcule pas depuis le journal.

import type { Module, Revision, Tentative } from '../../src/engine/types';
import { addDays, daysBetween, localDay } from '../../src/lib/day';

/* ---------- Référentiel (doc « Référentiel officiel des sélections EOPN », vérifié le 10/12/2026) ---------- */

export type Phase = 'preselection' | 'cssa' | 'transverse';
export const PHASES: { id: Phase; titre: string; lieu: string }[] = [
  { id: 'preselection', titre: 'Présélection', lieu: 'TAMI-C, anglais, sport, motivation' },
  { id: 'cssa', titre: 'CSSA', lieu: 'BA 705 Tours · 4 jours' },
  { id: 'transverse', titre: 'Culture', lieu: 'pour les entretiens' },
];

export interface EpreuveRef {
  id: string; // EOPN-0xx
  court: string; // libellé de jauge, 14 caractères au plus
  nom: string;
  phase: Phase;
  statut: 'officiel' | 'secondaire';
  /** « appli » : l'appli propose un entraînement approché ; « hors-appli » : se prépare ailleurs (sport, groupe). */
  suivi: 'appli' | 'hors-appli';
  /** Seuil rapporté, affiché comme repère, jamais comme verdict. */
  seuil?: { texte: string; statut: 'officiel' | 'secondaire' };
  /** Format, en une ligne, d'après le référentiel (colonne « format ») ; ce qui n'est que rapporté le dit. */
  format?: string;
}

/** Une ligne de format par épreuve, reprise du référentiel vérifié le 10/12/2026. */
export const FORMATS: Record<string, string> = {
  'EOPN-001': 'Sur ordinateur, 6 tests : raisonnement, spatial, arithmétique, verbal, attention, vitesse de codage. Contenu exact non publié.',
  'EOPN-002': 'QCM sur ordinateur, 150 questions en 55 min ; rattrapage possible.',
  'EOPN-004': 'Navette de 20 m, paliers d’une minute.',
  'EOPN-005': 'Tractions en pronation, menton au-dessus de la barre (hommes) ; poulie haute (femmes).',
  'EOPN-006': 'Dos au mur, jambes à 90°, sans les mains ; 4 min au plus.',
  'EOPN-009': 'Coordination jambes et stimuli visuels. Ses résultats orientent vers pilote, navigateur ou pilote à distance.',
  'EOPN-010': 'CSSA, jours 1-2 : interpréter l’attitude de l’avion à partir des instruments.',
  'EOPN-011': 'CSSA, jours 1-2 : repérer vite des indications d’instruments.',
  'EOPN-012': 'CSSA, jours 1-2 : problèmes arithmétiques. « 25 questions en 40 min » n’est que rapporté.',
  'EOPN-013': 'CSSA, jours 1-2 : attention en multitâche.',
  'EOPN-014': 'CSSA, jours 1-2 : structurer rapidement des informations.',
  'EOPN-015': 'SECPIL : 20 min sur un appareil spécifique, éliminatoire.',
  'EOPN-016': 'Même jour que le SECPIL ; au moins 4 candidats, sinon report.',
  'EOPN-017': 'Jury de deux pilotes ou navigateurs : motivation et aptitude au métier.',
  'EOPN-018': 'Entretien individuel avec un officier psychologue du CERPAir.',
  'EOPN-019': 'Présentation d’environ 5 min, puis questions.',
  'EOPN-020': 'Absent des pages officielles ; cité par plusieurs préparateurs. Sert les entretiens.',
};

/**
 * Les 20 identifiants sont définitifs. EOPN-003 (seuil d'anglais), 007 (seuil sportif) et 008 (personnalité)
 * ne sont pas des épreuves qui s'entraînent : 003 et 007 deviennent des repères sur 002 et sur le sport, 008 n'a pas de jauge.
 */
export const EPREUVES_REF: EpreuveRef[] = [
  { id: 'EOPN-001', court: 'TAMI-C', nom: 'Tests psychotechniques TAMI-C (6 tests)', phase: 'preselection', statut: 'officiel', suivi: 'appli' },
  {
    id: 'EOPN-002',
    court: 'Anglais',
    nom: 'Anglais, test de Chambéry (150 QCM, 55 min)',
    phase: 'preselection',
    statut: 'officiel',
    suivi: 'appli',
    seuil: { texte: '75/150 éliminatoire, selon une FAQ de préparateur (EOPN-003)', statut: 'secondaire' },
  },
  { id: 'EOPN-004', court: 'Luc Léger', nom: 'Course navette Luc Léger', phase: 'preselection', statut: 'officiel', suivi: 'hors-appli' },
  { id: 'EOPN-005', court: 'Tractions', nom: 'Tractions (hommes) / poulie haute (femmes)', phase: 'preselection', statut: 'officiel', suivi: 'hors-appli' },
  {
    id: 'EOPN-006',
    court: 'Killy',
    nom: 'Test Killy (la chaise)',
    phase: 'preselection',
    statut: 'officiel',
    suivi: 'hors-appli',
    seuil: { texte: '5/20 au total, aucune épreuve sous 1/20, selon une FAQ de préparateur (EOPN-007)', statut: 'secondaire' },
  },
  { id: 'EOPN-019', court: 'Motivation', nom: 'Entretien de motivation (présélection)', phase: 'preselection', statut: 'officiel', suivi: 'appli' },
  { id: 'EOPN-009', court: 'Palonnier', nom: 'Contrôle palonnier', phase: 'cssa', statut: 'officiel', suivi: 'appli' },
  { id: 'EOPN-010', court: 'Spatial', nom: 'Visualisation spatiale (attitude par les instruments)', phase: 'cssa', statut: 'officiel', suivi: 'appli' },
  { id: 'EOPN-011', court: 'Instruments', nom: 'Lecture rapide d’instruments', phase: 'cssa', statut: 'officiel', suivi: 'appli' },
  { id: 'EOPN-012', court: 'Arithmétique', nom: 'Problèmes arithmétiques', phase: 'cssa', statut: 'officiel', suivi: 'appli' },
  { id: 'EOPN-013', court: 'Multitâche', nom: 'Attention multitâche', phase: 'cssa', statut: 'officiel', suivi: 'appli' },
  { id: 'EOPN-014', court: 'Structuration', nom: 'Structuration d’informations', phase: 'cssa', statut: 'officiel', suivi: 'appli' },
  { id: 'EOPN-015', court: 'SECPIL', nom: 'Test psychomoteur SECPIL (20 min, éliminatoire)', phase: 'cssa', statut: 'officiel', suivi: 'appli' },
  { id: 'EOPN-016', court: 'Groupe', nom: 'Épreuve de groupe', phase: 'cssa', statut: 'officiel', suivi: 'hors-appli' },
  { id: 'EOPN-017', court: 'Jury PN', nom: 'Entretien avec un jury de deux PN', phase: 'cssa', statut: 'officiel', suivi: 'appli' },
  { id: 'EOPN-018', court: 'Psychologue', nom: 'Entretien avec un officier psychologue', phase: 'cssa', statut: 'officiel', suivi: 'appli' },
  { id: 'EOPN-020', court: 'Culture aéro', nom: 'Culture générale aéronautique', phase: 'transverse', statut: 'secondaire', suivi: 'appli' },
];

/* ---------- Règles (constantes nommées : la spec les cite) ---------- */

/** Cible d'entraînement : convention de l'appli. Aucun seuil officiel n'est publié pour ces épreuves. */
export const CIBLE = 4;
export const FENETRE = 14; // jours de la tendance
export const MESURE_SOLIDE = { tentatives: 30, jours: 3 }; // en dessous : mesure fragile
export const FAIBLE_SI = 0.7; // réussite sur les 20 dernières, compétence vue au moins 5 fois
export const ENTRETIEN_APRES = 5; // jours sans pratique avant de proposer un entretien
export const PIEGE_RECURRENT = 3; // même leurre choisi au moins 3 fois en 30 jours

export type Mesure = 'aucune' | 'fragile' | 'solide';
export type TypeAction = 'revisions' | 'calibrer' | 'entretenir' | 'travailler';
export interface Action {
  type: TypeAction;
  libelle: string; // « 7 révisions », « Calibrer », « Entretenir : Sens du virage »
  minutes: number;
  /** Compétences à lancer, clé « module:skill ». */
  cibles: string[];
  /** Plus petit = plus urgent. Sert à choisir les 3 actions du jour. */
  rang: number;
}
export interface Faible {
  cle: string;
  nom: string;
  reussite: number;
  n: number;
}
export interface Jauge {
  ref: EpreuveRef;
  mesure: Mesure;
  echelon: number | null; // 1 à 5, une décimale
  /** Échelon calculé avec le journal arrêté il y a 14 jours : la marque fantôme de la jauge. */
  echelonAvant: number | null;
  delta: number | null;
  /** Échelon moyen des tentatives de chaque jour, du plus ancien au jour même ; null = pas de séance ce jour-là. */
  serie: (number | null)[];
  tentatives14: number;
  jours14: number;
  reussite14: number | null;
  derniereFois: number | null; // jours depuis la dernière tentative
  competences: number;
  faibles: Faible[];
  piege: { etiquette: string; fois: number } | null;
  action: Action | null;
}

export interface OptionsPreparation {
  /** Nom lisible d'une compétence (clé « module:skill »). */
  nomDe?: (module: Module, skill: string) => string;
  /** Échelon courant d'une compétence, lu dans Etat.skills (plus juste que la moyenne des tentatives). */
  echelonDe?: (module: Module, skill: string) => number | undefined;
  /** Compétences entraînables par épreuve, pour proposer une calibration quand rien n'est mesuré. */
  calibrage?: Partial<Record<string, string[]>>;
}

/* ---------- Calcul ---------- */

const cle = (t: { module: Module; skill: string }) => `${t.module}:${t.skill}`;
const arrondi1 = (x: number) => Math.round(x * 10) / 10;
const moyenne = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);

/** Échelon d'une épreuve : moyenne des échelons de ses compétences, pondérée par min(n, 20). */
function echelonEpreuve(ts: Tentative[], echelonDe?: OptionsPreparation['echelonDe']): number | null {
  const parCle = new Map<string, Tentative[]>();
  for (const t of ts) parCle.set(cle(t), [...(parCle.get(cle(t)) ?? []), t]);
  let somme = 0;
  let poids = 0;
  for (const [, liste] of parCle) {
    const recentes = liste.slice(-10);
    const e = echelonDe?.(liste[0].module, liste[0].skill) ?? moyenne(recentes.map((t) => t.echelon));
    const w = Math.min(liste.length, 20);
    somme += e * w;
    poids += w;
  }
  return poids ? arrondi1(Math.max(1, Math.min(5, somme / poids))) : null;
}

export function preparation(journal: Tentative[], dues: Revision[], today: string, opts: OptionsPreparation = {}): Jauge[] {
  const nom = opts.nomDe ?? ((_m: Module, s: string) => s);
  const jourDe = (t: Tentative) => localDay(new Date(t.ts));
  const debut = addDays(today, -(FENETRE - 1));
  const tries = [...journal].sort((a, b) => a.ts - b.ts);

  // Les révisions n'ont pas d'épreuve : on la retrouve par la compétence dans le journal.
  const epreuvesDeCle = new Map<string, Set<string>>();
  for (const t of tries) for (const e of t.eopn) epreuvesDeCle.set(cle(t), (epreuvesDeCle.get(cle(t)) ?? new Set()).add(e));

  return EPREUVES_REF.map((ref): Jauge => {
    const ts = tries.filter((t) => t.eopn.includes(ref.id));
    const vide: Jauge = {
      ref,
      mesure: 'aucune',
      echelon: null,
      echelonAvant: null,
      delta: null,
      serie: Array(FENETRE).fill(null),
      tentatives14: 0,
      jours14: 0,
      reussite14: null,
      derniereFois: null,
      competences: 0,
      faibles: [],
      piege: null,
      action: null,
    };
    if (ref.suivi === 'hors-appli') return vide;
    if (!ts.length) {
      const cibles = opts.calibrage?.[ref.id] ?? [];
      return { ...vide, action: cibles.length ? { type: 'calibrer', libelle: 'Calibrer', minutes: 1, cibles, rang: 3 } : null };
    }

    const dans14 = ts.filter((t) => daysBetween(debut, jourDe(t)) >= 0);
    const avant = ts.filter((t) => daysBetween(jourDe(t), debut) > 0);
    const jours = new Set(dans14.map(jourDe));
    const echelon = echelonEpreuve(ts, opts.echelonDe);
    const echelonAvant = echelonEpreuve(avant);
    const serie = Array.from({ length: FENETRE }, (_, i) => {
      const d = addDays(debut, i);
      const du = dans14.filter((t) => jourDe(t) === d);
      return du.length ? arrondi1(moyenne(du.map((t) => t.echelon))) : null;
    });
    const mesure: Mesure = dans14.length >= MESURE_SOLIDE.tentatives && jours.size >= MESURE_SOLIDE.jours ? 'solide' : 'fragile';

    // Points faibles : réussite sur les 20 dernières tentatives de chaque compétence.
    const parCle = new Map<string, Tentative[]>();
    for (const t of ts) parCle.set(cle(t), [...(parCle.get(cle(t)) ?? []), t]);
    const faibles: Faible[] = [...parCle.entries()]
      .map(([k, l]) => {
        const r = l.slice(-20);
        return { cle: k, nom: nom(l[0].module, l[0].skill), reussite: r.filter((t) => t.resultat === 'juste').length / r.length, n: l.length };
      })
      .filter((f) => f.n >= 5 && f.reussite < FAIBLE_SI)
      .sort((a, b) => a.reussite - b.reussite)
      .slice(0, 2);

    // Piège récurrent : le même leurre choisi plusieurs fois en 30 jours.
    const compte = new Map<string, number>();
    for (const t of ts) if (t.resultat === 'faux' && t.piege && daysBetween(jourDe(t), today) < 30) compte.set(t.piege, (compte.get(t.piege) ?? 0) + 1);
    const [pe, pf] = [...compte.entries()].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
    const piege = pf >= PIEGE_RECURRENT ? { etiquette: pe, fois: pf } : null;

    // Une seule action par épreuve, dans un ordre fixe : révisions, point faible, entretien.
    const derniere = jourDe(ts[ts.length - 1]);
    const derniereFois = daysBetween(derniere, today);
    const mesDues = dues.filter((r) => epreuvesDeCle.get(cle(r))?.has(ref.id));
    let action: Action | null = null;
    if (mesDues.length) {
      action = {
        type: 'revisions',
        libelle: `${mesDues.length} révision${mesDues.length > 1 ? 's' : ''}`,
        minutes: Math.max(2, Math.round(mesDues.length * 0.6)),
        cibles: [...new Set(mesDues.map(cle))],
        rang: 1,
      };
    } else if (faibles.length) {
      action = { type: 'travailler', libelle: `Travailler : ${faibles[0].nom}`, minutes: 8, cibles: [faibles[0].cle], rang: 2 };
    } else if (derniereFois >= ENTRETIEN_APRES) {
      const ancienne = [...parCle.entries()].sort((a, b) => a[1][a[1].length - 1].ts - b[1][b[1].length - 1].ts)[0];
      action = { type: 'entretenir', libelle: `Entretenir : ${nom(ancienne[1][0].module, ancienne[1][0].skill)}`, minutes: 5, cibles: [ancienne[0]], rang: 4 };
    }

    return {
      ref,
      mesure,
      echelon,
      echelonAvant,
      delta: echelon !== null && echelonAvant !== null ? arrondi1(echelon - echelonAvant) : null,
      serie,
      tentatives14: dans14.length,
      jours14: jours.size,
      reussite14: dans14.length ? dans14.filter((t) => t.resultat === 'juste').length / dans14.length : null,
      derniereFois,
      competences: parCle.size,
      faibles,
      piege,
      action,
    };
  });
}

/**
 * Les actions du jour : au plus 3, les plus urgentes d'abord (rang), puis l'épreuve la plus loin de la cible.
 * Une épreuve n'apparaît qu'une fois. Le total en minutes est affiché tel quel.
 */
export function aFaireAujourdhui(jauges: Jauge[], max = 3): { jauge: Jauge; action: Action }[] {
  return jauges
    .filter((j): j is Jauge & { action: Action } => j.action !== null)
    .sort((a, b) => a.action.rang - b.action.rang || (a.echelon ?? 0) - (b.echelon ?? 0))
    .slice(0, max)
    .map((j) => ({ jauge: j, action: j.action }));
}

/** Les épreuves servies par une planche, pour la version compacte en tête de planche. */
export const EPREUVES_DE_PLANCHE: Record<string, string[]> = {
  calcul: ['EOPN-012', 'EOPN-001'],
  cockpit: ['EOPN-011', 'EOPN-010', 'EOPN-015'],
  carte: ['EOPN-012', 'EOPN-020'],
  hangar: ['EOPN-020', 'EOPN-017'],
  escadrons: ['EOPN-020', 'EOPN-017'],
  epreuves: ['EOPN-001', 'EOPN-002', 'EOPN-013'],
};
