import { describe, expect, it } from 'vitest';
import { candidatValide, cleVisuelle, makeMatItem, type CaseFig } from './matrices';

describe('matrices', () => {
  it('déterministe, bon nombre de choix, une seule réponse valide, choix visuellement distincts', () => {
    for (let e = 1; e <= 5; e++)
      for (let seed = 1; seed <= 150; seed++) {
        const it = makeMatItem(e, seed);
        expect(makeMatItem(e, seed)).toEqual(it);
        expect(it.choix).toHaveLength(e === 5 ? 8 : 6);
        expect(it.choix.filter((c) => c.juste)).toHaveLength(1);
        const juste = it.choix.find((c) => c.juste)!;
        expect(juste.c).toEqual(it.grille[8]);
        for (const c of it.choix) expect(candidatValide(it.grille, c.c), `${it.key} ${c.piege}`).toBe(c.juste);
        expect(new Set(it.choix.map((c) => cleVisuelle(c.c))).size).toBe(it.choix.length);
      }
  });

  it('nombre d’attributs qui varient = échelon (1 à 4)', () => {
    for (let e = 1; e <= 4; e++)
      for (let seed = 1; seed <= 40; seed++) {
        const it = makeMatItem(e, seed);
        const g = it.grille as CaseFig[];
        const varie = (['forme', 'nombre', 'rempli', 'orient', 'taille'] as const).filter((a) => new Set(g.map((c) => c[a])).size > 1);
        expect(varie).toHaveLength(e);
        expect(it.regles).toHaveLength(e);
      }
  });

  it('leurres à un seul attribut faux, étiquetés par l’attribut', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const it = makeMatItem(3, seed);
      const rep = it.grille[8] as CaseFig;
      for (const c of it.choix) {
        if (c.juste || c.piege === 'matrice-copie') continue;
        const f = c.c as CaseFig;
        const diff = (['forme', 'nombre', 'rempli', 'orient', 'taille'] as const).filter((a) => f[a] !== rep[a]);
        expect(diff).toHaveLength(1);
        expect(c.piege).toBe(`matrice-${diff[0]}`);
      }
    }
  });

  it('échelon 5 : OU exclusif ligne par ligne, et l’union est un leurre', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const it = makeMatItem(5, seed);
      const pieges = it.choix.filter((c) => !c.juste).map((c) => c.piege);
      expect(pieges.every((p) => p === 'matrice-superposition' || p === 'matrice-copie')).toBe(true);
    }
  });
});
