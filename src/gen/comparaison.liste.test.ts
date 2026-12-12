import { describe, expect, it } from 'vitest';
import { justeListe, piegeListe } from './comparaison';

const it5 = {
  paires: [
    { a: 'AB', b: 'AB', diff: null },
    { a: 'O1', b: '01', diff: { type: 'proche' as const, pos: 0 } },
    { a: 'AB', b: 'AB', diff: null },
    { a: 'XY', b: 'YX', diff: { type: 'transposition' as const, pos: 0 } },
    { a: 'CD', b: 'CD', diff: null },
  ],
  reponse: '2',
};

describe('comparaison en liste par toucher', () => {
  it('exige exactement les paires différentes', () => {
    expect(justeListe(it5, [1, 3])).toBe(true);
    expect(justeListe(it5, [3, 1])).toBe(true);
    expect(justeListe(it5, [1])).toBe(false);
    expect(justeListe(it5, [1, 3, 4])).toBe(false);
  });
  it('étiquette la paire exacte', () => {
    expect(piegeListe(it5, [1, 3])).toBeUndefined();
    expect(piegeListe(it5, [3])).toBe('comparaison-proche');
    expect(piegeListe(it5, [1])).toBe('comparaison-transposition');
    expect(piegeListe(it5, [0, 1, 3])).toBe('comparaison-fausse-alarme');
  });
});
