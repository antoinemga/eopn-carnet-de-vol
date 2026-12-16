import { describe, expect, it } from 'vitest';
import { REGISTRE } from '../content/registry';
import { BASES } from '../geo/carte-data';
import { BASES_CARTE, distanceKm, makeParcours, PARCOURS, ROLE_BASE, SOURCES_ROLES } from './parcours';

describe('trace ton parcours', () => {
  it('données cohérentes avec le contenu', () => {
    for (const p of PARCOURS) {
      expect(p.etapes.filter((s) => s.macaron)).toHaveLength(1);
      for (const s of p.etapes) {
        expect(BASES.some((b) => b.id === s.base)).toBe(true);
        expect(ROLE_BASE[s.base]).toBeDefined();
        if (s.unite) expect(REGISTRE.unites.get(s.unite)?.base).toBe(s.base);
      }
      // Deux étapes consécutives ne partagent pas une base (une touche = une étape).
      for (let i = 1; i < p.etapes.length; i++) expect(p.etapes[i].base).not.toBe(p.etapes[i - 1].base);
      for (const id of p.sources) expect(REGISTRE.sources.has(id)).toBe(true);
    }
    for (const id of SOURCES_ROLES) expect(REGISTRE.sources.has(id)).toBe(true);
    for (const id of BASES_CARTE) expect(BASES.some((b) => b.id === id)).toBe(true);
    // Salon - Cognac : environ 500 km à vol d'oiseau.
    expect(distanceKm('ba701', 'ba709')).toBeGreaterThan(450);
    expect(distanceKm('ba701', 'ba709')).toBeLessThan(560);
  });
  it('échelons', () => {
    for (let s = 1; s < 200; s++) {
      expect(makeParcours(1, s).vrac).not.toBeNull();
      expect(makeParcours(2, s).macaron).toBe(true);
      expect(makeParcours(3, s).noms).toBe(false);
      const a = makeParcours(4, s);
      expect(a.avions).not.toBeNull();
      a.avions!.forEach((choix, i) => {
        expect(choix).toContain(a.p.etapes[i].avion);
        expect(new Set(choix).size).toBe(choix.length);
      });
    }
  });
});
