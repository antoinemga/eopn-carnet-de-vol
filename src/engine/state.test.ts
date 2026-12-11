import { describe, expect, it } from 'vitest';
import { dueRevisions, emptyEtat, foldAll, foldSeance, median, streak } from './state';
import type { Seance, Tentative } from './types';

let n = 0;
function t(p: Partial<Tentative>): Tentative {
  n += 1;
  return {
    id: `t${n}`,
    ts: n,
    module: 'maths',
    skill: 'mul',
    itemKey: `k${n}`,
    eopn: ['EOPN-001'],
    format: 'saisie',
    echelon: 1,
    seed: n,
    reponse: '',
    resultat: 'juste',
    tempsMs: 3000,
    revision: false,
    ...p,
  };
}
function s(id: string, jour: string, ts: Tentative[], contexte: Seance['contexte'] = 'mission'): Seance {
  return { id, schema: 1, debut: Date.parse(`${jour}T10:00:00Z`), fin: 1, jour, tz: 60, appareil: 'test', contexte, duree: 15, tentatives: ts };
}

describe('pliage du journal', () => {
  it('est idempotent grâce au filigrane', () => {
    const se = s('a', '2026-12-11', [t({}), t({})]);
    const e1 = foldSeance(emptyEtat('maths'), se);
    const e2 = foldSeance(e1, se);
    expect(e2).toBe(e1);
    expect(e1.skills.mul.n).toBe(2);
  });

  it('ignore les tentatives des autres modules', () => {
    const se = s('a', '2026-12-11', [t({ module: 'instruments', skill: 'alt' })]);
    const e = foldSeance(emptyEtat('maths'), se);
    expect(e.skills).toEqual({});
    expect(e.jours).toEqual([]);
  });

  it('monte de 0,1 par réussite et descend de 0,4 par erreur, entre 1 et 5', () => {
    const ok = Array.from({ length: 10 }, () => t({ tempsMs: 3000 }));
    let e = foldSeance(emptyEtat('maths'), s('a', '2026-12-11', ok));
    expect(e.skills.mul.echelon).toBeCloseTo(2, 5);
    e = foldSeance(e, s('b', '2026-12-11', [t({ resultat: 'faux' })]));
    expect(e.skills.mul.echelon).toBeCloseTo(1.6, 5);
    const many = Array.from({ length: 10 }, () => t({ resultat: 'faux' }));
    e = foldSeance(e, s('c', '2026-12-11', many));
    expect(e.skills.mul.echelon).toBe(1);
  });

  it('donne un bonus aux réponses plus rapides que la médiane', () => {
    const e = foldSeance(emptyEtat('maths'), s('a', '2026-12-11', [t({ tempsMs: 4000 }), t({ tempsMs: 2000 })]));
    expect(e.skills.mul.echelon).toBeCloseTo(1.25, 5);
  });

  it('vise environ 80 % : quatre réussites compensent une erreur', () => {
    const cycle = [t({}), t({}), t({}), t({}), t({ resultat: 'faux' })].map((x) => ({ ...x, tempsMs: 3000 }));
    const start = { ...emptyEtat('maths') };
    start.skills.mul = { echelon: 3, n: 0, justes: 0, recent: [], temps: [], dernierJour: null };
    const e = foldSeance(start, s('a', '2026-12-11', cycle));
    expect(e.skills.mul.echelon).toBeCloseTo(3, 5);
  });
});

describe('révisions en jours réels', () => {
  it("reprogramme une erreur pour le lendemain", () => {
    const e = foldSeance(emptyEtat('maths'), s('a', '2026-12-11', [t({ itemKey: 'x', resultat: 'faux' })]));
    expect(e.revisions.x.dueDay).toBe('2026-12-12');
    expect(dueRevisions(e, '2026-12-11')).toHaveLength(0);
    expect(dueRevisions(e, '2026-12-12')).toHaveLength(1);
  });

  it("une revanche immédiate réussie n'allonge pas l'intervalle", () => {
    let e = foldSeance(emptyEtat('maths'), s('a', '2026-12-11', [t({ itemKey: 'x', resultat: 'faux' })]));
    e = foldSeance(e, s('b', '2026-12-11', [t({ itemKey: 'x', revision: true })], 'revanche'));
    expect(e.revisions.x.dueDay).toBe('2026-12-12');
    expect(e.revisions.x.intervalle).toBe(1);
  });

  it("une révision à échéance réussie multiplie l'intervalle par 2,5, puis l'item sort après 30 jours", () => {
    let e = foldSeance(emptyEtat('maths'), s('a', '2026-12-11', [t({ itemKey: 'x', resultat: 'faux' })]));
    e = foldSeance(e, s('b', '2026-12-12', [t({ itemKey: 'x', revision: true })]));
    expect(e.revisions.x.intervalle).toBe(3); // arrondi de 2,5
    expect(e.revisions.x.dueDay).toBe('2026-12-15');
    e = foldSeance(e, s('c', '2026-12-15', [t({ itemKey: 'x', revision: true })]));
    expect(e.revisions.x.intervalle).toBe(8);
    e = foldSeance(e, s('d', '2026-12-23', [t({ itemKey: 'x', revision: true })]));
    expect(e.revisions.x.intervalle).toBe(20);
    e = foldSeance(e, s('e', '2027-01-12', [t({ itemKey: 'x', revision: true })]));
    expect(e.revisions.x).toBeUndefined();
  });

  it("une révision ratée revient au lendemain et compte l'échec", () => {
    let e = foldSeance(emptyEtat('maths'), s('a', '2026-12-11', [t({ itemKey: 'x', resultat: 'faux' })]));
    e = foldSeance(e, s('b', '2026-12-12', [t({ itemKey: 'x', revision: true, resultat: 'faux' })]));
    expect(e.revisions.x.dueDay).toBe('2026-12-13');
    expect(e.revisions.x.echecs).toBe(2);
  });

  it("une révision ne modifie pas l'échelon", () => {
    const e = foldSeance(emptyEtat('maths'), s('a', '2026-12-11', [t({ revision: true, resultat: 'faux' })]));
    expect(e.skills.mul.echelon).toBe(1);
  });
});

describe('utilitaires', () => {
  it('médiane', () => {
    expect(median([])).toBe(0);
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
  });
  it('série de jours consécutifs, tolère un jour pas encore entraîné', () => {
    expect(streak(['2026-12-09', '2026-12-10', '2026-12-11'], '2026-12-11')).toBe(3);
    expect(streak(['2026-12-09', '2026-12-10'], '2026-12-11')).toBe(2);
    expect(streak(['2026-12-08'], '2026-12-11')).toBe(0);
  });
  it("foldAll trie les séances par date avant de plier", () => {
    const a = s('a', '2026-12-11', [t({ itemKey: 'x', resultat: 'faux' })]);
    const b = s('b', '2026-12-12', [t({ itemKey: 'x', revision: true })]);
    expect(foldAll('maths', [b, a]).revisions.x.intervalle).toBe(3);
  });
});
