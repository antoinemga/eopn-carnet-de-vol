// Atmosphère standard (ISA, OACI Doc 7488) : relation pression / altitude dans la troposphère.
// h = 44 330,77 × (1 − (p / p_réf)^0,190263) mètres.
// C'est exactement ce que « calcule » un altimètre barométrique calé sur p_réf.

const FT = 3.28084;
const N = 0.190263;
const H0 = 44330.77;

/** Altitude indiquée (ft) pour une pression statique p (hPa) et un calage (hPa). */
export function altIndiquee(pStatique: number, calage: number): number {
  return H0 * (1 - Math.pow(pStatique / calage, N)) * FT;
}

/** Pression statique (hPa) à une altitude vraie h (ft) un jour où le QNH vaut qnh (hPa). */
export function pressionA(hFt: number, qnh: number): number {
  return qnh * Math.pow(1 - hFt / FT / H0, 1 / N);
}

/** Pieds par hPa autour d'une altitude donnée (≈ 27 ft/hPa au niveau de la mer). */
export function ftParHpa(hFt: number, qnh = 1013.25): number {
  const p = pressionA(hFt, qnh);
  return altIndiquee(p, qnh + 0.5) - altIndiquee(p, qnh - 0.5);
}

/** Distance orthodromique (km) entre deux points (lon, lat en degrés). */
export function distanceKm(a: [number, number], b: [number, number]): number {
  const R = 6371;
  const r = Math.PI / 180;
  const dLat = (b[1] - a[1]) * r;
  const dLon = (b[0] - a[0]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const fmtFt = (v: number) => `${Math.round(v).toLocaleString('fr-FR')} ft`;
