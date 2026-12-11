import { describe, expect, it } from 'vitest';
import { corriger, estCibleRegle, makePlanche } from './barrage';

describe('barrage', () => {
  it('nombre de cibles exact, aucune cible par accident', () => {
    for (let seed = 1; seed < 150; seed++)
      for (const e of [1, 2, 3, 4, 5])
        for (const [c, r] of [
          [10, 12],
          [14, 14],
        ]) {
          const p = makePlanche(e, seed, c, r);
          expect(p.cases).toHaveLength(c * r);
          const attendu = Math.round([0.15, 0.15, 0.18, 0.15, 0.12][e - 1] * c * r);
          expect(p.nCibles).toBe(attendu);
          if (e === 5) {
            const seq = p.cases.map((x) => x.v);
            p.cases.forEach((x, i) => expect(estCibleRegle(seq, i)).toBe(x.cible));
          }
        }
  });
  it('exemples de la spec', () => {
    const l = 'A 4 K 6 E 3 O 8 U 2'.split(' ');
    expect(l.map((_, i) => estCibleRegle(l, i)).filter(Boolean)).toHaveLength(3);
    const p = makePlanche(1, 3, 10, 12);
    const toutes = new Set(p.cases.flatMap((c, i) => (c.cible ? [i] : [])));
    const b = corriger(p, toutes, 45);
    expect(b.J).toBe(p.nCibles);
    expect(b.O + b.F).toBe(0);
    expect(b.monte).toBe(true);
  });
});
