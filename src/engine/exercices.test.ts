import { describe, expect, test } from 'vitest';
import { EPREUVES_REF as EPREUVES } from '../../design/stark/preparation';
import { EXERCICES, exercicesDe } from './exercices';

describe('catalogue des exercices', () => {
  test('chaque épreuve suivie dans l’appli a au moins un exercice', () => {
    const sans = EPREUVES.filter((e) => e.suivi === 'appli' && exercicesDe(e.id).length === 0).map((e) => e.id);
    expect(sans).toEqual([]);
  });
  test('un exercice par lien de lancement', () => {
    const liens = EXERCICES.map((x) => `${x.route}:${x.train}`);
    expect(new Set(liens).size).toBe(liens.length);
  });
  test('étiquettes EOPN bien formées', () => {
    for (const x of EXERCICES) for (const e of x.eopn) expect(e).toMatch(/^EOPN-0\d\d$/);
  });
});
