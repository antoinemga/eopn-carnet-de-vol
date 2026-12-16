import { describe, expect, it } from 'vitest';
import { REGISTRE } from '../content/registry';
import { aligner, initiale, lireSigles, makeSigle, memeMot, piocheDe } from './sigles';

const TOUS = lireSigles([...REGISTRE.termes.values()], [...REGISTRE.unites.values()]);
const par = (s: string) => TOUS.find((x) => x.sigle === s);

describe('décodeur de sigles', () => {
  it('lit le glossaire du fil 09', () => {
    expect(TOUS.length).toBeGreaterThanOrEqual(20);
    expect(par('ETD')).toBeUndefined();
    expect(par('ERVTS')!.sens[0].developpe).toBe('escadron de ravitaillement en vol et de transport stratégique');
    expect(par('EARTS')!.sens[0].mots.at(-1)).toBe('stratégiques');
    expect(par('EAC')!.sens[0].developpe).toBe('école de l’aviation de chasse'.replace('’', "'")); // apostrophe du glossaire
    expect(par('EDCA')!.sens[0].unite).toBe('edca-36-berry');
    const eto = par('ETO')!;
    expect(eto.sens.map((s) => s.mots[1].toLowerCase()).sort()).toEqual(['transformation', 'transition']);
    expect(eto.sens.map((s) => s.unite).sort()).toEqual(['eto-2-61-franche-comte', 'eto-2-8-nice']);
    for (const s of TOUS) {
      for (const id of s.sources) expect(REGISTRE.sources.has(id)).toBe(true);
      for (const v of s.sens) {
        expect(v.mots.map(initiale).join('')).toBe(s.sigle);
        if (v.unite) expect(REGISTRE.unites.has(v.unite)).toBe(true);
      }
    }
  });

  it('aligne lettre par lettre', () => {
    expect(aligner('CIEH', 'Centre d’instruction des équipages d’hélicoptères 341')?.mots).toEqual(['Centre', 'instruction', 'équipages', 'hélicoptères']);
    expect(aligner('EC', 'Groupe de chasse')).toBeNull();
  });

  it('items : tuiles valides et reproductibles', () => {
    for (let e = 1; e <= 5; e++) {
      expect(piocheDe(TOUS, e).length).toBeGreaterThan(5);
      for (let seed = 1; seed <= 400; seed++) {
        const it = makeSigle(TOUS, e, seed);
        expect(makeSigle(TOUS, e, seed)).toEqual(it);
        expect(it.lettres.length).toBe(it.s.sigle.length);
        for (const l of it.lettres) {
          expect(l.tuiles.filter((t) => memeMot(t, l.bon))).toHaveLength(1);
          expect(new Set(l.tuiles.map((t) => t.toLowerCase())).size).toBe(l.tuiles.length);
          expect(l.tuiles.length).toBeGreaterThanOrEqual(3);
          // Un leurre ne commence jamais par une autre lettre.
          for (const t of l.tuiles) expect(initiale(t)).toBe(l.lettre);
          // Un leurre n'est jamais le bon mot d'une autre lettre du même sigle.
          for (const t of l.tuiles) if (!memeMot(t, l.bon)) expect(it.sens.mots.some((m) => memeMot(m, t))).toBe(false);
        }
        if (e >= 4) expect(it.melange!.length).toBe(2 * it.lettres.length);
        else expect(it.melange).toBeNull();
      }
    }
    // Accord singulier/pluriel : piège seulement à l'échelon 5.
    const s4 = makeSigle(TOUS, 4, 3, 'ERVTS').lettres.at(-1)!;
    expect(s4.tuiles.some((t) => t === 'stratégiques')).toBe(false);
    const s5 = makeSigle(TOUS, 5, 3, 'ERVTS').lettres.at(-1)!;
    expect(s5.tuiles).toContain('stratégiques');
    expect(makeSigle(TOUS, 3, 1, 'EDCA').suite?.bon).toBe('de l’escadron');
  });
});
