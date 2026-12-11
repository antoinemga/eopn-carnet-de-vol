import { describe, expect, it } from 'vitest';
import { BASES } from '../geo/carte-data';
import { CARTE_ALL, ecartKm, makeCarteItem } from './carte';

describe('exercices de carte', () => {
  it('déterministes, quatre propositions distinctes dont la bonne', () => {
    for (const sk of CARTE_ALL)
      for (let e = 1; e <= 5; e++)
        for (let seed = 1; seed <= 200; seed++) {
          const it = makeCarteItem(sk, e, seed);
          expect(makeCarteItem(sk, e, seed)).toEqual(it);
          if (it.mode === 'qcm') {
            expect(it.choices, it.key).toHaveLength(4);
            expect(new Set(it.choices).size, `${it.key} ${it.choices?.join(' | ')}`).toBe(4);
            expect(it.choices).toContain(it.answerText);
          } else {
            expect(it.target).toBeDefined();
            expect(it.toleranceKm).toBeGreaterThan(0);
          }
        }
  });
  it('un point posé sur la base est à 0 km', () => {
    const b = BASES[0];
    expect(ecartKm(b, b.x, b.y)).toBe(0);
    expect(ecartKm(b, b.x + 30, b.y + 40)).toBeCloseTo(50, 6);
  });
});
