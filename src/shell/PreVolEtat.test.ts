import { describe, expect, it } from 'vitest';
import { lignesPreVol } from './PreVolEtat';

const base = { dues: 0, memoire: false, persisted: true, dernierExport: null, swActif: true, items: 300, maintenant: 10 * 86_400_000 };
describe('pré-vol', () => {
  it('dit l’état réel', () => {
    const l = lignesPreVol({ ...base, dues: 12, dernierExport: 2 * 86_400_000 });
    expect(l.map((x) => x.etat)).toEqual(['12 DUES', 'PROTÉGÉ SUR L’APPAREIL', 'IL Y A 8 J', 'PRÊT', '300 ITEMS + SÉRIES GÉNÉRÉES']);
    expect(l[0].attention).toBe(true);
    expect(l[2].attention).toBe(true);
  });
  it('au propre', () => {
    const l = lignesPreVol({ ...base, dernierExport: base.maintenant - 1000 });
    expect(l.map((x) => x.etat).slice(0, 3)).toEqual(['À JOUR', 'PROTÉGÉ SUR L’APPAREIL', 'AUJOURD’HUI']);
    expect(l.filter((x) => x.attention)).toHaveLength(0);
  });
  it('signale le stockage en mémoire et l’absence de mode hors ligne', () => {
    const l = lignesPreVol({ ...base, memoire: true, swActif: false });
    expect(l[1]).toMatchObject({ etat: 'EN MÉMOIRE SEULEMENT', attention: true });
    expect(l[3]).toMatchObject({ etat: 'NON INSTALLÉ', attention: true });
  });
});
