import type { SourceRef } from '../../stark/components';

// Sources réellement consultées pour le contenu de démonstration de la maquette.
export const SRC: Record<string, SourceRef & { consulte: string }> = {
  phak: {
    titre: "Pilot's Handbook of Aeronautical Knowledge, chap. 8 « Flight Instruments »",
    editeur: 'FAA',
    url: 'https://www.faa.gov/sites/faa.gov/files/10_phak_ch8.pdf',
    consulte: '2026-12-11',
  },
  isa: {
    titre: 'Atmosphère type OACI (Doc 7488), formule pression-altitude',
    editeur: 'OACI',
    url: null,
    consulte: '2026-12-11',
  },
  dassault: {
    titre: 'Rafale, specifications and performance data',
    editeur: 'Dassault Aviation',
    url: 'https://www.dassault-aviation.com/en/defense/rafale/specifications-and-performance-data/',
    consulte: '2026-12-11',
  },
  synthese2025: {
    titre: "Synthèse AAE 2025, données au 1er janvier 2025",
    editeur: 'traditions-air.fr',
    url: 'https://traditions-air.fr/texte/documents_pdf/20250508_Synthese_AAE_2025.pdf',
    consulte: '2026-12-11',
  },
  zcard: {
    titre: "Carte d'implantation (Z-card 2021) et positions de piste OurAirports",
    editeur: 'Ministère des Armées ; OurAirports',
    url: 'https://archives.defense.gouv.fr/content/download/606090/10184494/Z-card-2021_AAE.pdf',
    consulte: '2026-12-11',
  },
};
