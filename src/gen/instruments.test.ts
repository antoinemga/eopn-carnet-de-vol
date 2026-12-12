import { describe, expect, it } from 'vitest';
import { INST_SKILLS, makeInstItem, pitchFor, turnRate, type InstSkill } from './instruments';

const ALL = Object.keys(INST_SKILLS) as InstSkill[];

describe('items de lecture d’instruments', () => {
  it('sont déterministes et cohérents', () => {
    for (const sk of ALL)
      for (let e = 1; e <= 5; e++)
        for (let seed = 1; seed <= 300; seed++) {
          const it = makeInstItem(sk, e, seed);
          expect(makeInstItem(sk, e, seed)).toEqual(it);
          expect(it.choices, it.key).toContain(it.answerText);
          expect(new Set(it.choices).size, `${it.key} ${it.choices.join(" | ")}`).toBe(it.choices.length);
          if (sk !== "turn" && sk !== "att") expect(it.choices.length, it.key).toBe(4);
          expect(it.st.alt).toBeGreaterThanOrEqual(0);
          expect(it.st.alt).toBeLessThan(40_000);
          expect(it.st.hdg).toBeGreaterThanOrEqual(0);
          expect(it.st.hdg).toBeLessThan(360);
          expect(it.limitS).toBeGreaterThan(0);
        }
  });
});

describe('physique simplifiée', () => {
  it('virage standard : environ 3°/s à 25° d’inclinaison et 140 kt', () => {
    expect(turnRate(25, 140)).toBeGreaterThan(3.3);
    expect(turnRate(25, 140)).toBeLessThan(3.9);
  });
  it('assiette nulle en palier, positive en montée', () => {
    expect(pitchFor(0, 140)).toBe(0);
    expect(pitchFor(1000, 140)).toBeGreaterThan(0);
    expect(pitchFor(-1000, 140)).toBeLessThan(0);
  });
});

describe('cadran fantôme', () => {
  it('interroge les six cadrans, sans mise en évidence, avec un affichage qui raccourcit', () => {
    const vus = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      const it = makeInstItem('cadran-flash', 3, seed);
      expect(it.focus).toBeNull();
      expect(it.flashS).toBe(1.5);
      vus.add(it.sous!);
      expect(it.answerText).toBe(makeInstItem(it.sous!, 3, seed).answerText);
    }
    expect(vus.size).toBe(6);
    const d = [1, 2, 3, 4, 5].map((e) => makeInstItem('cadran-flash', e, 9).flashS!);
    expect(d).toEqual([...d].sort((a, b) => b - a));
    expect(d[0]).toBe(3);
    expect(d[4]).toBe(0.8);
  });
});
