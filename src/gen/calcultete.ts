// « Calcul de tête du pilote » (spec du fil Épreuves, 15/12) : les règles de la leçon lecon-calcul-tete-pilote,
// avec des valeurs toujours neuves. Chaque item calcule la valeur exacte ET le résultat de la règle de tête ;
// la tolérance (centrée sur l'exact) contient les deux : |exact − règle| + max(pas, 2 % de l'exact).
// EOPN-012 : contenu du test non publié, ces règles sont une approximation d'entraînement.

import { makeRng, type Rng } from '../lib/rng';

export const TETE_SKILL = 'calcul-tete';
export const TETE = { nom: 'Calcul de tête du pilote', eopn: ['EOPN-012'] };
export const TETE_LECON = 'lecon-calcul-tete-pilote';
/** Temps cible par échelon (s) ; les items enchaînés de l'échelon 5 ont 35 s. */
export const CIBLE_S = [25, 22, 20, 18, 18];
export const CIBLE_CHAINE_S = 35;

export type Famille =
  | 'temps'
  | 'carburant'
  | 'isa'
  | 'vent-travers'
  | 'regle60'
  | 'pente3'
  | 'recalage'
  | 'tas'
  | 'rayon'
  | 'inclinaison-std'
  | 'temps-carburant'
  | 'regle60-cap'
  | 'isa-ecart'
  | 'tas-temps';

export const NOMS_FAMILLES: Record<Famille, string> = {
  temps: 'Temps de vol',
  carburant: 'Carburant',
  isa: 'Température standard',
  'vent-travers': 'Vent de travers',
  regle60: 'Règle du 60',
  pente3: 'Descente sur 3°',
  recalage: 'Calage altimétrique',
  tas: 'Vitesse vraie',
  rayon: 'Rayon de virage',
  'inclinaison-std': 'Inclinaison au taux standard',
  'temps-carburant': 'Temps puis carburant',
  'regle60-cap': 'Règle du 60 puis correction',
  'isa-ecart': 'Écart à l’atmosphère type',
  'tas-temps': 'Vitesse vraie puis temps',
};

export const CHAINES: Famille[] = ['temps-carburant', 'regle60-cap', 'isa-ecart', 'tas-temps'];

/** Familles tirées à chaque échelon (l'échelon 5 tire surtout des chaînes). */
export const FAMILLES_ECHELON: Famille[][] = [
  ['temps', 'carburant', 'isa', 'vent-travers'],
  ['temps', 'carburant', 'isa', 'vent-travers', 'regle60', 'pente3', 'recalage'],
  ['temps', 'carburant', 'isa', 'vent-travers', 'regle60', 'pente3', 'recalage', 'tas', 'rayon'],
  ['temps', 'carburant', 'isa', 'vent-travers', 'regle60', 'pente3', 'recalage', 'tas', 'rayon', 'inclinaison-std'],
  CHAINES,
];

/** Données du schéma de la correction (dessiné par l'écran). */
export type Schema =
  | { k: 'route'; d: number; e: number; cap?: boolean }
  | { k: 'vent'; theta: number; v: number; travers: number; face: number; qfu?: number; dir?: number }
  | { k: 'pente'; gs: number; taux: number }
  | { k: 'isa'; fl: number; t: number; mesure?: number }
  | { k: 'virage'; v: number; rayon?: number; bank?: number }
  | { k: 'calage'; q1: number; q2: number; ecart: number; plusBas: boolean }
  | { k: 'tas'; cas: number; alt: number; tas: number };

export interface TeteItem {
  key: string;
  echelon: number;
  seed: number;
  famille: Famille;
  enonce: string;
  /** Unité de la réponse, affichée à côté de la saisie. */
  unite: string;
  exact: number;
  /** Résultat de la règle de tête montrée dans la correction. */
  regle: number;
  /** Autres résultats de règle acceptés (ex. × 30 ft par hPa). */
  autresRegles: number[];
  tolerance: number;
  /** Décimales d'affichage de la réponse. */
  dec: number;
  /** Étapes de la règle (2 à 4 lignes). */
  etapes: string[];
  /** Comment se calcule la valeur exacte. */
  exactCalcul: string;
  /** Réponse négative possible : le pavé affiche ±. */
  signe: boolean;
  /** Question de sens posée après la valeur (calage). */
  sens?: { question: string; choix: [string, string]; bon: 0 | 1 };
  cibleS: number;
  sources: string[];
  schema?: Schema;
}

// ---------- Physique (atmosphère type OACI) ----------

const DEG = Math.PI / 180;
const KT = 1852 / 3600; // m/s
const G0 = 9.80665;
const FT_NM = 6076.12;
/** Pression standard (hPa) à l'altitude-pression h (ft), troposphère. */
const pStd = (h: number) => 1013.25 * (1 - 6.8756e-6 * h) ** 5.2559;
/** Altitude-pression (ft) d'une pression (hPa). */
export const altPression = (p: number) => (1 - (p / 1013.25) ** (1 / 5.2559)) / 6.8756e-6;
/** Température standard exacte (°C) au FL : 1,98 °C par 1 000 ft jusqu'à la tropopause (FL 361), puis −56,5 °C. */
export const isaExacte = (fl: number) => Math.max(-56.5, 15 - 1.9812 * (fl / 10));
export const isaRegle = (fl: number) => (fl > 360 ? -56.5 : 15 - 2 * (fl / 10));

/** CAS (kt) → TAS (kt) en atmosphère type, compressibilité comprise (altitude en ft, troposphère). */
export function tasExacte(cas: number, alt: number): number {
  const a0 = 661.47; // kt
  const q = 1013.25 * ((1 + 0.2 * (cas / a0) ** 2) ** 3.5 - 1);
  const p = pStd(alt);
  const mach = Math.sqrt(5 * ((q / p + 1) ** (2 / 7) - 1));
  const tK = 288.15 * (1 - 6.8756e-6 * alt);
  const a = Math.sqrt(1.4 * 287.053 * tK) / KT; // kt
  return mach * a;
}

export const rayonExact = (v: number) => v / (60 * Math.PI); // NM, taux 3°/s
export const inclinaisonExacte = (v: number) => Math.atan((v * KT * 3 * DEG) / G0) / DEG;
export const pente3Exacte = (gs: number) => (gs / 60) * FT_NM * Math.tan(3 * DEG);

// ---------- Mise en forme ----------

export const fr = (n: number, dec = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: dec, minimumFractionDigits: 0 }).replace('-', '−');
const sgn = (n: number, dec = 0) => (n > 0 ? `+ ${fr(n, dec)}` : n < 0 ? `− ${fr(-n, dec)}` : '0');
const t = (n: number, dec = 0) => fr(n, dec);
const hmin = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, '0')}` : ''}`);
const r1 = (x: number) => Math.round(x * 10) / 10;

type Corps = Omit<TeteItem, 'key' | 'echelon' | 'seed' | 'famille' | 'tolerance' | 'cibleS' | 'autresRegles' | 'signe' | 'sources'> &
  Partial<Pick<TeteItem, 'autresRegles' | 'signe' | 'sources'>> & { pas: number };

const ronde = (e: number) => e <= 2;

// ---------- Familles ----------

function temps(rng: Rng, e: number): Corps {
  let gs: number;
  let d: number;
  if (ronde(e)) {
    gs = rng.pick(e === 1 ? [120, 180, 240, 300, 360] : [120, 180, 240, 300, 360, 420, 480]);
    d = (gs / 60) * rng.pick([5, 10, 12, 15, 20, 25, 30, 40, 45]);
  } else if (e === 3) {
    gs = rng.pick([120, 180, 240, 300, 360, 420, 480]);
    d = rng.int(10, gs);
  } else {
    gs = rng.step(90, 480, 10);
    d = rng.int(Math.ceil(gs / 20), Math.round(gs * 1.5));
  }
  const exact = (60 * d) / gs;
  const parMin = gs / 60;
  const pm = Number.isInteger(parMin) ? parMin : r1(parMin);
  const regle = d / pm;
  return {
    enonce: `Tu dois parcourir ${fr(d)} NM à ${fr(gs)} kt de vitesse sol. Combien de minutes de vol ?`,
    unite: 'min',
    exact,
    regle,
    dec: 1,
    pas: 1,
    etapes: [
      `Vitesse par minute : ${fr(gs)} ÷ 60 ${Number.isInteger(parMin) ? '=' : '≈'} ${fr(pm, 1)} NM/min.`,
      `Temps : ${fr(d)} ÷ ${fr(pm, 1)} ${Number.isInteger(regle * 10) ? '=' : '≈'} ${fr(regle, 1)} min${regle >= 60 ? `, soit ${hmin(Math.round(regle))}` : ''}.`,
    ],
    exactCalcul: `60 × ${fr(d)} ÷ ${fr(gs)} = ${fr(exact, 2)} min`,
  };
}

function carburant(rng: Rng, e: number): Corps {
  const debit = e === 1 ? rng.pick([600, 1200, 1800, 2400, 3000, 3600]) : e <= 3 ? rng.step(600, 4800, 120) : rng.step(500, 5000, 50);
  const minutes = e === 1 ? rng.pick([20, 30, 40, 60, 90, 120]) : e <= 3 ? rng.step(10, 150, 5) : rng.int(8, 160);
  if (rng.chance(0.55)) {
    // débit × durée → kg
    const exact = (debit * minutes) / 60;
    const h = minutes / 60;
    const parHeure = minutes % 30 === 0;
    return {
      enonce: `L'avion consomme ${fr(debit)} kg/h. Combien de carburant pour ${hmin(minutes)} de vol ?`,
      unite: 'kg',
      exact,
      regle: exact,
      dec: 0,
      pas: 1,
      etapes: parHeure
        ? [
            minutes % 60 ? `${hmin(minutes)} = ${fr(h, 1)} h (et non ${Math.floor(h)},${minutes % 60}).` : `Carburant = débit horaire × durée en heures.`,
            `${fr(debit)} × ${fr(h, 1)} = ${fr(exact)} kg.`,
          ]
        : [`Par minute : ${fr(debit)} ÷ 60 = ${fr(debit / 60, 2)} kg/min.`, `${fr(debit / 60, 2)} × ${minutes} min ≈ ${fr(exact)} kg.`],
      exactCalcul: `${fr(debit)} × ${minutes} ÷ 60 = ${fr(exact, 1)} kg`,
    };
  }
  // carburant ÷ débit → minutes
  const q = e <= 3 ? (debit * minutes) / 60 : rng.step(200, 12000, 50);
  const exact = (60 * q) / debit;
  const h = q / debit;
  return {
    enonce: `Il reste ${fr(q)} kg de carburant utilisable et l'avion consomme ${fr(debit)} kg/h. Combien de minutes d'autonomie ?`,
    unite: 'min',
    exact,
    regle: exact,
    dec: 0,
    pas: 1,
    etapes: [
      `Autonomie en heures : ${fr(q)} ÷ ${fr(debit)} ${Number.isInteger(h * 100) ? '=' : '≈'} ${fr(h, 2)} h.`,
      `En minutes : ${fr(h, 2)} × 60 ≈ ${fr(exact)} min${exact >= 60 ? `, soit ${hmin(Math.round(exact))}` : ''} (une heure fait 60 minutes, pas 100).`,
    ],
    exactCalcul: `60 × ${fr(q)} ÷ ${fr(debit)} = ${fr(exact, 1)} min`,
  };
}

function tirerFL(rng: Rng, e: number): number {
  if (e === 1) return rng.pick([50, 100, 150, 200, 250, 300, 350]);
  if (e <= 3) return rng.step(10, 360, 10);
  return rng.chance(0.2) ? rng.step(370, 450, 10) : rng.step(10, 360, 10);
}

function isa(rng: Rng, e: number): Corps {
  const fl = tirerFL(rng, e);
  const exact = isaExacte(fl);
  const regle = isaRegle(fl);
  return {
    enonce: `Quelle est la température standard (atmosphère type) au FL ${String(fl).padStart(3, '0')} ?`,
    unite: '°C',
    exact,
    regle,
    dec: 1,
    pas: 1,
    signe: true,
    etapes:
      fl > 360
        ? [`Au-dessus de la tropopause type (11 000 m, environ FL 360), la température standard reste constante.`, `Réponse : −56,5 °C, quel que soit le niveau jusqu'au FL 650.`]
        : [
            `FL ${fl} = ${fr(fl * 100)} ft, soit ${fr(fl / 10, 1)} milliers de pieds.`,
            `On perd 2 °C par 1 000 ft : 2 × ${fr(fl / 10, 1)} = ${fr((2 * fl) / 10, 1)} °C.`,
            `15 − ${fr((2 * fl) / 10, 1)} = ${t(regle, 1)} °C.`,
          ],
    exactCalcul: fl > 360 ? `−56,5 °C (au-dessus de 36 089 ft)` : `15 − 1,98 × ${fr(fl / 10, 1)} = ${t(exact, 1)} °C`,
    sources: ['ep-wikipedia-en-isa'],
    schema: { k: 'isa', fl, t: exact },
  };
}

const FRACTION: Record<number, { f: number; txt: string }> = {
  20: { f: 1 / 3, txt: 'un tiers' },
  30: { f: 0.5, txt: 'la moitié' },
  40: { f: 2 / 3, txt: 'deux tiers' },
  45: { f: 0.7, txt: '0,7' },
  60: { f: 0.9, txt: '0,9' },
  70: { f: 1, txt: 'tout le vent' },
  90: { f: 1, txt: 'tout le vent' },
};

function vent(rng: Rng, e: number): Corps {
  const theta = e === 1 ? rng.pick([30, 60, 90]) : e <= 3 ? rng.pick([30, 45, 60, 90]) : rng.chance(0.6) ? rng.pick([20, 40, 70]) : rng.pick([30, 45, 60, 90]);
  const v = ronde(e) ? rng.pick([10, 20, 30, 40]) : rng.int(8, 35);
  const exact = v * Math.sin(theta * DEG);
  const regle = v * FRACTION[theta].f;
  const face = v * Math.cos(theta * DEG);
  let enonce: string;
  let qfu: number | undefined;
  let dir: number | undefined;
  if (e <= 2) enonce = `Le vent souffle à ${v} kt, à ${theta}° de l'axe de la piste. Quelle est la composante de vent de travers ?`;
  else {
    qfu = rng.step(10, 360, 10);
    dir = (((qfu + (rng.chance(0.5) ? theta : -theta)) % 360) + 360) % 360 || 360;
    enonce = `Piste orientée au ${String(qfu).padStart(3, '0')}°. La tour annonce un vent du ${String(dir).padStart(3, '0')}° pour ${v} kt. Composante de vent de travers ?`;
  }
  const horloge = theta === 20 || theta === 40 || theta === 70;
  return {
    enonce,
    unite: 'kt',
    exact,
    regle,
    dec: 1,
    pas: 1,
    etapes: [
      ...(qfu !== undefined ? [`Angle entre le vent et la piste : ${String(dir).padStart(3, '0')} − ${String(qfu).padStart(3, '0')} → ${theta}°.`] : []),
      horloge
        ? `Règle de l'horloge : ${theta}° = ${theta >= 60 ? 'au-delà de 60°, tout le vent' : `${theta} minutes sur 60, soit ${FRACTION[theta].txt}`} (fraction du vent en travers).`
        : `${theta === 90 ? 'À 90°, tout le vent est de travers' : `À ${theta}°, le travers vaut ${FRACTION[theta].txt} du vent`} (30° → ½ ; 45° → 0,7 ; 60° → 0,9 ; 90° → tout).`,
      `${v} × ${FRACTION[theta].txt === 'tout le vent' ? '1' : FRACTION[theta].txt.replace('un tiers', '⅓').replace('deux tiers', '⅔').replace('la moitié', '½')} ≈ ${fr(regle, 1)} kt.`,
    ],
    exactCalcul: `${v} × sin ${theta}° = ${fr(exact, 1)} kt (vent de face : ${v} × cos ${theta}° = ${fr(face, 1)} kt)`,
    schema: { k: 'vent', theta, v, travers: exact, face, qfu, dir },
  };
}

const DISTANCES_60 = [20, 30, 40, 60, 90, 120];

function tirer60(rng: Rng, e: number, max = 12): { d: number; ecart: number } {
  const d = rng.pick(e <= 3 ? DISTANCES_60 : [...DISTANCES_60, 25, 35, 45, 50, 75, 80, 100]);
  const maxE = Math.max(1, Math.floor((d * max) / 60));
  if (ronde(e)) {
    // 60 e / d entier
    const ok: number[] = [];
    for (let k = 1; k <= maxE; k++) if (Number.isInteger((60 * k) / d)) ok.push(k);
    if (ok.length) return { d, ecart: rng.pick(ok) };
  }
  return { d, ecart: rng.int(1, maxE) };
}

function regle60(rng: Rng, e: number): Corps {
  const { d, ecart } = tirer60(rng, e);
  const exact = Math.atan(ecart / d) / DEG;
  const regle = (60 * ecart) / d;
  const cote = rng.chance(0.5) ? 'droite' : 'gauche';
  return {
    enonce: `Après ${d} NM de vol, tu constates que tu es ${ecart} NM à ${cote} de ta route prévue. Quelle est l'erreur de route, en degrés ?`,
    unite: '°',
    exact,
    regle,
    dec: 1,
    pas: 1,
    etapes: [`Règle du 60 : 1 NM d'écart à 60 NM de distance = 1°.`, `Erreur = écart × 60 ÷ distance = ${ecart} × 60 ÷ ${d} ${Number.isInteger(regle) ? '=' : '≈'} ${fr(regle, 1)}°.`],
    exactCalcul: `arctan(${ecart} ÷ ${d}) = ${fr(exact, 2)}°`,
    schema: { k: 'route', d, e: ecart },
  };
}

function pente3(rng: Rng, e: number): Corps {
  const gs = e === 2 ? rng.step(80, 180, 20) : rng.step(80, 180, e === 3 ? 10 : 5);
  const exact = pente3Exacte(gs);
  const regle = 5 * gs;
  return {
    enonce: `En approche sur un plan de 3°, ta vitesse sol est de ${gs} kt. Quel taux de descente afficher, en ft/min ?`,
    unite: 'ft/min',
    exact,
    regle,
    dec: 0,
    pas: 10,
    etapes: [`Sur 3°, taux de descente (ft/min) ≈ 5 × vitesse sol (kt).`, `5 × ${gs} = ${fr(regle)} ft/min (un peu court : la règle sous-estime d'environ 6 %).`],
    exactCalcul: `${gs} ÷ 60 × 6 076 ft × tan 3° = ${fr(exact)} ft/min (≈ 5,3 × vitesse sol)`,
    schema: { k: 'pente', gs, taux: exact },
  };
}

function recalage(rng: Rng, e: number): Corps {
  const delta = e === 2 ? rng.pick([5, 10, 15, 20]) : e === 3 ? rng.int(3, 20) : rng.int(2, 30);
  const q1 = rng.chance(0.5) ? 1013 : rng.int(995, 1030);
  const plusBas = rng.chance(0.5); // QNH réel plus faible que le calage → avion plus bas qu'affiché
  const q2 = plusBas ? q1 - delta : q1 + delta;
  const lu = rng.step(1000, 3000, 500);
  const exact = Math.abs(altPression(q2) - altPression(q1));
  const regle = 27 * delta;
  return {
    enonce: `Ton altimètre est resté calé sur ${fr(q1)} hPa alors que le QNH réel est ${fr(q2)} hPa. Il indique ${fr(lu)} ft. De combien de pieds l'altitude vraie diffère-t-elle de l'indication ?`,
    unite: 'ft',
    exact,
    regle,
    autresRegles: [30 * delta],
    dec: 0,
    pas: 1,
    etapes: [
      `Écart de calage : ${fr(Math.max(q1, q2))} − ${fr(Math.min(q1, q2))} = ${delta} hPa.`,
      `Près du sol, 1 hPa ≈ 27 ft (on arrondit souvent à 30) : ${delta} × 27 = ${fr(regle)} ft (ou ${fr(30 * delta)} ft).`,
      plusBas
        ? `Calage trop fort (${fr(q1)} au lieu de ${fr(q2)}) : l'altimètre surestime, tu es plus bas qu'affiché. « D'une haute vers une basse, attention en bas. »`
        : `Calage trop faible (${fr(q1)} au lieu de ${fr(q2)}) : l'altimètre sous-estime, tu es plus haut qu'affiché.`,
    ],
    exactCalcul: `différence d'altitude-pression entre ${fr(q1)} et ${fr(q2)} hPa en atmosphère type = ${fr(exact)} ft (environ ${fr(exact / delta, 1)} ft par hPa)`,
    sens: { question: 'Et dans quel sens ?', choix: ['Je suis plus bas qu’affiché', 'Je suis plus haut qu’affiché'], bon: plusBas ? 0 : 1 },
    sources: ['ep-wikipedia-en-isa'],
    schema: { k: 'calage', q1, q2, ecart: exact, plusBas },
  };
}

function tirerTas(rng: Rng, e: number): { cas: number; alt: number } {
  if (e === 3) return { cas: rng.pick([100, 150, 200, 250]), alt: rng.pick([4000, 5000, 6000, 8000, 10000, 12000, 15000, 20000]) };
  return { cas: rng.step(100, 250, 5), alt: rng.step(2000, 20000, 1000) };
}

function tas(rng: Rng, e: number): Corps {
  const { cas, alt } = tirerTas(rng, e);
  const exact = tasExacte(cas, alt);
  const pct = (2 * alt) / 1000;
  const regle = cas * (1 + pct / 100);
  return {
    enonce: `Tu voles à ${cas} kt de vitesse conventionnelle (CAS) à ${fr(alt)} ft, en atmosphère type. Quelle est ta vitesse vraie (TAS) ?`,
    unite: 'kt',
    exact,
    regle,
    dec: 0,
    pas: 1,
    etapes: [`Règle : la vitesse vraie gagne environ 2 % par 1 000 ft.`, `${fr(alt / 1000, 1)} × 2 % = ${fr(pct, 1)} %.`, `${cas} × ${fr(1 + pct / 100, 3)} ≈ ${fr(regle)} kt.`],
    exactCalcul: `calcul complet en atmosphère type (densité et compressibilité) : ${fr(exact)} kt`,
    sources: ['ep-wikipedia-en-isa'],
    schema: { k: 'tas', cas, alt, tas: exact },
  };
}

function rayon(rng: Rng, e: number): Corps {
  const v = rng.step(100, 300, e === 3 ? 20 : 10);
  const exact = rayonExact(v);
  const regle = v / 200;
  return {
    enonce: `Virage au taux standard (3°/s, un tour en 2 min) à ${v} kt de vitesse vraie, sans vent. Quel est le rayon du virage, en NM ?`,
    unite: 'NM',
    exact,
    regle,
    dec: 2,
    pas: 0.1,
    etapes: [`Règle : au taux standard, rayon (NM) ≈ vitesse (kt) ÷ 200.`, `${v} ÷ 200 = ${fr(regle, 2)} NM.`],
    exactCalcul: `un tour = ${v} × 2 ÷ 60 = ${fr(v / 30, 2)} NM ; rayon = ${fr(v / 30, 2)} ÷ 2π = ${fr(exact, 2)} NM`,
    schema: { k: 'virage', v, rayon: exact },
  };
}

function inclinaison(rng: Rng, e: number): Corps {
  const v = rng.step(110, 250, e <= 4 ? 10 : 5);
  const exact = inclinaisonExacte(v);
  const regle = v / 10 + 7;
  return {
    enonce: `Pour tenir le taux standard (3°/s) à ${v} kt de vitesse vraie, quelle inclinaison prendre, en degrés ?`,
    unite: '°',
    exact,
    regle,
    dec: 1,
    pas: 1,
    etapes: [`Règle : inclinaison (°) ≈ vitesse vraie ÷ 10 + 7.`, `${v} ÷ 10 + 7 = ${fr(regle, 1)}°.`],
    exactCalcul: `tan φ = V × ω ÷ g = ${fr(v * KT, 1)} m/s × 0,0524 rad/s ÷ 9,81 → φ = ${fr(exact, 1)}°`,
    schema: { k: 'virage', v, bank: exact },
  };
}

// ---------- Chaînes (échelon 5) ----------

function tempsCarburant(rng: Rng): Corps {
  const gs = rng.step(180, 480, 30);
  const tmin = rng.int(10, 75);
  const d = (gs / 60) * tmin;
  const debit = rng.step(600, 4800, 60);
  const exact = (d / gs) * debit;
  return {
    enonce: `Branche de ${fr(d, 1)} NM à ${gs} kt de vitesse sol ; l'avion consomme ${fr(debit)} kg/h. Combien de carburant pour cette branche ?`,
    unite: 'kg',
    exact,
    regle: exact,
    dec: 0,
    pas: 1,
    etapes: [`Temps : ${fr(d, 1)} ÷ ${fr(gs / 60, 1)} NM/min = ${tmin} min.`, `Débit par minute : ${fr(debit)} ÷ 60 = ${fr(debit / 60)} kg/min.`, `${fr(debit / 60)} × ${tmin} = ${fr(exact)} kg.`],
    exactCalcul: `${fr(d, 1)} ÷ ${gs} × ${fr(debit)} = ${fr(exact, 1)} kg`,
  };
}

function regle60Cap(rng: Rng): Corps {
  const { d, ecart } = tirer60(rng, 4, 10);
  const a = Math.atan(ecart / d) / DEG;
  const exact = 2 * a;
  const regle = (2 * 60 * ecart) / d;
  const cote = rng.chance(0.5) ? 'droite' : 'gauche';
  const vers = cote === 'droite' ? 'gauche' : 'droite';
  return {
    enonce: `Après ${d} NM, tu es ${ecart} NM à ${cote} de ta route. De combien de degrés corriger le cap pour rejoindre la route au bout de ${d} NM de plus ?`,
    unite: '°',
    exact,
    regle,
    dec: 1,
    pas: 1,
    etapes: [
      `Erreur de route (règle du 60) : ${ecart} × 60 ÷ ${d} ${Number.isInteger(regle / 2) ? '=' : '≈'} ${fr(regle / 2, 1)}°.`,
      `Pour rejoindre en la même distance, on corrige du double : une fois pour annuler la dérive, une fois pour converger.`,
      `2 × ${fr(regle / 2, 1)} = ${fr(regle, 1)}° vers la ${vers}.`,
    ],
    exactCalcul: `2 × arctan(${ecart} ÷ ${d}) = ${fr(exact, 2)}°`,
    schema: { k: 'route', d, e: ecart, cap: true },
  };
}

function isaEcart(rng: Rng): Corps {
  const fl = rng.step(30, 360, 10);
  const dev = rng.int(-15, 20);
  const mesure = Math.round(isaRegle(fl) + dev);
  const exact = mesure - isaExacte(fl);
  const regle = mesure - isaRegle(fl);
  return {
    enonce: `Au FL ${String(fl).padStart(3, '0')}, la sonde indique ${t(mesure)} °C. Quel est l'écart à l'atmosphère type (ISA + ?, négatif si plus froid) ?`,
    unite: '°C',
    exact,
    regle,
    dec: 1,
    pas: 1,
    signe: true,
    etapes: [
      `Température standard au FL ${fl} : 15 − 2 × ${fr(fl / 10, 1)} = ${t(isaRegle(fl), 1)} °C.`,
      `Écart : ${t(mesure)} − (${t(isaRegle(fl), 1)}) = ${sgn(regle, 1)} °C, soit ISA ${sgn(regle, 1)}.`,
    ],
    exactCalcul: `${t(mesure)} − (${t(isaExacte(fl), 1)}) = ${sgn(exact, 1)} °C`,
    sources: ['ep-wikipedia-en-isa'],
    schema: { k: 'isa', fl, t: isaExacte(fl), mesure },
  };
}

function tasTemps(rng: Rng): Corps {
  const cas = rng.step(150, 250, 10);
  const alt = rng.step(4000, 20000, 1000);
  const d = rng.step(30, 150, 5);
  const vt = tasExacte(cas, alt);
  const exact = (60 * d) / vt;
  const pct = (2 * alt) / 1000;
  const vr = cas * (1 + pct / 100);
  const regle = (60 * d) / vr;
  return {
    enonce: `${cas} kt de CAS à ${fr(alt)} ft, atmosphère type, vent nul. Combien de minutes pour parcourir ${d} NM ?`,
    unite: 'min',
    exact,
    regle,
    dec: 1,
    pas: 1,
    etapes: [`Vitesse vraie : + 2 % par 1 000 ft, soit + ${fr(pct, 1)} % : ${cas} × ${fr(1 + pct / 100, 3)} ≈ ${fr(vr)} kt.`, `Par minute : ${fr(vr)} ÷ 60 ≈ ${fr(vr / 60, 1)} NM/min.`, `${d} ÷ ${fr(vr / 60, 1)} ≈ ${fr(regle, 1)} min.`],
    exactCalcul: `TAS exacte ${fr(vt)} kt ; 60 × ${d} ÷ ${fr(vt, 1)} = ${fr(exact, 1)} min`,
    sources: ['ep-wikipedia-en-isa'],
    schema: { k: 'tas', cas, alt, tas: vt },
  };
}

const GEN: Record<Famille, (rng: Rng, e: number) => Corps> = {
  temps,
  carburant,
  isa,
  'vent-travers': vent,
  regle60,
  pente3,
  recalage,
  tas,
  rayon,
  'inclinaison-std': inclinaison,
  'temps-carburant': tempsCarburant,
  'regle60-cap': regle60Cap,
  'isa-ecart': isaEcart,
  'tas-temps': tasTemps,
};

/** Tolérance : |exact − règle| (toutes règles acceptées) + max(pas, 2 % de l'exact). */
export function tolerance(exact: number, regles: number[], pas: number): number {
  const ecartRegle = Math.max(0, ...regles.map((r) => Math.abs(exact - r)));
  return ecartRegle + Math.max(pas, 0.02 * Math.abs(exact));
}

export function choisirFamille(rng: Rng, e: number): Famille {
  if (e === 5) return rng.chance(0.7) ? rng.pick(CHAINES) : rng.pick(FAMILLES_ECHELON[3]);
  return rng.pick(FAMILLES_ECHELON[e - 1]);
}

export function makeTete(echelon: number, seed: number, famille?: Famille): TeteItem {
  const e = Math.max(1, Math.min(5, Math.round(echelon)));
  const rng = makeRng(seed ^ (e * 0x9e3779b1));
  const f = famille ?? choisirFamille(rng, e);
  const eGen = CHAINES.includes(f) ? 5 : Math.min(e, 4);
  const { pas, ...c } = GEN[f](rng, eGen);
  const autresRegles = c.autresRegles ?? [];
  return {
    ...c,
    key: `tete:${e}:${seed}${famille ? `:${famille}` : ''}`,
    echelon: e,
    seed,
    famille: f,
    autresRegles,
    signe: c.signe ?? false,
    sources: c.sources ?? [],
    tolerance: tolerance(c.exact, [c.regle, ...autresRegles], pas),
    cibleS: CHAINES.includes(f) ? CIBLE_CHAINE_S : CIBLE_S[e - 1],
  };
}

export function lireNombre(raw: string): number | null {
  const s = raw.replace(/[\s  ]/g, '').replace('−', '-').replace(/[a-zA-Z%/°]+$/g, '');
  if (!s || s === '-') return null;
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export type Issue = 'juste' | 'proche' | 'faux';

/** « proche » = écart ≤ 2 × tolérance, calculé, jamais stocké. */
export function juger(it: TeteItem, n: number): Issue {
  const d = Math.abs(n - it.exact);
  return d <= it.tolerance + 1e-9 ? 'juste' : d <= 2 * it.tolerance ? 'proche' : 'faux';
}

/** Étiquette de l'erreur commise (mêmes noms que la banque calcul-aero). */
export function piegeTete(it: TeteItem, n: number | null, sensFaux = false): string | undefined {
  if (sensFaux) return 'sens-pression';
  const proche = (x: number) => n !== null && Math.abs(n - x) <= it.tolerance;
  switch (it.famille) {
    case 'regle60':
    case 'regle60-cap':
      return 'regle-60';
    case 'vent-travers':
      if (it.schema?.k === 'vent' && Math.abs(it.schema.face - it.exact) > it.tolerance && proche(it.schema.face)) return 'sinus-cosinus';
      return undefined;
    case 'temps':
    case 'carburant':
    case 'temps-carburant': {
      if (n === null) return undefined;
      // Minutes lues comme des centièmes d'heure (1 h 30 pris pour 1,30 h ; 90 min écrites 150).
      if (it.unite === 'min' && it.exact >= 60) {
        const h = Math.floor(it.exact / 60);
        const m = it.exact - 60 * h;
        if (proche(h * 60 + (m / 60) * 100) || proche(h * 100 + m)) return 'minutes-decimales';
      }
      if (it.unite === 'kg') {
        const mm = it.enonce.match(/(\d+) h (\d{2})/);
        if (mm) {
          const debit = Number(it.enonce.match(/consomme ([\d  ]+) kg\/h/)?.[1].replace(/\D/g, ''));
          if (debit && Math.abs(n - debit * Number(`${mm[1]}.${mm[2]}`)) <= it.tolerance) return 'minutes-decimales';
        }
      }
      return undefined;
    }
    case 'tas':
    case 'tas-temps':
      return 'pourcentage-altitude';
    case 'inclinaison-std':
      return 'taux-inclinaison';
    case 'recalage':
      return undefined;
    default:
      return undefined;
  }
}
