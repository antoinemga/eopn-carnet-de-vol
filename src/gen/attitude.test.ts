import { describe, expect, it } from 'vitest';
import { coherent, makeAttItem } from './attitude';

describe('attitude inverse', () => {
  it('un seul tableau cohérent, leurres distincts, à chaque échelon', () => {
    for (let e = 1; e <= 5; e++)
      for (let s = 1; s <= 400; s++) {
        const it = makeAttItem(e, s * 7919);
        expect(it.choix).toHaveLength(4);
        expect(it.choix.filter((c) => c.juste)).toHaveLength(1);
        expect(it.choix.filter((c) => coherent(it, c.st))).toHaveLength(1);
        expect(coherent(it, it.choix.find((c) => c.juste)!.st)).toBe(true);
        const cles = new Set(it.choix.map((c) => `${c.st.bank}|${c.st.pitch}|${c.st.hdg}|${c.st.vs}`));
        expect(cles.size).toBe(4);
        for (const c of it.choix) if (!c.juste) expect(c.piege).toBeTruthy();
        // spec du fil Épreuves : un leurre de valeur s'écarte d'au moins 15° de la bonne inclinaison
        for (const c of it.choix) if (c.piege === 'attitude-inclinaison-valeur') expect(Math.abs(Math.abs(c.st.bank) - Math.abs(it.st.bank))).toBeGreaterThanOrEqual(15);
        expect(it.st.bank).not.toBe(0);
        if (e >= 2) expect(it.st.pitch).not.toBe(0);
      }
  });
  it('la vitesse verticale suit l’assiette (sauf le leurre variomètre)', () => {
    for (let s = 1; s <= 300; s++) {
      const it = makeAttItem(4, s);
      for (const c of it.choix) {
        if (c.piege === 'attitude-vario') expect(Math.sign(c.st.vs)).toBe(-Math.sign(c.st.pitch));
        else expect(Math.sign(c.st.vs)).toBe(Math.sign(c.st.pitch));
      }
    }
  });
  it('rejouable à la graine', () => {
    expect(makeAttItem(3, 42)).toEqual(makeAttItem(3, 42));
  });
  it('couvre chaque piège', () => {
    const vus = new Set<string>();
    for (let e = 1; e <= 5; e++) for (let s = 1; s <= 200; s++) makeAttItem(e, s).choix.forEach((c) => c.piege && vus.add(c.piege));
    expect([...vus].sort()).toEqual(['attitude-assiette', 'attitude-cap', 'attitude-inclinaison-inversee', 'attitude-inclinaison-valeur', 'attitude-vario']);
  });
});
