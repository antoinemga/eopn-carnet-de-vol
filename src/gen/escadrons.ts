// Escadres et escadrons : lecture des désignations, générateurs « Qui suis-je ? » et « Lire une désignation »,
// événements de la frise, modèle de l'organigramme. Specs du fil 09 (/mnt/project-files/escadrons/specs/).
// Tout vient de content/escadrons/unites.json : les fonctions reçoivent la liste des unités, rien n'est écrit en dur
// (sauf le développement des sigles, limité à ceux que le fil 09 a sourcés).

import type { TUnite } from '../content/schema';
import { BASES } from '../geo/carte-data';
import { BASES_OUTRE } from '../geo/bases-outre';
import { makeRng } from '../lib/rng';

export const QSJ_SKILL = 'esc-ordre-de-bataille';
export const DESIGNATION_SKILL = 'esc-organisation';
export const ESC_EOPN = ['EOPN-020'];

export const actif = (u: TUnite) => (u.etat ?? 'actif') === 'actif';
export const estEscadron = (u: TUnite) => u.rang === 'escadron';
export const estEscadre = (u: TUnite) => u.rang === 'escadre';
/** Ce qui peut porter des escadrons : une escadre, ou un groupement (école de l'aviation de chasse, EAC 315). */
export const estChef = (u: TUnite) => u.rang === 'escadre' || u.rang === 'groupement';
/** Ordre des colonnes : les escadres par numéro, puis les groupements. */
export const ordreChef = (a: TUnite, b: TUnite) =>
  (a.rang === 'groupement' ? 1 : 0) - (b.rang === 'groupement' ? 1 : 0) || Number(a.designation.match(/^\d+/)?.[0] ?? 999) - Number(b.designation.match(/^\d+/)?.[0] ?? 999) || a.designation.localeCompare(b.designation, 'fr');
/** Escadrilles qui portent une cigogne (héritage « Cigogne de … »), d'après la fiche de chaque escadron. */
export const estCigogne = (e: { heritage?: string }) => /^« Cigogne/.test(e.heritage ?? '');

export function nomBase(id: string): string {
  const b = BASES.find((x) => x.id === id);
  if (b) return `BA ${b.num} ${b.nom}`;
  const o = BASES_OUTRE.find((x) => x.id === id);
  if (o) return `${o.id.startsWith('da') ? 'DA' : 'BA'} ${o.num} ${o.nom}`;
  return id.toUpperCase();
}

export const TYPES: { id: TUnite['type']; label: string; sigle: string }[] = [
  { id: 'chasse', label: 'Chasse', sigle: 'CH' },
  { id: 'transport', label: 'Transport', sigle: 'TR' },
  { id: 'ravitaillement', label: 'Ravitaillement', sigle: 'RV' },
  { id: 'helicoptere', label: 'Hélicoptères', sigle: 'HE' },
  { id: 'drone', label: 'Drones', sigle: 'DR' },
  { id: 'renseignement', label: 'Renseignement', sigle: 'RE' },
  { id: 'formation', label: 'Formation', sigle: 'FO' },
  { id: 'autre', label: 'Autres', sigle: 'AU' },
];
export const typeLabel = (t: TUnite['type']) => TYPES.find((x) => x.id === t)!.label;

// ---------- Lire une désignation ----------

/** Sigles dont le développement est sourcé par le fil 09 ; les autres restent affichés sans développement. */
export const SIGLES: Record<string, string> = {
  EC: 'escadron de chasse',
  ECE: 'escadron de chasse et d’expérimentation',
  ET: 'escadron de transport',
  // Au singulier, comme dans les textes officiels (seule l'escadre EARTS est au pluriel).
  ERVTS: 'escadron de ravitaillement en vol et de transport stratégique',
  EH: 'escadron d’hélicoptères',
  ED: 'escadron de drones',
  ETR: 'escadron de transformation Rafale',
  ETP: 'escadron de transformation Phénix',
  EEA: 'escadron électronique aéroporté',
  EIV: 'escadron d’instruction en vol',
  EAC: 'école de l’aviation de chasse',
  CIEH: 'centre d’instruction des équipages d’hélicoptères',
};
/** Désignations de tradition : à montrer comme exceptions, jamais comme règle. */
export const TRADITION: Record<string, string> = {
  GC: 'groupe de chasse : appellation de tradition conservée',
  RC: 'régiment de chasse : appellation de tradition conservée',
};

export interface Lecture {
  sigle?: string;
  escadron?: string;
  escadre?: string;
  nom?: string;
  /** Le sigle est-il développé (sourcé) ? */
  developpe?: string;
}

/** Découpe « EC 2/4 La Fayette » ; le « x/y » n'est lu comme escadron/escadre que si l'unité a un `numero`. */
export function lire(u: Pick<TUnite, 'designation' | 'numero' | 'nomTradition'>): Lecture {
  const m = u.designation.match(/^([A-ZÉ]{2,6})\s+(\d+)\/(\d+)\s*(.*)$/);
  if (m && u.numero) {
    return { sigle: m[1], escadron: m[2], escadre: m[3], nom: m[4] || u.nomTradition, developpe: SIGLES[m[1]] ?? TRADITION[m[1]] };
  }
  return {};
}
export const ordinal = (n: string | number) => (String(n) === '1' ? '1er' : `${n}e`);
export const ordinalF = (n: string | number) => (String(n) === '1' ? '1re' : `${n}e`);
/** Forme administrative : 2/64 → 02.064. */
export const formeAdmin = (x: string | number, y: string | number) => `${String(x).padStart(2, '0')}.${String(y).padStart(3, '0')}`;

// ---------- Mots du nom (pour écarter les indices qui trahissent la réponse) ----------

const VIDES = new Set(['escadron', 'escadre', 'escadrille', 'chasse', 'transport', 'avec', 'pour', 'dans', 'sous', 'groupe', 'regiment']);
const plat = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
export function motsDuNom(u: TUnite): string[] {
  const src = `${u.designation} ${u.nomTradition ?? ''}`;
  return [...new Set(plat(src).split(/[^a-z]+/).filter((w) => w.length >= 4 && !VIDES.has(w)))];
}
/** Vrai si le texte contient un mot du nom, racine comprise (« Cigogne » trahit « Cigognes »). */
export const trahit = (texte: string, mots: string[]) => {
  const t = plat(texte).split(/[^a-z]+/).filter(Boolean);
  return mots.some((w) => {
    const racine = w.slice(0, Math.max(4, w.length - 2));
    return t.some((x) => x.startsWith(racine));
  });
};

// ---------- Qui suis-je ? ----------

export interface Indice {
  texte: string;
  /** Rubrique de la fiche où l'indice se range à la correction */
  rubrique: 'escadrille' | 'histoire' | 'recent' | 'base' | 'numero';
}
export interface QsjItem {
  key: string;
  echelon: number;
  seed: number;
  u: TUnite;
  indices: Indice[];
  choix: TUnite[];
}

const annee = (d: string) => Number(d.slice(0, 4));
const dateLisible = (d: string) => {
  const [a, m, j] = d.split('-');
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  if (j) return `${Number(j) === 1 ? '1er' : Number(j)} ${MOIS[Number(m) - 1]} ${a}`;
  if (m) return `${MOIS[Number(m) - 1]} ${a}`;
  return a;
};
export { dateLisible };

export function indicesDe(u: TUnite, nomAv: (id: string) => string, rng = makeRng(1)): Indice[] {
  const mots = motsDuNom(u);
  const ok = (t: string) => !trahit(t, mots);
  const out: Indice[] = [];
  const esc = rng.shuffle((u.escadrilles ?? []).filter((e) => e.statut !== 'incertain' && e.heritage && ok(`${e.nom} ${e.heritage}`)));
  if (esc[0]) out.push({ rubrique: 'escadrille', texte: `Je porte l’escadrille ${esc[0].nom} : ${esc[0].heritage}` });
  // un jalon trop court (« Création. ») n'aide personne : il ne sert pas d'indice
  const jal = (u.jalons ?? []).filter((j) => j.statut !== 'incertain' && j.texte.length >= 28 && ok(j.texte));
  const vieux = rng.shuffle(jal.filter((j) => annee(j.date) < 2000));
  if (vieux[0]) out.push({ rubrique: 'histoire', texte: `${dateLisible(vieux[0].date)} : ${vieux[0].texte}` });
  const recents = rng.shuffle(jal.filter((j) => annee(j.date) >= 2000));
  const reps = (u.reperes ?? []).filter(ok);
  if (recents[0]) out.push({ rubrique: 'recent', texte: `${dateLisible(recents[0].date)} : ${recents[0].texte}` });
  else if (reps[0]) out.push({ rubrique: 'recent', texte: reps[0] });
  const av = u.appareils.map(nomAv);
  const baseTxt = `Basé sur la ${nomBase(u.base)}${av.length ? `, sur ${av.join(' et ')}` : ''}.`;
  if (ok(baseTxt)) out.push({ rubrique: 'base', texte: baseTxt });
  else if (av.length) out.push({ rubrique: 'base', texte: `Je vole sur ${av.join(' et ')}.` });
  if (u.numero) out.push({ rubrique: 'numero', texte: `Mon numéro : ${u.numero}.` });
  return out;
}

/** Unités tirables à l'échelon e (escadrons, au moins 3 indices). */
export function poolQsj(unites: TUnite[], e: number, nomAv: (id: string) => string): TUnite[] {
  return unites.filter(
    (u) =>
      estEscadron(u) &&
      u.statut !== 'incertain' &&
      (e >= 5 || actif(u)) &&
      (e >= 2 || u.type === 'chasse' || u.type === 'transport') &&
      indicesDe(u, nomAv).length >= 3,
  );
}

export function makeQsj(unites: TUnite[], echelon: number, seed: number, nomAv: (id: string) => string): QsjItem {
  const e = Math.max(1, Math.min(5, Math.round(echelon)));
  const rng = makeRng(seed);
  const pool = poolQsj(unites, e, nomAv);
  const u = rng.pick(pool);
  const indices = indicesDe(u, nomAv, rng);
  const candidats = unites.filter((x) => x.id !== u.id && estEscadron(x) && (e >= 5 || actif(x)));
  const partage = (x: TUnite) => x.base === u.base || x.appareils.some((a) => u.appareils.includes(a));
  const rangs: TUnite[][] =
    e <= 2
      ? [candidats.filter((x) => x.type !== u.type), candidats]
      : e === 3
        ? [candidats.filter((x) => x.type === u.type), candidats]
        : [candidats.filter(partage), candidats.filter((x) => x.type === u.type), candidats];
  const leurres: TUnite[] = [];
  for (const r of rangs) for (const x of rng.shuffle(r)) if (leurres.length < 3 && !leurres.includes(x)) leurres.push(x);
  return { key: `esc-qui-suis-je:${e}:${seed}`, echelon: e, seed, u, indices, choix: rng.shuffle([u, ...leurres]) };
}

/** Points : 5 au premier indice, puis un de moins par indice dévoilé (minimum 1) ; 0 si perdu. */
export const pointsQsj = (vus: number, trouve: boolean) => (trouve ? Math.max(1, 6 - vus) : 0);

// ---------- Lire une désignation ----------

export type DesigSens = 'type' | 'rang' | 'escadre' | 'base' | 'composer' | 'admin';
export interface DesigChoix {
  texte: string;
  juste: boolean;
  piege?: string;
  pourquoi?: string;
}
export interface DesigItem {
  key: string;
  echelon: number;
  seed: number;
  u: TUnite;
  sens: DesigSens;
  enonce: string;
  choix?: DesigChoix[];
  /** Composer : tuiles à assembler et ordre attendu */
  tuiles?: string[];
  attendu?: string[];
  /** Forme administrative attendue */
  admin?: string;
  explication: string;
}

/** Sigles dont le « x/y » se lit sans ambiguïté escadron/escadre : les seuls qu'on fait décoder. */
const SIGLES_DESIGNATION = new Set(['EC', 'ECE', 'ET', 'ERVTS', 'EH', 'ED', 'EEA']);

export function poolDesig(unites: TUnite[]): TUnite[] {
  return unites.filter((u) => estEscadron(u) && actif(u) && u.numero && SIGLES_DESIGNATION.has(lire(u).sigle ?? '') && u.statut !== 'incertain');
}

export function makeDesig(unites: TUnite[], echelon: number, seed: number): DesigItem {
  const e = Math.max(1, Math.min(5, Math.round(echelon)));
  const rng = makeRng(seed);
  const pool = poolDesig(unites);
  const u = rng.pick(pool);
  const l = lire(u);
  const x = l.escadron!, y = l.escadre!;
  const parent = u.parent ? unites.find((p) => p.id === u.parent) : undefined;
  const sensPossibles: DesigSens[] =
    e <= 2 ? ['type', 'rang', ...(parent ? (['escadre'] as const) : []), 'base'] : e === 3 ? ['rang', 'composer', ...(parent ? (['escadre'] as const) : [])] : e === 4 ? ['composer'] : ['composer', 'admin'];
  const sens = rng.pick(sensPossibles);
  const key = `esc-designation:${e}:${seed}`;
  const base = { key, echelon: e, seed, u, sens };
  const regle = `« ${x}/${y} » se lit ${ordinal(x)} escadron de la ${ordinalF(y)} escadre ; forme administrative ${formeAdmin(x, y)}.`;

  if (sens === 'type') {
    const autres = rng.shuffle(Object.keys(SIGLES).filter((s) => s !== l.sigle)).slice(0, 3);
    return {
      ...base,
      enonce: `Que signifie le sigle « ${l.sigle} » dans « ${u.designation} » ?`,
      choix: rng.shuffle([{ texte: SIGLES[l.sigle!], juste: true }, ...autres.map((s) => ({ texte: SIGLES[s], juste: false, pourquoi: `C'est le sens de « ${s} ».` }))]),
      explication: `${l.sigle} = ${SIGLES[l.sigle!]}. ${regle}`,
    };
  }
  if (sens === 'rang') {
    const choix: DesigChoix[] = [
      { texte: `${ordinal(x)} escadron de la ${ordinalF(y)} escadre`, juste: true },
      ...(x !== y ? [{ texte: `${ordinal(y)} escadron de la ${ordinalF(x)} escadre`, juste: false, piege: 'inversion-numero', pourquoi: 'Ordre inversé : le premier chiffre est l’escadron, le second l’escadre.' }] : []),
      { texte: `Escadron numéro ${x}${y}`, juste: false, piege: 'lecture-bloc', pourquoi: 'La barre sépare deux nombres : escadron, puis escadre.' },
      { texte: `${ordinalF(x)} escadrille du ${ordinal(y)} escadron`, juste: false, piege: 'escadrille', pourquoi: 'L’escadrille est un niveau de tradition sous l’escadron ; « x/y » ne la désigne pas.' },
      ...(y.length === 2 ? [{ texte: `Escadron créé en 19${y}`, juste: false, piege: 'date', pourquoi: 'Le numéro ne date rien.' }] : []),
    ];
    // le piège d'inversion est toujours proposé quand il existe : c'est l'erreur à travailler
    const [inv, ...reste] = choix.slice(1);
    const leurres = inv.piege === 'inversion-numero' ? [inv, ...rng.shuffle(reste).slice(0, 2)] : rng.shuffle(choix.slice(1)).slice(0, 3);
    return { ...base, enonce: `Dans « ${u.designation} », que signifie « ${x}/${y} » ?`, choix: rng.shuffle([choix[0], ...leurres]), explication: regle };
  }
  if (sens === 'escadre') {
    const escadres = unites.filter((p) => estEscadre(p) && actif(p) && p.id !== parent!.id);
    const ancien = u.id.match(/^[a-z]+-\d+-(\d+)-/)?.[1];
    const piege = ancien && ancien !== y ? escadres.find((p) => p.designation.startsWith(`${ancien}e `)) ?? unites.find((p) => estEscadre(p) && p.designation.startsWith(`${ancien}e `)) : undefined;
    const leurres = [...(piege ? [piege] : []), ...rng.shuffle(escadres.filter((p) => p !== piege && p.type === parent!.type)), ...rng.shuffle(escadres)].filter((p, i, a) => a.indexOf(p) === i).slice(0, 3);
    return {
      ...base,
      enonce: `À quelle escadre appartient l’${u.designation} ?`,
      choix: rng.shuffle([
        { texte: parent!.designation, juste: true },
        ...leurres.map((p) => (p === piege ? { texte: p.designation, juste: false, piege: 'ancien-numero', pourquoi: `Ancien numéro : l’unité a changé de code (${u.designation} aujourd’hui).` } : { texte: p.designation, juste: false })),
      ]),
      explication: `Le second nombre donne l’escadre : ${y} → ${parent!.designation}. ${regle}`,
    };
  }
  if (sens === 'base') {
    const bases = [...new Set(unites.filter((v) => actif(v) && v.base !== u.base).map((v) => v.base))];
    const memeType = [...new Set(unites.filter((v) => actif(v) && v.type === u.type && v.base !== u.base).map((v) => v.base))];
    const leurres = [...rng.shuffle(memeType), ...rng.shuffle(bases)].filter((b, i, a) => a.indexOf(b) === i).slice(0, 3);
    return {
      ...base,
      enonce: `Où est basé l’${u.designation} ?`,
      choix: rng.shuffle([{ texte: nomBase(u.base), juste: true }, ...leurres.map((b) => ({ texte: nomBase(b), juste: false }))]),
      explication: `${u.designation} : ${nomBase(u.base)}. Le nom de tradition (${l.nom}) n’est pas un nom de base.`,
    };
  }
  if (sens === 'admin') {
    return {
      ...base,
      enonce: `Écris la forme administrative du numéro de l’${u.designation}.`,
      admin: formeAdmin(x, y),
      explication: `Escadron sur deux chiffres, escadre sur trois : ${formeAdmin(x, y)}. ${regle}`,
    };
  }
  // composer
  const autresSigles = rng.shuffle(Object.keys(SIGLES).filter((s) => s !== l.sigle)).slice(0, 2);
  const autreNom = lire(rng.pick(pool.filter((v) => lire(v).nom && lire(v).nom !== l.nom))).nom!;
  const attendu = [l.sigle!, x, '/', y, l.nom!];
  const tuiles = rng.shuffle([...attendu, ...autresSigles, autreNom, ...(x !== y ? [] : [String(Number(y) + 1)])]);
  return {
    ...base,
    enonce: `Compose la désignation : ${ordinal(x)} escadron de la ${ordinalF(y)} escadre, ${SIGLES[l.sigle!]}, nom de tradition ${l.nom}.`,
    tuiles,
    attendu,
    explication: `${u.designation}. ${regle}`,
  };
}

// ---------- Frise ----------

export interface Evenement {
  id: string;
  unite: TUnite;
  date: string;
  texte: string;
  statut: TUnite['statut'];
  sources: string[];
  /** Tolérance de placement, en mois */
  tol: number;
}
/** Jalon dont la date imprimée est douteuse (spec esc-frise) : jamais placé au mois près. */
const DATE_DOUTEUSE = new Set(['ec-3-8-cote-d-or:2025-11-18']);

export function evenementsDepuis(unites: TUnite[], depuis: string): Evenement[] {
  const out: Evenement[] = [];
  for (const u of unites)
    for (const j of u.jalons ?? []) {
      if (j.statut === 'incertain' || j.date < depuis.slice(0, j.date.length)) continue;
      const id = `${u.id}:${j.date}`;
      const tol = j.date.length === 10 && !DATE_DOUTEUSE.has(id) ? 3 : j.date.length === 7 ? 1 : 12;
      out.push({ id: `${id}:${out.length}`, unite: u, date: j.date, texte: j.texte, statut: j.statut, sources: j.sources, tol });
    }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
/** Mois écoulés depuis janvier de l'an 0 : la frise travaille en mois. Une date au mois ou à l'année est placée en son milieu. */
export const enMois = (d: string) => {
  const a = Number(d.slice(0, 4));
  const m = d.length >= 7 ? Number(d.slice(5, 7)) - 1 : 5.5;
  const j = d.length === 10 ? (Number(d.slice(8, 10)) - 1) / 30 : 0.5;
  return a * 12 + m + j;
};
export function tirerEvenements(evs: Evenement[], n: number, seed: number): Evenement[] {
  const rng = makeRng(seed);
  // une seule fois chaque date, pour qu'un placement ne soit jamais ambigu
  const vus = new Set<string>();
  const out: Evenement[] = [];
  for (const e of rng.shuffle(evs)) {
    if (vus.has(e.date) || out.length >= n) continue;
    vus.add(e.date);
    out.push(e);
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

// ---------- Organigramme ----------

export interface Branche {
  escadre: TUnite | null; // null = rattachées à leur base
  escadrons: TUnite[];
}
const parNumero = (a: TUnite, b: TUnite) => {
  const na = Number(a.numero?.split('/')[0] ?? 99), nb = Number(b.numero?.split('/')[0] ?? 99);
  return na - nb || a.designation.localeCompare(b.designation, 'fr');
};
export function organigramme(unites: TUnite[], opts: { sommeil?: boolean; type?: TUnite['type'] } = {}): Branche[] {
  const vis = (u: TUnite) => opts.sommeil || actif(u);
  const escadres = unites.filter((u) => estChef(u) && vis(u));
  const enfants = unites.filter((u) => !estChef(u) && vis(u) && (!opts.type || u.type === opts.type));
  const out: Branche[] = escadres
    .map((e) => ({ escadre: e, escadrons: enfants.filter((u) => u.parent === e.id).sort(parNumero) }))
    .filter((b) => b.escadrons.length > 0 || (!opts.type && opts.sommeil));
  out.sort((a, b) => ordreChef(a.escadre!, b.escadre!));
  const seules = enfants.filter((u) => !u.parent || !escadres.some((e) => e.id === u.parent));
  if (seules.length) out.push({ escadre: null, escadrons: seules.sort((a, b) => a.base.localeCompare(b.base) || parNumero(a, b)) });
  return out;
}
