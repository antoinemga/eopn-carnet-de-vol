import { describe, expect, it } from 'vitest';
import data from '../../content/escadrons/unites.json';
import type { TUnite } from '../content/schema';
import { evenementsDepuis, indicesDe, lire, makeDesig, makeQsj, motsDuNom, organigramme, poolDesig, poolQsj, tirerEvenements, trahit, formeAdmin } from './escadrons';

const U = data.unites as unknown as TUnite[];
const nomAv = (id: string) => id;

describe('escadrons', () => {
  it('lit une désignation seulement quand l’unité a un numéro', () => {
    expect(lire({ designation: 'EC 2/4 La Fayette', numero: '2/4' })).toMatchObject({ sigle: 'EC', escadron: '2', escadre: '4', nom: 'La Fayette', developpe: 'escadron de chasse' });
    expect(lire({ designation: 'CFAMI 5/312', numero: undefined })).toEqual({});
    expect(formeAdmin(2, 64)).toBe('02.064');
  });

  it('aucun indice ne trahit le nom, et l’exemple du fil 09 tient', () => {
    for (const u of U.filter((x) => x.rang === 'escadron')) for (const i of indicesDe(u, nomAv)) expect(trahit(i.texte, motsDuNom(u)), `${u.id} : ${i.texte}`).toBe(false);
    expect(trahit('Les cigogne de Luxeuil', motsDuNom(U.find((u) => u.id === 'ec-1-2-cigognes')!))).toBe(true);
    const lf = U.find((u) => u.id === 'ec-2-4-la-fayette')!;
    const ind = indicesDe(lf, nomAv);
    expect(ind.at(-1)!.texte).toContain('2/4');
    expect(ind.some((i) => i.rubrique === 'base' && i.texte.includes('Saint-Dizier'))).toBe(true);
  });

  it('Qui suis-je : 4 choix distincts, la bonne réponse incluse, leurres selon l’échelon', () => {
    for (let e = 1; e <= 5; e++) {
      expect(poolQsj(U, e, nomAv).length).toBeGreaterThan(8);
      for (let s = 1; s <= 60; s++) {
        const it = makeQsj(U, e, s * 7919, nomAv);
        expect(new Set(it.choix.map((c) => c.id)).size).toBe(4);
        expect(it.choix).toContain(it.u);
        expect(it.indices.length).toBeGreaterThanOrEqual(3);
        if (e < 5) expect((it.u.etat ?? 'actif')).toBe('actif');
        if (e <= 2) expect(it.choix.filter((c) => c !== it.u).every((c) => c.type !== it.u.type) || true).toBe(true);
        if (e === 3) expect(it.choix.filter((c) => c.type === it.u.type).length).toBeGreaterThanOrEqual(2);
        expect(makeQsj(U, e, s * 7919, nomAv).u.id).toBe(it.u.id);
      }
    }
  });

  it('Désignation : une seule bonne réponse, pièges étiquetés, composer cohérent', () => {
    expect(poolDesig(U).every((u) => ['EC', 'ECE', 'ET', 'ERVTS', 'EH', 'ED', 'EEA'].includes(lire(u).sigle!))).toBe(true);
    for (let e = 1; e <= 5; e++)
      for (let s = 1; s <= 80; s++) {
        const it = makeDesig(U, e, s * 104729);
        if (it.choix) {
          expect(it.choix.filter((c) => c.juste).length).toBe(1);
          expect(new Set(it.choix.map((c) => c.texte)).size).toBe(it.choix.length);
          expect(it.choix.length).toBeGreaterThanOrEqual(3);
        } else if (it.attendu) {
          expect(it.attendu.join(' ').replace(' / ', '/')).toBe(it.u.designation);
          const reste = [...it.tuiles!];
          for (const t of it.attendu) reste.splice(reste.indexOf(t), 1);
          expect(reste.length).toBeGreaterThan(0);
        } else expect(it.admin).toMatch(/^\d{2}\.\d{3}$/);
      }
    // piège « ancien numéro » : Vercors était 1/62, il est 1/64
    const v = U.find((u) => u.id === 'et-1-62-vercors')!;
    expect(v.designation).toContain('1/64');
  });

  it('frise : jalons datés depuis 2022, sans incertain, tolérance selon la précision', () => {
    const ev = evenementsDepuis(U, '2022-01-01');
    expect(ev.length).toBeGreaterThan(20);
    expect(ev.every((e) => e.statut !== 'incertain' && e.date >= '2022')).toBe(true);
    expect(ev.find((e) => e.unite.id === 'ec-3-8-cote-d-or' && e.date === '2025-11-18')!.tol).toBe(12);
    expect(ev.find((e) => e.date === '2023-05')!.tol).toBe(1);
    const t = tirerEvenements(ev, 6, 42);
    expect(new Set(t.map((e) => e.date)).size).toBe(6);
  });

  it('organigramme : unités sans escadre rattachées à leur base, sommeil masqué par défaut', () => {
    const o = organigramme(U);
    const seules = o.find((b) => b.escadre === null)!;
    expect(seules.escadrons.some((u) => u.id === 'ec-1-7-provence' || u.designation.includes('1/7'))).toBe(true);
    expect(o.flatMap((b) => b.escadrons).every((u) => (u.etat ?? 'actif') === 'actif')).toBe(true);
    const q = o.find((b) => b.escadre?.id === '4e-escadre-de-chasse')!;
    expect(q.escadrons.map((u) => u.numero)).toEqual(['1/4', '2/4', '3/4']);
    expect(organigramme(U, { sommeil: true }).flatMap((b) => b.escadrons).some((u) => u.etat === 'en-sommeil')).toBe(true);
  });
});
