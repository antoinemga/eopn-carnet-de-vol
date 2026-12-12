import { describe, expect, it } from 'vitest';
import {
  avanceCap, bilan, cibleA, courbe, echantillon, ecartCap, franchir, makeMission, makeSeance, manetteEquilibre, pas, pilote,
  tauxVirage, turbulence, type Avion, type Echantillon, type Franchissement, type Mission, type TypeMission,
} from './pilotage';

/** Vole une mission avec le pilote automatique (ou sans rien toucher) et renvoie le bilan. */
function voler(m: Mission, auto: boolean) {
  const turb = turbulence(m.seed, m.turb);
  let s: Avion = { ...m.init };
  const trace: Echantillon[] = [echantillon(s)];
  const fr: Franchissement[] = [];
  let k = 0, acc = 0;
  const dt = 1 / 60;
  while (s.t < m.dureeS) {
    let c = { x: 0, y: 0, thr: s.thr };
    if (auto) {
      if (m.script) {
        // rejoue les consignes qui ont tracé le couloir
        let t0 = 0, seg = m.script[0];
        for (const g of m.script) { if (s.t >= t0) seg = g; t0 += g.dur; }
        c = pilote(s, seg);
      } else c = pilote(s, m.cibles[cibleA(m, s.t)]);
    }
    const n = pas(s, c, dt, turb);
    if (k < m.portes.length) {
      const f = franchir(m.portes[k], k, s, n);
      if (f) (fr.push(f), k++);
    }
    s = n;
    acc += dt;
    if (acc >= 0.1) (acc = 0), trace.push(echantillon(s));
  }
  return bilan(m, trace, fr);
}

describe('pilotage tête haute', () => {
  it('lois : taux de virage, équilibre, courbe du manche', () => {
    expect(tauxVirage(30, 360)).toBeCloseTo(1.75, 2);
    const s0: Avion = { t: 0, n: 0, e: 0, alt: 10000, hdg: 90, spd: 360, bank: 0, gamma: 0, thr: manetteEquilibre(360) };
    let s = s0;
    for (let i = 0; i < 600; i++) s = pas(s, { x: 0, y: 0, thr: s.thr }, 0.05);
    expect(Math.abs(s.spd - 360)).toBeLessThan(0.5);
    expect(Math.abs(s.alt - 10000)).toBeLessThan(1);
    expect(s.e).toBeGreaterThan(360 * 1.6878 * 29); // 30 s vers l'est
    expect(courbe(0.04)).toBe(0);
    expect(courbe(1)).toBeCloseTo(1);
    expect(courbe(-0.5)).toBeLessThan(0);
    expect(Math.abs(courbe(0.5))).toBeLessThan(0.5);
    expect(ecartCap(10, 350)).toBe(20);
    expect(ecartCap(350, 10)).toBe(-20);
    expect(avanceCap(30, 360)).toBeGreaterThan(1);
    expect(avanceCap(30, 360)).toBeLessThan(5);
  });

  it('séances déterministes, 4 missions à chaque échelon', () => {
    for (let e = 1; e <= 5; e++) {
      const a = makeSeance(e, 1234), b = makeSeance(e, 1234);
      expect(a.missions).toHaveLength(4);
      expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    }
  });

  it('le pilote automatique réussit chaque type de mission, le manche lâché échoue', () => {
    const types: TypeMission[] = ['palier', 'virage', 'niveau', 'couloir', 'consignes'];
    for (const t of types)
      for (const e of [1, 3, 5])
        for (const seed of [11, 222, 3333]) {
          const m = makeMission(t, e, seed);
          const auto = voler(m, true);
          expect(auto.score, `${t} e${e} graine ${seed} : ${auto.conseil}`).toBeGreaterThanOrEqual(0.7);
          if (t !== 'palier') expect(voler(m, false).score, `${t} e${e} sans pilote`).toBeLessThan(0.5);
        }
  });

  it('un couloir a des portes franchissables et un dépassement de cap est détecté', () => {
    const m = makeMission('couloir', 5, 77);
    expect(m.portes.length).toBe(14);
    const v = makeMission('virage', 1, 5);
    // vol au cap avec une sortie très tardive : dépassement attendu
    let s: Avion = { ...v.init };
    const tr: Echantillon[] = [];
    const c1 = v.cibles[1];
    while (s.t < v.dureeS) {
      const c = s.t < c1.t0 ? { x: 0, y: 0, thr: s.thr } : pilote(s, { hdg: c1.hdg! + Math.sign(ecartCap(c1.hdg!, v.init.hdg)) * 20, alt: c1.alt, bank: 30 });
      s = pas(s, c, 0.05);
      tr.push(echantillon(s));
    }
    const b = bilan(v, tr, []);
    expect(b.depassements.some((d) => d.grandeur === 'cap' && d.valeur >= 15)).toBe(true);
    expect(b.conseil).toMatch(/Cap dépassé/);
    expect(b.anticipations.length).toBeGreaterThan(0);
  });
});
