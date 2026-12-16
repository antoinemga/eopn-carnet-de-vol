import { describe, expect, it } from 'vitest';
import { analyserReponse } from './JarvisReponse';

const faits = [
  { id: 'hg-a', texte: 'Envergure : 10,9 m', statut: 'constructeur' },
  { id: 'hg-b', texte: 'Longueur : 15,3 m', statut: 'officiel' },
];

describe('analyserReponse', () => {
  it('numérote les sources dans l’ordre d’apparition et accepte [a, b]', () => {
    const r = analyserReponse('Le Rafale mesure 15,3 m de long [hg-b]. Son envergure est de 10,9 m [hg-a, hg-b].', faits);
    expect(r.sources.map((s) => s.fait.id)).toEqual(['hg-b', 'hg-a']);
    expect(r.paragraphes[0][1].cites).toEqual([2, 1]);
    expect(r.paragraphes[0][0].texte).toBe('Le Rafale mesure 15,3 m de long.');
  });
  it('retire un id inventé et le compte', () => {
    const r = analyserReponse('Il emporte six missiles air-air sous les ailes [hg-zz].', faits);
    expect(r.inventes).toEqual(['hg-zz']);
    expect(r.sansSource).toBe(1);
  });
  it('« hors fiches, à vérifier » marque la phrase même courte', () => {
    const r = analyserReponse('Premier vol en 1991 (hors fiches, à vérifier).', faits);
    expect(r.paragraphes[0][0].sans).toBe(true);
    expect(r.paragraphes[0][0].texte).toBe('Premier vol en 1991.');
  });
});
