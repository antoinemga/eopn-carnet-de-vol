import { describe, expect, it } from 'vitest';
import { bilanMaintien, bilanReflexe, makePalEssai, pas, type EssaiMaintien, type EssaiReflexe } from './palonnier';

describe('palonnier', () => {
  it('essais réflexes : 40 signaux, incompatibles à l’échelon 2, « ne pas répondre » à l’échelon 3', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const e1 = makePalEssai(1, seed) as EssaiReflexe;
      expect(makePalEssai(1, seed)).toEqual(e1);
      expect(e1.signaux).toHaveLength(40);
      expect(e1.signaux.every((s) => s.ecran === 'centre' && s.bille !== 0)).toBe(true);
      const e2 = makePalEssai(2, seed) as EssaiReflexe;
      const inc = e2.signaux.filter((s) => (s.ecran === 'droite' ? 1 : -1) === -s.bille).length;
      expect(inc).toBeGreaterThan(5);
      expect(inc).toBeLessThan(30);
      const e3 = makePalEssai(3, seed) as EssaiReflexe;
      const nogo = e3.signaux.filter((s) => s.bille === 0).length;
      expect(nogo).toBeGreaterThan(3);
      expect(nogo).toBeLessThan(22);
    }
  });

  it('exemples de la spec : bille à droite → M ; Q sur indicateur à gauche et bille à droite = erreur de côté', () => {
    const es: EssaiReflexe = { mode: 'reflexe', key: 'k', echelon: 2, seed: 1, cibleMs: 650, limiteMs: 1500, signaux: [{ bille: 1, ecran: 'gauche', attenteMs: 800 }, { bille: 1, ecran: 'gauche', attenteMs: 800 }] };
    const b = bilanReflexe(es, [{ pied: -1, ms: 400 }, { pied: -1, ms: 420 }]);
    expect(b.cote).toBe(2);
    expect(b.incompatiblesRates).toBe(2);
    expect(b.piege).toBe('palonnier-cote');
    expect(bilanReflexe(es, [{ pied: 1, ms: 400 }, { pied: 1, ms: 500 }]).justes).toBe(2);
  });

  it('maintien : sans pied la bille sort des repères, en appuyant du côté de la bille elle y reste', () => {
    for (const e of [4, 5]) {
      const es = makePalEssai(e, 7) as EssaiMaintien;
      const dt = 1 / 60;
      let libre = 0, pilote = 0;
      const tl: number[] = [], tp: number[] = [];
      for (let t = 0; t < es.dureeS; t += dt) {
        libre = pas(es, libre, 0, t, dt);
        const pied = pilote > 0.05 ? 1 : pilote < -0.05 ? -1 : 0;
        pilote = pas(es, pilote, pied, t, dt);
        tl.push(libre);
        tp.push(pilote);
      }
      expect(bilanMaintien(es, tp).dedans).toBeGreaterThan(0.9);
      expect(bilanMaintien(es, tl).dedans).toBeLessThan(0.7);
    }
  });
});
