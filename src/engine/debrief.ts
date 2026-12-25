// Tri des réponses fausses d'une séance pour le débriefing : ce qu'on montre, ce qui se rejoue sur place,
// ce que le moteur (engine/state.ts) a vraiment reprogrammé, et l'exercice d'où vient le reste.

import { EXERCICES, type Exercice } from './exercices';
import type { Tentative } from './types';

/**
 * Générateurs à écran propre (escadrons, pannes, calcul de tête) : ils se rejouent depuis leur planche, pas en revanche.
 * Leur clé contient toujours « : » ; un item de banque dont l'id commence par « esc- » se rejoue, lui, sur place.
 */
const ECRAN_PROPRE = /^(esc-[a-z-]+|inst-pannes|tete):/;
/** Exercices entiers : aucune planche ne les ressort de la file de révision. */
const SANS_REVISION = /^esc-(frise|organigramme):/;

export const estRejouable = (t: Tentative): boolean => !t.sprint && !ECRAN_PROPRE.test(t.itemKey);

/** Un sprint ne part jamais en révision : engine/state.ts n'en garde que l'échelon. */
export const estReprogrammee = (t: Tentative): boolean => !t.sprint && !SANS_REVISION.test(t.itemKey);

/** Générateurs de la planche Escadres qui partagent une compétence : c'est la clé de l'item qui les distingue. */
const TRAIN_ESC: Record<string, string> = {
  'esc-qui-suis-je': 'qsj',
  'esc-designation': 'desig',
  'esc-organigramme': 'orga',
  'esc-perime': 'perime',
  'esc-frise': 'frise',
  'esc-parcours': 'parcours',
  'esc-sigles': 'sigles',
};

/** L'exercice du catalogue d'où vient une tentative. */
export function exerciceDe(t: Tentative): Exercice | undefined {
  const [prefixe, suite] = t.itemKey.split(':');
  const train = suite === undefined ? undefined : TRAIN_ESC[prefixe];
  if (train) {
    const variante = suite === 'base-ba709' ? 'orga-cognac' : suite.startsWith('transport') ? 'orga-transport' : null;
    return EXERCICES.find((x) => x.route === 'escadrons' && x.train === (train === 'orga' && variante ? variante : train));
  }
  return EXERCICES.find((x) => x.cle === `${t.module}:${t.skill}`);
}

export interface Erreurs {
  /** Toutes les réponses fausses, sprints manqués compris. */
  montrer: Tentative[];
  rejouables: Tentative[];
  /** Combien reviennent en révision le lendemain. */
  reprogrammees: number;
  /** Les exercices à relancer pour ce qui ne se rejoue pas en revanche, sans doublon. */
  ailleurs: Exercice[];
}

export function trierErreurs(tentatives: Tentative[]): Erreurs {
  const montrer = tentatives.filter((t) => t.resultat === 'faux');
  return {
    montrer,
    rejouables: montrer.filter(estRejouable),
    reprogrammees: montrer.filter(estReprogrammee).length,
    ailleurs: [...new Set(montrer.filter((t) => !estRejouable(t)).map(exerciceDe))].filter((x) => x !== undefined),
  };
}

/** Légende sous le titre : rien n'y est promis que le moteur ne fasse. `quand` : « demain » ou « le lendemain ». */
export function legendeErreurs({ montrer, reprogrammees }: Erreurs, quand: string): string {
  const n = montrer.length;
  const s = (k: number) => (k > 1 ? 's' : '');
  if (!n) return 'Rien à reprogrammer';
  const total = `${n} erreur${s(n)}`;
  if (!reprogrammees) return `${total}, à reprendre dans l’exercice`;
  if (reprogrammees === n) return `${total}, reprogrammée${s(n)} pour ${quand}`;
  return `${total}, dont ${reprogrammees} reprogrammée${s(reprogrammees)} pour ${quand}`;
}
