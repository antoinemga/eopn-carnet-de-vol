import { describe, expect, it } from 'vitest';
import { makeSuiteItem, predictions, type SuiteSkill } from './suites';

const L = (s: string) => s.split(' ').map((c) => (c === '?' ? null : c.charCodeAt(0) - 64));

describe('suites', () => {
  it('retrouve les exemples résolus de la spécification', () => {
    expect([...predictions([3, 10, 17, 24, 31, null], false, false).keys()]).toEqual([38]);
    expect([...predictions([4, 6, 10, 16, 24, null], false, false).keys()]).toContain(34);
    expect([...predictions([1, 4, 8, 11, 22, 25, null], false, false).keys()]).toEqual([50]);
    expect([...predictions([3, 20, 6, 17, 12, 14, 24, null], false, false).keys()]).toEqual([11]);
    expect([...predictions(L('B E H K ?'), true, false).keys()]).toEqual([14]);
  });

  it('chaque item est rejouable, non ambigu et cohérent, à tous les échelons', () => {
    for (const skill of ['suites-nombres', 'suites-lettres'] as SuiteSkill[])
      for (let e = 1; e <= 5; e++)
        for (let s = 0; s < 60; s++) {
          const a = makeSuiteItem(skill, e, s * 7919 + 13);
          expect(makeSuiteItem(skill, e, s * 7919 + 13)).toEqual(a);
          expect(a.termes[a.manquant]).toBeNull();
          const p = predictions(a.termes, a.lettres, e >= 4 && a.lettres);
          expect([...p.keys()]).toEqual([a.reponse]);
          expect(a.regleChoix).toHaveLength(3);
          expect(new Set(a.regleChoix).size).toBe(3);
          expect(a.regleChoix).toContain(a.regle);
          expect(a.leurres.every((l) => l.valeur !== a.reponse)).toBe(true);
        }
  });
});
