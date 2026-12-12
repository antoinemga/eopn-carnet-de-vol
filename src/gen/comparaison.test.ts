import { describe, expect, it } from 'vitest';
import { makeRng } from '../lib/rng';
import { alterer, makeSprint, piege, sosies, tiers } from './comparaison';

describe('comparaison de chaînes', () => {
  it('est déterministe pour une graine', () => {
    const a = makeSprint(3, 42), b = makeSprint(3, 42);
    for (let i = 0; i < 20; i++) expect(a.item(i)).toEqual(b.item(i));
  });

  it('donne environ 50 % de paires identiques et une réponse cohérente', () => {
    for (const e of [1, 2, 3]) {
      const sp = makeSprint(e, 7);
      let id = 0;
      for (let i = 0; i < 400; i++) {
        const it = sp.item(i);
        const p = it.paires[0];
        expect(it.reponse).toBe(p.diff ? 'differentes' : 'identiques');
        if (p.diff) expect(p.b).not.toBe(p.a);
        else { expect(p.b).toBe(p.a); id++; }
      }
      expect(id / 400).toBeGreaterThan(0.4);
      expect(id / 400).toBeLessThan(0.6);
    }
  });

  it('compte les paires différentes en mode liste', () => {
    const sp = makeSprint(5, 11);
    for (let i = 0; i < 50; i++) {
      const it = sp.item(i);
      expect(it.paires).toHaveLength(5);
      expect(it.reponse).toBe(String(it.paires.filter((x) => x.b !== x.a).length));
    }
  });

  it('applique chaque type de différence comme annoncé', () => {
    const r = makeRng(3);
    for (let k = 0; k < 200; k++) {
      const s = 'F-HBXC7KQ2';
      const p = alterer(r, s, 'proche')!;
      expect(sosies(s[p.d.pos], p.b[p.d.pos])).toBe(true);
      const t = alterer(r, s, 'transposition')!;
      expect(t.b[t.d.pos]).toBe(s[t.d.pos + 1]);
      expect([...t.b].sort().join()).toBe([...s].sort().join());
      const o = alterer(r, s, 'omission')!;
      expect(Math.abs(o.b.length - s.length)).toBe(1);
      const x = alterer(r, s, 'tres')!;
      expect(sosies(s[x.d.pos], x.b[x.d.pos])).toBe(false);
      expect(x.b[x.d.pos]).not.toBe(s[x.d.pos]);
    }
  });

  it('répartit la position des différences sur toute la chaîne', () => {
    const sp = makeSprint(3, 5);
    const n = [0, 0, 0];
    for (let i = 0; i < 600; i++) {
      const t = tiers(sp.item(i).paires[0]);
      if (t >= 0) n[t]++;
    }
    for (const c of n) expect(c).toBeGreaterThan(40);
  });

  it('étiquette fausses alarmes et différences ratées', () => {
    const it1 = { paires: [{ a: 'AB', b: 'AB', diff: null }], reponse: 'identiques' };
    expect(piege(it1, 'differentes')).toBe('comparaison-fausse-alarme');
    const it2 = { paires: [{ a: 'O1', b: '01', diff: { type: 'proche' as const, pos: 0 } }], reponse: 'differentes' };
    expect(piege(it2, 'identiques')).toBe('comparaison-proche');
    expect(piege(it2, 'differentes')).toBeUndefined();
  });
});
