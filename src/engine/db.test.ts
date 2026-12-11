import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { allSeances, closeDangling, db, exportAll, importAll, loadEtat, resetDbHandle, saveSeance } from './db';
import type { Seance } from './types';

function seance(id: string, fin: number | null, n = 2): Seance {
  return {
    id,
    schema: 1,
    debut: 1000,
    fin,
    jour: '2026-12-11',
    tz: 60,
    appareil: 'test',
    contexte: 'mission',
    duree: 15,
    tentatives: Array.from({ length: n }, (_, i) => ({
      id: `${id}-${i}`,
      ts: 1000 + i,
      module: 'maths' as const,
      skill: 'add',
      itemKey: `${id}-k${i}`,
      eopn: ['EOPN-001'],
      format: 'saisie' as const,
      echelon: 1,
      seed: i,
      reponse: '1',
      resultat: i % 2 ? ('faux' as const) : ('juste' as const),
      tempsMs: 2000,
      revision: false,
    })),
  };
}

beforeEach(async () => {
  const d = await db();
  d.close();
  resetDbHandle();
  await new Promise<void>((res, rej) => {
    const r = indexedDB.deleteDatabase('eopn-carnet');
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });
  resetDbHandle();
});

describe('stockage local', () => {
  it("clôt une séance restée ouverte et supprime une séance vide", async () => {
    await saveSeance(seance('a', null));
    await saveSeance(seance('b', null, 0));
    await closeDangling();
    const all = await allSeances();
    expect(all.map((s) => s.id)).toEqual(['a']);
    expect(all[0].fin).toBe(1001);
  });

  it("l'instantané se recalcule et intègre les nouvelles séances", async () => {
    await saveSeance(seance('a', 2000));
    const e1 = await loadEtat('maths');
    expect(e1.skills.add.n).toBe(2);
    await saveSeance(seance('b', 3000));
    const e2 = await loadEtat('maths');
    expect(e2.skills.add.n).toBe(4);
    expect(e2.seances).toEqual(['a', 'b']);
  });

  it("l'import fusionne sans jamais écraser", async () => {
    await saveSeance(seance('a', 2000));
    const exp = await exportAll();
    expect(exp.format).toBe('eopn-carnet');
    const modified = { ...exp, seances: [{ ...exp.seances[0], appareil: 'autre' }, seance('c', 4000)] };
    const r = await importAll(JSON.parse(JSON.stringify(modified)));
    expect(r).toEqual({ ajoutees: 1, dejaPresentes: 1 });
    const all = await allSeances();
    expect(all.find((s) => s.id === 'a')?.appareil).toBe('test');
    expect((await loadEtat('maths')).skills.add.n).toBe(4);
  });

  it("refuse un fichier étranger ou d'une version future", async () => {
    await expect(importAll({ foo: 1 })).rejects.toThrow();
    await expect(importAll({ format: 'eopn-carnet', schema: 99, seances: [] })).rejects.toThrow();
  });
});
