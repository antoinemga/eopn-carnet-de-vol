import { describe, expect, it } from 'vitest';
import { APTITUDES, aptitudeDuJour, planMission } from './mission';
import { emptyEtat } from './state';
import type { Revision } from './types';

describe('aptitude du jour', () => {
  it('jamais pratiqué d’abord, puis le plus ancien', () => {
    const b = emptyEtat('banque');
    for (const k of Object.keys(APTITUDES)) b.skills[k] = { n: 3, justes: 2, recent: [], temps: [], dernierJour: '2026-12-10', echelon: 2 };
    b.skills['patrons-cube'].dernierJour = '2026-12-01';
    expect(aptitudeDuJour(b, [], '2026-12-12')).toBe('patrons-cube');
    delete b.skills['attitude-inverse'];
    expect(aptitudeDuJour(b, [], '2026-12-12')).toBe('attitude-inverse');
  });
  it('les révisions dues passent avant', () => {
    const b = emptyEtat('banque');
    const r = { itemKey: 'salleops:3:42', skill: 'structuration' } as unknown as Revision;
    expect(aptitudeDuJour(b, [r], '2026-12-12')).toBe('structuration');
  });
  it('stable dans la journée, tourne d’un jour à l’autre', () => {
    const b = emptyEtat('banque');
    const vus = new Set(['2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16'].map((d) => aptitudeDuJour(b, [], d)));
    expect(vus.size).toBe(5);
    expect(aptitudeDuJour(b, [], '2026-12-12')).toBe(aptitudeDuJour(b, [], '2026-12-12'));
  });
  it('la mission compte 5 étapes dont une d’aptitudes', () => {
    const e = { maths: emptyEtat('maths'), instruments: emptyEtat('instruments'), carte: emptyEtat('carte'), banque: emptyEtat('banque') };
    const plan = planMission(15, e, '2026-12-12');
    expect(plan.map((l) => l.kind)).toEqual(['calcul', 'cadrans', 'aptitude', 'carte', 'problemes']);
    expect(plan[2].skill).toBeTruthy();
  });
});
