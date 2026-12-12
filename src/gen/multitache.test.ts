import { describe, expect, it } from 'vitest';
import { cible, makeMultiEssai, scorer, type Mesures } from './multitache';

const parfait = (duree: number, nCalc: number): Mesures => ({
  echantillons: Array.from({ length: duree * 10 }, (_, i) => ({ t: i / 10, err: 0.02 })),
  rouges: [{ t: 10, rt: 0.8 }],
  reponses: Array.from({ length: nCalc }, (_, i) => ({ t: 5 + i * 10, ok: true, ms: 2000 })),
  leurreTouche: 0,
});

describe('multitâche', () => {
  it('exemples de la spec : échelon 1 = 60 s, 2 jauges ; échelon 5 = leurres à 20, 50, 75 s, deux changements de priorité', () => {
    const e1 = makeMultiEssai(1, 42);
    expect(makeMultiEssai(1, 42)).toEqual(e1);
    expect(e1.dureeS).toBe(60);
    expect(e1.jauges).toHaveLength(2);
    expect(e1.calculs).toHaveLength(0);
    const e5 = makeMultiEssai(5, 3);
    expect(e5.leurres).toEqual([20, 50, 75]);
    expect(e5.priorites).toHaveLength(3);
    expect(makeMultiEssai(4, 3).priorites).toHaveLength(2);
    expect(makeMultiEssai(3, 3).jauges).toHaveLength(4);
  });

  it('cible dans la zone, calculs justes et sans doublon', () => {
    for (let seed = 1; seed <= 30; seed++)
      for (let e = 1; e <= 5; e++) {
        const es = makeMultiEssai(e, seed);
        for (let t = 0; t < es.dureeS; t += 0.5) for (const v of cible(es, t)) expect(Math.abs(v)).toBeLessThanOrEqual(0.9);
        for (const c of es.calculs) {
          expect(new Set(c.choix).size).toBe(3);
          expect(eval(c.texte.replace('×', '*').replace('−', '-'))).toBe(c.choix[c.juste]);
        }
      }
  });

  it('score : essai propre ≥ 70 %, priorité négligée et leurre touché étiquetés', () => {
    const es = makeMultiEssai(4, 9);
    const m = parfait(es.dureeS, es.calculs.length);
    const s = scorer(es, m);
    expect(s.compose).toBeGreaterThan(0.85);
    expect(s.ok).toBe(true);
    expect(s.piege).toBeUndefined();
    const ch = es.priorites[1];
    const mauvais: Mesures =
      ch.tache === 'jauges'
        ? { ...m, rouges: [...m.rouges, { t: ch.t + 3, rt: 5 }] }
        : ch.tache === 'calcul'
          ? { ...m, reponses: [...m.reponses, { t: ch.t + 2, ok: false, ms: null }] }
          : { ...m, echantillons: m.echantillons.map((x) => (x.t >= ch.t && x.t < ch.t + 10 ? { ...x, err: 0.4 } : x)) };
    expect(scorer(es, mauvais).piege).toBe('multitache-priorite');
    const e5 = makeMultiEssai(5, 9);
    expect(scorer(e5, { ...parfait(90, e5.calculs.length), leurreTouche: 1 }).piege).toBe('multitache-leurre');
  });
});
