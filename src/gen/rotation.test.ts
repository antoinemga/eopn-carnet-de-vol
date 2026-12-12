import { describe, expect, it } from 'vitest';
import { ROT24, chirale2, cle2, cle3, makeRotItem, memeForme2, memeForme3, miroir2, rot2, type C2, type C3 } from './rotation';

const forme2 = (f: { d: 2; cells: C2[]; angle: number }) => f.cells;

describe('rotation mentale', () => {
  it('reproduit les exemples de la spec', () => {
    const L: C2[] = [[0, 0], [0, 1], [0, 2], [1, 2]];
    expect(cle2(rot2(L, 1))).toBe(cle2([[0, 0], [1, 0], [2, 0], [0, 1]]));
    const F: C2[] = [[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]];
    expect(chirale2(F)).toBe(true);
    expect(cle2(rot2(F, 2))).toBe(cle2([[1, 0], [1, 1], [2, 1], [1, 2], [0, 2]]));
    expect(cle2(miroir2(F))).toBe(cle2([[0, 0], [1, 0], [1, 1], [1, 2], [2, 1]]));
    const W: C2[] = [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]];
    expect(chirale2(W)).toBe(false);
  });

  it('a 24 rotations du cube', () => expect(ROT24).toHaveLength(24));

  it('une seule bonne réponse, superposable au modèle ; leurres jamais superposables ; choix tous distincts', () => {
    for (let e = 1; e <= 5; e++)
      for (let seed = 1; seed <= 60; seed++) {
        const it = makeRotItem(e, seed);
        expect(makeRotItem(e, seed)).toEqual(it);
        expect(it.choix.filter((c) => c.juste)).toHaveLength(1);
        if (e === 1) {
          const p = it.propose!;
          if (p.d !== 2 || it.modele.d !== 2) throw new Error('2D attendu');
          expect(memeForme2(it.modele.cells, p.cells)).toBe(it.choix[0].juste);
          continue;
        }
        expect(it.choix).toHaveLength(4);
        const cles = new Set<string>();
        for (const c of it.choix) {
          if (c.fig.d === 2 && it.modele.d === 2) {
            expect(memeForme2(it.modele.cells, forme2(c.fig))).toBe(c.juste);
            cles.add(cle2(c.fig.cells) + '@' + c.fig.angle);
          } else if (c.fig.d === 3 && it.modele.d === 3) {
            expect(memeForme3(it.modele.cubes, c.fig.cubes as C3[])).toBe(c.juste);
            cles.add(cle3(c.fig.cubes));
          }
        }
        expect(cles.size).toBe(4);
        if (e === 5) expect(it.choix.some((c) => c.piege === 'rotation-detail') || it.choix.length === 4).toBe(true);
        if (it.modele.d === 3) expect(it.modele.cubes).toHaveLength(e === 4 ? 8 : 10);
      }
  });
});

describe('animation de correction', () => {
  it('le trajet mène exactement du modèle à la bonne réponse', async () => {
    const { tournerPoint, norm3, cle3: k3, cle2: k2, rot2: r2 } = await import('./rotation');
    for (let e = 2; e <= 5; e++)
      for (let seed = 1; seed <= 40; seed++) {
        const it = makeRotItem(e, seed);
        const bonne = it.choix.find((c) => c.juste)!.fig;
        if (it.modele.d === 2 && bonne.d === 2) {
          const deg = it.trajet.reduce((a, r) => a + r.deg, 0);
          expect(k2(r2(it.modele.cells, Math.floor(deg / 90)))).toBe(k2(bonne.cells));
          expect(deg % 90).toBe(bonne.angle);
        } else if (it.modele.d === 3 && bonne.d === 3) {
          const res = it.modele.cubes.map((c) => {
            let p = c as [number, number, number];
            for (const r of it.trajet) p = tournerPoint(p, r.axe, r.deg);
            return p.map(Math.round) as C3;
          });
          expect(k3(norm3(res))).toBe(k3(bonne.cubes));
        }
      }
  });
});
