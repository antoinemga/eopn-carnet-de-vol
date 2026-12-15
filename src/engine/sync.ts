// Synchronisation du carnet entre appareils (PC, iPhone) par le serveur JARVIS de l'élève (Cloudflare, gratuit).
// Les séances sont des faits immuables une fois closes : on n'échange que les nouvelles, et chaque côté fusionne par id.
// Sans serveur branché, rien ne se passe : le carnet reste local, comme avant.

import { useEffect, useSyncExternalStore } from 'react';
import { lireReglages } from '../jarvis/demande';
import { allSeances, importAll } from './db';
import { SCHEMA_VERSION } from './types';
import { useCarnet } from './carnet';

const CLE = 'eopn.sync';
interface EtatSync {
  /** Curseur du serveur : séances reçues par lui après ce moment */
  curseur: number;
  /** Heure locale du dernier envoi réussi : les séances closes après sont à envoyer */
  envoi: number;
  derniere: number;
  total: number;
}
const VIDE: EtatSync = { curseur: 0, envoi: 0, derniere: 0, total: 0 };
function lire(): EtatSync {
  try {
    return { ...VIDE, ...JSON.parse(localStorage.getItem(CLE) ?? '{}') };
  } catch {
    return VIDE;
  }
}

export type Statut = { etat: 'off' } | { etat: 'en-cours' } | { etat: 'ok'; derniere: number; total: number; recues: number } | { etat: 'erreur'; message: string };

let statut: Statut = lireReglages() ? { etat: 'ok', derniere: lire().derniere, total: lire().total, recues: 0 } : { etat: 'off' };
const abonnes = new Set<() => void>();
const publier = (s: Statut) => {
  statut = s;
  abonnes.forEach((f) => f());
};
export const useStatutSync = () =>
  useSyncExternalStore(
    (f) => {
      abonnes.add(f);
      return () => abonnes.delete(f);
    },
    () => statut,
  );

let enCours: Promise<number> | null = null;

/** Échange les séances avec le serveur. Renvoie le nombre de séances reçues (0 si rien de neuf ou pas de serveur). */
export function synchroniser(): Promise<number> {
  enCours ??= (async () => {
    const r = lireReglages();
    if (!r) {
      publier({ etat: 'off' });
      return 0;
    }
    publier({ etat: 'en-cours' });
    const st = lire();
    try {
      const debut = Date.now();
      const seances = (await allSeances()).filter((s) => s.fin !== null && (s.fin ?? 0) > st.envoi - 60_000);
      const res = await fetch(`${r.url}/carnet`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Jarvis-Code': r.code },
        body: JSON.stringify({ depuis: st.curseur, seances }),
      });
      const d = (await res.json().catch(() => ({}))) as { curseur?: number; seances?: unknown[]; total?: number; erreur?: string };
      if (!res.ok || typeof d.curseur !== 'number') throw new Error(d.erreur ?? `Le serveur a répondu ${res.status}.`);
      let recues = 0;
      if (d.seances?.length) recues = (await importAll({ format: 'eopn-carnet', schema: SCHEMA_VERSION, seances: d.seances })).ajoutees;
      const nouveau: EtatSync = { curseur: d.curseur, envoi: debut, derniere: Date.now(), total: d.total ?? 0 };
      try {
        localStorage.setItem(CLE, JSON.stringify(nouveau));
      } catch {
        /* stockage indisponible */
      }
      publier({ etat: 'ok', derniere: nouveau.derniere, total: nouveau.total, recues });
      return recues;
    } catch (e) {
      publier({ etat: 'erreur', message: e instanceof TypeError ? 'Serveur injoignable (hors ligne ?).' : e instanceof Error ? e.message : 'Erreur inconnue.' });
      return 0;
    }
  })().finally(() => {
    enCours = null;
  });
  return enCours;
}

/** Monté une fois : synchronise au démarrage, après chaque séance close et quand l'appli passe en arrière-plan. */
export function SyncAuto() {
  const { ready, derniere, reload } = useCarnet();
  useEffect(() => {
    if (!ready) return;
    const go = () => void synchroniser().then((n) => { if (n > 0) void reload(); });
    go();
    const vis = () => document.visibilityState === 'hidden' ? void synchroniser() : go();
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, [ready, reload]);
  useEffect(() => {
    if (ready && derniere) void synchroniser().then((n) => { if (n > 0) void reload(); });
  }, [ready, derniere, reload]);
  return null;
}
