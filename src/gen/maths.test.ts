import { describe, expect, it } from 'vitest';
import { MENTAL, PROBLEMS, isCorrect, makeMathItem, parseAnswer, type MathSkill } from './maths';

const ALL: MathSkill[] = [...MENTAL, ...PROBLEMS];

describe('générateurs de maths', () => {
  it('sont déterministes pour une même graine', () => {
    for (const sk of ALL) for (let e = 1; e <= 5; e++) expect(makeMathItem(sk, e, 1234)).toEqual(makeMathItem(sk, e, 1234));
  });

  it('produisent des réponses finies, acceptées par le correcteur', () => {
    for (const sk of ALL)
      for (let e = 1; e <= 5; e++)
        for (let seed = 1; seed <= 300; seed++) {
          const it = makeMathItem(sk, e, seed);
          expect(Number.isFinite(it.answer), `${it.key}`).toBe(true);
          expect(it.prompt.length).toBeGreaterThan(2);
          expect(it.why.length).toBeGreaterThan(5);
          expect(isCorrect(it, it.answerText), `${it.key} : ${it.prompt} → ${it.answerText}`).toBe(true);
        }
  });

  it('QCM : quatre propositions distinctes dont la bonne', () => {
    for (const sk of PROBLEMS)
      for (let e = 1; e <= 5; e++)
        for (let seed = 1; seed <= 300; seed++) {
          const it = makeMathItem(sk, e, seed);
          expect(it.choices, it.key).toBeDefined();
          expect(it.choices).toHaveLength(4);
          expect(new Set(it.choices).size, `${it.key} ${it.choices?.join(' | ')}`).toBe(4);
          expect(it.choices).toContain(it.answerText);
        }
  });

  it('calcul mental : saisie libre, sans propositions', () => {
    for (const sk of MENTAL) expect(makeMathItem(sk, 3, 7).choices).toBeUndefined();
  });

  it('le corrigé refuse une mauvaise réponse', () => {
    const it = makeMathItem('mul', 3, 42);
    expect(isCorrect(it, String(it.answer + 1))).toBe(false);
    expect(isCorrect(it, '')).toBe(false);
  });
});

describe('lecture des saisies françaises', () => {
  it.each([
    ['12,5', 12.5],
    ['1 250', 1250],
    ['1.250', 1250],
    ['0,375', 0.375],
    ['-4', -4],
    ['36 %', 36],
    ['185 km', 185],
  ])('%s → %d', (raw, v) => expect(parseAnswer(raw)).toBe(v));
  it('rejette le texte', () => expect(parseAnswer('abc')).toBeNull());
});
