// Catalogue de tous les exercices de l'appli, rattachés aux épreuves par leur étiquette eopn :
// générateurs (séries infinies) et banques sourcées du contenu. Lu par la planche Épreuves à sélecteur.
// Rien n'est rattaché à la main : l'étiquette vient du générateur ou de la compétence du contenu.

import { REGISTRE } from '../content/registry';
import { ATTITUDE_SKILLS } from '../gen/attitude';
import { BARRAGE } from '../gen/barrage';
import { CARTE_SKILLS } from '../gen/carte';
import { CODAGE_SKILLS } from '../gen/codage';
import { COMPARAISON_SKILLS } from '../gen/comparaison';
import { INST_SKILLS } from '../gen/instruments';
import { SKILLS as MATHS } from '../gen/maths';
import { TETE, TETE_SKILL } from '../gen/calcultete';
import { SIGLES_NOM, SIGLES_SKILL } from '../gen/sigles';
import { MATRICES_SKILLS } from '../gen/matrices';
import { MULTI, MULTI_SKILL } from '../gen/multitache';
import { PALONNIER, PALONNIER_SKILL } from '../gen/palonnier';
import { PATRONS_SKILLS } from '../gen/patrons';
import { PANNES, PANNES_SKILL } from '../gen/pannes';
import { PILOTAGE, PILOTAGE_SKILL } from '../gen/pilotage';
import { POURSUITE, POURSUITE_SKILL } from '../gen/poursuite';
import { ROTATION_SKILLS } from '../gen/rotation';
import { SALLEOPS_SKILLS } from '../gen/salleops';
import { SUITE_SKILLS } from '../gen/suites';
import { go, type Route } from '../lib/router';
import type { Module } from './types';

export interface Exercice {
  /** Clé de suivi « module:compétence » (échelon lu dans le carnet). */
  cle: string;
  nom: string;
  /** Une ligne : ce que l'exercice fait travailler. */
  quoi: string;
  eopn: string[];
  genre: 'generateur' | 'banque';
  /** Nombre de questions d'une banque. */
  n?: number;
  route: Route;
  train: string;
}

const QUOI: Record<string, string> = {
  add: 'Additions et soustractions de tête, au chrono.',
  mul: 'Tables et produits à deux chiffres, au chrono.',
  div: 'Divisions exactes et ordres de grandeur.',
  frac: 'Passer d’une fraction à un décimal et inversement.',
  pct: 'Pourcentages de tête, hausses et baisses.',
  conv: 'NM, km, ft, m, kt, km/h : conversions de pilote.',
  vdt: 'Vitesse, distance, temps : la règle du pilote.',
  r3: 'Proportionnalité appliquée au vol.',
  multi: 'Problèmes à plusieurs étapes, brouillon permis.',
  alt: 'Lire l’altimètre à trois aiguilles, vite.',
  spd: 'Lire l’anémomètre et ses arcs.',
  hdg: 'Lire le cap sur le conservateur.',
  vs: 'Lire le variomètre.',
  turn: 'Sens du virage d’après les instruments.',
  att: 'Assiette et inclinaison sur l’horizon artificiel.',
  'cadran-flash': 'Un cadran montré une fraction de seconde.',
  loc: 'Placer une base sur la carte.',
  ident: 'Nommer une base désignée sur la carte.',
  dist: 'Estimer une distance entre deux terrains.',
  cap: 'Estimer une route vraie.',
  temps: 'Temps de vol et carburant.',
  'suites-nombres': 'Trouver le terme manquant, puis nommer la règle.',
  'suites-lettres': 'Suites de lettres : rang, sauts, alternances.',
  'codage-symboles': 'Traduire des symboles en chiffres, 90 s.',
  'codage-mots': 'Coder des mots avec une clé, 90 s.',
  barrage: 'Barrer toutes les cibles, aucune de trop.',
  'comparaison-chaines': 'Identiques ou pas ? Sosies O/0, S/5, inversions.',
  'rotation-mentale': 'Même figure tournée, ou son miroir ?',
  matrices: 'Grille 3×3 : la case qui manque.',
  'patrons-cube': 'Plier un patron de cube dans sa tête.',
  structuration: 'Règles de priorité sur un radar : trier les contacts.',
  [PALONNIER_SKILL]: 'Bille à droite, pied à droite : réflexe puis tenue.',
  [MULTI_SKILL]: 'Poursuite, jauges, calculs, priorité qui change.',
  [POURSUITE_SKILL]: '8 essais de 50 s : manche, bille, calcul, alarme.',
  'attitude-inverse': 'Retrouver l’attitude de l’avion vue de l’extérieur.',
  [PILOTAGE_SKILL]: 'Tenir palier, virage, couloir de portes au collimateur.',
  [PANNES_SKILL]: 'Pitot, statique ou dépression : lire la panne sur un tableau qui vit.',
};

const gen = (route: Route, table: Record<string, { name: string; eopn: string[] }>): Exercice[] =>
  Object.entries(table).map(([k, v]) => ({ cle: `${route === 'calcul' ? 'maths' : route === 'cockpit' && k in INST_SKILLS ? 'instruments' : route === 'carte' ? 'carte' : 'banque'}:${k}`, nom: v.name, quoi: QUOI[k] ?? '', eopn: v.eopn, genre: 'generateur', route, train: k }));

const GENERATEURS: Exercice[] = [
  ...gen('calcul', MATHS),
  { cle: `banque:${TETE_SKILL}`, nom: TETE.nom, quoi: 'Règle du 60, plan à 3°, ISA, vent de travers, TAS : règle de tête et valeur exacte.', eopn: TETE.eopn, genre: 'generateur', route: 'calcul', train: TETE_SKILL },
  ...gen('cockpit', INST_SKILLS),
  ...gen('cockpit', ATTITUDE_SKILLS),
  ...gen('cockpit', { [PILOTAGE_SKILL]: { name: PILOTAGE.nom, eopn: PILOTAGE.eopn } }),
  ...gen('cockpit', { [PANNES_SKILL]: { name: PANNES.nom, eopn: PANNES.eopn } }),
  ...gen('carte', CARTE_SKILLS),
  ...gen('epreuves', SUITE_SKILLS),
  ...gen('epreuves', MATRICES_SKILLS),
  ...gen('epreuves', ROTATION_SKILLS),
  ...gen('epreuves', PATRONS_SKILLS),
  ...gen('epreuves', CODAGE_SKILLS),
  ...gen('epreuves', { barrage: BARRAGE }),
  ...gen('epreuves', COMPARAISON_SKILLS),
  ...gen('epreuves', SALLEOPS_SKILLS),
  ...gen('epreuves', { [MULTI_SKILL]: { name: MULTI.nom, eopn: MULTI.eopn } }),
  ...gen('epreuves', { [PALONNIER_SKILL]: { name: PALONNIER.nom, eopn: PALONNIER.eopn } }),
  ...gen('epreuves', { [POURSUITE_SKILL]: { name: POURSUITE.nom, eopn: POURSUITE.eopn } }),
  // Planche Escadres : générateurs lancés par leur nom court (?train=qsj…).
  { cle: 'banque:esc-ordre-de-bataille', nom: 'Qui suis-je ?', quoi: 'Retrouver une unité à partir d’indices de plus en plus nets.', eopn: ['EOPN-020'], genre: 'generateur', route: 'escadrons', train: 'qsj' },
  { cle: 'banque:esc-organisation', nom: 'Lire une désignation', quoi: 'EC 2/4, ET 3/61… : ce que dit chaque chiffre.', eopn: ['EOPN-020'], genre: 'generateur', route: 'escadrons', train: 'desig' },
  { cle: 'banque:esc-ordre-de-bataille', nom: 'Reconstituer une escadre', quoi: 'Replacer les escadrons sous leur escadre.', eopn: ['EOPN-020'], genre: 'generateur', route: 'escadrons', train: 'orga' },
  { cle: 'banque:esc-ordre-de-bataille', nom: 'Reconstituer le transport', quoi: 'Replacer les escadrons de transport et de ravitaillement sous leur escadre.', eopn: ['EOPN-020'], genre: 'generateur', route: 'escadrons', train: 'orga-transport' },
  { cle: 'banque:esc-ordre-de-bataille', nom: 'Une base n’est pas une escadre', quoi: 'Cognac : ranger chaque unité sous la 33e escadre, l’école de chasse, ou personne.', eopn: ['EOPN-020'], genre: 'generateur', route: 'escadrons', train: 'orga-cognac' },
  { cle: 'banque:esc-parcours', nom: 'Trace ton parcours', quoi: 'Salon, Cognac, Avord… : les bases du navigant dans l’ordre, sur la carte.', eopn: ['EOPN-020', 'EOPN-017'], genre: 'generateur', route: 'escadrons', train: 'parcours' },
  { cle: `banque:${SIGLES_SKILL}`, nom: SIGLES_NOM, quoi: 'ERVTS, EDCA, CIEH : un mot sous chaque lettre, au chrono.', eopn: ['EOPN-020'], genre: 'generateur', route: 'escadrons', train: 'sigles' },
  { cle: 'banque:esc-actualite', nom: 'Vrai ou périmé ?', quoi: 'Une fiche datée : encore à jour, ou périmée depuis ?', eopn: ['EOPN-020', 'EOPN-017'], genre: 'generateur', route: 'escadrons', train: 'perime' },
  { cle: 'banque:esc-actualite', nom: 'Replacer sur la frise', quoi: 'Dater les changements 2022-2026 de l’AAE.', eopn: ['EOPN-020', 'EOPN-017'], genre: 'generateur', route: 'escadrons', train: 'frise' },
];

const NB = new Map<string, number>();
for (const i of REGISTRE.items.values()) NB.set(i.competence, (NB.get(i.competence) ?? 0) + 1);
const DEJA = new Set(GENERATEURS.map((g) => g.train));
const ROUTE_DOMAINE: Record<string, Route> = { instruments: 'cockpit', maths: 'calcul' };

const BANQUES: Exercice[] = [...REGISTRE.competences.values()]
  .filter((c) => (NB.get(c.id) ?? 0) > 0 && !DEJA.has(c.id))
  .map((c) => ({
    cle: `banque:${c.id}`,
    nom: c.nom,
    quoi: c.description ?? '',
    eopn: c.eopn,
    genre: 'banque' as const,
    n: NB.get(c.id),
    route: ROUTE_DOMAINE[c.domaine] ?? 'epreuves',
    train: c.id,
  }));

export const EXERCICES: Exercice[] = [...GENERATEURS, ...BANQUES];

export const exercicesDe = (eopn: string): Exercice[] => EXERCICES.filter((x) => x.eopn.includes(eopn));

export const lancerExercice = (x: Exercice): void => go(x.route, { train: x.train });

export const moduleDe = (x: Exercice): Module => x.cle.split(':')[0] as Module;
