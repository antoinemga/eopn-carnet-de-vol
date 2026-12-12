import { describe, expect, it } from 'vitest';
import { bilanEssai, cibleP, makeSeance, pasP, pente } from './poursuite';

describe('poursuite', () => {
  it('séance de 8 essais aux phases progressives, déterministe', () => {
    const s = makeSeance(3, 11);
    expect(makeSeance(3, 11)).toEqual(s);
    expect(s.essais).toHaveLength(8);
    expect(s.essais.map((e) => [e.palonnier, e.calcul, e.alarme])).toEqual([
      [false, false, false], [false, false, false], [true, false, false], [true, false, false],
      [true, true, false], [true, true, false], [true, true, true], [true, true, true],
    ]);
    for (const e of s.essais) for (const c of e.calculs) expect(eval(c.texte.replace('×', '*').replace('−', '-'))).toBe(c.choix[c.juste]);
    expect(makeSeance(4, 1).essais[0].inertie).toBeGreaterThan(0);
    expect(makeSeance(3, 1).essais[0].inertie).toBe(0);
  });

  it('additions < 50 à l’échelon 1, tables à l’échelon 3', () => {
    for (let seed = 1; seed < 20; seed++) {
      for (const c of makeSeance(1, seed).essais[6].calculs) expect(c.choix[c.juste]).toBeLessThan(50);
      for (const c of makeSeance(3, seed).essais[6].calculs) expect(c.texte).toMatch(/^\d × \d$/);
    }
  });

  it('un pilote idéal (commande proportionnelle) suit la cible ; sans rien faire, l’erreur est grande', () => {
    for (const e of [1, 3, 5]) {
      const es = makeSeance(e, 5).essais[3];
      let s = { x: 0, y: 0, vx: 0, vy: 0, b: 0 };
      let libre = { x: 0, y: 0, vx: 0, vy: 0, b: 0 };
      const err: number[] = [], errL: number[] = [];
      const dt = 1 / 60;
      for (let t = 0; t < es.dureeS; t += dt) {
        // pilote idéal : vitesse et accélération de la cible, plus une correction de l'écart (et de la vitesse si inertie)
        const h = 0.02, tau = es.inertie, kd = tau ? 1.5 : 0;
        const c0 = cibleP(es, t), c1 = cibleP(es, t + h), cm = cibleP(es, t - h);
        const [cx, cy] = c0;
        const v = [(c1[0] - cm[0]) / (2 * h), (c1[1] - cm[1]) / (2 * h)], a = [(c1[0] - 2 * c0[0] + cm[0]) / (h * h), (c1[1] - 2 * c0[1] + cm[1]) / (h * h)];
        const ux = v[0] + tau * a[0] + 4 * (cx - s.x) + kd * (v[0] - s.vx) - s.b * 0.55;
        const uy = v[1] + tau * a[1] + 4 * (cy - s.y) + kd * (v[1] - s.vy);
        const m: [number, number] = [Math.max(-1, Math.min(1, ux / 1.5)), Math.max(-1, Math.min(1, uy / 1.5))];
        s = pasP(es, s, m, s.b > 0.05 ? 1 : s.b < -0.05 ? -1 : 0, t, dt);
        libre = pasP(es, libre, [0, 0], 0, t, dt);
        err.push(Math.hypot(cx - s.x, cy - s.y) / 2);
        errL.push(Math.hypot(cx - libre.x, cy - libre.y) / 2);
      }
      const b = bilanEssai(es, { err, bille: [], calc: [], alarme: 0 });
      expect(b.rms, `échelon ${e}`).toBeLessThan(0.06);
      expect(bilanEssai(es, { err: errL, bille: [], calc: [], alarme: 0 }).rms).toBeGreaterThan(0.15);
    }
  });

  it('pente : erreur 22, 19, 18… → négative ; alarme touchée étiquetée', () => {
    expect(pente([0.22, 0.19, 0.18, 0.17, 0.17, 0.16, 0.15, 0.15])).toBeLessThan(0);
    const es = makeSeance(2, 3).essais[6];
    expect(bilanEssai(es, { err: [0.02], bille: [0.1], calc: [{ ok: true }], alarme: 2 }).piege).toBe('poursuite-alarme');
  });
});
