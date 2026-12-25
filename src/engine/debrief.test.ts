import { describe, expect, it } from 'vitest';
import { REGISTRE } from '../content/registry';
import { exerciceDe, legendeErreurs, trierErreurs } from './debrief';
import { dueRevisions, emptyEtat, foldSeance } from './state';
import type { Seance, Tentative } from './types';

let n = 0;
const t = (itemKey: string, skill: string, p: Partial<Tentative> = {}): Tentative => ({
  id: `t${++n}`, ts: n, module: 'banque', skill, itemKey, eopn: [], format: 'qcm', echelon: 1, seed: n, reponse: '', resultat: 'faux', tempsMs: 1000, revision: false, ...p,
});
const sprint = (resultat: 'juste' | 'faux') => t('codage:codage-symboles:1:5', 'codage-symboles', { format: 'sprint', resultat, sprint: { tentes: 20, justes: 9, debit: 10, monte: false, descend: true } });
const clesDues = (ts: Tentative[]) => {
  const s: Seance = { id: 's', schema: 1, debut: 1, fin: 2, jour: '2026-12-24', tz: 60, appareil: 'test', contexte: 'libre', duree: null, tentatives: ts };
  return dueRevisions(foldSeance(emptyEtat('banque'), s), '2026-12-25').map((r) => r.itemKey);
};

describe('tri des erreurs du débriefing', () => {
  it('montre huit calculs de tête faux, sans revanche mais avec le lien vers leur exercice', () => {
    const e = trierErreurs(Array.from({ length: 8 }, (_, i) => t(`tete:1:${i}`, 'calcul-tete')));
    expect(e.montrer).toHaveLength(8);
    expect(e.rejouables).toHaveLength(0);
    expect(e.ailleurs.map((x) => [x.route, x.train])).toEqual([['calcul', 'calcul-tete']]);
    expect(legendeErreurs(e, 'demain')).toBe('8 erreurs, reprogrammées pour demain');
  });

  it('montre un sprint manqué et ne le dit pas reprogrammé', () => {
    const e = trierErreurs([sprint('faux')]);
    expect(e.montrer).toHaveLength(1);
    expect(e.rejouables).toHaveLength(0);
    expect(e.ailleurs[0].train).toBe('codage-symboles');
    expect(legendeErreurs(e, 'demain')).toBe('1 erreur, à reprendre dans l’exercice');
    expect(clesDues([sprint('faux')])).toEqual([]);
  });

  it('ne compte comme reprogrammé que ce que le moteur reprogramme', () => {
    const ts = [t('matrices:1:3', 'matrices'), t('tete:1:9', 'calcul-tete'), t('inst-pannes:pitot:x:4', 'inst-pannes'), sprint('faux'), t('matrices:1:4', 'matrices', { resultat: 'juste' })];
    const e = trierErreurs(ts);
    expect(e.montrer).toHaveLength(4);
    expect(e.rejouables.map((x) => x.itemKey)).toEqual(['matrices:1:3']);
    expect(e.reprogrammees).toBe(clesDues(ts).length);
    expect(legendeErreurs(e, 'demain')).toBe('4 erreurs, dont 3 reprogrammées pour demain');
  });

  it('rien à montrer quand tout est juste', () => {
    const e = trierErreurs([sprint('juste'), t('tete:1:1', 'calcul-tete', { resultat: 'juste' })]);
    expect(e).toEqual({ montrer: [], rejouables: [], reprogrammees: 0, ailleurs: [] });
    expect(legendeErreurs(e, 'demain')).toBe('Rien à reprogrammer');
  });

  it('un item de banque « esc-… » se rejoue sur place, un générateur « esc-…: » dans sa planche', () => {
    const items = [...REGISTRE.items.values()].filter((i) => i.id.startsWith('esc-'));
    expect(items.length).toBeGreaterThan(0);
    expect(trierErreurs(items.map((i) => t(i.id, i.competence))).rejouables).toHaveLength(items.length);
    const cles = { 'esc-qui-suis-je:1:2': 'qsj', 'esc-designation:1:2': 'desig', 'esc-organigramme:chasse:2': 'orga', 'esc-organigramme:base-ba709:2': 'orga-cognac', 'esc-organigramme:transport+ravitaillement:2': 'orga-transport', 'esc-perime:3:avant:2': 'perime', 'esc-frise:2022:2': 'frise', 'esc-parcours:chasse:1:2': 'parcours', 'esc-parcours:transport:1:2': 'parcours', 'esc-sigles:EC:1:2': 'sigles' };
    for (const [k, train] of Object.entries(cles)) {
      const x = t(k, 'esc-actualite');
      expect(trierErreurs([x]).rejouables, k).toHaveLength(0);
      expect(exerciceDe(x)?.train, k).toBe(train);
    }
  });
});
