import { describe, expect, test } from 'vitest';
import { REGISTRE } from '../content/registry';
import { CHANGEMENTS, makePerime, VERIFIE_AU } from './perime';

describe('Vrai ou périmé ?', () => {
  test('chaque changement est sourcé dans le registre et officiel', () => {
    for (const c of CHANGEMENTS) {
      expect(c.sources.length).toBeGreaterThan(0);
      for (const s of c.sources) expect(REGISTRE.sources.has(s), s).toBe(true);
      expect(c.statut).toBe('officiel');
    }
  });
  test('la fiche précède le changement (avant) ou le suit (après), jamais après la vérification', () => {
    for (let seed = 1; seed < 400; seed++) {
      const it = makePerime(1 + (seed % 5), seed);
      const d = it.c.date.slice(0, 7);
      if (it.cote === 'avant') expect(it.fiche < d).toBe(true);
      else if (it.cote === 'apres') expect(it.fiche >= d).toBe(true);
      else expect(it.affirmation).toBe(it.c.leurre);
      expect(it.fiche <= VERIFIE_AU.slice(0, 7)).toBe(true);
    }
  });
  test('un leurre n’est jamais l’avant ni l’après', () => {
    for (const c of CHANGEMENTS) if (c.leurre) expect([c.avant, c.apres]).not.toContain(c.leurre);
  });
  test('échelon 1 : seulement sommeil et création ; reproductible', () => {
    for (let seed = 1; seed < 100; seed++) expect(['sommeil', 'creation']).toContain(makePerime(1, seed).c.nature);
    expect(makePerime(3, 42)).toEqual(makePerime(3, 42));
  });
});
