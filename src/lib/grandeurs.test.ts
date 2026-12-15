import { describe, expect, it } from 'vitest';
import { calculMental, convertir, reperer } from './grandeurs';

describe('grandeurs', () => {
  it('convertit avec un arrondi lisible', () => {
    expect(convertir(120, 'NM')).toEqual({ v: 222, u: 'km' });
    expect(convertir(300, 'kt')).toEqual({ v: 556, u: 'km/h' });
    expect(convertir(35_000, 'ft')).toEqual({ v: 10_700, u: 'm' });
    expect(convertir(15.3, 'm')).toBeNull(); // une envergure ne passe pas en pieds
    expect(convertir(2_400, 'm')).toEqual({ v: 7_870, u: 'ft' });
  });
  it('repère les valeurs à la française dans un texte', () => {
    const r = reperer('Plafond 15 240 m, rayon 1 850 km, croisière 300 kt.');
    expect(r.map((x) => [x.valeur, x.unite])).toEqual([
      [15240, 'm'],
      [1850, 'km'],
      [300, 'kt'],
    ]);
  });
  it("n'ajoute rien quand l'autre unité est déjà citée", () => {
    expect(reperer('200 kt ≈ 370 km/h')).toEqual([]);
    expect(reperer('1 NM = 1 852 m')).toHaveLength(0);
    expect(reperer('Durée 5 min, 12 m²')).toEqual([]);
  });
  it('détaille le calcul de tête', () => {
    expect(calculMental(100, 'NM')).toContain('185');
    expect(calculMental(10_000, 'ft')?.replace(/\u202f/g, ' ')).toBe('10 000 × 3 = 30 000 ; ÷ 10 ≈ 3 000 m (exact : 3 048).');
  });
});
