// Jours locaux : une journée d'entraînement se termine à 4 h du matin, heure locale de l'appareil.
// Les horodatages sont stockés en UTC avec le décalage local, pour rester justes en Australie.

export const DAY_CUTOFF_HOUR = 4;

/** Jour local d'entraînement au format AAAA-MM-JJ. */
export function localDay(date: Date = new Date()): string {
  const d = new Date(date.getTime() - DAY_CUTOFF_HOUR * 3600_000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const j = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${j}`;
}

/** Décalage local en minutes par rapport à UTC (positif à l'est : +60 à Paris l'hiver, +600 à Sydney). */
export function tzOffsetMinutes(date: Date = new Date()): number {
  return -date.getTimezoneOffset();
}

/** Nombre de jours entiers entre deux jours locaux AAAA-MM-JJ. */
export function daysBetween(a: string, b: string): number {
  const pa = Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10));
  const pb = Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10));
  return Math.round((pb - pa) / 86_400_000);
}

export function addDays(day: string, n: number): string {
  const t = Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) + n * 86_400_000;
  const d = new Date(t);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export function longDate(date: Date = new Date()): string {
  return `${JOURS[date.getDay()]} ${date.getDate()} ${MOIS[date.getMonth()]}`;
}

export function fmtNum(n: number, digits = 0): string {
  return n.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
