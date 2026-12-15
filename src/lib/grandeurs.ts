// Unités de l'aviation et leurs conventions : définition, conversion exacte, règle de calcul mental.
// Sert partout où une valeur en kt, NM, ft, km/h, km ou m s'affiche, pour que la conversion devienne un réflexe.
// Valeurs exactes : 1 NM = 1 852 m (définition internationale, 1929) ; 1 ft = 0,3048 m (accord de 1959).

export type UniteAero = 'NM' | 'km' | 'kt' | 'km/h' | 'ft' | 'm' | 'ft/min' | 'Mach' | 'FL';

export const M_PAR_NM = 1852;
export const M_PAR_FT = 0.3048;

export interface Convention {
  /** Abréviation affichée */
  abr: string;
  /** Nom complet en français, puis en anglais quand il diffère */
  nom: string;
  /** Ce que c'est, en une phrase */
  definition: string;
  /** Pourquoi l'aviation l'emploie */
  pourquoi?: string;
  /** Unité vers laquelle on convertit */
  vers?: UniteAero;
  /** Facteur exact vers `vers` */
  facteur?: number;
  /** Règle de calcul mental, générique */
  regle?: string;
}

export const CONVENTIONS: Record<UniteAero, Convention> = {
  NM: {
    abr: 'NM',
    nom: 'mille nautique (nautical mile), dit aussi « nautique »',
    definition: '1 NM = 1 852 m, la longueur d’une minute d’arc de latitude : 60 NM font 1° de latitude.',
    pourquoi: 'Les distances se lisent directement sur l’échelle des latitudes d’une carte. Marine et aviation l’utilisent partout dans le monde.',
    vers: 'km',
    facteur: 1.852,
    regle: 'NM → km : doubler, puis retirer 15 % de la valeur de départ (× 1,85).',
  },
  km: {
    abr: 'km',
    nom: 'kilomètre',
    definition: '1 km = 0,54 NM.',
    vers: 'NM',
    facteur: 1 / 1.852,
    regle: 'km → NM : diviser par 2, puis ajouter 8 % (× 0,54).',
  },
  kt: {
    abr: 'kt',
    nom: 'nœud (knot)',
    definition: '1 kt = 1 NM par heure = 1,852 km/h.',
    pourquoi: 'Vitesse et distance vont ensemble : à 360 kt, on parcourt 6 NM par minute (360 ÷ 60).',
    vers: 'km/h',
    facteur: 1.852,
    regle: 'kt → km/h : doubler, puis retirer 15 % (× 1,85). Et kt ÷ 2 ≈ m/s.',
  },
  'km/h': {
    abr: 'km/h',
    nom: 'kilomètre par heure',
    definition: '1 km/h = 0,54 kt.',
    vers: 'kt',
    facteur: 1 / 1.852,
    regle: 'km/h → kt : diviser par 2, puis ajouter 8 % (× 0,54).',
  },
  ft: {
    abr: 'ft',
    nom: 'pied (foot)',
    definition: '1 ft = 0,3048 m exactement.',
    pourquoi: 'Les altitudes et niveaux de vol sont en pieds selon la convention de l’OACI, adoptée par presque tous les pays.',
    vers: 'm',
    facteur: M_PAR_FT,
    regle: 'ft → m : multiplier par 3, diviser par 10 (× 0,3 ; le vrai résultat est 1,6 % plus haut).',
  },
  m: {
    abr: 'm',
    nom: 'mètre',
    definition: '1 m = 3,28 ft.',
    vers: 'ft',
    facteur: 1 / M_PAR_FT,
    regle: 'm → ft : multiplier par 3, puis ajouter 10 % (× 3,3).',
  },
  'ft/min': {
    abr: 'ft/min',
    nom: 'pied par minute, la vitesse verticale (variomètre)',
    definition: '1 000 ft/min ≈ 5,1 m/s ≈ 305 m par minute.',
    regle: 'ft/min → m/s : diviser par 200.',
  },
  Mach: {
    abr: 'Mach',
    nom: 'nombre de Mach',
    definition:
      'Vitesse divisée par la vitesse du son de l’air traversé. Le son va moins vite dans l’air froid : en atmosphère standard, Mach 1 vaut 661 kt (1 225 km/h) au niveau de la mer et 573 kt (1 062 km/h) au-dessus de 11 000 m.',
    pourquoi: 'Près du son, c’est le Mach qui fixe le comportement de l’avion, pas la vitesse en kt.',
  },
  FL: {
    abr: 'FL',
    nom: 'niveau de vol (flight level)',
    definition: 'Altitude pression en centaines de pieds, calée sur 1013,25 hPa : FL350 = 35 000 ft ≈ 10 700 m.',
    regle: 'FL → m : × 30 (FL100 ≈ 3 000 m ; exact 3 048 m).',
  },
};

const nf = (n: number, d = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: 0 });

/** Arrondi lisible d'une conversion : 3 chiffres significatifs au plus, jamais plus précis que l'entrée. */
export function arrondi(n: number): number {
  const a = Math.abs(n);
  if (a >= 10_000) return Math.round(n / 100) * 100;
  if (a >= 1_000) return Math.round(n / 10) * 10;
  if (a >= 100) return Math.round(n);
  if (a >= 10) return Math.round(n * 10) / 10;
  return Math.round(n * 100) / 100;
}

/** Les mètres ne se convertissent en pieds qu'à partir de 100 m (altitudes, pistes) : une envergure en pieds n'aide personne. */
export function convertible(v: number, u: UniteAero): boolean {
  const c = CONVENTIONS[u];
  if (!c.vers || !c.facteur) return false;
  if (u === 'm') return v >= 100;
  return true;
}

export function convertir(v: number, u: UniteAero): { v: number; u: UniteAero } | null {
  const c = CONVENTIONS[u];
  if (!convertible(v, u) || !c.vers || !c.facteur) return null;
  return { v: arrondi(v * c.facteur), u: c.vers };
}

/** La règle de calcul mental appliquée à cette valeur, étape par étape. */
export function calculMental(v: number, u: UniteAero): string | null {
  const r = (n: number) => nf(arrondi(n), 1);
  const x = (n: number) => nf(n, 1);
  switch (u) {
    case 'NM':
    case 'kt': {
      const cible = u === 'NM' ? 'km' : 'km/h';
      return `${nf(v, 1)} × 2 = ${r(v * 2)} ; 15 % de ${nf(v, 1)} = ${r(v * 0.15)} ; ${r(v * 2)} − ${r(v * 0.15)} ≈ ${r(v * 1.85)} ${cible} (exact : ${x(v * 1.852)}).`;
    }
    case 'km':
    case 'km/h': {
      const cible = u === 'km' ? 'NM' : 'kt';
      const h = v / 2;
      return `${nf(v, 1)} ÷ 2 = ${r(h)} ; + 8 % (${r(h * 0.08)}) ≈ ${r(h * 1.08)} ${cible} (exact : ${x(v / 1.852)}).`;
    }
    case 'ft':
      return `${nf(v, 1)} × 3 = ${r(v * 3)} ; ÷ 10 ≈ ${r(v * 0.3)} m (exact : ${x(v * M_PAR_FT)}).`;
    case 'm':
      if (v < 100) return null;
      return `${nf(v, 1)} × 3 = ${r(v * 3)} ; + 10 % (${r(v * 0.3)}) ≈ ${r(v * 3.3)} ft (exact : ${x(v / M_PAR_FT)}).`;
    case 'ft/min':
      return `${nf(v, 1)} ÷ 200 ≈ ${r(v / 200)} m/s (exact : ${x((v * M_PAR_FT) / 60)}).`;
    case 'FL':
      return `FL${v} = ${nf(v * 100)} ft ; × 30 ≈ ${r(v * 30)} m (exact : ${x(v * 100 * M_PAR_FT)}).`;
    default:
      return null;
  }
}

export const fmtGrandeur = (v: number, u: UniteAero) => (u === 'Mach' ? `Mach ${nf(v, 2)}` : u === 'FL' ? `FL${v}` : `${nf(v, 1)} ${u}`);

// ---------- Repérage dans un texte libre ----------

const ALIAS: Record<string, UniteAero> = {
  NM: 'NM',
  nautiques: 'NM',
  nautique: 'NM',
  km: 'km',
  kt: 'kt',
  nœuds: 'kt',
  nœud: 'kt',
  'km/h': 'km/h',
  ft: 'ft',
  pieds: 'ft',
  m: 'm',
  'ft/min': 'ft/min',
};

/** Nombre à la française (espaces fines ou insécables entre milliers, virgule décimale), puis unité. */
export const RE_GRANDEUR = /(\d{1,3}(?:[   ]\d{3})+|\d+)(?:,(\d+))?[   ]?(ft\/min|km\/h|NM|nautiques?|kt|nœuds?|km|ft|pieds|m)(?![\p{L}\d/²³])/gu;

export interface Reperage {
  index: number;
  longueur: number;
  valeur: number;
  unite: UniteAero;
}

/** Unités d'une même paire : si le texte cite déjà l'autre unité juste à côté, on n'ajoute rien. */
const PAIRE: Partial<Record<UniteAero, RegExp>> = {
  NM: /\bkm\b|kilom|\d[\u00a0\u202f ]?m\b|mètres/,
  km: /\bNM\b|nautique/,
  kt: /km\/h|m\/s/,
  'km/h': /\bkt\b|nœud/,
  ft: /\bm\b|mètre/,
  m: /\bft\b|pied|\bNM\b/,
};

export function reperer(texte: string): Reperage[] {
  const out: Reperage[] = [];
  for (const m of texte.matchAll(RE_GRANDEUR)) {
    const unite = ALIAS[m[3]];
    if (!unite) continue;
    const valeur = Number(m[1].replace(/[   ]/g, '') + (m[2] ? `.${m[2]}` : ''));
    if (!Number.isFinite(valeur) || !convertible(valeur, unite)) continue;
    const i = m.index ?? 0;
    const autour = texte.slice(Math.max(0, i - 30), i + m[0].length + 30);
    const p = PAIRE[unite];
    if (p && p.test(autour.replace(m[0], ''))) continue;
    out.push({ index: i, longueur: m[0].length, valeur, unite });
  }
  return out;
}
