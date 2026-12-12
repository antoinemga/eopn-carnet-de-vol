// Onde de choc oblique sur un dièdre (écoulement plan, gaz parfait γ = 1,4) : relation θ-β-M.
// Sert au schéma qualitatif de l'entrée d'air ; aucune valeur affichée comme spécification d'un avion.

const G = 1.4;
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** Déviation θ (degrés) produite par une onde d'angle β (degrés) à Mach M. */
export function deviation(M: number, betaDeg: number): number {
  const b = rad(betaDeg);
  const num = 2 * (1 / Math.tan(b)) * (M * M * Math.sin(b) ** 2 - 1);
  const den = M * M * (G + Math.cos(2 * b)) + 2;
  return deg(Math.atan(num / den));
}

/** Angle de Mach μ = arcsin(1/M), en degrés (M > 1). */
export const angleMach = (M: number) => deg(Math.asin(1 / M));

/**
 * Angle β de l'onde attachée faible pour un dièdre θ à Mach M, ou null si l'onde se détache
 * (θ supérieur à la déviation maximale possible à ce Mach) ou si l'écoulement est subsonique.
 */
export function angleChoc(M: number, thetaDeg: number): number | null {
  if (M <= 1) return null;
  const mu = angleMach(M);
  // θ(β) croît de 0 (β = μ) jusqu'à θmax puis décroît : on cherche la solution faible sur la branche montante.
  let lo = mu;
  let hi = mu;
  let best = -Infinity;
  for (let b = mu; b < 90; b += 0.05) {
    const t = deviation(M, b);
    if (t > best) {
      best = t;
      hi = b;
    }
  }
  if (best < thetaDeg) return null;
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    if (deviation(M, mid) < thetaDeg) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
