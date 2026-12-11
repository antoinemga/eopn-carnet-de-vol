// Navigation : distance orthodromique et route vraie initiale sur une sphère, projection Lambert-93.
// Écart avec l'ellipsoïde WGS 84 : moins de 0,5 % sur la distance et moins d'un demi-degré sur la route
// pour des trajets en France, bien en dessous de la précision demandée dans les exercices.

const R_KM = 6371.0088; // rayon moyen de la Terre (UGGI)
export const KM_PAR_NM = 1.852;
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

export interface LatLon {
  lat: number;
  lon: number;
}

/** Distance du grand cercle, en milles nautiques. */
export function distanceNm(a: LatLon, b: LatLon): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return (2 * R_KM * Math.asin(Math.min(1, Math.sqrt(h)))) / KM_PAR_NM;
}

/** Route vraie initiale (par rapport au nord géographique), de 0 à 360°. */
export function routeVraie(a: LatLon, b: LatLon): number {
  const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

/** Projection Lambert-93 (EPSG:2154, ellipsoïde GRS 80), en mètres. */
export function lambert93(p: LatLon): { x: number; y: number } {
  const a = 6378137;
  const f = 1 / 298.257222101;
  const e = Math.sqrt(2 * f - f * f);
  const [phi1, phi2, phi0, lam0] = [rad(44), rad(49), rad(46.5), rad(3)];
  const m = (phi: number) => Math.cos(phi) / Math.sqrt(1 - e * e * Math.sin(phi) ** 2);
  const t = (phi: number) => Math.tan(Math.PI / 4 - phi / 2) / ((1 - e * Math.sin(phi)) / (1 + e * Math.sin(phi))) ** (e / 2);
  const n = (Math.log(m(phi1)) - Math.log(m(phi2))) / (Math.log(t(phi1)) - Math.log(t(phi2)));
  const F = m(phi1) / (n * t(phi1) ** n);
  const rho = (phi: number) => a * F * t(phi) ** n;
  const theta = n * (rad(p.lon) - lam0);
  return { x: 700000 + rho(rad(p.lat)) * Math.sin(theta), y: 6600000 + rho(phi0) - rho(rad(p.lat)) * Math.cos(theta) };
}

/** Direction en toutes lettres, pour expliquer une route : « au nord-est », « à l'ouest ». */
export function rose(route: number): string {
  const noms = ['au nord', 'au nord-est', "à l'est", 'au sud-est', 'au sud', 'au sud-ouest', "à l'ouest", 'au nord-ouest'];
  return noms[Math.round(route / 45) % 8];
}
