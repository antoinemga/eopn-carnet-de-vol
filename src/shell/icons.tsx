// Icônes au trait, dessinées pour la plateforme (style plan d'ingénieur).

export const ICON_PATHS = {
  accueil: 'M3 11 L12 4 L21 11 M5.5 9.5 V20 H18.5 V9.5 M10 20 V14 H14 V20',
  calcul: 'M5 3 H19 V21 H5 Z M8 7 H16 M8 12 H10 M14 12 H16 M8 16 H10 M14 16 H16 M12 10.5 V13.5 M10.5 12 H13.5',
  cockpit: 'M12 3 A9 9 0 1 0 12.01 3 Z M12 12 L16.5 7.5 M5 12 H7 M17 12 H19 M12 5 V7',
  carte: 'M3 6 L9 4 L15 6 L21 4 V18 L15 20 L9 18 L3 20 Z M9 4 V18 M15 6 V20',
  hangar: 'M2 20 V9 L12 4 L22 9 V20 M5 20 V12 H19 V20 M8 16 H16 M12 14 V18',
  escadrons: 'M9 3 H15 V8 H9 Z M2.5 16 H8.5 V21 H2.5 Z M9 16 H15 V21 H9 Z M15.5 16 H21.5 V21 H15.5 Z M12 8 V12 M5.5 12 H18.5 M5.5 12 V16 M12 12 V16 M18.5 12 V16',
  epreuves: 'M5 4 H19 V21 H5 Z M9 2.5 H15 V5.5 H9 Z M8.5 10.5 L10 12 L12.5 9.5 M14.5 11 H16.5 M8.5 16 L10 17.5 L12.5 15 M14.5 16.5 H16.5',
  carnet: 'M6 3 H15 L19 7 V21 H6 Z M15 3 V7 H19 M9 11 H16 M9 15 H16',
  decouvrir: 'M2 12 C5 6 9 4 12 4 C15 4 19 6 22 12 C19 18 15 20 12 20 C9 20 5 18 2 12 Z M12 9 A3 3 0 1 0 12.01 9 Z',
  entrainer: 'M12 3 A9 9 0 1 0 12.01 3 Z M12 8 A4 4 0 1 0 12.01 8 Z M12 11.5 A0.5 0.5 0 1 0 12.01 11.5 Z',
  nuit: 'M20 14.5 A8 8 0 1 1 9.5 4 A6.5 6.5 0 0 0 20 14.5 Z',
  jour: 'M12 4 V2 M12 22 V20 M4 12 H2 M22 12 H20 M5.6 5.6 L4.2 4.2 M19.8 19.8 L18.4 18.4 M5.6 18.4 L4.2 19.8 M19.8 4.2 L18.4 5.6 M12 7 A5 5 0 1 0 12.01 7 Z',
  fleche: 'M4 12 H19 M13 6 L19 12 L13 18',
  retour: 'M20 12 H5 M11 6 L5 12 L11 18',
  info: 'M12 3 A9 9 0 1 0 12.01 3 Z M12 11 V16 M12 7.5 V8',
  fermer: 'M6 6 L18 18 M18 6 L6 18',
  chercher: 'M10.5 4 A6.5 6.5 0 1 0 10.51 4 Z M15.2 15.2 L20 20',
};

export function Icon({ d, size = 17, width = 1.5 }: { d: string; size?: number; width?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
