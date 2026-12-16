import { describe, expect, it } from 'vitest';
import { CHAINES, FAMILLES_ECHELON, inclinaisonExacte, isaExacte, juger, makeTete, piegeTete, rayonExact, tasExacte, type Famille } from './calcultete';
import { REGISTRE } from '../content/registry';

const SEEDS = 1000;

/** Familles tirables à chaque échelon (l'échelon 5 tire aussi les familles simples). */
const parEchelon = (e: number): Famille[] => (e === 5 ? [...CHAINES, ...FAMILLES_ECHELON[3]] : FAMILLES_ECHELON[e - 1]);

describe('calcul de tête du pilote', () => {
  it('valeurs physiques de référence', () => {
    expect(isaExacte(0)).toBe(15);
    expect(isaExacte(360)).toBeCloseTo(-56.3, 1);
    expect(isaExacte(400)).toBe(-56.5);
    expect(rayonExact(300)).toBeCloseTo(1.59, 2);
    expect(inclinaisonExacte(150)).toBeCloseTo(22.4, 1);
    // 250 kt CAS à 20 000 ft : environ 336 kt de TAS (compressibilité comprise).
    expect(tasExacte(250, 20000)).toBeGreaterThan(333);
    expect(tasExacte(250, 20000)).toBeLessThan(339);
    expect(tasExacte(150, 0)).toBeCloseTo(150, 1);
  });

  for (let e = 1; e <= 5; e++) {
    for (const f of parEchelon(e)) {
      it(`échelon ${e} · ${f} : tolérance contient règle et exact, règle à moins de 8 %`, () => {
        for (let s = 1; s <= SEEDS; s++) {
          const it = makeTete(e, s * 7919, f);
          expect(Number.isFinite(it.exact)).toBe(true);
          expect(Number.isFinite(it.regle)).toBe(true);
          expect(juger(it, it.exact)).toBe('juste');
          expect(juger(it, it.regle)).toBe('juste');
          for (const r of it.autresRegles) expect(juger(it, r)).toBe('juste');
          // Règle trompeuse : plus de 8 % d'écart (ou plus d'un pas quand la valeur est proche de zéro).
          const plancher = it.unite === 'NM' ? 0.1 : 1;
          expect(Math.abs(it.regle - it.exact)).toBeLessThanOrEqual(Math.max(0.08 * Math.abs(it.exact), plancher) + 1e-9);
          expect(it.etapes.length).toBeGreaterThanOrEqual(2);
          expect(it.etapes.length).toBeLessThanOrEqual(4);
          expect(it.enonce).not.toMatch(/NaN|undefined|Infinity/);
          for (const l of [...it.etapes, it.exactCalcul]) expect(l).not.toMatch(/NaN|undefined|Infinity/);
          for (const id of it.sources) expect(REGISTRE.sources.has(id)).toBe(true);
        }
      });
    }
  }

  it('plages de la spec', () => {
    for (let s = 1; s <= SEEDS; s++) {
      for (let e = 1; e <= 5; e++) {
        const r = makeTete(e, s, e >= 2 ? 'regle60' : 'temps');
        if (r.famille === 'regle60') expect(r.regle).toBeLessThanOrEqual(12);
        const inc = makeTete(e, s, 'inclinaison-std');
        if (inc.schema?.k === 'virage') {
          expect(inc.schema.v).toBeGreaterThanOrEqual(110);
          expect(inc.schema.v).toBeLessThanOrEqual(250);
        }
        const tas = makeTete(e, s, 'tas');
        if (tas.schema?.k === 'tas') {
          expect(tas.schema.alt).toBeLessThanOrEqual(20000);
          expect(tas.schema.cas).toBeLessThanOrEqual(250);
        }
        const v = makeTete(e, s, 'vent-travers');
        if (v.schema?.k === 'vent') expect(v.schema.theta).not.toBe(50);
        const c = makeTete(Math.min(e, 3), s, 'carburant');
        if (c.unite === 'kg') expect(Number.isInteger(c.exact)).toBe(true);
      }
    }
  });

  it('familles par échelon et item rejouable', () => {
    for (let s = 1; s <= 300; s++) {
      expect(FAMILLES_ECHELON[0]).toContain(makeTete(1, s).famille);
      expect(['tas', 'rayon', 'inclinaison-std', ...CHAINES]).not.toContain(makeTete(2, s).famille);
      expect(makeTete(3, s).famille).not.toBe('inclinaison-std');
      const a = makeTete(4, s);
      expect(makeTete(4, s)).toEqual(a);
    }
  });

  it('calage : sens et étiquettes', () => {
    for (let s = 1; s <= 200; s++) {
      const it = makeTete(3, s, 'recalage');
      expect(it.sens).toBeDefined();
      const plusBas = it.sens!.bon === 0;
      expect(it.schema?.k === 'calage' && it.schema.plusBas).toBe(plusBas);
      // Calage trop fort (q1 > q2) ⇒ plus bas qu'affiché.
      if (it.schema?.k === 'calage') expect(it.schema.q1 > it.schema.q2).toBe(plusBas);
      expect(piegeTete(it, it.exact, true)).toBe('sens-pression');
    }
    const v = makeTete(2, 3, 'vent-travers');
    if (v.schema?.k === 'vent' && Math.abs(v.schema.face - v.exact) > 2 * v.tolerance) expect(piegeTete(v, v.schema.face)).toBe('sinus-cosinus');
  });
});
