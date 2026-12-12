// Changement de planche (spec Design S-3) : balayage dans le sens de l'ordre des menus, titre décodé.
// Chaque écran monte son propre Shell, donc la planche précédente est gardée au niveau du module.
// Rien au lancement (la mise en route s'en charge), rien quand on reste dans la même planche
// (ouvrir une fiche, une leçon), rien en vol chronométré.

import { useEffect, useState } from 'react';
import type { Route } from '../lib/router';

let precedente: Route | null = null;

export type Sens = 'avant' | 'arriere' | 'aucun';

export function useSensPlanche(route: Route, ordre: Route[], focus: boolean): Sens {
  const [sens] = useState<Sens>(() => {
    const p = precedente;
    if (focus || p === null || p === route) return 'aucun';
    const a = ordre.indexOf(p);
    const b = ordre.indexOf(route);
    if (a < 0 || b < 0) return 'avant';
    return b >= a ? 'avant' : 'arriere';
  });
  useEffect(() => {
    precedente = route;
  }, [route]);
  return sens;
}
