// Moteur pur : aucun affichage, aucun stockage. Plie le journal en état et choisit les items.

import { addDays, daysBetween } from '../lib/day';
import { SCHEMA_VERSION, type Etat, type Module, type Revision, type Seance, type SkillState, type Tentative } from './types';

export const UP = 0.1; // pas de montée après une réponse juste
export const UP_FAST = 0.05; // bonus si la réponse est plus rapide que la médiane
export const DOWN = 0.4; // pas de descente après une erreur : équilibre vers 80 % de réussite
export const REVIEW_GROWTH = 2.5;
export const REVIEW_RETIRE_AFTER = 30; // jours : au-delà, l'item est considéré acquis

export function emptyEtat(module: Module): Etat {
  return { module, schema: SCHEMA_VERSION, seances: [], skills: {}, revisions: {}, jours: [] };
}

export function emptySkill(): SkillState {
  return { echelon: 1, n: 0, justes: 0, recent: [], temps: [], dernierJour: null };
}

export function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = xs.slice().sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function applyTentative(etat: Etat, t: Tentative, jour: string): void {
  const sk = (etat.skills[t.skill] ??= emptySkill());
  const med = median(sk.temps);
  sk.n += 1;
  sk.recent = [...sk.recent, t.resultat].slice(-20);
  sk.dernierJour = jour;
  if (t.sprint) {
    // Sprint : un seul résumé ; l'échelon monte ou descend d'un demi-cran selon les seuils du générateur, et rien ne part en révision.
    if (t.resultat === 'juste') sk.justes += 1;
    if (!t.revision) sk.echelon = Math.max(1, Math.min(5, sk.echelon + (t.sprint.monte ? 0.5 : t.sprint.descend ? -0.5 : 0)));
    return;
  }
  if (t.resultat === 'juste') {
    sk.justes += 1;
    sk.temps = [...sk.temps, t.tempsMs].slice(-20);
    if (!t.revision) {
      const bonus = med > 0 && t.tempsMs < med ? UP_FAST : 0;
      sk.echelon = Math.min(5, sk.echelon + UP + bonus);
    }
  } else if (!t.revision) {
    sk.echelon = Math.max(1, sk.echelon - DOWN);
  }

  // File de révision en jours réels
  const r = etat.revisions[t.itemKey];
  if (t.resultat === 'faux') {
    etat.revisions[t.itemKey] = {
      itemKey: t.itemKey,
      module: t.module,
      skill: t.skill,
      echelon: t.echelon,
      seed: t.seed,
      dueDay: addDays(jour, 1),
      intervalle: 1,
      echecs: (r?.echecs ?? 0) + 1,
    };
  } else if (r && t.revision && daysBetween(r.dueDay, jour) >= 0) {
    // Seule une révision à échéance allonge l'intervalle : une revanche immédiate ne compte pas
    const next = Math.round(r.intervalle * REVIEW_GROWTH);
    if (next > REVIEW_RETIRE_AFTER) delete etat.revisions[t.itemKey];
    else etat.revisions[t.itemKey] = { ...r, intervalle: next, dueDay: addDays(jour, next) };
  }
}

/** Intègre une séance close dans l'état d'un module (idempotent grâce au filigrane). */
export function foldSeance(etat: Etat, s: Seance): Etat {
  if (etat.seances.includes(s.id)) return etat;
  const next: Etat = structuredClone(etat);
  const mine = s.tentatives.filter((t) => t.module === etat.module).sort((a, b) => a.ts - b.ts);
  for (const t of mine) applyTentative(next, t, s.jour);
  if (mine.length && !next.jours.includes(s.jour)) next.jours = [...next.jours, s.jour].sort();
  next.seances = [...next.seances, s.id];
  return next;
}

export function foldAll(module: Module, seances: Seance[], from?: Etat): Etat {
  const ordered = seances.slice().sort((a, b) => a.debut - b.debut);
  return ordered.reduce((e, s) => foldSeance(e, s), from ?? emptyEtat(module));
}

export function dueRevisions(etat: Etat, today: string): Revision[] {
  return Object.values(etat.revisions)
    .filter((r) => daysBetween(r.dueDay, today) >= 0)
    .sort((a, b) => a.dueDay.localeCompare(b.dueDay) || b.echecs - a.echecs);
}

export function successRate(sk: SkillState | undefined): number | null {
  if (!sk || sk.recent.length < 3) return null;
  return sk.recent.filter((r) => r === 'juste').length / sk.recent.length;
}

/** Série de jours consécutifs (jusqu'à aujourd'hui ou hier) avec un entraînement. */
export function streak(jours: string[], today: string): number {
  const set = new Set(jours);
  let d = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(d)) {
    n += 1;
    d = addDays(d, -1);
  }
  return n;
}

/** Compétence à travailler : la plus faible, en évitant de répéter la précédente. */
export function weakestSkill(etat: Etat, skills: string[], avoid?: string): string {
  let best = skills[0];
  let bestScore = Infinity;
  for (const id of skills) {
    if (id === avoid && skills.length > 1) continue;
    const sk = etat.skills[id];
    const rate = successRate(sk) ?? 0.5;
    const ech = sk?.echelon ?? 1;
    const fresh = sk ? 0 : -0.3; // une compétence jamais vue passe devant
    const score = ech * 0.6 + rate + fresh;
    if (score < bestScore) {
      bestScore = score;
      best = id;
    }
  }
  return best;
}
