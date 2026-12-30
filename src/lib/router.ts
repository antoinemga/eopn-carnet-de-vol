import { useEffect, useState } from 'react';

export type Route = 'accueil' | 'vol' | 'debrief' | 'calcul' | 'cockpit' | 'carte' | 'hangar' | 'escadrons' | 'epreuves' | 'carnet' | 'labo' | 'blanche';
const ROUTES: Route[] = ['accueil', 'vol', 'debrief', 'calcul', 'cockpit', 'carte', 'hangar', 'escadrons', 'epreuves', 'carnet', 'labo', 'blanche'];

function parse(): Route {
  const h = window.location.hash.replace(/^#\/?/, '').split('?')[0] as Route;
  return ROUTES.includes(h) ? h : 'accueil';
}

export function go(r: Route, query?: Record<string, string>): void {
  const q = query ? new URLSearchParams(query).toString() : '';
  const target = q ? `${r}?${q}` : r;
  if (window.location.hash.replace(/^#\/?/, '') === target) return;
  window.location.hash = target;
}

/** Lit puis efface un paramètre de l'ancre (#epreuves?lecon=…) : un lien profond ne sert qu'une fois. */
export function consumeParam(name: string): string | null {
  const [r, q] = window.location.hash.replace(/^#\/?/, '').split('?');
  if (!q) return null;
  const sp = new URLSearchParams(q);
  const v = sp.get(name);
  if (v === null) return null;
  sp.delete(name);
  const rest = sp.toString();
  history.replaceState(null, '', `#${r}${rest ? `?${rest}` : ''}`);
  return v;
}

export function useRoute(): Route {
  return useNav().route;
}

/**
 * Route et compteur de navigation : un lien profond vers la planche courante remonte l'écran.
 * `avant` (stable) est appelé à chaque navigation, avant que l'écran suivant ne se monte.
 */
export function useNav(avant?: () => void): { route: Route; n: number } {
  const [st, setSt] = useState({ route: parse(), n: 0 });
  useEffect(() => {
    const on = () => {
      avant?.();
      setSt((s) => ({ route: parse(), n: s.n + 1 }));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, [avant]);
  return st;
}
