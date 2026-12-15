import { describe, expect, it } from 'vitest';
import { blocCorpus, chercher, decouperCitations, mots, nombreFiches } from './corpus';

describe('corpus JARVIS', () => {
  it('rassemble des centaines de fiches sourcées', () => {
    expect(nombreFiches()).toBeGreaterThan(300);
  });
  it('normalise les mots', () => {
    expect(mots('Les Hélicoptères du Caracal')).toEqual(['helicoptere', 'caracal']);
  });
  it('trouve les fiches proches, sujet compris', () => {
    const r = chercher('quel est son plafond ?', 'la fiche Rafale C');
    expect(r.length).toBeGreaterThan(0);
    expect(r.slice(0, 3).some((f) => f.lieu.includes('Rafale C') && f.texte.toLowerCase().includes('plafond'))).toBe(true);
    const e = chercher('Où est basé le Gascogne ?');
    expect(e.some((f) => f.texte.includes('Gascogne'))).toBe(true);
    expect(blocCorpus(r)).toContain('SOURCES');
  });
  it('découpe les citations connues seulement', () => {
    const r = chercher('plafond Rafale C');
    const id = r[0].sources[0];
    const parts = decouperCitations(`Le plafond est haut [${id}]. Faux [pas-une-source].`);
    expect(parts.some((p) => 'ids' in p && p.ids[0] === id)).toBe(true);
    expect(parts.some((p) => 'texte' in p && p.texte.includes('[pas-une-source]'))).toBe(true);
  });
});
