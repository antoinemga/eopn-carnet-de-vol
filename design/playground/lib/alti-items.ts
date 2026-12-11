// Items de lecture d'altimètre, avec leurres construits sur les erreurs classiques.
export interface AltiItem {
  alt: number;
  choix: { v: number; piege?: 'inversion-aiguilles' | 'oubli-10000' | 'facteur-10'; pourquoi: string }[];
}

const fr = (n: number) => n.toLocaleString('fr-FR');

export const PREDIS: AltiItem = {
  alt: 6300,
  choix: [
    { v: 6300, pourquoi: 'Courte = 6 (milliers), longue = 3 (centaines), triangle avant 1.' },
    { v: 3600, piege: 'inversion-aiguilles', pourquoi: 'Tu as lu la longue aiguille comme les milliers : c’est le piège n° 1.' },
    { v: 63000, piege: 'facteur-10', pourquoi: 'Le triangle des 10 000 ft est encore avant le 1 : on est sous 10 000 ft.' },
    { v: 630, piege: 'facteur-10', pourquoi: 'La courte aiguille compte les milliers, pas les centaines.' },
  ],
};

export const CHECKS: AltiItem[] = [
  {
    alt: 2400,
    choix: [
      { v: 2400, pourquoi: 'Courte entre 2 et 3, longue sur 4.' },
      { v: 4200, piege: 'inversion-aiguilles', pourquoi: 'Inversion : la longue (4) donne les centaines, pas les milliers.' },
      { v: 24000, piege: 'facteur-10', pourquoi: 'Le triangle des 10 000 ft n’a pas atteint le 1.' },
      { v: 240, piege: 'facteur-10', pourquoi: 'La courte (2) compte des milliers.' },
    ],
  },
  {
    alt: 12700,
    choix: [
      { v: 12700, pourquoi: 'Triangle passé le 1 (10 000), courte entre 2 et 3, longue sur 7.' },
      { v: 2700, piege: 'oubli-10000', pourquoi: 'Tu as oublié l’aiguille des 10 000 ft : son triangle a passé le 1.' },
      { v: 17200, piege: 'inversion-aiguilles', pourquoi: 'Inversion entre la courte (2) et la longue (7).' },
      { v: 1270, piege: 'facteur-10', pourquoi: 'Erreur d’échelle sur toutes les aiguilles.' },
    ],
  },
  {
    alt: 8100,
    choix: [
      { v: 8100, pourquoi: 'Courte juste après 8, longue sur 1.' },
      { v: 1800, piege: 'inversion-aiguilles', pourquoi: 'Inversion : la courte (8) donne les milliers.' },
      { v: 18100, piege: 'oubli-10000', pourquoi: 'Le triangle des 10 000 ft est encore avant le 1.' },
      { v: 810, piege: 'facteur-10', pourquoi: 'La courte compte des milliers, pas des centaines.' },
    ],
  },
];

export const fmt = (v: number) => `${fr(v)} ft`;

/** Mélange stable (graine) pour l'ordre d'affichage des choix. */
export function ordre<T>(arr: T[], seed: number): T[] {
  const a = [...arr];
  let s = seed;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
