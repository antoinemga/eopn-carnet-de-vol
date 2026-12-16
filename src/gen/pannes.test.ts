import { describe, expect, test } from 'vitest';
import { ACCELERE, IPS, casDe, makePanne, ps, qc, simuler } from './pannes';

const alea = () => 0.5;

describe('Diagnostic de panne', () => {
  test('CAS(qc(v)) = v à 0,1 kt près, de 40 à 400 kt', () => {
    for (let v = 40; v <= 400; v += 5) expect(Math.abs(casDe(qc(v)) - v)).toBeLessThan(0.1);
  });
  test('Pitot bouché, purge libre : IAS < 5 kt après 6 s de vol', () => {
    const im = simuler('pitot-purge-libre', 'palier', 12, 0, alea);
    expect(im[Math.ceil((6 / ACCELERE) * IPS)].affiche.asi.spd).toBeLessThan(5);
    expect(im.at(-1)!.affiche.alt.alt).toBeCloseTo(im.at(-1)!.vrai.alt, 5);
  });
  test('Pitot et purge bouchés, montée de 3 000 à 5 000 ft à 120 kt : IAS affichée > 130 kt', () => {
    expect(casDe(ps(3000) + qc(120) - ps(5000))).toBeGreaterThan(130);
    const im = simuler('pitot-purge-bouches', 'montee', 25, 0, alea);
    const fin = im.at(-1)!;
    expect(fin.affiche.asi.spd).toBeGreaterThan(fin.vrai.spd + 10);
  });
  test('Statique bouchée, descente : IAS trop forte, altimètre figé, variomètre à zéro', () => {
    expect(casDe(ps(2000) + qc(120) - ps(4000))).toBeGreaterThan(120);
    const im = simuler('statique-bouchee', 'descente', 25, 0, alea);
    const fin = im.at(-1)!;
    expect(fin.affiche.alt.alt).toBeCloseTo(im[0].vrai.alt, 5);
    expect(Math.abs(fin.affiche.vsi.vs)).toBeLessThan(50);
    expect(fin.affiche.asi.spd).toBeGreaterThan(fin.vrai.spd);
  });
  test('rejouable, choix uniques contenant la bonne réponse, panne visible', () => {
    for (let seed = 1; seed < 120; seed++) {
      const e = 1 + (seed % 5);
      const a = makePanne(e, seed);
      expect(a).toEqual(makePanne(e, seed));
      expect(a.choix).toContain(a.panne);
      expect(new Set(a.choix).size).toBe(a.choix.length);
      if (a.panne !== 'aucune') expect(a.faux.length, a.key).toBeGreaterThan(0);
      else expect(a.faux).toEqual([]);
    }
  });
});
