// Ce qui a été découvert : leçons ouvertes ou terminées, fiches d'appareils et d'unités ouvertes.
// Sert la carte du contenu (Accueil Découvrir) et les listes de leçons de la planche Épreuves.
// Stocké dans ce navigateur (localStorage) : ce n'est pas une mesure de niveau, seulement un repère de lecture.

import { useSyncExternalStore } from 'react';

export type Lu = 'lu' | 'entame' | 'neuf';
type Etat = Record<string, { e: 'lu' | 'entame'; t: number }>;

const CLE = 'eopn.decouverte';
const EVT = 'eopn-decouverte';
let cache: Etat | null = null;

function lire(): Etat {
  if (cache) return cache;
  try {
    const brut = JSON.parse(localStorage.getItem(CLE) ?? '{}') as unknown;
    cache = brut && typeof brut === 'object' ? (brut as Etat) : {};
  } catch {
    cache = {};
  }
  return cache;
}

/** Marque un contenu. « lu » ne redescend jamais à « entamé ». Ids préfixés : lecon:, appareil:, unite:. */
export function marquer(id: string, e: 'lu' | 'entame'): void {
  const s = lire();
  if (s[id]?.e === e || (s[id]?.e === 'lu' && e === 'entame')) return;
  cache = { ...s, [id]: { e, t: Date.now() } };
  try {
    localStorage.setItem(CLE, JSON.stringify(cache));
  } catch {
    /* stockage plein ou interdit : l'état reste en mémoire pour la session */
  }
  window.dispatchEvent(new Event(EVT));
}

export const etatDe = (s: Etat, id: string): Lu => s[id]?.e ?? 'neuf';

function abonner(f: () => void): () => void {
  const sur = (ev: Event) => {
    if (ev instanceof StorageEvent && ev.key !== CLE) return;
    if (ev instanceof StorageEvent) cache = null;
    f();
  };
  window.addEventListener(EVT, sur);
  window.addEventListener('storage', sur);
  return () => {
    window.removeEventListener(EVT, sur);
    window.removeEventListener('storage', sur);
  };
}

export function useDecouverte(): Etat {
  return useSyncExternalStore(abonner, lire, lire);
}
