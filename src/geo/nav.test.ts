import { describe, expect, it } from 'vitest';
import { BASES } from './carte-data';
import { distanceNm, lambert93, routeVraie } from './nav';

const tours = { lat: 47.432201, lon: 0.727606 };
const montDeMarsan = { lat: 43.911701, lon: -0.5075 };

describe('navigation', () => {
  it('distance et route proches des valeurs ellipsoïdales (pyproj, WGS 84)', () => {
    // Référence : Geod(ellps="WGS84").inv → 194,26° et 217,57 NM
    expect(distanceNm(tours, montDeMarsan)).toBeGreaterThan(217.57 * 0.995);
    expect(distanceNm(tours, montDeMarsan)).toBeLessThan(217.57 * 1.005);
    expect(Math.abs(routeVraie(tours, montDeMarsan) - 194.26)).toBeLessThan(0.5);
  });
  it('route retour à 180° près à ces distances', () => {
    const aller = routeVraie(tours, montDeMarsan);
    const retour = routeVraie(montDeMarsan, tours);
    expect(Math.abs(((retour - aller + 360) % 360) - 180)).toBeLessThan(1.5);
  });
  it('Lambert-93 identique à pyproj au mètre près', () => {
    const p = lambert93(tours);
    expect(Math.abs(p.x - 528733.97)).toBeLessThan(1);
    expect(Math.abs(p.y - 6706003.43)).toBeLessThan(1);
  });
  it('les positions embarquées des bases correspondent à leurs coordonnées', () => {
    for (const b of BASES) {
      const p = lambert93(b);
      expect(Math.abs((p.x - 60000) / 1000 - b.x), b.nom).toBeLessThan(0.2);
      expect(Math.abs((7140000 - p.y) / 1000 - b.y), b.nom).toBeLessThan(0.2);
    }
  });
});
