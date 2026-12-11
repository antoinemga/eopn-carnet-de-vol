// État applicatif partagé : réglages, instantanés par module, séance en cours.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { localDay, tzOffsetMinutes } from '../lib/day';
import { uid } from '../lib/rng';
import { applyTheme } from '../theme/tokens';
import { closeDangling, loadEtat, loadReglages, requestPersistence, saveReglages, saveSeance } from './db';
import { emptyEtat, foldSeance } from './state';
import { MODULES, SCHEMA_VERSION, type Contexte, type Etat, type Module, type Reglages, type Seance, type Tentative } from './types';
import { DEFAULT_REGLAGES } from './types';

export type Mode = 'decouvrir' | 'entrainer';

interface CarnetCtx {
  ready: boolean;
  reglages: Reglages;
  setReglages: (r: Partial<Reglages>) => void;
  toggleTheme: () => void;
  mode: Mode;
  setMode: (m: Mode) => void;
  etats: Record<Module, Etat>;
  seance: Seance | null;
  derniere: Seance | null; // dernière séance close, pour le débriefing
  startSeance: (contexte: Contexte, duree?: 8 | 15 | 25 | null) => Seance;
  record: (t: Omit<Tentative, 'id' | 'ts'>) => Tentative;
  closeSeance: () => Promise<Seance | null>;
  reload: () => Promise<void>;
  persisted: boolean | null;
}

const Ctx = createContext<CarnetCtx | null>(null);

function appareil(): string {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua)) return 'iPad';
  if (/Macintosh/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'PC';
  if (/Android/.test(ua)) return 'Android';
  return 'Navigateur';
}

export function CarnetProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [reglages, setReg] = useState<Reglages>(DEFAULT_REGLAGES);
  const [mode, setMode] = useState<Mode>('entrainer');
  const [etats, setEtats] = useState<Record<Module, Etat>>(() => Object.fromEntries(MODULES.map((m) => [m, emptyEtat(m)])) as Record<Module, Etat>);
  const [seance, setSeance] = useState<Seance | null>(null);
  const [derniere, setDerniere] = useState<Seance | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const seanceRef = useRef<Seance | null>(null);

  const reload = useCallback(async () => {
    const loaded = await Promise.all(MODULES.map((m) => loadEtat(m)));
    setEtats(Object.fromEntries(MODULES.map((m, i) => [m, loaded[i]])) as Record<Module, Etat>);
  }, []);

  useEffect(() => {
    (async () => {
      const r = await loadReglages();
      setReg(r);
      applyTheme(r.theme);
      await closeDangling();
      await reload();
      setPersisted(await requestPersistence());
      setReady(true);
    })();
  }, [reload]);

  const setReglages = useCallback((p: Partial<Reglages>) => {
    setReg((prev) => {
      const next = { ...prev, ...p };
      if (p.theme) applyTheme(p.theme);
      void saveReglages(next);
      return next;
    });
  }, []);

  const toggleTheme = useCallback(() => {
    setReglages({ theme: reglages.theme === 'nuit' ? 'jour' : 'nuit' });
  }, [reglages.theme, setReglages]);

  const startSeance = useCallback((contexte: Contexte, duree: 8 | 15 | 25 | null = null) => {
    const now = new Date();
    const s: Seance = {
      id: uid(),
      schema: SCHEMA_VERSION,
      debut: now.getTime(),
      fin: null,
      jour: localDay(now),
      tz: tzOffsetMinutes(now),
      appareil: appareil(),
      contexte,
      duree,
      tentatives: [],
    };
    seanceRef.current = s;
    setSeance(s);
    return s;
  }, []);

  const record = useCallback((t: Omit<Tentative, 'id' | 'ts'>) => {
    const full: Tentative = { ...t, id: uid(), ts: Date.now() };
    const cur = seanceRef.current;
    if (cur) {
      const next = { ...cur, tentatives: [...cur.tentatives, full] };
      seanceRef.current = next;
      setSeance(next);
      void saveSeance(next); // écrit à chaque réponse : rien n'est perdu si l'application se ferme
    }
    return full;
  }, []);

  const closeSeance = useCallback(async () => {
    const cur = seanceRef.current;
    seanceRef.current = null;
    setSeance(null);
    if (!cur) return null;
    if (!cur.tentatives.length) return null;
    const closed: Seance = { ...cur, fin: Date.now() };
    await saveSeance(closed);
    setEtats((prev) => Object.fromEntries(MODULES.map((m) => [m, foldSeance(prev[m], closed)])) as Record<Module, Etat>);
    if (closed.contexte !== 'revanche') setDerniere(closed);
    return closed;
  }, []);

  const value = useMemo(
    () => ({ ready, reglages, setReglages, toggleTheme, mode, setMode, etats, seance, derniere, startSeance, record, closeSeance, reload, persisted }),
    [ready, reglages, setReglages, toggleTheme, mode, etats, seance, derniere, startSeance, record, closeSeance, reload, persisted],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCarnet(): CarnetCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useCarnet hors du CarnetProvider');
  return c;
}
