// Générateur « patrons de cube » (spec du fil Épreuves, /mnt/project-files/epreuves/generateurs/patrons.md).
// Tout se déduit d'un pliage simulé : on enveloppe un cube avec le patron, case après case (rotation de 90° par charnière).
// Format classique du raisonnement spatial ; contenu exact des tests non publié : approximation d'entraînement.

import { makeRng, type Rng } from '../lib/rng';
import { ROT24, cle2, miroir2, norm2, rot2, type C2 } from './rotation';

export const PATRONS_SKILL = 'patrons-cube';
export const PATRONS_SKILLS: Record<string, { name: string; eopn: string[] }> = {
  [PATRONS_SKILL]: { name: 'Patrons de cube', eopn: ['EOPN-001'] },
};

export type V3 = [number, number, number];
export type M3 = number[]; // 3×3 en ligne, repère local du cube → monde

const mul = (a: M3, b: M3): M3 => [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]));
export const app = (m: M3, [x, y, z]: V3): V3 => [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
export const tr = (m: M3): M3 => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
const I3: M3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const neg = (v: V3): V3 => [-v[0], -v[1], -v[2]];
const eq = (a: V3, b: V3) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/** Faces du cube par normale locale : 0 +x, 1 −x, 2 +y, 3 −y, 4 +z, 5 −z. */
export const NORMALES: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
export const faceDe = (n: V3) => NORMALES.findIndex((m) => eq(m, n));
export const opposee = (f: number) => f ^ 1;

// ---------- Signes ----------
// Pas de « croix » à côté du « plus » : sur une face vue en perspective, l'un ressemble à l'autre tourné.
export const SYMETRIQUES = ['disque', 'cercle', 'plus', 'carre', 'losange', 'cible'] as const;
export const ORIENTES = ['fleche', 'triangle', 'demi'] as const;
export type Signe = (typeof SYMETRIQUES)[number] | (typeof ORIENTES)[number];
export const estOriente = (s: Signe) => (ORIENTES as readonly string[]).includes(s);
export const NOM_SIGNE: Record<Signe, string> = {
  disque: 'le disque plein', cercle: 'le cercle vide', plus: 'le signe plus', carre: 'le carré plein', losange: 'le losange', cible: 'la cible',
  fleche: 'la flèche', triangle: 'le triangle', demi: 'le carré à moitié noir',
};

/** Décor d'un cube : pour chaque face locale, son signe et la direction (locale) du « haut » du signe. */
export type Deco = { s: Signe; up: V3 }[];

/** Quart de tour horaire vu de l'extérieur, autour de la normale n. */
const horaire = (n: V3, u: V3): V3 => neg(cross(n, u));

// ---------- Patrons ----------
export interface CaseP {
  c: number;
  r: number;
  s?: Signe;
  rot?: number; // quarts de tour horaires du signe, dessiné sur le patron vu de dessus (extérieur)
}

// Envelopper le cube : la case voisine à droite couvre la face +x, etc. R(case) : repère local → monde quand la case est sur le dessus.
const Q: Record<'d' | 'g' | 'h' | 'b', M3> = {
  d: [0, 0, -1, 0, 1, 0, 1, 0, 0],
  g: [0, 0, 1, 0, 1, 0, -1, 0, 0],
  h: [1, 0, 0, 0, 0, -1, 0, 1, 0],
  b: [1, 0, 0, 0, 0, 1, 0, -1, 0],
};
const PAS: [number, number, keyof typeof Q][] = [[1, 0, 'd'], [-1, 0, 'g'], [0, -1, 'h'], [0, 1, 'b']];

export interface Pli {
  racine: number;
  parent: number[]; // −1 pour la racine
  R: M3[];
  face: number[]; // face locale couverte par chaque case
  valide: boolean;
  doublon?: [number, number]; // deux cases qui tombent sur la même face
}

/** Racine conseillée : la case qui a le plus de voisines (le pliage s'anime autour d'elle). */
export function racineDe(cells: C2[]): number {
  const nb = (i: number) => cells.filter((o) => Math.abs(o[0] - cells[i][0]) + Math.abs(o[1] - cells[i][1]) === 1).length;
  let best = 0;
  for (let i = 1; i < cells.length; i++) if (nb(i) > nb(best)) best = i;
  return best;
}

export function plier(cells: C2[], racine = racineDe(cells)): Pli {
  const n = cells.length;
  const R: M3[] = Array(n);
  const parent = Array(n).fill(-2);
  R[racine] = I3;
  parent[racine] = -1;
  const file = [racine];
  while (file.length) {
    const i = file.shift()!;
    for (const [dc, dr, k] of PAS) {
      const j = cells.findIndex((o) => o[0] === cells[i][0] + dc && o[1] === cells[i][1] + dr);
      if (j < 0 || parent[j] !== -2) continue;
      parent[j] = i;
      R[j] = mul(Q[k], R[i]);
      file.push(j);
    }
  }
  const face = R.map((m) => faceDe(app(tr(m), [0, 0, 1])));
  let doublon: [number, number] | undefined;
  for (let i = 0; i < n && !doublon; i++)
    for (let j = i + 1; j < n; j++)
      if (face[i] === face[j]) {
        doublon = [i, j];
        break;
      }
  return { racine, parent, R, face, valide: !doublon && n === 6, doublon };
}

/** Les 35 hexaminos libres. */
export const HEXAMINOS: C2[][] = (() => {
  let niv: C2[][] = [[[0, 0]]];
  for (let n = 2; n <= 6; n++) {
    const vus = new Map<string, C2[]>();
    for (const p of niv)
      for (const [x, y] of p)
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (p.some((c) => c[0] === x + dx && c[1] === y + dy)) continue;
          const q = norm2([...p, [x + dx, y + dy]]);
          const k = canon(q);
          if (!vus.has(k)) vus.set(k, q);
        }
    niv = [...vus.values()];
  }
  return niv;
})();
function canon(cs: C2[]): string {
  const v: string[] = [];
  for (let q = 0; q < 4; q++) {
    v.push(cle2(rot2(cs, q)));
    v.push(cle2(rot2(miroir2(cs), q)));
  }
  return v.sort()[0];
}
export const PATRONS_CUBE = HEXAMINOS.filter((h) => plier(h).valide);
export const NON_PATRONS = HEXAMINOS.filter((h) => !plier(h).valide);

const bloc22 = (cs: C2[]) => cs.some(([x, y]) => [[1, 0], [0, 1], [1, 1]].every(([dx, dy]) => cs.some((o) => o[0] === x + dx && o[1] === y + dy)));

/** Patron orienté au hasard (rotation et retournement). */
const placer = (r: Rng, h: C2[]): C2[] => rot2(r.chance(0.5) ? miroir2(h) : h, r.int(0, 3));

/** Le cube décoré, vu à travers le patron : chaque case reçoit son signe et sa rotation. */
export function habiller(cells: C2[], deco: Deco, racine?: number): CaseP[] {
  const p = plier(cells, racine);
  return cells.map(([c, r], i) => {
    const f = p.face[i];
    const n = NORMALES[f];
    let u = app(tr(p.R[i]), [0, 1, 0]); // « haut » de la case, en repère local
    let q = 0;
    while (!eq(u, deco[f].up) && q < 4) (u = horaire(n, u), q++);
    return { c, r, s: deco[f].s, rot: estOriente(deco[f].s) ? q % 4 : 0 };
  });
}

/** Le décor qu'on obtient en pliant un patron habillé (sert au contrôle des leurres). */
export function decoDe(net: CaseP[]): Deco | null {
  const cells = net.map((k) => [k.c, k.r] as C2);
  const p = plier(cells);
  if (!p.valide) return null;
  const d: Deco = Array(6);
  net.forEach((k, i) => {
    const f = p.face[i];
    let u = app(tr(p.R[i]), [0, 1, 0]);
    for (let q = 0; q < (k.rot ?? 0); q++) u = horaire(NORMALES[f], u);
    d[f] = { s: k.s!, up: u };
  });
  return d;
}

// ---------- Vues du cube (3 faces : dessus, avant gauche, avant droite) ----------
export const VISIBLES: V3[] = [[0, 0, 1], [1, 0, 0], [0, 1, 0]]; // mêmes axes que la vue axonométrique de la rotation mentale
export interface FaceVue {
  w: number; // 0 dessus (+z), 1 +x, 2 +y
  s: Signe;
  up: V3; // haut du signe, en repère monde
}
export type Vue = FaceVue[];

export const vueDe = (deco: Deco, S: M3): Vue =>
  VISIBLES.map((w, k) => {
    const f = faceDe(app(tr(S), w));
    return { w: k, s: deco[f].s, up: app(S, deco[f].up) };
  });

export const cleVue = (v: Vue) =>
  [...v]
    .sort((a, b) => a.w - b.w)
    .map((f) => f.s + (estOriente(f.s) ? `@${f.up.join(',')}` : ''))
    .join('|');

/** Toutes les vues possibles d'un cube décoré (24 orientations). */
export const vuesPossibles = (deco: Deco) => new Set(ROT24.map((S) => cleVue(vueDe(deco, S))));

/** Deux décors identiques à une rotation près ? */
export const memeCube = (a: Deco, b: Deco) => {
  const va = vuesPossibles(a);
  // trois vues opposées deux à deux couvrent les 6 faces : on compare l'ensemble complet des vues
  const vb = vuesPossibles(b);
  return va.size === vb.size && [...va].every((k) => vb.has(k));
};

// ---------- Item ----------
export interface PatChoix {
  juste: boolean;
  piege?: string; // patron-voisine, patron-opposees, patron-orientation, patron-ordre, patron-pliage
  libelle?: string;
  signe?: Signe;
  vue?: Vue;
  net?: CaseP[];
}

export interface PatItem {
  key: string;
  skill: string;
  echelon: number;
  seed: number;
  question: string;
  net?: CaseP[]; // patron montré (échelons 1 à 4)
  marque?: number; // case marquée (échelon 1)
  vues?: Vue[]; // échelon 5 : deux vues du même cube
  choix: PatChoix[];
  pliage: { net: CaseP[]; S: M3; doublon?: [number, number] }; // animation de correction
  limitS: number;
  explication: string;
}

const LIMITE = [10, 8, 20, 25, 30];
const REGLE = 'Deux cases séparées par une seule case, sur une même ligne droite du patron, sont opposées. Deux faces opposées ne sont jamais visibles ensemble.';

function decoAleatoire(r: Rng, orientes: number): Deco {
  const sym = r.shuffle([...SYMETRIQUES]).slice(0, 6 - orientes);
  const ori = r.shuffle([...ORIENTES]).slice(0, orientes);
  const signes = r.shuffle([...sym, ...ori]) as Signe[];
  return signes.map((s, f) => {
    const n = NORMALES[f];
    const cand = NORMALES.filter((u) => u[0] * n[0] + u[1] * n[1] + u[2] * n[2] === 0);
    return { s, up: r.pick(cand) };
  });
}

function itemOpposee(r: Rng): Omit<PatItem, 'key' | 'skill' | 'echelon' | 'seed' | 'limitS'> {
  const cells = placer(r, r.pick(PATRONS_CUBE));
  const deco = decoAleatoire(r, 0);
  const net = habiller(cells, deco);
  const p = plier(cells);
  const marque = r.int(0, 5);
  const f = p.face[marque];
  const voisines = r.shuffle([0, 1, 2, 3, 4, 5].filter((g) => g !== f && g !== opposee(f))).slice(0, 3);
  const choix: PatChoix[] = r.shuffle([
    { juste: true, signe: deco[opposee(f)].s },
    ...voisines.map((g) => ({ juste: false, piege: 'patron-voisine', signe: deco[g].s })),
  ]);
  const jo = p.face.indexOf(opposee(f));
  const aligne = net[marque].c === net[jo].c || net[marque].r === net[jo].r;
  return {
    question: 'Une fois plié, quelle face sera opposée à la face marquée ?',
    net,
    marque,
    choix,
    pliage: { net, S: I3 },
    explication: `Face marquée : ${NOM_SIGNE[deco[f].s]}. Face opposée : ${NOM_SIGNE[deco[opposee(f)].s]}. ${aligne ? 'Les deux cases sont sur une même ligne, séparées par une case. ' : 'Elles ne sont pas alignées : suis le pliage, les quatre autres cases touchent toutes la face marquée. '}${REGLE}`,
  };
}

function itemPlie(r: Rng): Omit<PatItem, 'key' | 'skill' | 'echelon' | 'seed' | 'limitS'> {
  const vrai = r.chance(0.5);
  const cells = placer(r, r.pick(vrai ? PATRONS_CUBE : NON_PATRONS));
  const net: CaseP[] = cells.map(([c, rr]) => ({ c, r: rr }));
  const p = plier(cells);
  const pourquoi = vrai
    ? 'Il se plie : chaque case couvre une face différente.'
    : bloc22(cells)
      ? 'Non : il contient un bloc de 2 × 2 cases, impossible dans un patron de cube (trois faces ne peuvent pas se rejoindre à plat en un coin de quatre).'
      : cells.some(([x, y]) => [1, 2, 3, 4].every((d) => cells.some((o) => o[0] === x + d && o[1] === y)) || [1, 2, 3, 4].every((d) => cells.some((o) => o[0] === x && o[1] === y + d)))
        ? 'Non : une ligne de 5 cases fait le tour du cube et revient sur la première.'
        : 'Non : au pliage, deux cases tombent sur la même face (surlignées), et une face reste ouverte.';
  return {
    question: 'Ce patron forme-t-il un cube ?',
    net,
    choix: [
      { juste: vrai, libelle: 'Oui', piege: vrai ? undefined : 'patron-pliage' },
      { juste: !vrai, libelle: 'Non', piege: vrai ? 'patron-pliage' : undefined },
    ],
    pliage: { net, S: I3, doublon: p.doublon },
    explication: `${pourquoi} Les 11 patrons du cube n'ont jamais de bloc 2 × 2 ni de ligne de plus de 4 cases.`,
  };
}

/** Leurres de vue : faces opposées ensemble, signe orienté tourné, deux faces permutées. Recalculés : aucun n'est une vue possible. */
function leurresVue(r: Rng, deco: Deco, juste: Vue, orientes: boolean): PatChoix[] {
  const possibles = vuesPossibles(deco);
  const vus = new Set([cleVue(juste)]);
  const out: PatChoix[] = [];
  const ajoute = (v: Vue, piege: string) => {
    const k = cleVue(v);
    if (possibles.has(k) || vus.has(k)) return;
    vus.add(k);
    out.push({ juste: false, piege, vue: v });
  };
  const faceDuSigne = (s: Signe) => deco.findIndex((d) => d.s === s);
  const cands: (() => void)[] = [];
  // opposées : on remplace une face visible par l'opposée d'une autre face visible
  for (let a = 0; a < 3; a++)
    for (let b = 0; b < 3; b++) {
      if (a === b) continue;
      cands.push(() => {
        const fo = deco[opposee(faceDuSigne(juste[b].s))];
        const v = juste.map((x) => ({ ...x }));
        v[a] = { ...v[a], s: fo.s };
        ajoute(v, 'patron-opposees');
      });
    }
  // ordre : deux faces permutées (le coin est lu dans le mauvais sens)
  for (const [a, b] of [[0, 1], [1, 2], [0, 2]])
    cands.push(() => {
      const v = juste.map((x) => ({ ...x }));
      [v[a].s, v[b].s] = [v[b].s, v[a].s];
      ajoute(v, 'patron-ordre');
    });
  // orientation : un signe orienté tourné d'un ou deux quarts de tour
  if (orientes)
    for (let a = 0; a < 3; a++)
      for (const q of [1, 2, 3])
        cands.push(() => {
          if (!estOriente(juste[a].s)) return;
          const v = juste.map((x) => ({ ...x }));
          let u = v[a].up;
          for (let k = 0; k < q; k++) u = horaire(VISIBLES[v[a].w], u);
          v[a] = { ...v[a], up: u };
          ajoute(v, 'patron-orientation');
        });
  // en priorité : un leurre de chaque type, puis le reste au hasard
  const parType = new Map<string, (() => void)[]>();
  cands.forEach((c, i) => {
    const t = i < 6 ? 'o' : i < 9 ? 'p' : 'r';
    parType.set(t, [...(parType.get(t) ?? []), c]);
  });
  const ordre = [...(orientes ? ['r', 'o', 'p'] : ['o', 'p'])];
  for (const t of ordre)
    for (const c of r.shuffle(parType.get(t) ?? [])) {
      const n = out.length;
      c();
      if (out.length > n) break;
    }
  for (const c of r.shuffle(cands)) {
    if (out.length >= 3) break;
    c();
  }
  return out.slice(0, 3);
}

function itemVue(r: Rng, e: 3 | 4): Omit<PatItem, 'key' | 'skill' | 'echelon' | 'seed' | 'limitS'> | null {
  const cells = placer(r, r.pick(PATRONS_CUBE));
  const deco = decoAleatoire(r, e === 4 ? r.int(2, 3) : 0);
  const net = habiller(cells, deco);
  let S = r.pick(ROT24);
  let juste = vueDe(deco, S);
  if (e === 4) {
    // au moins un signe orienté visible, sinon l'échelon 4 n'en est pas un
    const ok = ROT24.filter((m) => vueDe(deco, m).some((f) => estOriente(f.s)));
    S = r.pick(ok);
    juste = vueDe(deco, S);
  }
  const leurres = leurresVue(r, deco, juste, e === 4);
  if (leurres.length < 3) return null;
  return {
    question: 'Quel cube peut-on obtenir avec ce patron ?',
    net,
    choix: r.shuffle([{ juste: true, vue: juste }, ...leurres]),
    pliage: { net, S },
    explication: `${e === 4 ? 'Vérifie d’abord les faces opposées, puis le sens de chaque signe orienté : suis une arête commune du patron jusqu’au cube. ' : 'Élimine d’abord les cubes qui montrent deux faces opposées, puis vérifie l’ordre des trois faces autour du coin. '}${REGLE}`,
  };
}

function itemPatron(r: Rng): Omit<PatItem, 'key' | 'skill' | 'echelon' | 'seed' | 'limitS'> | null {
  const deco = decoAleatoire(r, 2);
  const S1 = r.pick(ROT24);
  const M: M3 = [0, -1, 0, -1, 0, 0, 0, 0, -1]; // demi-tour : la 2ᵉ vue montre les trois autres faces
  const S2 = mul(M, S1);
  const vues = [vueDe(deco, S1), vueDe(deco, S2)];
  const forme = placer(r, r.pick(PATRONS_CUBE));
  const juste = habiller(forme, deco);
  const out: PatChoix[] = [{ juste: true, net: juste }];
  const cands: { net: CaseP[]; piege: string }[] = [];
  for (let k = 0; k < 30; k++) {
    const f2 = r.chance(0.5) ? forme : placer(r, r.pick(PATRONS_CUBE));
    const base = habiller(f2, deco);
    const t = r.int(0, 2);
    const n2 = base.map((x) => ({ ...x }));
    if (t === 0) {
      // deux cases permutées
      const [a, b] = r.shuffle([0, 1, 2, 3, 4, 5]).slice(0, 2);
      [n2[a].s, n2[b].s, n2[a].rot, n2[b].rot] = [n2[b].s, n2[a].s, n2[b].rot, n2[a].rot];
      cands.push({ net: n2, piege: 'patron-ordre' });
    } else if (t === 1) {
      const or = n2.filter((x) => estOriente(x.s!));
      if (!or.length) continue;
      const x = r.pick(or);
      x.rot = ((x.rot ?? 0) + r.int(1, 3)) % 4;
      cands.push({ net: n2, piege: 'patron-orientation' });
    } else {
      // une face et sa voisine échangées avec une face opposée : deux faces opposées deviennent voisines
      const p = plier(f2);
      const a = r.int(0, 5);
      const b = p.face.indexOf(opposee(p.face[a]));
      const c = r.pick([0, 1, 2, 3, 4, 5].filter((i) => i !== a && i !== b));
      [n2[b].s, n2[c].s, n2[b].rot, n2[c].rot] = [n2[c].s, n2[b].s, n2[c].rot, n2[b].rot];
      cands.push({ net: n2, piege: 'patron-opposees' });
    }
  }
  const vus: Deco[] = [deco];
  for (const c of cands) {
    if (out.length >= 4) break;
    const d = decoDe(c.net);
    if (!d || vus.some((v) => memeCube(v, d))) continue;
    vus.push(d);
    out.push({ juste: false, piege: c.piege, net: c.net });
  }
  if (out.length < 4) return null;
  return {
    question: 'Quel patron donne ce cube ? Les deux vues montrent ses six faces.',
    vues,
    choix: r.shuffle(out),
    pliage: { net: juste, S: S1 },
    explication: `Commence par les faces opposées : elles ne se touchent jamais sur le cube, donc sur le patron elles sont séparées par une case en ligne droite. Puis vérifie le sens des signes orientés. ${REGLE}`,
  };
}

export function makePatItem(echelon: number, seed: number): PatItem {
  const e = Math.max(1, Math.min(5, Math.round(echelon)));
  const r = makeRng((seed ^ 0x2c1b3c6d ^ (e * 92821)) >>> 0);
  let corps: Omit<PatItem, 'key' | 'skill' | 'echelon' | 'seed' | 'limitS'> | null = null;
  for (let essai = 0; !corps && essai < 20; essai++)
    corps = e === 1 ? itemOpposee(r) : e === 2 ? itemPlie(r) : e === 5 ? itemPatron(r) : itemVue(r, e as 3 | 4);
  if (!corps) throw new Error(`patrons: échec de génération ${e}:${seed}`);
  return { key: `patrons:${e}:${seed}`, skill: PATRONS_SKILL, echelon: e, seed, limitS: LIMITE[e - 1], ...corps };
}
