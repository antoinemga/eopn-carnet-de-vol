// Tests du calcul du tableau de préparation. À déplacer avec preparation.ts dans src/engine/.
// Une fois dans src/engine/, il tourne avec les autres tests (vitest inclut src/**/*.test.ts).
import { describe, expect, it } from 'vitest';
import type { Revision, Tentative } from '../../src/engine/types';
import { aFaireAujourdhui, EPREUVES_REF, preparation } from './preparation';

const T = '2026-12-15';
const ts = (jour: string, h = 18) => Date.UTC(+jour.slice(0, 4), +jour.slice(5, 7) - 1, +jour.slice(8, 10), h);
let n = 0;
const t = (jour: string, p: Partial<Tentative> = {}): Tentative => ({
  id: `t${n++}`,
  ts: ts(jour),
  module: 'maths',
  skill: 'mul',
  itemKey: 'mul:3:1',
  eopn: ['EOPN-012'],
  format: 'saisie',
  echelon: 3,
  seed: 1,
  reponse: '',
  resultat: 'juste',
  tempsMs: 3000,
  revision: false,
  ...p,
});
const de = (j: ReturnType<typeof preparation>, id: string) => j.find((x) => x.ref.id === id)!;

describe('preparation', () => {
  it('journal vide : une jauge par épreuve du référentiel, aucune mesure, aucune action sans calibrage', () => {
    const j = preparation([], [], T);
    expect(j).toHaveLength(EPREUVES_REF.length);
    expect(j.every((x) => x.mesure === 'aucune' && x.echelon === null && x.action === null)).toBe(true);
  });

  it('épreuve jamais mesurée avec calibrage : action « calibrer »', () => {
    const j = preparation([], [], T, { calibrage: { 'EOPN-009': ['banque:palonnier'] } });
    expect(de(j, 'EOPN-009').action?.type).toBe('calibrer');
  });

  it('hors appli : jamais de mesure, même si une tentative porte son id', () => {
    const j = preparation([t(T, { eopn: ['EOPN-004'] })], [], T);
    expect(de(j, 'EOPN-004').mesure).toBe('aucune');
  });

  it('mesure fragile sous 30 réponses, solide au-delà sur 3 jours', () => {
    const peu = Array.from({ length: 10 }, () => t(T));
    expect(de(preparation(peu, [], T), 'EOPN-012').mesure).toBe('fragile');
    const assez = ['2026-12-13', '2026-12-14', T].flatMap((d) => Array.from({ length: 10 }, () => t(d)));
    expect(de(preparation(assez, [], T), 'EOPN-012').mesure).toBe('solide');
  });

  it('tendance : échelon d’il y a 14 jours et écart', () => {
    const j = preparation([t('2026-11-20', { echelon: 2 }), t(T, { echelon: 3 })], [], T);
    const a = de(j, 'EOPN-012');
    expect(a.echelonAvant).toBe(2);
    expect(a.delta).toBeGreaterThan(0);
    expect(a.serie.at(-1)).toBe(3);
    expect(a.serie[0]).toBeNull();
  });

  it('les révisions dues passent avant le point faible', () => {
    const faux = Array.from({ length: 8 }, () => t(T, { resultat: 'faux' }));
    const dues: Revision[] = [{ itemKey: 'mul:3:1', module: 'maths', skill: 'mul', echelon: 3, seed: 1, dueDay: T, intervalle: 1, echecs: 1 }];
    expect(de(preparation(faux, [], T), 'EOPN-012').action?.type).toBe('travailler');
    expect(de(preparation(faux, dues, T), 'EOPN-012').action?.type).toBe('revisions');
  });

  it('à faire aujourd’hui : 3 actions au plus, une par épreuve, révisions d’abord', () => {
    const j = preparation(
      [t(T, { eopn: ['EOPN-001'] }), t(T, { eopn: ['EOPN-011'], module: 'instruments', skill: 'alt' })],
      [{ itemKey: 'x', module: 'instruments', skill: 'alt', echelon: 2, seed: 0, dueDay: T, intervalle: 1, echecs: 1 }],
      T,
      { calibrage: { 'EOPN-009': ['banque:palonnier'], 'EOPN-014': ['banque:salle-operations'], 'EOPN-013': ['banque:multitache'] } },
    );
    const a = aFaireAujourdhui(j);
    expect(a.length).toBeLessThanOrEqual(3);
    expect(a[0].action.type).toBe('revisions');
    expect(new Set(a.map((x) => x.jauge.ref.id)).size).toBe(a.length);
  });
});
