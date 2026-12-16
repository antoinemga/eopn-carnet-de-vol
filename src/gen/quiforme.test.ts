import { describe, expect, it } from 'vitest';
import { REGISTRE } from '../content/registry';
import { chemin, colonnes, LIENS, NOEUDS_SEULS, profondeurs } from './quiforme';

describe('Qui forme qui', () => {
  it('chaque lien relie deux unités du registre, avec des sources du registre et le statut officiel', () => {
    for (const l of LIENS) {
      expect(REGISTRE.unites.has(l.de), l.de).toBe(true);
      expect(REGISTRE.unites.has(l.vers), l.vers).toBe(true);
      expect(l.statut).toBe('officiel');
      expect(l.sources.length).toBeGreaterThan(0);
      for (const s of l.sources) expect(REGISTRE.sources.has(s), s).toBe(true);
    }
    for (const n of NOEUDS_SEULS) {
      expect(REGISTRE.unites.has(n.id), n.id).toBe(true);
      for (const s of n.sources) expect(REGISTRE.sources.has(s), s).toBe(true);
    }
  });
  it('arbre sans cycle : CFAMI en tête, les escadrons au bout', () => {
    const p = profondeurs();
    expect(p.get('cfami-5-312')).toBe(0);
    expect(p.get('eac-315-christian-martell')).toBe(2);
    const cols = colonnes();
    expect(cols.flat().length).toBe(new Set(LIENS.flatMap((l) => [l.de, l.vers])).size);
    expect(cols[2][0]).toBe('eac-315-christian-martell');
  });
  it('le chemin du 2/3 Champagne remonte jusqu’à Salon sans passer par Avord', () => {
    const c = chemin('ec-2-3-champagne');
    expect(c.noeuds.has('cfami-5-312')).toBe(true);
    expect(c.noeuds.has('eat-319-capitaine-jean-dartigues')).toBe(false);
  });
});
