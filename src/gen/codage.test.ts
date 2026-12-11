import { describe, expect, it } from 'vitest';
import { makeRng } from '../lib/rng';
import { cleMot, cleSymboles, confusion, makeSprint, voisin } from './codage';

describe('codage', () => {
  it('clés de symboles : distinctes, voisins absents aux échelons 1-2, au moins 2 paires ensuite', () => {
    for (let seed = 1; seed < 300; seed++)
      for (const e of [1, 2, 3, 4, 5]) {
        const k = cleSymboles(makeRng(seed), e).table.map((x) => x.s);
        expect(new Set(k).size).toBe(k.length);
        expect(k.length).toBe(e === 1 ? 6 : 9);
        let paires = 0;
        for (let i = 0; i < k.length; i++) for (let j = i + 1; j < k.length; j++) if (voisin(k[i], k[j])) paires++;
        if (e < 3) expect(paires).toBe(0);
        else expect(paires).toBeGreaterThanOrEqual(2);
      }
  });
  it('mots : clé de 8 lettres et 8 chiffres distincts, le mot n’utilise que la clé', () => {
    for (let seed = 1; seed < 200; seed++)
      for (const e of [1, 2, 3, 4, 5]) {
        const sp = makeSprint('codage-mots', e, seed);
        for (let i = 0; i < 10; i++) {
          const it = sp.code(i);
          const ls = it.cle.table.map((x) => x.s);
          const ds = it.cle.table.map((x) => x.d);
          expect(new Set(ls).size).toBe(8);
          expect(new Set(ds).size).toBe(8);
          expect(it.code.every((c) => ls.includes(c))).toBe(true);
          expect(it.reponse).toHaveLength(it.code.length);
        }
      }
  });
  it('rejouable et conforme aux exemples de la spec', () => {
    const a = makeSprint('codage-symboles', 3, 42);
    const b = makeSprint('codage-symboles', 3, 42);
    expect(a.code(7)).toEqual(b.code(7));
    const cle = { table: ['losange', 'pied', 'toit', 'bouche', 'egal', 'croix', 'gauche', 'arche', 'tdroit'].map((s, i) => ({ s, d: i + 1 })) };
    expect(confusion({ code: ['bouche', 'croix', 'losange'], reponse: '461', cle }, '164')).toBe('codage-ordre');
    expect(confusion({ code: ['toit'], reponse: '3', cle: { table: [...cle.table, { s: 'val', d: 10 }] } }, '3')).toBeUndefined();
    const m = cleMot(makeRng(5), 'AVION');
    expect(m.table.filter((x) => 'AVION'.includes(x.s))).toHaveLength(5);
  });
});
