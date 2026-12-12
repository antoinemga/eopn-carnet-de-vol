// Générateur « rotation mentale » (spec du fil Épreuves, /mnt/project-files/epreuves/generateurs/rotation.md).
// 2D : polyominos ; 3D : assemblages de cubes en bras coudés (type Shepard-Metzler).
// Contrôle de chiralité : une forme superposable à son miroir par rotation est rejetée, sinon le leurre miroir serait juste.
// Formats exacts du TAMI-C et du CSSA non publiés : approximation d'entraînement.

import { makeRng, type Rng } from '../lib/rng';

export const ROTATION_SKILL = 'rotation-mentale';
export const ROTATION_SKILLS: Record<string, { name: string; eopn: string[] }> = {
  [ROTATION_SKILL]: { name: 'Rotation mentale', eopn: ['EOPN-001', 'EOPN-010'] },
};

// ---------- 2D ----------
export type C2 = [number, number]; // (colonne, ligne), ligne vers le bas

export const norm2 = (cs: C2[]): C2[] => {
  const mx = Math.min(...cs.map((c) => c[0]));
  const my = Math.min(...cs.map((c) => c[1]));
  return cs.map(([x, y]) => [x - mx, y - my] as C2).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
};
export const cle2 = (cs: C2[]) => norm2(cs).map((c) => c.join(',')).join(' ');
/** Rotation de 90° dans le sens horaire à l'écran (ligne vers le bas). */
export const rot2 = (cs: C2[], quarts = 1): C2[] => {
  let r = cs;
  for (let k = 0; k < ((quarts % 4) + 4) % 4; k++) r = r.map(([x, y]) => [-y, x] as C2);
  return norm2(r);
};
export const miroir2 = (cs: C2[]): C2[] => norm2(cs.map(([x, y]) => [-x, y] as C2));
export const memeForme2 = (a: C2[], b: C2[]) => [0, 1, 2, 3].some((q) => cle2(rot2(a, q)) === cle2(b));
export const chirale2 = (cs: C2[]) => !memeForme2(cs, miroir2(cs));

function polyomino(r: Rng, n: number): C2[] {
  const cs: C2[] = [[0, 0]];
  const has = (x: number, y: number) => cs.some((c) => c[0] === x && c[1] === y);
  while (cs.length < n) {
    const [x, y] = r.pick(cs);
    const [dx, dy] = r.pick([[1, 0], [-1, 0], [0, 1], [0, -1]] as const);
    if (!has(x + dx, y + dy)) cs.push([x + dx, y + dy]);
  }
  return norm2(cs);
}

// ---------- 3D ----------
export type C3 = [number, number, number]; // x vers la droite-avant, y vers la gauche-avant, z vers le haut (vue axonométrique)
type M3 = number[]; // matrice 3×3 en ligne

const mul = (a: M3, b: M3): M3 => [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]));
const app = (m: M3, [x, y, z]: C3): C3 => [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
/** +90° autour de x (main droite). */
export const RX: M3 = [1, 0, 0, 0, 0, -1, 0, 1, 0];
export const RY: M3 = [0, 0, 1, 0, 1, 0, -1, 0, 0];
export const RZ: M3 = [0, -1, 0, 1, 0, 0, 0, 0, 1];
const I3: M3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
/** Les 24 rotations du cube. */
export const ROT24: M3[] = (() => {
  const out: M3[] = [I3];
  for (let k = 0; k < out.length; k++)
    for (const g of [RX, RY, RZ]) {
      const m = mul(g, out[k]);
      if (!out.some((o) => o.every((v, i) => v === m[i]))) out.push(m);
    }
  return out;
})();

export const norm3 = (cs: C3[]): C3[] => {
  const m = [0, 1, 2].map((i) => Math.min(...cs.map((c) => c[i])));
  return cs.map((c) => [c[0] - m[0], c[1] - m[1], c[2] - m[2]] as C3).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
};
export const cle3 = (cs: C3[]) => norm3(cs).map((c) => c.join(',')).join(' ');
export const tourner3 = (cs: C3[], m: M3) => norm3(cs.map((c) => app(m, c)));
export const miroir3 = (cs: C3[]) => norm3(cs.map(([x, y, z]) => [-x, y, z] as C3));
export const memeForme3 = (a: C3[], b: C3[]) => {
  const kb = cle3(b);
  return ROT24.some((m) => cle3(tourner3(a, m)) === kb);
};
export const chirale3 = (cs: C3[]) => !memeForme3(cs, miroir3(cs));

/** Bras coudés : longueurs de segments (en pas), chaque coude perpendiculaire au précédent. */
function bras(r: Rng, n: number): C3[] | null {
  const segs = n === 8 ? r.pick([[3, 2, 2], [2, 3, 2], [2, 2, 3]]) : r.pick([[3, 3, 3], [2, 3, 2, 2], [3, 2, 2, 2]]);
  const DIRS: C3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const cs: C3[] = [[0, 0, 0]];
  let prev: C3 | null = null;
  for (const len of segs) {
    const choix = DIRS.filter((d) => !prev || d.every((v, i) => v * prev![i] === 0));
    const d = r.pick(choix);
    for (let k = 0; k < len; k++) {
      const l = cs[cs.length - 1];
      const nx: C3 = [l[0] + d[0], l[1] + d[1], l[2] + d[2]];
      if (cs.some((c) => c.every((v, i) => v === nx[i]))) return null;
      cs.push(nx);
    }
    prev = d;
  }
  return cs.length === n ? cs : null; // chemin dans l'ordre (utile pour la forme voisine)
}

/** Forme voisine : on déplace le cube d'extrémité d'un bras sur une autre case libre contiguë au cube précédent. */
function voisine(r: Rng, cs: C3[], chemin: C3[]): C3[] | null {
  const bout = r.chance(0.5) ? 0 : chemin.length - 1;
  const ancre = chemin[bout === 0 ? 1 : chemin.length - 2];
  const reste = chemin.filter((_, i) => i !== bout);
  const DIRS: C3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const libres = DIRS.map((d) => [ancre[0] + d[0], ancre[1] + d[1], ancre[2] + d[2]] as C3).filter(
    (p) => !reste.some((c) => c.every((v, i) => v === p[i])) && !p.every((v, i) => v === chemin[bout][i]),
  );
  if (!libres.length) return null;
  const v = norm3([...reste, r.pick(libres)]);
  if (memeForme3(v, cs) || memeForme3(v, miroir3(cs))) return null;
  return v;
}

// ---------- Items ----------
export type Figure = { d: 2; cells: C2[]; angle: number } | { d: 3; cubes: C3[] };

export interface RotChoix {
  fig: Figure;
  juste: boolean;
  piege?: 'rotation-miroir' | 'rotation-detail';
  libelle?: string; // échelon 1 : « Même figure » / « Figure retournée »
}

export interface RotItem {
  key: string;
  skill: string;
  echelon: number;
  seed: number;
  modele: Figure;
  propose?: Figure; // échelon 1 : la figure à juger
  choix: RotChoix[];
  /** Rotations qui mènent du modèle à la bonne réponse (pour l'animation de correction). 2D : axe z, degrés horaires. */
  trajet: { axe: 'x' | 'y' | 'z'; deg: number }[];
  limitS: number;
  explication: string;
}

const LIMITE = [6, 10, 12, 15, 20];
const METHODE = 'Méthode : repère un détail asymétrique (le bras le plus long, un coude) et suis-le, plutôt que de tourner toute la figure dans ta tête.';

export function makeRotItem(echelon: number, seed: number): RotItem {
  const e = Math.max(1, Math.min(5, Math.round(echelon)));
  const r = makeRng((seed ^ 0x7f4a7c15 ^ (e * 2654435761)) >>> 0);
  const base = { key: `rotation:${e}:${seed}`, skill: ROTATION_SKILL, echelon: e, seed, limitS: LIMITE[e - 1] };

  if (e <= 3) {
    const n = e === 1 ? r.int(4, 5) : e === 2 ? r.int(5, 6) : r.int(7, 8);
    let m: C2[];
    // chirale, et dont le miroir donne 4 orientations distinctes (sinon deux leurres seraient identiques)
    do m = polyomino(r, n);
    while (!chirale2(m) || new Set([0, 1, 2, 3].map((q) => cle2(rot2(miroir2(m), q)))).size < 4);
    const mir = miroir2(m);
    const pas = e === 3 ? 45 : 90;
    // angle total → quarts appliqués aux cases + reste de 45° appliqué au rendu
    const fig = (cs: C2[], deg: number): Figure => ({ d: 2, cells: rot2(cs, Math.floor(deg / 90)), angle: deg % 90 });
    if (e === 1) {
      const meme = r.chance(0.5);
      const q = r.int(1, 3);
      return {
        ...base,
        modele: { d: 2, cells: m, angle: 0 },
        propose: fig(meme ? m : mir, q * 90),
        trajet: meme ? [{ axe: 'z', deg: q * 90 }] : [],
        choix: [
          { fig: { d: 2, cells: m, angle: 0 }, juste: meme, libelle: 'Même figure', ...(meme ? {} : { piege: 'rotation-miroir' as const }) },
          { fig: { d: 2, cells: mir, angle: 0 }, juste: !meme, libelle: 'Figure retournée' },
        ],
        explication: `${meme ? `C'est la même figure, tournée de ${q * 90}°.` : `C'est le miroir du modèle, tourné de ${q * 90}° : retourné comme une page, aucune rotation ne le superpose au modèle.`} ${METHODE}`,
      };
    }
    const angles = r.shuffle(Array.from({ length: 360 / pas }, (_, k) => k * pas));
    const aJuste = angles.find((a) => a !== 0)!;
    const aMir = r.shuffle(angles.filter((a) => a !== aJuste)).slice(0, 3);
    const choix: RotChoix[] = r.shuffle([
      { fig: fig(m, aJuste), juste: true },
      ...aMir.map((a) => ({ fig: fig(mir, a), juste: false, piege: 'rotation-miroir' as const })),
    ]);
    return {
      ...base,
      modele: { d: 2, cells: m, angle: 0 },
      choix,
      trajet: [{ axe: 'z', deg: aJuste }],
      explication: `La bonne figure est le modèle tourné de ${aJuste}°. Les trois autres sont son miroir, tourné : on aurait dû la retourner comme une page pour la superposer. ${METHODE}`,
    };
  }

  // 3D
  const n = e === 4 ? 8 : 10;
  let m: C3[] | null = null;
  let chemin: C3[] = [];
  while (!m) {
    const b = bras(makeRng(r.int(1, 2 ** 30)), n);
    if (!b || !chirale3(b)) continue;
    chemin = b;
    m = norm3(b);
  }
  const mir = miroir3(m);
  const axes: [M3, string][] = [
    [RZ, 'l’axe vertical'],
    [RX, 'un axe horizontal'],
    [RY, 'l’autre axe horizontal'],
  ];
  let rotJ: M3;
  let txt: string;
  let trajet: RotItem['trajet'];
  const nomAxe = (a: M3): 'x' | 'y' | 'z' => (a === RX ? 'x' : a === RY ? 'y' : 'z');
  if (e === 4) {
    const [ax, nom] = r.pick(axes);
    const q = r.int(1, 3);
    rotJ = I3;
    for (let k = 0; k < q; k++) rotJ = mul(ax, rotJ);
    txt = `tourné de ${q * 90}° autour de ${nom}`;
    trajet = [{ axe: nomAxe(ax), deg: q * 90 }];
  } else {
    const [a1, n1] = r.pick(axes);
    const [a2, n2] = r.pick(axes.filter((x) => x[0] !== a1));
    rotJ = mul(a2, a1);
    txt = `tourné de 90° autour de ${n1}, puis de 90° autour de ${n2}`;
    trajet = [{ axe: nomAxe(a1), deg: 90 }, { axe: nomAxe(a2), deg: 90 }];
  }
  const juste = tourner3(m, rotJ);
  const vus = new Set([cle3(juste)]);
  const leurres: RotChoix[] = [];
  const rots = r.shuffle(ROT24);
  for (const rm of rots) {
    if (leurres.length >= (e === 5 ? 2 : 3)) break;
    const f = tourner3(mir, rm);
    if (vus.has(cle3(f))) continue;
    vus.add(cle3(f));
    leurres.push({ fig: { d: 3, cubes: f }, juste: false, piege: 'rotation-miroir' });
  }
  if (e === 5) {
    let v: C3[] | null = null;
    for (let k = 0; k < 40 && !v; k++) v = voisine(r, m, chemin);
    if (v) leurres.push({ fig: { d: 3, cubes: tourner3(v, r.pick(ROT24)) }, juste: false, piege: 'rotation-detail' });
    else {
      const f = tourner3(mir, rots[rots.length - 1]);
      if (!vus.has(cle3(f))) leurres.push({ fig: { d: 3, cubes: f }, juste: false, piege: 'rotation-miroir' });
    }
  }
  return {
    ...base,
    modele: { d: 3, cubes: m },
    choix: r.shuffle([{ fig: { d: 3, cubes: juste }, juste: true }, ...leurres]),
    trajet,
    explication: `La bonne figure est le modèle ${txt}. Les autres sont son miroir${e === 5 ? ', ou une forme dont un seul cube a changé de place' : ''}. ${METHODE}`,
  };
}

/** Rotation continue d'un point autour d'un axe (degrés, main droite) : sert à animer la correction. */
export function tournerPoint([x, y, z]: [number, number, number], axe: 'x' | 'y' | 'z', deg: number): [number, number, number] {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  if (axe === 'z') return [x * c - y * s, x * s + y * c, z];
  if (axe === 'x') return [x, y * c - z * s, y * s + z * c];
  return [x * c + z * s, y, -x * s + z * c];
}
