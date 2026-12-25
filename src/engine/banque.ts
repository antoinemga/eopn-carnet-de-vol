// Tirage des items de banque (content/) : révisions dues d'abord, puis la compétence la plus faible,
// et dans celle-ci l'item dont le niveau est le plus proche de l'échelon courant, jamais deux fois par séance.

import type { TItem } from '../content/schema';
import { nomBase } from '../gen/escadrons';
import { newSeed } from '../lib/rng';
import { DOWN, UP, weakestSkill } from './state';
import type { Etat, Revision } from './types';

export interface BanqueTirage {
  item: TItem;
  seed: number;
  review: boolean;
}

export class BanquePicker {
  private local: Record<string, number> = {};
  private used = new Set<string>();
  private queue: Revision[];
  private last: string | undefined;
  private etat: Etat;
  private items: Map<string, TItem>;
  private competences: string[];

  constructor(etat: Etat, items: Map<string, TItem>, competences: string[], reviews: Revision[]) {
    this.etat = etat;
    this.items = items;
    this.competences = competences.filter((c) => [...items.values()].some((i) => i.competence === c));
    this.queue = reviews.filter((r) => items.has(r.itemKey) && competences.includes(r.skill)).slice(0, 6);
  }

  /** Nombre d'items encore disponibles dans la séance. */
  get restants(): number {
    return [...this.items.values()].filter((i) => this.competences.includes(i.competence) && !this.used.has(i.id)).length + this.queue.length;
  }

  echelon(c: string): number {
    return this.local[c] ?? this.etat.skills[c]?.echelon ?? 1;
  }

  update(c: string, ok: boolean, isReview: boolean): void {
    if (isReview) return;
    const e = this.echelon(c);
    this.local[c] = ok ? Math.min(5, e + UP) : Math.max(1, e - DOWN);
  }

  next(): BanqueTirage | null {
    const r = this.queue.shift();
    if (r) {
      const item = this.items.get(r.itemKey)!;
      this.used.add(item.id);
      return { item, seed: r.seed, review: true };
    }
    const libres = (c: string) => [...this.items.values()].filter((i) => i.competence === c && !this.used.has(i.id));
    const candidates = this.competences.filter((c) => libres(c).length > 0);
    if (!candidates.length) return null;
    const skills = Object.fromEntries(candidates.map((c) => [c, { ...(this.etat.skills[c] ?? { n: 0, justes: 0, recent: [], temps: [], dernierJour: null }), echelon: this.echelon(c) }]));
    const c = weakestSkill({ ...this.etat, skills: { ...this.etat.skills, ...skills } }, candidates, candidates.length > 1 ? this.last : undefined);
    this.last = c;
    const target = Math.floor(this.echelon(c));
    const pool = libres(c);
    const best = Math.min(...pool.map((i) => Math.abs(i.niveau - target)));
    const near = pool.filter((i) => Math.abs(i.niveau - target) === best);
    const item = near[Math.floor(Math.random() * near.length)];
    this.used.add(item.id);
    return { item, seed: newSeed(), review: false };
  }
}

/** Texte de la bonne réponse, pour le débriefing. */
export function bonneReponse(it: TItem): string {
  switch (it.format) {
    case 'qcm':
    case 'multi':
      return it.choix
        .filter((c) => c.juste)
        .map((c) => c.texte)
        .join(' + ');
    case 'vrai-faux':
      return it.reponse ? 'Vrai' : 'Faux';
    case 'nombre':
      return `${it.reponse.toLocaleString('fr-FR')}${it.unite ? ` ${it.unite}` : ''}`;
    case 'trous':
      return it.trous.map((t) => t.acceptees[0]).join(' / ');
    case 'erreur':
      return `${it.segments[it.fautif]} → ${it.correction}`;
    case 'association':
      return it.paires.map((p) => `${p[0]} → ${p[1]}`).join(' ; ');
    case 'ordre':
      return it.ordre.join(' › ');
    case 'carte':
      return nomBase(it.base);
    case 'reperer':
      return 'le point indiqué sur l’image';
    case 'lecture':
      return `${it.questions.length}/${it.questions.length}`;
    case 'oral':
      return 'grille complète';
  }
}
