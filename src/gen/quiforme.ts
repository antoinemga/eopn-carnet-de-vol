// « Qui forme qui » (spec esc-organigramme-v2 du fil 09) : l'arbre de la formation du navigant, d'école en escadron.
// Données : src/gen/data/qui-forme-qui.json, recopié de /mnt/project-files/escadrons/specs/. Chaque lien est officiel
// et sourcé ; les écoles dont la suite n'est pas sourcée (CIEH, ETP) restent hors de l'arbre, sans lien.

import data from './data/qui-forme-qui.json';

export interface LienFormation {
  de: string;
  vers: string;
  appareilVers: string;
  texte: string;
  statut: string;
  sources: string[];
}
export interface NoeudSeul {
  id: string;
  texte: string;
  sources: string[];
}

export const LIENS: LienFormation[] = data.liens;
export const NOEUDS_SEULS: NoeudSeul[] = data.noeudsSansLien;

/** Profondeur = plus long chemin depuis une racine : CFAMI 0, 2/12 1, écoles 2, escadrons 3. */
export function profondeurs(liens: LienFormation[] = LIENS): Map<string, number> {
  const ids = new Set(liens.flatMap((l) => [l.de, l.vers]));
  const p = new Map<string, number>();
  const prof = (id: string, pile: Set<string>): number => {
    if (p.has(id)) return p.get(id)!;
    if (pile.has(id)) throw new Error(`Cycle dans « Qui forme qui » : ${id}`);
    pile.add(id);
    const parents = liens.filter((l) => l.vers === id).map((l) => l.de);
    const v = parents.length ? Math.max(...parents.map((x) => prof(x, pile))) + 1 : 0;
    pile.delete(id);
    p.set(id, v);
    return v;
  };
  for (const id of ids) prof(id, new Set());
  return p;
}

/** Colonnes de l'arbre ; dans chaque colonne, ordre des parents (barycentre) pour limiter les croisements. */
export function colonnes(liens: LienFormation[] = LIENS): string[][] {
  const p = profondeurs(liens);
  const n = Math.max(...p.values()) + 1;
  const cols: string[][] = Array.from({ length: n }, () => []);
  // ordre d'apparition dans les données = ordre du récit (Salon, Cognac, Avord…)
  for (const l of liens) for (const id of [l.de, l.vers]) if (!cols[p.get(id)!].includes(id)) cols[p.get(id)!].push(id);
  for (let k = 1; k < n; k++) {
    const rang = (id: string) => {
      const ps = liens.filter((l) => l.vers === id && p.get(l.de) === k - 1).map((l) => cols[k - 1].indexOf(l.de));
      const sauts = liens.filter((l) => l.vers === id && p.get(l.de)! < k - 1).length;
      // un nœud aussi atteint par un lien qui saute une colonne monte en tête : son trait passe au-dessus de l'arbre
      return (ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : 0) - (sauts ? 0.5 : 0);
    };
    cols[k] = cols[k].map((id, i) => ({ id, r: rang(id), i })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.id);
  }
  return cols;
}

/** Tout ce qui est en amont et en aval d'un nœud : le chemin à allumer. */
export function chemin(id: string, liens: LienFormation[] = LIENS): { noeuds: Set<string>; liens: Set<number> } {
  const noeuds = new Set([id]);
  const ls = new Set<number>();
  const monte = (x: string) =>
    liens.forEach((l, i) => {
      if (l.vers === x && !ls.has(i)) (ls.add(i), noeuds.add(l.de), monte(l.de));
    });
  const descend = (x: string) =>
    liens.forEach((l, i) => {
      if (l.de === x && !ls.has(i)) (ls.add(i), noeuds.add(l.vers), descend(l.vers));
    });
  monte(id);
  descend(id);
  return { noeuds, liens: ls };
}
