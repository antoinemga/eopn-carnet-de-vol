import { describe, expect, it } from 'vitest';
import { EPREUVES_BLANCHES } from './blanche';
import { emptyEtat } from './state';
import { MODULES, type Etat, type Module } from './types';

const etats = Object.fromEntries(MODULES.map((m) => [m, emptyEtat(m)])) as Record<Module, Etat>;

describe('épreuves blanches', () => {
  for (const e of EPREUVES_BLANCHES) {
    it(`${e.id} : chaque test a le nombre d'items annoncé, tous jouables`, () => {
      const tests = e.composer(etats, 12345);
      expect(tests.map((t) => t.id)).toEqual(e.tests.map((t) => t.id));
      tests.forEach((t, i) => {
        expect(t.items.length).toBeGreaterThanOrEqual(e.tests[i].n);
        expect(t.items.length).toBeLessThanOrEqual(e.tests[i].n + 1);
        for (const it of t.items) {
          expect(Boolean(it.choix) !== Boolean(it.saisie)).toBe(true);
          if (it.choix) {
            expect(it.bonne).toBeGreaterThanOrEqual(0);
            expect(new Set(it.choix).size).toBe(it.choix.length);
          }
        }
        expect(new Set(t.items.map((x) => x.id)).size).toBe(t.items.length);
      });
    });
  }
  it('la composition est reproductible pour une même graine', () => {
    const a = EPREUVES_BLANCHES[0].composer(etats, 7)[0].items.map((i) => i.id);
    const b = EPREUVES_BLANCHES[0].composer(etats, 7)[0].items.map((i) => i.id);
    expect(a).toEqual(b);
  });
});
