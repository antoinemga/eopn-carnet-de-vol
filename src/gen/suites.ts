// Générateur « suites » (spécification du fil Épreuves, /mnt/project-files/epreuves/generateurs/suites.md).
// Approximation d'entraînement : le contenu exact du TAMI-C n'est pas publié (EOPN-001, raisonnement).
// Chaque item est rejouable par sa graine et passe un contrôle d'ambiguïté par force brute :
// aucune autre règle de la bibliothèque ne doit expliquer les termes montrés en prédisant une autre réponse.

import { makeRng, type Rng } from '../lib/rng';

export type SuiteSkill = 'suites-nombres' | 'suites-lettres';
export const SUITE_SKILLS: Record<SuiteSkill, { name: string; eopn: string[] }> = {
  'suites-nombres': { name: 'Suites de nombres', eopn: ['EOPN-001'] },
  'suites-lettres': { name: 'Suites de lettres', eopn: ['EOPN-001'] },
};

type Fam = 'R1' | 'R2' | 'R3' | 'R4' | 'R5' | 'R6' | 'R7' | 'R8' | 'R9' | 'L1' | 'L2' | 'L3';

/** Une règle concrète : famille et paramètres, capable de produire la suite à partir de ses premiers termes. */
interface Regle {
  fam: Fam;
  p: number[]; // paramètres, selon la famille
  sub?: [Regle, Regle]; // suites entrelacées (R5, L3) : rangs impairs, rangs pairs
}

export interface SuiteItem {
  key: string;
  skill: SuiteSkill;
  echelon: number;
  seed: number;
  lettres: boolean;
  termes: (number | null)[]; // null = la case « ? »
  manquant: number; // indice de la case « ? »
  reponse: number; // en lettres : 1 = A … 26 = Z
  reponseTexte: string;
  regle: string; // la règle en mots
  regleChoix: string[]; // 3 choix pour « Quelle règle ? », dont la vraie
  ops: string[]; // opération affichée entre deux termes consécutifs (ligne des écarts)
  ops2?: string[]; // R5, L3 : opérations d'un terme au terme suivant de même parité
  leurres: { valeur: number; piege: string }[];
  why: string;
  limitS: number;
}

const LETTRE = (n: number) => String.fromCharCode(64 + ((((n - 1) % 26) + 26) % 26) + 1);
const sgn = (k: number) => (k >= 0 ? `+${k}` : `−${-k}`);

// ---------- Production d'une suite ----------

function produire(r: Regle, debut: number[], n: number, wrap = false): number[] | null {
  const [a, b] = debut;
  const out: number[] = [];
  const mod = (x: number) => (wrap ? ((((x - 1) % 26) + 26) % 26) + 1 : x);
  switch (r.fam) {
    case 'R1':
    case 'L1':
      for (let i = 0; i < n; i++) out.push(mod(a + i * r.p[0]));
      return out;
    case 'R2': {
      let x = a;
      for (let i = 0; i < n; i++) {
        out.push(x);
        x = r.p[0] > 0 ? x * r.p[0] : x / -r.p[0];
      }
      return out;
    }
    case 'R3':
    case 'L2': {
      let x = a;
      for (let i = 0; i < n; i++) {
        out.push(mod(x));
        x += r.p[0] + i * r.p[1];
      }
      return out;
    }
    case 'R4': {
      // p = [a, op2 (1 = moins, 2 = fois), b, ordre (0 : +a d'abord, 1 : op2 d'abord)]
      let x = a;
      for (let i = 0; i < n; i++) {
        out.push(x);
        const first = (i + r.p[3]) % 2 === 0;
        x = first ? x + r.p[0] : r.p[1] === 1 ? x - r.p[2] : x * r.p[2];
      }
      return out;
    }
    case 'R6': {
      if (b === undefined) return null;
      out.push(a, b);
      while (out.length < n) out.push(out[out.length - 1] + out[out.length - 2]);
      return out.slice(0, n);
    }
    case 'R7':
      for (let i = 0; i < n; i++) out.push((r.p[0] + i) ** r.p[2] + r.p[1]);
      return out;
    case 'R8': {
      let x = a;
      for (let i = 0; i < n; i++) {
        out.push(x);
        x *= r.p[0] + i;
      }
      return out;
    }
    case 'R9': {
      let x = a;
      for (let i = 0; i < n; i++) {
        out.push(x);
        x += r.p[0] * 2 ** i;
      }
      return out;
    }
    case 'R5':
    case 'L3': {
      if (!r.sub || b === undefined) return null;
      const s1 = produire(r.sub[0], [a], Math.ceil(n / 2), wrap);
      const s2 = produire(r.sub[1], [b], Math.floor(n / 2), wrap);
      if (!s1 || !s2) return null;
      for (let i = 0; i < n; i++) out.push(i % 2 === 0 ? s1[i / 2] : s2[(i - 1) / 2]);
      return out;
    }
  }
}

// ---------- Espaces de recherche (plages du §2 de la spécification) ----------

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

function espace(fam: Fam): Regle[] {
  switch (fam) {
    case 'R1':
      return range(-12, 15)
        .filter((k) => k !== 0)
        .map((k) => ({ fam, p: [k] }));
    case 'R2':
      return [2, 3, 4, -2].map((k) => ({ fam, p: [k] }));
    case 'R3':
      return range(1, 9).flatMap((k) => range(-4, 4).filter((d) => d !== 0).map((d) => ({ fam, p: [k, d] })));
    case 'R4':
      return range(2, 9).flatMap((a) => [
        ...range(2, 9).flatMap((b) => [0, 1].map((o) => ({ fam, p: [a, 1, b, o] }))),
        ...[2, 3].flatMap((b) => [0, 1].map((o) => ({ fam, p: [a, 2, b, o] }))),
      ]);
    case 'R6':
      return [{ fam, p: [] }];
    case 'R7':
      return [2, 3].flatMap((pw) => range(1, 6).flatMap((n0) => range(-5, 5).map((c) => ({ fam, p: [n0, c, pw] }))));
    case 'R8':
      return [1, 2, 3].map((m) => ({ fam, p: [m === 1 ? 2 : m] })).filter((r, i, a) => a.findIndex((x) => x.p[0] === r.p[0]) === i);
    case 'R9':
      return [1, 2, 3].map((k) => ({ fam, p: [k] }));
    case 'R5': {
      const simples = (['R1', 'R2', 'R3'] as Fam[]).flatMap(espace);
      return simples.flatMap((x) => simples.map((y) => ({ fam, p: [], sub: [x, y] as [Regle, Regle] })));
    }
    case 'L1':
      return range(1, 5).map((k) => ({ fam, p: [k] }));
    case 'L2':
      return [1, 2].map((k) => ({ fam, p: [k, 1] }));
    case 'L3': {
      const s = espace('L1');
      return s.flatMap((x) => s.map((y) => ({ fam, p: [], sub: [x, y] as [Regle, Regle] })));
    }
  }
}

const FAMILLES_NOMBRES: Fam[] = ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9'];
const FAMILLES_LETTRES: Fam[] = ['L1', 'L2', 'L3'];

/**
 * Toutes les valeurs que la bibliothèque prédit pour la case manquante, à partir des termes visibles.
 * R5 est cherché suite par suite (rangs impairs, rangs pairs), sinon l'espace serait trop grand.
 */
export function predictions(vis: (number | null)[], lettres: boolean, wrap: boolean): Map<number, Fam[]> {
  const n = vis.length;
  const m = vis.indexOf(null);
  const out = new Map<number, Fam[]>();
  const add = (v: number, f: Fam) => out.set(v, [...(out.get(v) ?? []), f]);
  const fits = (seq: number[] | null, ref: (number | null)[]) => !!seq && ref.every((t, i) => t === null || t === seq[i]);
  const fams = lettres ? FAMILLES_LETTRES : FAMILLES_NOMBRES;
  for (const fam of fams) {
    if (fam === 'R5' || fam === 'L3') {
      const par = [vis.filter((_, i) => i % 2 === 0), vis.filter((_, i) => i % 2 === 1)];
      const sousFams: Fam[] = fam === 'R5' ? ['R1', 'R2', 'R3'] : ['L1'];
      const k = m % 2; // la suite qui contient la case manquante
      const autre = par[1 - k];
      // l'autre suite doit être expliquée par au moins une règle simple
      const autreOk = sousFams.some((f) => espace(f).some((r) => fits(produire(r, [autre[0] as number], autre.length, wrap), autre)));
      if (!autreOk || par[k][0] === null) continue;
      for (const f of sousFams)
        for (const r of espace(f)) {
          const s = produire(r, [par[k][0] as number], par[k].length, wrap);
          if (fits(s, par[k])) add(s![(m - k) / 2], fam);
        }
      continue;
    }
    for (const r of espace(fam)) {
      const s = produire(r, [vis[0] as number, vis[1] as number], n, wrap);
      if (fits(s, vis)) add(s![m], fam);
    }
  }
  return out;
}

// ---------- Description en mots ----------

function decrire(r: Regle): string {
  switch (r.fam) {
    case 'R1':
      return r.p[0] > 0 ? `On ajoute ${r.p[0]} à chaque fois` : `On retire ${-r.p[0]} à chaque fois`;
    case 'L1':
      return `On avance de ${r.p[0]} lettre${r.p[0] > 1 ? 's' : ''} à chaque fois`;
    case 'R2':
      return r.p[0] > 0 ? `On multiplie par ${r.p[0]} à chaque fois` : `On divise par ${-r.p[0]} à chaque fois`;
    case 'R3':
      return `Les écarts ${r.p[1] > 0 ? 'augmentent' : 'diminuent'} de ${Math.abs(r.p[1])} à chaque fois`;
    case 'L2':
      return 'Les écarts entre lettres augmentent de 1 à chaque fois';
    case 'R4': {
      const o2 = r.p[1] === 1 ? `−${r.p[2]}` : `×${r.p[2]}`;
      return r.p[3] === 0 ? `On alterne +${r.p[0]} et ${o2}` : `On alterne ${o2} et +${r.p[0]}`;
    }
    case 'R5':
    case 'L3':
      return `Deux suites entrelacées : un terme sur deux (${decrire(r.sub![0]).toLowerCase()} ; ${decrire(r.sub![1]).toLowerCase()})`;
    case 'R6':
      return 'Chaque terme est la somme des deux précédents';
    case 'R7':
      return `${r.p[2] === 2 ? 'Carrés' : 'Cubes'} décalés : n${r.p[2] === 2 ? '²' : '³'} ${sgn(r.p[1])}`;
    case 'R8':
      return `On multiplie par ${r.p[0]}, puis ${r.p[0] + 1}, puis ${r.p[0] + 2}…`;
    case 'R9':
      return 'Les écarts doublent à chaque fois';
  }
}

/** Opérations affichées entre deux termes consécutifs. */
function operations(seq: number[], r: Regle, lettres: boolean): { ops: string[]; ops2?: string[] } {
  const d = (i: number, pas = 1) => {
    const x = seq[i + pas] - seq[i];
    return lettres ? sgn(((x % 26) + 26) % 26 > 13 ? x : ((x % 26) + 26) % 26) : sgn(x);
  };
  const ratio = (i: number) => {
    const q = seq[i + 1] / seq[i];
    return q >= 1 ? `×${q}` : `÷${seq[i] / seq[i + 1]}`;
  };
  const idx = range(0, seq.length - 2);
  if (r.fam === 'R5' || r.fam === 'L3') {
    const ops2 = range(0, seq.length - 3).map((i) => {
      const sub = r.sub![i % 2];
      return sub.fam === 'R2' ? (seq[i + 2] / seq[i] >= 1 ? `×${seq[i + 2] / seq[i]}` : `÷${seq[i] / seq[i + 2]}`) : d(i, 2);
    });
    return { ops: idx.map(() => ''), ops2 };
  }
  if (r.fam === 'R2' || r.fam === 'R8') return { ops: idx.map(ratio) };
  if (r.fam === 'R4') return { ops: idx.map((i) => ((i + r.p[3]) % 2 === 0 ? `+${r.p[0]}` : r.p[1] === 1 ? `−${r.p[2]}` : `×${r.p[2]}`)) };
  return { ops: idx.map((i) => d(i)) };
}

// ---------- Tirage d'une règle selon l'échelon (§3) ----------

function tirer(rng: Rng, e: number, lettres: boolean): { r: Regle; debut: number[]; n: number; max: number; wrap: boolean } {
  const n = [5, 5, 6, 6, 7][e - 1];
  const max = [100, 200, 300, 500, 1000][e - 1];
  if (lettres) {
    const wrap = e >= 4;
    const fam: Fam = e <= 2 ? 'L1' : e === 3 ? rng.pick(['L1', 'L2'] as Fam[]) : rng.pick(['L2', 'L3'] as Fam[]);
    const l1 = () => ({ fam: 'L1' as Fam, p: [rng.int(1, e === 1 ? 3 : 5)] });
    if (fam === 'L3') return { r: { fam, p: [], sub: [l1(), l1()] }, debut: [rng.int(1, 26), rng.int(1, 26)], n: 7, max: 26, wrap };
    if (fam === 'L2') return { r: { fam, p: [rng.int(1, 2), 1] }, debut: [rng.int(1, wrap ? 26 : 8)], n, max: 26, wrap };
    return { r: l1(), debut: [rng.int(1, wrap ? 26 : 10)], n, max: 26, wrap };
  }
  const simple = (f: Fam): Regle => {
    if (f === 'R1') return { fam: f, p: [rng.int(e >= 2 ? -9 : 2, 12) || 3] };
    if (f === 'R2') return { fam: f, p: [rng.pick([2, 3])] };
    return { fam: 'R3', p: [rng.int(1, 6), rng.int(1, 3)] };
  };
  const choix: Record<number, Fam[]> = { 1: ['R1', 'R2'], 2: ['R1', 'R2', 'R7'], 3: ['R3', 'R4', 'R6'], 4: ['R4', 'R5', 'R8', 'R9'], 5: ['R5', 'R3', 'R7'] };
  const fam = rng.pick(choix[e]);
  switch (fam) {
    case 'R1': {
      const k = e === 1 ? rng.int(2, 12) : rng.pick([...range(-9, -2), ...range(2, 15)]);
      return { r: { fam, p: [k] }, debut: [k > 0 ? rng.int(1, 30) : rng.int(60, 120)], n, max, wrap: false };
    }
    case 'R2': {
      const k = e === 1 ? 2 : rng.pick([2, 3]);
      return { r: { fam, p: [k] }, debut: [rng.int(1, k === 2 ? 6 : 2)], n, max, wrap: false };
    }
    case 'R3': {
      const d = e === 5 ? -rng.int(1, 3) : rng.int(1, 4);
      const k = e === 5 ? rng.int(8, 9) + 4 * -d : rng.int(1, 9);
      return { r: { fam, p: [Math.min(9, k), d] }, debut: [rng.int(1, 40)], n, max, wrap: false };
    }
    case 'R4': {
      const times = e >= 4;
      return { r: { fam, p: [rng.int(2, 9), times ? 2 : 1, times ? rng.pick([2, 3]) : rng.int(2, 9), 0] }, debut: [rng.int(times ? 1 : 10, times ? 4 : 40)], n, max, wrap: false };
    }
    case 'R5': {
      const a = simple(rng.pick(['R1', 'R2'] as Fam[]));
      let b = simple(e === 5 ? (a.fam === 'R1' ? 'R2' : 'R1') : rng.pick(['R1', 'R2'] as Fam[]));
      if (b.fam === 'R1' && b.p[0] === 0) b = { fam: 'R1', p: [-3] };
      const st = (x: Regle) => (x.fam === 'R2' ? rng.int(1, 4) : x.p[0] < 0 ? rng.int(30, 60) : rng.int(1, 20));
      return { r: { fam, p: [], sub: [a, b] }, debut: [st(a), st(b)], n: e === 5 ? 8 : 7, max, wrap: false };
    }
    case 'R6':
      return { r: { fam, p: [] }, debut: [rng.int(1, 9), rng.int(1, 9)], n, max, wrap: false };
    case 'R7': {
      const pw = e === 5 ? 3 : 2;
      const r: Regle = { fam, p: [rng.int(1, pw === 3 ? 4 : 6), rng.int(-5, 5), pw] };
      return { r, debut: [], n, max, wrap: false };
    }
    case 'R8':
      return { r: { fam, p: [2] }, debut: [rng.int(1, 3)], n: 5, max, wrap: false };
    default:
      return { r: { fam: 'R9', p: [rng.int(1, 3)] }, debut: [rng.int(1, 20)], n: 6, max, wrap: false };
  }
}

// ---------- Item ----------

export function makeSuiteItem(skill: SuiteSkill, echelon: number, seed: number): SuiteItem {
  const e = Math.max(1, Math.min(5, Math.round(echelon)));
  const lettres = skill === 'suites-lettres';
  // Rejet déterministe : on essaie graine, graine + 1… jusqu'à un item non ambigu (§4).
  for (let essai = 0; essai < 400; essai++) {
    const rng = makeRng((seed + essai) ^ (e * 0x9e3779b1) ^ (lettres ? 0x51ed27 : 0x3c6ef372));
    const t = tirer(rng, e, lettres);
    const seq = produire(t.r, t.debut, t.n, t.wrap);
    if (!seq) continue;
    if (seq.some((x) => !Number.isInteger(x) || x < 1 || x > t.max)) continue;
    if (new Set(seq).size < seq.length - 1) continue; // suite constante ou plus de 2 termes identiques
    const milieu = e >= 3 && t.r.fam !== 'R6' && rng.chance(0.3);
    const m = milieu ? rng.int(2, t.n - 2) : t.n - 1;
    const vis = seq.map((x, i) => (i === m ? null : x));
    const pred = predictions(vis, lettres, t.wrap);
    if (pred.size !== 1 || !pred.has(seq[m])) continue; // ambigu : une autre règle prédit autre chose

    // « Quelle règle ? » : deux leurres qui ne collent pas à tous les termes
    const vraie = decrire(t.r);
    const candidats: Regle[] = lettres
      ? [{ fam: 'L2', p: [1, 1] } as Regle, ...range(1, 5).map((k): Regle => ({ fam: 'L1', p: [k] }))]
      : [
          { fam: 'R1', p: [seq[1] - seq[0] || 1] },
          { fam: 'R9', p: [1] },
          { fam: 'R3', p: [1, 2] },
          { fam: 'R2', p: [2] },
          { fam: 'R6', p: [] },
          { fam: 'R4', p: [Math.min(9, Math.max(2, Math.abs(seq[1] - seq[0]))), 1, 2, 0] },
        ];
    const leurresRegle = rng
      .shuffle(candidats)
      .filter((c) => decrire(c) !== vraie)
      .filter((c) => {
        const s = produire(c, [seq[0], seq[1]], t.n, t.wrap);
        return !s || !vis.every((x, i) => x === null || x === s[i]);
      })
      .map(decrire)
      .filter((d, i, a) => a.indexOf(d) === i)
      .slice(0, 2);
    if (leurresRegle.length < 2) continue;

    // Leurres de valeur, avec leur étiquette d'erreur (§5)
    const rep = seq[m];
    const leurres: { valeur: number; piege: string }[] = [];
    const push = (v: number, piege: string) => {
      if (Number.isInteger(v) && v !== rep && v > 0 && !leurres.some((l) => l.valeur === v)) leurres.push({ valeur: v, piege });
    };
    if (m === t.n - 1) {
      push(seq[m - 1] + (seq[m - 1] - seq[m - 2]), 'suite-ecart-repete');
      if (t.r.fam === 'R4') {
        const prevFirst = (m - 2 + t.r.p[3]) % 2 === 0;
        push(prevFirst ? seq[m - 1] + t.r.p[0] : t.r.p[1] === 1 ? seq[m - 1] - t.r.p[2] : seq[m - 1] * t.r.p[2], 'suite-alternance');
      }
      if (t.r.fam === 'R5' || t.r.fam === 'L3') {
        const [x, y, z] = [seq[m - 3], seq[m - 2], seq[m - 1]];
        if (y - x === z - y) push(z + (z - y), 'suite-entrelacee');
        else if (y !== 0 && z / y === y / x) push((z * z) / y, 'suite-entrelacee');
        else push(z + (z - y), 'suite-entrelacee');
      }
    }
    push(rep + 1, 'suite-calcul');
    push(rep - 1, 'suite-calcul');
    push(rep + 10, 'suite-calcul');
    if (lettres) for (const l of leurres) l.valeur = ((((l.valeur - 1) % 26) + 26) % 26) + 1;

    const { ops, ops2 } = operations(seq, t.r, lettres);
    const txt = (v: number) => (lettres ? LETTRE(v) : v.toLocaleString('fr-FR'));
    const termesTxt = seq.map((x, i) => (i === m ? '?' : txt(x))).join(', ');
    return {
      key: `suites:${skill}:${e}:${seed}`,
      skill,
      echelon: e,
      seed,
      lettres,
      termes: vis,
      manquant: m,
      reponse: rep,
      reponseTexte: txt(rep),
      regle: vraie,
      regleChoix: rng.shuffle([vraie, ...leurresRegle]),
      ops,
      ops2,
      leurres,
      why: `${vraie}. ${termesTxt} → ${txt(rep)}.${lettres ? ` (A = 1 … Z = 26${t.wrap ? ', on repart à A après Z' : ''}.)` : ''}`,
      limitS: [25, 30, 35, 40, 45][e - 1],
    };
  }
  throw new Error(`suites : aucun item non ambigu pour la graine ${seed}`);
}

/** Lettres ou nombre saisi, vers la valeur numérique (A = 1). */
export function lireReponse(item: SuiteItem, saisie: string): number | null {
  const s = saisie.trim().toUpperCase();
  if (item.lettres) return /^[A-Z]$/.test(s) ? s.charCodeAt(0) - 64 : null;
  const v = Number(s.replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(v) && s !== '' ? v : null;
}

export const lettre = LETTRE;
