import { describe, expect, it } from 'vitest';
import { classer, egalite, makeSoItem, minutes, piegeSo, type Contact } from './salleops';

const c = (id: string, ident: Contact['ident'], dist: number, sens: Contact['sens'] = 'approche', vit = 120, type: Contact['type'] = 'drone'): Contact => ({ id, ident, dist, sens, vit, type, cap: 0 });

describe('salle d’opérations', () => {
  it('reproduit les exemples de la spec', () => {
    expect(classer([c('W', 'ami', 10), c('X', 'inconnu', 20), c('Y', 'hostile', 35), c('Z', 'hostile', 15)], ['R1', 'R2'])[0]).toBe('Z');
    const ex2 = [c('A', 'inconnu', 30), c('B', 'hostile', 40, 'eloigne', 20, 'navire'), c('C', 'ami', 12, 'approche', 400, 'avion de ligne'), c('D', 'inconnu', 4, 'eloigne', 120, 'hélicoptère'), c('E', 'hostile', 25), c('F', 'inconnu', 18, 'approche', 20, 'navire')];
    expect(classer(ex2, ['R1', 'R2', 'R3', 'R4'])).toEqual(['D', 'E', 'F', 'A', 'B', 'C']);
    const P = c('P', 'inconnu', 30, 'approche', 360), Q = c('Q', 'inconnu', 20, 'approche', 120);
    expect([minutes(P), minutes(Q)]).toEqual([5, 10]);
    expect(classer([Q, P], ['R1', 'R3', 'R4', 'R5'])).toEqual(['P', 'Q']);
    expect(piegeSo(ex2, ['R1', 'R2', 'R3', 'R4'], classer(ex2, ['R1', 'R2', 'R3']))).toBe('structuration-exception');
    expect(piegeSo(ex2, ['R1', 'R2', 'R3', 'R4'], classer(ex2, ['R1', 'R2', 'R4']))).toBe('structuration-eloigne');
  });

  it('items déterministes, sans égalité, où chaque règle de l’échelon compte', () => {
    for (let e = 1; e <= 5; e++)
      for (let seed = 1; seed <= 120; seed++) {
        const it = makeSoItem(e, seed);
        expect(makeSoItem(e, seed)).toEqual(it);
        expect(it.contacts).toHaveLength([4, 5, 6, 6, 7][e - 1]);
        expect(egalite(it.contacts, it.regles)).toBe(false);
        expect(it.attendu).toEqual(classer(it.contacts, it.regles));
        expect(it.etapes.at(-1)!.ordre).toEqual(it.attendu);
        if (e >= 3) expect(classer(it.contacts, it.regles.filter((r) => r !== 'R3'))).not.toEqual(it.attendu);
        if (e >= 4) expect(classer(it.contacts, it.regles.filter((r) => r !== 'R4'))).not.toEqual(it.attendu);
        if (e === 5) {
          for (const k of it.contacts) if (k.sens === 'approche') expect(Number.isInteger((k.dist / k.vit) * 60)).toBe(true);
          expect(it.maj).toBeDefined();
          expect(it.maj!.attendu).not.toEqual(it.attendu);
          expect(egalite(it.maj!.contacts, it.regles)).toBe(false);
        }
      }
  });
});
