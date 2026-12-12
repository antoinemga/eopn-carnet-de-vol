// Bases aériennes hors métropole citées par le contenu (unites.json) : elles ne figurent pas sur la carte de France.
// Numéro et nom d'usage ; pas de coordonnées (aucun exercice de localisation ne les utilise).

export interface BaseOutre { id: string; num: string; nom: string; pays: string }
export const BASES_OUTRE: BaseOutre[] = [
  { id: 'ba104', num: '104', nom: 'Al Dhafra', pays: 'Émirats arabes unis' },
  { id: 'ba188', num: '188', nom: 'Djibouti', pays: 'Djibouti' },
  // Formations hors métropole d'après l'arrêté n° 620/ARM/CEMAAE du 01/10/2025 (BOC n° 81 du 24/10/2025), relevé par le fil Escadrons
  { id: 'ba181', num: '181', nom: 'La Réunion (Saint-Denis)', pays: 'La Réunion (France)' },
  { id: 'ba186', num: '186', nom: 'Nouméa-La Tontouta', pays: 'Nouvelle-Calédonie (France)' },
  { id: 'ba367', num: '367', nom: 'Cayenne-Rochambeau', pays: 'Guyane (France)' },
  { id: 'da190', num: '190', nom: 'Tahiti-Faa’a (détachement air)', pays: 'Polynésie française (France)' },
];
