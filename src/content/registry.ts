// Registre du contenu livré dans content/ : chargé à la compilation (aucun appel réseau),
// déjà validé par « npm run contenu ». Seuls les types du schéma sont importés : zod reste hors de l'appli.

import type { TAppareil, TCompetence, TItem, TLecon, TSource, TTerme, TUnite } from './schema';

import fichiers from 'virtual:contenu';

export interface Registre {
  sources: Map<string, TSource>;
  termes: Map<string, TTerme>;
  unites: Map<string, TUnite>;
  appareils: Map<string, TAppareil>;
  lecons: Map<string, TLecon>;
  competences: Map<string, TCompetence>;
  items: Map<string, TItem>;
  /** Fil d'origine de chaque fichier d'images : content/<fil>/assets/… */
  fil: Map<string, string>;
}

function build(): Registre {
  const r: Registre = { sources: new Map(), termes: new Map(), unites: new Map(), appareils: new Map(), lecons: new Map(), competences: new Map(), items: new Map(), fil: new Map() };
  for (const [path, d] of fichiers) {
    const parts = path.split('/'); // [fil, …]
    const fil = parts[0];
    const name = parts[parts.length - 1];
    if (parts.length === 2 && name === 'sources.json') for (const s of d.sources as TSource[]) r.sources.set(s.id, s);
    else if (parts.length === 2 && name === 'glossaire.json') for (const t of d.termes as TTerme[]) r.termes.set(t.id, t);
    else if (parts.length === 2 && name === 'unites.json') for (const u of d.unites as TUnite[]) r.unites.set(u.id, u);
    else if (parts[1] === 'appareils') {
      const a = d as unknown as TAppareil;
      r.appareils.set(a.id, a);
      r.fil.set(a.id, fil);
    } else if (parts[1] === 'lecons') {
      const l = d as unknown as TLecon;
      r.lecons.set(l.id, l);
      r.fil.set(l.id, fil);
    } else if (parts[1] === 'exercices') {
      for (const c of (d.competences as TCompetence[] | undefined) ?? []) r.competences.set(c.id, c);
      for (const it of d.items as TItem[]) {
        r.items.set(it.id, it);
        r.fil.set(it.id, fil);
      }
    }
  }
  return r;
}

export const REGISTRE = build();

/** Les URL d'images du contenu, résolues à la compilation. */
const images = import.meta.glob<string>('/content/*/assets/**/*.{webp,jpg,png,svg}', { eager: true, import: 'default', query: '?url' });

/** URL d'une image du contenu, à partir du fil propriétaire et du chemin « assets/… » du schéma. */
export function imageUrl(fil: string, fichier: string): string | undefined {
  return images[`/content/${fil}/${fichier}`];
}

export const itemsDe = (competence: string): TItem[] => [...REGISTRE.items.values()].filter((i) => i.competence === competence);
