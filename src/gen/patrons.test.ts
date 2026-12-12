import { describe, expect, it } from 'vitest';
import { HEXAMINOS, NON_PATRONS, PATRONS_CUBE, cleVue, decoDe, habiller, makePatItem, memeCube, opposee, plier, vuesPossibles, type Deco } from './patrons';
import type { C2 } from './rotation';

describe('patrons de cube', () => {
  it('35 hexaminos, dont 11 patrons du cube', () => {
    expect(HEXAMINOS).toHaveLength(35);
    expect(PATRONS_CUBE).toHaveLength(11);
    expect(NON_PATRONS).toHaveLength(24);
  });

  it('reproduit les exemples de la spec', () => {
    // croix : (1,0)=A (1,1)=B (1,2)=C (1,3)=D (0,1)=E (2,1)=F
    const croix: C2[] = [[1, 0], [1, 1], [1, 2], [1, 3], [0, 1], [2, 1]];
    const p = plier(croix);
    expect(p.valide).toBe(true);
    const [A, B, C, D, E, F] = p.face;
    expect(opposee(A)).toBe(C);
    expect(opposee(B)).toBe(D);
    expect(opposee(E)).toBe(F);
    expect(plier([[0, 0], [1, 0], [2, 0], [3, 0], [0, 1], [1, 1]]).valide).toBe(false);
  });

  it('habiller puis replier redonne le même cube, quelle que soit la racine', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const it = makePatItem(4, seed);
      const d = decoDe(it.net!)!;
      for (const p of PATRONS_CUBE) {
        const n2 = habiller(p, d);
        expect(memeCube(decoDe(n2)!, d)).toBe(true);
        expect(memeCube(decoDe(habiller(p, d, 5))!, d)).toBe(true);
      }
    }
  });

  it('items déterministes, une seule bonne réponse, leurres recalculés par pliage', () => {
    for (let e = 1; e <= 5; e++)
      for (let seed = 1; seed <= 80; seed++) {
        const it = makePatItem(e, seed);
        expect(makePatItem(e, seed)).toEqual(it);
        expect(it.choix.filter((c) => c.juste)).toHaveLength(1);
        expect(it.choix).toHaveLength(e === 2 ? 2 : 4);
        if (e === 1) {
          const p = plier(it.net!.map((k) => [k.c, k.r] as C2));
          const f = p.face[it.marque!];
          const sOpp = it.net![p.face.indexOf(opposee(f))].s;
          expect(it.choix.find((c) => c.juste)!.signe).toBe(sOpp);
          expect(new Set(it.net!.map((k) => k.s)).size).toBe(6);
        }
        if (e === 2) expect(plier(it.net!.map((k) => [k.c, k.r] as C2)).valide).toBe(it.choix[0].juste);
        if (e === 3 || e === 4) {
          const poss = vuesPossibles(decoDe(it.net!)!);
          for (const c of it.choix) expect(poss.has(cleVue(c.vue!)), `${it.key} ${c.piege}`).toBe(c.juste);
          expect(new Set(it.choix.map((c) => cleVue(c.vue!))).size).toBe(4);
        }
        if (e === 5) {
          const ref = decoDe(it.pliage.net)!;
          for (const v of it.vues!) expect(vuesPossibles(ref).has(cleVue(v))).toBe(true);
          const decos: Deco[] = [];
          for (const c of it.choix) {
            const d = decoDe(c.net!)!;
            expect(d, it.key).not.toBeNull();
            // un leurre ne doit montrer aucune des deux vues à la fois
            const poss = vuesPossibles(d);
            expect(it.vues!.every((v) => poss.has(cleVue(v)))).toBe(c.juste);
            expect(decos.some((o) => memeCube(o, d))).toBe(false);
            decos.push(d);
          }
        }
      }
  });
});
