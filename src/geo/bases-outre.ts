// Bases aériennes hors métropole citées par le contenu (unites.json) : elles ne figurent pas sur la carte de France.
// Numéro et nom d'usage ; pas de coordonnées (aucun exercice de localisation ne les utilise).

export interface BaseOutre { id: string; num: string; nom: string; pays: string }
export const BASES_OUTRE: BaseOutre[] = [
  { id: 'ba104', num: '104', nom: 'Al Dhafra', pays: 'Émirats arabes unis' },
  { id: 'ba188', num: '188', nom: 'Djibouti', pays: 'Djibouti' },
];
