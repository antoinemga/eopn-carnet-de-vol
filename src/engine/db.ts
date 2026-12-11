// Interface de stockage : lire l'état, ajouter une séance, exporter, importer.
// Implémentation locale sur IndexedDB (fonctionne hors ligne). La synchronisation viendra au sprint 3
// derrière la même interface.

import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { foldAll, foldSeance } from './state';
import { DEFAULT_REGLAGES, SCHEMA_VERSION, type Etat, type Module, type Reglages, type Seance } from './types';

interface EopnDB extends DBSchema {
  seances: { key: string; value: Seance; indexes: { jour: string } };
  etats: { key: Module; value: Etat };
  reglages: { key: string; value: Reglages };
}

const DB_NAME = 'eopn-carnet';
type Store = 'seances' | 'etats' | 'reglages';
const KEYPATH: Record<Store, string | null> = { seances: 'id', etats: 'module', reglages: null };

/**
 * Repli en mémoire quand IndexedDB est absent ou refusé (navigation privée, cadre isolé d'un aperçu).
 * Mêmes méthodes que la base réelle, rien n'est conservé à la fermeture.
 */
class MemoryDB {
  private stores: Record<Store, Map<string, unknown>> = { seances: new Map(), etats: new Map(), reglages: new Map() };
  async get(store: Store, key: string) {
    return structuredClone(this.stores[store].get(key));
  }
  async getAll(store: Store) {
    return [...this.stores[store].values()].map((v) => structuredClone(v));
  }
  async put(store: Store, value: unknown, key?: string) {
    const kp = KEYPATH[store];
    const k = kp ? String((value as Record<string, unknown>)[kp]) : String(key);
    this.stores[store].set(k, structuredClone(value));
    return k;
  }
  async delete(store: Store, key: string) {
    this.stores[store].delete(key);
  }
  async clear(store: Store) {
    this.stores[store].clear();
  }
  close() {}
}

let dbp: Promise<IDBPDatabase<EopnDB>> | null = null;
let memoire = false;

/** Vrai si le carnet tourne sans stockage durable (repli en mémoire). */
export function stockageEnMemoire(): boolean {
  return memoire;
}

function openReal(): Promise<IDBPDatabase<EopnDB>> {
  return openDB<EopnDB>(DB_NAME, 1, {
    upgrade(d) {
      const s = d.createObjectStore('seances', { keyPath: 'id' });
      s.createIndex('jour', 'jour');
      d.createObjectStore('etats', { keyPath: 'module' });
      d.createObjectStore('reglages');
    },
  });
}

export function db(): Promise<IDBPDatabase<EopnDB>> {
  dbp ??= (async () => {
    try {
      if (typeof indexedDB === 'undefined') throw new Error('IndexedDB absent');
      // Certains cadres isolés laissent la requête sans réponse : on n'attend pas plus de 3 s.
      return await Promise.race([
        openReal(),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error('IndexedDB ne répond pas')), 3000)),
      ]);
    } catch {
      memoire = true;
      return new MemoryDB() as unknown as IDBPDatabase<EopnDB>;
    }
  })();
  return dbp;
}

/** Pour les tests : oublie la connexion ouverte. */
export function resetDbHandle(): void {
  dbp = null;
  memoire = false;
}

export async function saveSeance(s: Seance): Promise<void> {
  await (await db()).put('seances', s);
}

export async function allSeances(): Promise<Seance[]> {
  return (await db()).getAll('seances');
}

/** Clôt les séances restées ouvertes (application fermée en cours de route). */
export async function closeDangling(exceptId?: string): Promise<void> {
  const d = await db();
  const all = await d.getAll('seances');
  for (const s of all) {
    if (s.fin === null && s.id !== exceptId) {
      const last = s.tentatives.length ? s.tentatives[s.tentatives.length - 1].ts : s.debut;
      if (s.tentatives.length === 0) await d.delete('seances', s.id);
      else await d.put('seances', { ...s, fin: last });
    }
  }
}

/** Lit l'instantané d'un module et y applique les séances closes manquantes. */
export async function loadEtat(module: Module): Promise<Etat> {
  const d = await db();
  const snap = await d.get('etats', module);
  const seances = (await d.getAll('seances')).filter((s) => s.fin !== null);
  let etat: Etat;
  if (!snap || snap.schema !== SCHEMA_VERSION) {
    etat = foldAll(module, seances);
  } else {
    const known = new Set(snap.seances);
    const missing = seances.filter((s) => !known.has(s.id)).sort((a, b) => a.debut - b.debut);
    etat = missing.reduce((e, s) => foldSeance(e, s), snap);
  }
  await d.put('etats', etat);
  return etat;
}

export async function loadReglages(): Promise<Reglages> {
  const r = await (await db()).get('reglages', 'reglages');
  return { ...DEFAULT_REGLAGES, ...(r ?? {}) };
}

export async function saveReglages(r: Reglages): Promise<void> {
  await (await db()).put('reglages', r, 'reglages');
}

// ---------- Export pivot JSON ----------

export interface ExportFile {
  format: 'eopn-carnet';
  schema: number;
  exporteLe: string;
  seances: Seance[];
  reglages: Reglages;
}

export async function exportAll(): Promise<ExportFile> {
  return {
    format: 'eopn-carnet',
    schema: SCHEMA_VERSION,
    exporteLe: new Date().toISOString(),
    seances: (await allSeances()).sort((a, b) => a.debut - b.debut),
    reglages: await loadReglages(),
  };
}

export interface ImportReport {
  ajoutees: number;
  dejaPresentes: number;
}

/** Fusionne un export : ajoute les séances absentes, ne remplace jamais une séance existante. */
export async function importAll(data: unknown): Promise<ImportReport> {
  const f = data as Partial<ExportFile>;
  if (!f || f.format !== 'eopn-carnet' || !Array.isArray(f.seances)) {
    throw new Error("Ce fichier n'est pas un export du carnet EOPN.");
  }
  if ((f.schema ?? 0) > SCHEMA_VERSION) {
    throw new Error("Cet export vient d'une version plus récente de l'application. Mets-la à jour d'abord.");
  }
  const d = await db();
  let ajoutees = 0;
  let dejaPresentes = 0;
  for (const s of f.seances) {
    if (!s || typeof s.id !== 'string' || !Array.isArray(s.tentatives)) continue;
    if (await d.get('seances', s.id)) dejaPresentes++;
    else {
      await d.put('seances', { ...s, fin: s.fin ?? s.debut });
      ajoutees++;
    }
  }
  // Les instantanés seront recalculés au prochain chargement
  await d.clear('etats');
  return { ajoutees, dejaPresentes };
}

export async function requestPersistence(): Promise<boolean | null> {
  try {
    if (navigator.storage?.persist) {
      if (await navigator.storage.persisted()) return true;
      return await navigator.storage.persist();
    }
  } catch {
    /* navigateur sans API de stockage persistant */
  }
  return null;
}
