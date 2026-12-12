// Générateur « matrices » (spec du fil Épreuves, /mnt/project-files/epreuves/generateurs/matrices.md).
// Grille 3×3, dernière case à trouver. Règles lues par ligne : constante, progression, distribution ; superposition à l'échelon 5.
// Format classique du raisonnement non verbal ; contenu exact des tests non publié : approximation d'entraînement.

import { makeRng, type Rng } from '../lib/rng';

export const MATRICES_SKILL = 'matrices';
export const MATRICES_SKILLS: Record<string, { name: string; eopn: string[] }> = {
  [MATRICES_SKILL]: { name: 'Matrices', eopn: ['EOPN-001'] },
};

export const FORMES = ['cercle', 'carre', 'triangle', 'losange', 'hexagone'] as const;
export type Forme = (typeof FORMES)[number];
export const REMPLIS = ['vide', 'raye', 'plein'] as const;
export type Rempli = (typeof REMPLIS)[number];

export interface CaseFig {
  t: 'fig';
  forme: Forme;
  nombre: number; // 1..3
  rempli: Rempli;
  orient: number; // 0, 45, 90, 135
  taille: number; // 0 petite, 1 moyenne, 2 grande
}
/** Échelon 5 : traits d'un motif (8 segments possibles). */
export interface CaseTraits {
  t: 'traits';
  s: number[]; // indices de segments, triés
}
export type Case = CaseFig | CaseTraits;

export type Attr = 'forme' | 'nombre' | 'rempli' | 'orient' | 'taille';
export type Regle = 'constante' | 'progression' | 'distribution';
export const NOM_ATTR: Record<Attr, string> = { forme: 'Forme', nombre: 'Nombre', rempli: 'Remplissage', orient: 'Orientation', taille: 'Taille' };
const PROGRESSIF: Attr[] = ['nombre', 'orient', 'taille'];

export interface MatChoix {
  c: Case;
  juste: boolean;
  piege?: string; // matrice-<attribut>, matrice-copie, matrice-superposition
}

export interface MatItem {
  key: string;
  skill: string;
  echelon: number;
  seed: number;
  grille: Case[]; // 9 cases, la dernière est la réponse (masquée à l'affichage)
  choix: MatChoix[];
  regles: { a: Attr | null; texte: string }[]; // une ligne par attribut qui varie (a = null : superposition), pour la correction
  limitS: number;
  explication: string;
}

export const cleCase = (c: Case) => (c.t === 'traits' ? `T${c.s.join('.')}` : `${c.forme}|${c.nombre}|${c.rempli}|${c.orient}|${c.taille}`);

const LIMITE = [20, 30, 40, 50, 60];
const METHODE = 'Méthode : un attribut à la fois (forme, nombre, remplissage, orientation, taille). Écris la règle de la ligne 1, vérifie-la sur la ligne 2, puis seulement regarde les choix.';

const valeurs = (a: Attr): (string | number)[] =>
  a === 'forme' ? [...FORMES] : a === 'rempli' ? [...REMPLIS] : a === 'nombre' ? [1, 2, 3] : a === 'orient' ? [0, 45, 90, 135] : [0, 1, 2];

export const lib = (a: Attr, v: string | number): string =>
  a === 'forme'
    ? ({ cercle: 'cercle', carre: 'carré', triangle: 'triangle', losange: 'losange', hexagone: 'hexagone' } as Record<string, string>)[v as string]
    : a === 'rempli'
      ? ({ vide: 'vide', raye: 'rayé', plein: 'plein' } as Record<string, string>)[v as string]
      : a === 'nombre'
        ? String(v)
        : a === 'orient'
          ? `${v}°`
          : ['petite', 'moyenne', 'grande'][v as number];

function matriceFigures(r: Rng, e: number): Omit<MatItem, 'key' | 'skill' | 'echelon' | 'seed' | 'limitS'> {
  const n = [1, 2, 3, 4][e - 1];
  const regles: Regle[] = e === 1 ? ['constante', 'progression'] : ['constante', 'progression', 'distribution'];
  // L'orientation ne se voit que sur une forme sans symétrie de rotation : si elle varie, la forme est fixée (triangle ou losange).
  let attrs: Attr[];
  do attrs = r.shuffle(['forme', 'nombre', 'rempli', 'orient', 'taille'] as Attr[]).slice(0, n);
  while (attrs.includes('orient') && attrs.includes('forme'));
  const fixe: CaseFig = {
    t: 'fig',
    forme: attrs.includes('orient') ? r.pick(['triangle', 'losange'] as const) : r.pick(FORMES),
    nombre: r.int(1, 3),
    rempli: r.pick(REMPLIS),
    orient: 0,
    taille: 1,
  };
  if (!attrs.includes('orient') && (fixe.forme === 'triangle' || fixe.forme === 'losange')) fixe.orient = r.pick([0, 90]);
  const grille: CaseFig[] = Array.from({ length: 9 }, () => ({ ...fixe }));
  const textes: { a: Attr; texte: string }[] = [];
  for (const a of attrs) {
    const choix = regles.filter((g) => g !== 'progression' || PROGRESSIF.includes(a));
    const g = r.pick(choix);
    const vals = valeurs(a);
    if (g === 'constante') {
      const v3 = r.shuffle(vals).slice(0, 3);
      for (let i = 0; i < 9; i++) (grille[i] as unknown as Record<string, unknown>)[a] = v3[Math.floor(i / 3)];
      textes.push({ a, texte: `${NOM_ATTR[a]} : la même dans chaque ligne (${v3.map((v) => lib(a, v)).join(', ')} selon la ligne)` });
    } else if (g === 'progression') {
      const seq = a === 'orient' ? ((d) => [d, d + 45, d + 90])(r.pick([0, 45])) : [0, 1, 2].map((k) => vals[k]);
      for (let i = 0; i < 9; i++) (grille[i] as unknown as Record<string, unknown>)[a] = seq[i % 3];
      textes.push({ a, texte: `${NOM_ATTR[a]} : progresse de gauche à droite (${seq.map((v) => lib(a, v)).join(', ')})` });
    } else {
      const v3 = r.shuffle(vals).slice(0, 3);
      const decal = r.pick([1, 2]); // ordre différent à chaque ligne (carré latin)
      for (let i = 0; i < 9; i++) {
        const row = Math.floor(i / 3), col = i % 3;
        (grille[i] as unknown as Record<string, unknown>)[a] = v3[(col + row * decal) % 3];
      }
      textes.push({ a, texte: `${NOM_ATTR[a]} : chaque valeur (${v3.map((v) => lib(a, v)).join(', ')}) une fois par ligne, dans un ordre qui change` });
    }
  }
  const rep = grille[8];
  // Leurres : un seul attribut faux à la fois, en commençant par ceux qui varient ; puis la copie de la case du dessus.
  const vus = new Set([cleCase(rep)]);
  const leurres: MatChoix[] = [];
  const copie = grille[5];
  if (!vus.has(cleCase(copie))) {
    vus.add(cleCase(copie));
    leurres.push({ c: copie, juste: false, piege: 'matrice-copie' });
  }
  const ordre: Attr[] = [...r.shuffle(attrs), ...r.shuffle((['forme', 'nombre', 'rempli', 'taille', 'orient'] as Attr[]).filter((a) => !attrs.includes(a)))];
  for (let tour = 0; tour < 3 && leurres.length < 5; tour++)
    for (const a of ordre) {
      if (leurres.length >= 5) break;
      if (a === 'orient' && rep.forme !== 'triangle' && rep.forme !== 'losange') continue;
      const autres = r.shuffle(valeurs(a).filter((v) => v !== (rep as unknown as Record<string, unknown>)[a]));
      for (const v of autres) {
        const c = { ...rep, [a]: v } as CaseFig;
        if (vus.has(cleCase(c))) continue;
        vus.add(cleCase(c));
        leurres.push({ c, juste: false, piege: `matrice-${a}` });
        break;
      }
    }
  return {
    grille,
    choix: r.shuffle([{ c: rep, juste: true }, ...leurres]),
    regles: textes,
    explication: `${textes.map((t) => t.texte).join('. ')}. Le reste ne change pas. ${METHODE}`,
  };
}

/** Échelon 5 : superposition. Case 3 = case 1 + case 2 sans les traits communs (OU exclusif). */
function matriceTraits(r: Rng): Omit<MatItem, 'key' | 'skill' | 'echelon' | 'seed' | 'limitS'> {
  const tire = () => {
    const k = r.int(2, 4);
    return r.shuffle([0, 1, 2, 3, 4, 5, 6, 7]).slice(0, k);
  };
  const xor = (a: number[], b: number[]) => [...a.filter((x) => !b.includes(x)), ...b.filter((x) => !a.includes(x))].sort((x, y) => x - y);
  const grille: CaseTraits[] = [];
  for (let row = 0; row < 3; row++) {
    let a: number[], b: number[], c: number[];
    // case 3 non vide, cases 1 et 2 avec au moins un trait commun : la règle se lit
    do {
      a = tire();
      b = tire();
      c = xor(a, b);
    } while (c.length < 2 || a.filter((x) => b.includes(x)).length === 0);
    grille.push({ t: 'traits', s: [...a].sort((x, y) => x - y) }, { t: 'traits', s: [...b].sort((x, y) => x - y) }, { t: 'traits', s: c });
  }
  const rep = grille[8];
  const a = grille[6].s, b = grille[7].s;
  const union = [...new Set([...a, ...b])].sort((x, y) => x - y);
  const inter = a.filter((x) => b.includes(x)).sort((x, y) => x - y);
  const cand: MatChoix[] = [
    { c: { t: 'traits', s: union }, juste: false, piege: 'matrice-superposition' },
    { c: { t: 'traits', s: inter }, juste: false, piege: 'matrice-superposition' },
    { c: grille[5], juste: false, piege: 'matrice-copie' },
    { c: { t: 'traits', s: rep.s.slice(1) }, juste: false, piege: 'matrice-superposition' },
    { c: { t: 'traits', s: [...rep.s, r.pick([0, 1, 2, 3, 4, 5, 6, 7].filter((x) => !rep.s.includes(x)))].sort((x, y) => x - y) }, juste: false, piege: 'matrice-superposition' },
    { c: { t: 'traits', s: [...a].sort((x, y) => x - y) }, juste: false, piege: 'matrice-superposition' },
    { c: { t: 'traits', s: [...b].sort((x, y) => x - y) }, juste: false, piege: 'matrice-superposition' },
    { c: { t: 'traits', s: xor(rep.s, [r.pick(rep.s), r.pick([0, 1, 2, 3, 4, 5, 6, 7].filter((x) => !rep.s.includes(x)))]) }, juste: false, piege: 'matrice-superposition' },
  ];
  const vus = new Set([cleCase(rep)]);
  const leurres: MatChoix[] = [];
  for (const c of cand) {
    if (leurres.length >= 7) break;
    if (c.c.t !== 'traits' || c.c.s.length === 0 || vus.has(cleCase(c.c))) continue;
    vus.add(cleCase(c.c));
    leurres.push(c);
  }
  while (leurres.length < 7) {
    const c: CaseTraits = { t: 'traits', s: tire().sort((x, y) => x - y) };
    if (vus.has(cleCase(c))) continue;
    vus.add(cleCase(c));
    leurres.push({ c, juste: false, piege: 'matrice-superposition' });
  }
  const texte = 'Superposition : la case 3 reprend les traits des cases 1 et 2, sauf ceux qu’elles ont en commun, qui disparaissent';
  return { grille, choix: r.shuffle([{ c: rep, juste: true }, ...leurres]), regles: [{ a: null, texte }], explication: `${texte}. Méthode : trait par trait. Présent dans une seule des deux cases, il reste ; présent dans les deux, il disparaît. Vérifie la règle sur la ligne 1 avant de l’appliquer à la ligne 3.` };
}

export function makeMatItem(echelon: number, seed: number): MatItem {
  const e = Math.max(1, Math.min(5, Math.round(echelon)));
  const r = makeRng((seed ^ 0x1b873593 ^ (e * 40503)) >>> 0);
  const corps = e === 5 ? matriceTraits(r) : matriceFigures(r, e);
  return { key: `matrices:${e}:${seed}`, skill: MATRICES_SKILL, echelon: e, seed, limitS: LIMITE[e - 1], ...corps };
}

// ---------- Vérification des règles (sert au contrôle d'unicité dans les tests) ----------

/** Vrai si la ligne (3 cases) respecte, pour l'attribut, au moins une des règles. */
export function ligneCoherente(l: CaseFig[], a: Attr): boolean {
  const v = l.map((c) => (c as unknown as Record<string, unknown>)[a]);
  const constante = v[0] === v[1] && v[1] === v[2];
  const distinct = new Set(v).size === 3;
  return constante || distinct;
}

const ATTRS: Attr[] = ['forme', 'nombre', 'rempli', 'orient', 'taille'];
const val = (c: CaseFig, a: Attr) => (c as unknown as Record<string, string | number>)[a];
const egal = (x: unknown[], y: unknown[]) => x.length === y.length && x.every((v, i) => v === y[i]);
const memeEns = (x: unknown[], y: unknown[]) => new Set(x).size === 3 && new Set(y).size === 3 && x.every((v) => y.includes(v));

/** Trois lignes de valeurs (la 3ᵉ se termine par le candidat) suivent-elles une même règle ? */
function lignesOk(L: unknown[][]): boolean {
  const cst = L.every((l) => l[0] === l[1] && l[1] === l[2]);
  const ident = egal(L[0], L[1]) && egal(L[1], L[2]);
  const distrib = memeEns(L[0], L[1]) && memeEns(L[1], L[2]);
  return cst || ident || distrib;
}

/** Vrai si le candidat respecte les règles, lues par lignes OU par colonnes (contrôle d'unicité de la spec). */
export function candidatValide(grille: Case[], cand: Case): boolean {
  const g = [...grille.slice(0, 8), cand];
  if (g.some((c) => c.t !== 'fig')) {
    if (g.some((c) => c.t !== 'traits')) return false;
    const t = g as CaseTraits[];
    const xor = (a: number[], b: number[]) => [...a.filter((x) => !b.includes(x)), ...b.filter((x) => !a.includes(x))].sort((x, y) => x - y);
    return [0, 1, 2].every((r) => egal(xor(t[r * 3].s, t[r * 3 + 1].s), t[r * 3 + 2].s));
  }
  const f = g as CaseFig[];
  return ATTRS.every((a) => {
    const lig = [0, 1, 2].map((r) => [0, 1, 2].map((c) => val(f[r * 3 + c], a)));
    const col = [0, 1, 2].map((c) => [0, 1, 2].map((r) => val(f[r * 3 + c], a)));
    return lignesOk(lig) || lignesOk(col);
  });
}

/** Clé visuelle : deux cases qui se dessinent pareil ont la même (symétries de rotation des formes). */
export function cleVisuelle(c: Case): string {
  if (c.t === 'traits') return cleCase(c);
  const per = { cercle: 1, carre: 90, hexagone: 60, losange: 180, triangle: 120 }[c.forme];
  return `${c.forme}|${c.nombre}|${c.rempli}|${per === 1 ? 0 : c.orient % per}|${c.taille}`;
}
