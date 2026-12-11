import { useEffect, useState } from 'react';

export type Route = 'accueil' | 'vol' | 'debrief' | 'calcul' | 'cockpit' | 'carte' | 'hangar' | 'epreuves' | 'carnet' | 'labo';
const ROUTES: Route[] = ['accueil', 'vol', 'debrief', 'calcul', 'cockpit', 'carte', 'hangar', 'epreuves', 'carnet', 'labo'];

function parse(): Route {
  const h = window.location.hash.replace(/^#\/?/, '').split('?')[0] as Route;
  return ROUTES.includes(h) ? h : 'accueil';
}

export function go(r: Route): void {
  if (parse() === r) return;
  window.location.hash = r;
}

export function useRoute(): Route {
  const [r, setR] = useState<Route>(parse());
  useEffect(() => {
    const on = () => {
      setR(parse());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return r;
}
