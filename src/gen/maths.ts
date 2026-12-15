// Générateurs de mathématiques (EOPN-001 arithmétique du TAMI-C, EOPN-012 problèmes arithmétiques du CSSA).
// Le périmètre est une proposition fondée sur le mot « arithmétique » du référentiel officiel :
// aucune source officielle ne détaille le programme. Chaque item est vérifié par calcul et rejouable par sa graine.

import { makeRng, type Rng } from '../lib/rng';
import { fmtNum } from '../lib/day';

export type MathSkill =
  | 'add'
  | 'mul'
  | 'div'
  | 'frac'
  | 'pct'
  | 'conv'
  | 'vdt'
  | 'r3'
  | 'multi';

export interface SkillInfo {
  id: MathSkill;
  name: string;
  family: 'Calcul mental' | 'Problèmes';
  eopn: string[];
  mode: 'saisie' | 'qcm';
}

export const SKILLS: Record<MathSkill, SkillInfo> = {
  add: { id: 'add', name: 'Additions et soustractions', family: 'Calcul mental', eopn: ['EOPN-001'], mode: 'saisie' },
  mul: { id: 'mul', name: 'Multiplications', family: 'Calcul mental', eopn: ['EOPN-001'], mode: 'saisie' },
  div: { id: 'div', name: 'Divisions', family: 'Calcul mental', eopn: ['EOPN-001'], mode: 'saisie' },
  frac: { id: 'frac', name: 'Fractions et décimaux', family: 'Calcul mental', eopn: ['EOPN-001'], mode: 'saisie' },
  pct: { id: 'pct', name: 'Pourcentages', family: 'Calcul mental', eopn: ['EOPN-001', 'EOPN-012'], mode: 'saisie' },
  conv: { id: 'conv', name: 'Conversions aéronautiques', family: 'Problèmes', eopn: ['EOPN-001', 'EOPN-012'], mode: 'qcm' },
  vdt: { id: 'vdt', name: 'Vitesse, distance, temps', family: 'Problèmes', eopn: ['EOPN-012'], mode: 'qcm' },
  r3: { id: 'r3', name: 'Règle de trois', family: 'Problèmes', eopn: ['EOPN-012'], mode: 'qcm' },
  multi: { id: 'multi', name: 'Problèmes à étapes', family: 'Problèmes', eopn: ['EOPN-012'], mode: 'qcm' },
};

export const MENTAL: MathSkill[] = ['add', 'mul', 'div', 'frac', 'pct'];
export const PROBLEMS: MathSkill[] = ['conv', 'vdt', 'r3', 'multi'];

export interface MathItem {
  key: string; // compétence + échelon + graine : identifie l'item de façon unique et rejouable
  skill: MathSkill;
  echelon: number; // 1 à 5
  seed: number;
  prompt: string;
  answer: number;
  answerText: string;
  unit?: string;
  tolerance: number; // écart absolu accepté
  choices?: string[]; // pour les QCM, dont la bonne réponse
  why: string; // explication courte, montrée au corrigé
}

const E = (n: number) => Math.max(1, Math.min(5, Math.round(n)));

function fr(n: number, d = 0) {
  return fmtNum(n, d);
}

/** Nombre décimal sans zéros inutiles : 10 ; 2,5 ; 0,375. */
function frd(n: number) {
  return n.toLocaleString('fr-FR', { maximumFractionDigits: 3 });
}

function qcm(rng: Rng, answer: number, distractors: number[], fmt: (n: number) => string): string[] {
  const seen = new Set<string>([fmt(answer)]);
  const out = [fmt(answer)];
  for (const d of distractors) {
    const s = fmt(d);
    if (!seen.has(s) && d > 0) {
      seen.add(s);
      out.push(s);
    }
    if (out.length === 4) break;
  }
  let k = 2;
  while (out.length < 4) {
    const s = fmt(answer * (1 + k * 0.07));
    if (!seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
    k++;
  }
  return rng.shuffle(out);
}

type Gen = (rng: Rng, e: number) => Omit<MathItem, 'key' | 'skill' | 'echelon' | 'seed'>;

const GEN: Record<MathSkill, Gen> = {
  add(rng, e) {
    const ranges = [
      [12, 89],
      [104, 899],
      [1_250, 8_990],
      [12_500, 89_900],
      [104_000, 899_000],
    ][e - 1];
    const a = rng.int(ranges[0], ranges[1]);
    const b = rng.int(ranges[0], ranges[1]);
    if (rng.chance(0.5)) {
      return { prompt: `${fr(a)} + ${fr(b)}`, answer: a + b, answerText: fr(a + b), tolerance: 0, why: `${fr(a)} + ${fr(b)} = ${fr(a + b)}.` };
    }
    const [x, y] = a >= b ? [a, b] : [b, a];
    return { prompt: `${fr(x)} − ${fr(y)}`, answer: x - y, answerText: fr(x - y), tolerance: 0, why: `${fr(x)} − ${fr(y)} = ${fr(x - y)}.` };
  },
  mul(rng, e) {
    const pairs: [number, number][] = [
      [rng.int(3, 9), rng.int(3, 9)],
      [rng.int(11, 19), rng.int(3, 9)],
      [rng.int(12, 49), rng.int(11, 19)],
      [rng.int(25, 99), rng.int(12, 49)],
      [rng.int(101, 499), rng.int(12, 99)],
    ];
    const [a, b] = pairs[e - 1];
    const tip = b > 10 && b < 20 ? ` Astuce : ${a} × ${b} = ${a} × 10 + ${a} × ${b - 10}.` : '';
    return { prompt: `${fr(a)} × ${fr(b)}`, answer: a * b, answerText: fr(a * b), tolerance: 0, why: `${fr(a)} × ${fr(b)} = ${fr(a * b)}.${tip}` };
  },
  div(rng, e) {
    const q = [rng.int(3, 9), rng.int(6, 19), rng.int(12, 49), rng.int(21, 99), rng.int(101, 499)][e - 1];
    const d = [rng.int(3, 9), rng.int(3, 9), rng.int(6, 19), rng.int(12, 25), rng.int(12, 49)][e - 1];
    const n = q * d;
    return { prompt: `${fr(n)} ÷ ${fr(d)}`, answer: q, answerText: fr(q), tolerance: 0, why: `${fr(d)} × ${fr(q)} = ${fr(n)}, donc ${fr(n)} ÷ ${fr(d)} = ${fr(q)}.` };
  },
  frac(rng, e) {
    if (e <= 2) {
      const dens = e === 1 ? [2, 4, 5, 10] : [3, 4, 5, 8, 20, 25];
      const den = rng.pick(dens);
      const base = den * rng.int(2, e === 1 ? 12 : 40);
      const num = rng.int(1, den - 1);
      const ans = (base / den) * num;
      return { prompt: `${num}/${den} de ${fr(base)}`, answer: ans, answerText: fr(ans), tolerance: 0, why: `${fr(base)} ÷ ${den} = ${fr(base / den)}, puis × ${num} = ${fr(ans)}.` };
    }
    if (e <= 4) {
      const a = rng.int(11, e === 3 ? 99 : 999) / 10;
      const b = rng.int(2, 9);
      const ent = Math.floor(a);
      const dec = Math.round((a - ent) * 10) / 10;
      const ans = Math.round(a * b * 10) / 10;
      const why = dec
        ? `On décompose : ${fr(ent)} × ${b} = ${fr(ent * b)}, puis ${frd(dec)} × ${b} = ${frd(Math.round(dec * b * 10) / 10)} ; total ${frd(ans)}.`
        : `${fr(ent)} × ${b} = ${fr(ans)}.`;
      return { prompt: `${frd(a)} × ${b}`, answer: ans, answerText: frd(ans), tolerance: 0.001, why };
    }
    const a = rng.int(12, 96) / 4;
    const b = rng.pick([0.5, 0.25, 1.5, 2.5]);
    const ans = a * b;
    const astuce: Record<number, string> = {
      0.5: 'multiplier par 0,5, c’est prendre la moitié',
      0.25: 'multiplier par 0,25, c’est diviser par 4',
      1.5: 'multiplier par 1,5, c’est ajouter la moitié',
      2.5: 'multiplier par 2,5, c’est multiplier par 10 puis diviser par 4',
    };
    return { prompt: `${frd(a)} × ${frd(b)}`, answer: ans, answerText: frd(ans), tolerance: 0.001, why: `Astuce : ${astuce[b]}. ${frd(a)} × ${frd(b)} = ${frd(ans)}.` };
  },
  pct(rng, e) {
    const pcts = [[10, 50, 25], [5, 15, 20, 75], [12, 35, 40, 60], [8, 18, 45, 65], [2.5, 7.5, 12.5, 37.5]][e - 1];
    const p = rng.pick(pcts);
    const base = [rng.int(2, 20) * 20, rng.int(4, 40) * 20, rng.int(5, 60) * 20, rng.int(10, 90) * 25, rng.int(8, 80) * 40][e - 1];
    const ans = (base * p) / 100;
    const x = base / 10;
    const methode: Record<number, string> = {
      5: `5 % = la moitié de 10 % : ${frd(x)} ÷ 2 = ${frd(ans)}.`,
      10: `10 % = on divise par 10 : ${fr(base)} ÷ 10 = ${frd(ans)}.`,
      25: `25 % = le quart : ${fr(base)} ÷ 4 = ${frd(ans)}.`,
      50: `50 % = la moitié : ${fr(base)} ÷ 2 = ${frd(ans)}.`,
      75: `75 % = trois quarts : ${fr(base)} ÷ 4 = ${frd(base / 4)}, × 3 = ${frd(ans)}.`,
      12.5: `12,5 % = 1/8 : ${fr(base)} ÷ 8 = ${frd(ans)}.`,
      37.5: `37,5 % = 3/8 : ${fr(base)} ÷ 8 = ${frd(base / 8)}, × 3 = ${frd(ans)}.`,
      2.5: `2,5 % = le quart de 10 % : ${frd(x)} ÷ 4 = ${frd(ans)}.`,
      7.5: `7,5 % = 5 % + 2,5 % : ${frd(x / 2)} + ${frd(x / 4)} = ${frd(ans)}.`,
    };
    let why = methode[p];
    if (!why && p % 10 === 0) why = `10 % de ${fr(base)} = ${frd(x)} ; × ${p / 10} = ${frd(ans)}.`;
    if (!why && p % 10 === 5) why = `10 % = ${frd(x)} et 5 % = ${frd(x / 2)} ; ${p} % = ${(p - 5) / 10} × ${frd(x)} + ${frd(x / 2)} = ${frd(ans)}.`;
    if (!why) why = `1 % de ${fr(base)} = ${frd(base / 100)} ; × ${p} = ${frd(ans)}.`;
    return {
      prompt: `${frd(p)} % de ${fr(base)}`,
      answer: ans,
      answerText: frd(ans),
      tolerance: 0.001,
      why,
    };
  },
  conv(rng, e) {
    // Les unités de l'aviation dès le premier échelon : la conversion doit devenir un réflexe.
    const kind = rng.pick(
      e <= 1 ? ['nmkm', 'ktkmh', 'ftm', 'minh'] : e === 2 ? ['nmkm', 'ktkmh', 'ftm', 'kmnm', 'minh', 'kmhms'] : ['nmkm', 'ktkmh', 'ftm', 'kmnm', 'kmhkt', 'mft', 'minh', 'kmhms'],
    );
    if (kind === 'ktkmh') {
      const kt = rng.pick(e <= 2 ? [100, 200, 300, 400, 500] : [150, 250, 350, 450, 550, 600]);
      const kmh = Math.round(kt * 1.852);
      const f = (n: number) => `${fr(n)} km/h`;
      return {
        prompt: `${kt} nœuds (kt), c'est environ combien de km/h ?`,
        answer: kmh,
        answerText: f(kmh),
        tolerance: 1,
        choices: qcm(rng, kmh, [Math.round(kt * 1.609), Math.round(kt * 1.5), Math.round(kt * 2.2)], f),
        why: `1 kt = 1 NM par heure = 1,852 km/h. De tête : doubler, puis retirer 15 % : ${fr(kt * 2)} − ${frd(kt * 0.15)} ≈ ${frd(kt * 1.85)} km/h (exact : ${fr(kmh)}). Piège : × 1,609 est le mile terrestre (mph), pas le nœud.`,
      };
    }
    if (kind === 'kmnm') {
      const km = rng.pick(e <= 2 ? [100, 200, 400, 500, 1000] : [150, 300, 600, 800, 1200, 1500]);
      const nm = Math.round(km / 1.852);
      const f = (n: number) => `${fr(n)} NM`;
      return {
        prompt: `${fr(km)} km, c'est environ combien de nautiques (NM) ?`,
        answer: nm,
        answerText: f(nm),
        tolerance: 1,
        choices: qcm(rng, nm, [Math.round(km * 0.621), Math.round(km / 1.5), Math.round(km / 2.2)], f),
        why: `1 NM = 1,852 km, donc 1 km = 0,54 NM. De tête : diviser par 2, puis ajouter 8 % : ${fr(km / 2)} + ${frd(km * 0.04)} ≈ ${frd(km * 0.54)} NM (exact : ${fr(nm)}). Piège : × 0,62 donne des miles terrestres.`,
      };
    }
    if (kind === 'kmhkt') {
      const kmh = rng.pick([400, 600, 800, 900, 1000, 1200, 1500]);
      const kt = Math.round(kmh / 1.852);
      const f = (n: number) => `${fr(n)} kt`;
      return {
        prompt: `${fr(kmh)} km/h, c'est environ combien de nœuds (kt) ?`,
        answer: kt,
        answerText: f(kt),
        tolerance: 1,
        choices: qcm(rng, kt, [Math.round(kmh * 0.621), Math.round(kmh / 3.6), Math.round(kmh / 1.5)], f),
        why: `1 km/h = 0,54 kt. De tête : diviser par 2, puis ajouter 8 % : ${fr(kmh / 2)} + ${frd(kmh * 0.04)} ≈ ${frd(kmh * 0.54)} kt (exact : ${fr(kt)}). Pièges : ÷ 3,6 donne des m/s, × 0,62 des mph.`,
      };
    }
    if (kind === 'mft') {
      const m = rng.pick([300, 500, 1_000, 1_500, 2_000, 3_000, 6_000, 10_000]);
      const ft = Math.round(m / 0.3048);
      const f = (n: number) => `${fr(n)} ft`;
      return {
        prompt: `${fr(m)} m, c'est environ combien de pieds (ft) ?`,
        answer: ft,
        answerText: f(ft),
        tolerance: Math.max(1, ft * 0.01),
        choices: qcm(rng, ft, [Math.round(m * 3), Math.round(m * 2.5), Math.round(m * 3.6)], f),
        why: `1 m = 3,28 ft. De tête : × 3, puis + 10 % : ${fr(m * 3)} + ${fr(m * 0.3)} ≈ ${fr(m * 3.3)} ft (exact : ${fr(ft)}). Piège : × 3 seul oublie 9 %.`,
      };
    }
    if (kind === 'minh') {
      const min = rng.pick(e <= 2 ? [15, 30, 45, 90, 75] : [12, 18, 36, 42, 54, 66, 96, 132]);
      const ans = min / 60;
      const f = (n: number) => `${fr(n, 2)} h`;
      return {
        prompt: `${min} minutes, c'est combien d'heures ?`,
        answer: ans,
        answerText: f(ans),
        tolerance: 0.006,
        choices: qcm(rng, ans, [min / 100, ans + 0.1, ans * 1.5], f),
        why: `On divise par 60 : ${min} ÷ 60 = ${fr(ans, 2)} h. Piège classique : 1 h 30 vaut 1,5 h, pas 1,3 h.`,
      };
    }
    if (kind === 'kmhms') {
      const ms = rng.pick([5, 10, 15, 20, 25, 30, 50, 100]);
      const kmh = ms * 3.6;
      const f = (n: number) => `${fr(n, n % 1 ? 1 : 0)} m/s`;
      return {
        prompt: `${fr(kmh, kmh % 1 ? 1 : 0)} km/h, c'est combien de m/s ?`,
        answer: ms,
        answerText: f(ms),
        tolerance: 0.01,
        choices: qcm(rng, ms, [kmh / 3, ms * 1.2, kmh / 6], f),
        why: `1 m/s = 3,6 km/h. Donc ${fr(kmh, kmh % 1 ? 1 : 0)} ÷ 3,6 = ${ms} m/s.`,
      };
    }
    if (kind === 'nmkm') {
      const nm = rng.pick([10, 20, 50, 100, 150, 200, 250]);
      const km = Math.round(nm * 1.852);
      const f = (n: number) => `${fr(n)} km`;
      return {
        prompt: `${nm} nautiques (NM), c'est environ combien de km ?`,
        answer: km,
        answerText: f(km),
        tolerance: 1,
        choices: qcm(rng, km, [Math.round(nm * 1.609), Math.round(nm * 1.5), Math.round(nm * 2.2)], f),
        why: `1 NM = 1,852 km (une minute d'arc de méridien). ${nm} × 1,852 ≈ ${fr(km)} km. Calcul rapide : doubler, puis retirer 15 % de la valeur en NM : ${fr(nm * 2)} − ${frd(nm * 0.15)} ≈ ${frd(nm * 1.85)} km.`,
      };
    }
    const ft = rng.pick(e <= 3 ? [1_000, 2_000, 3_000, 5_000, 8_000, 10_000] : [12_000, 15_000, 20_000, 25_000, 30_000, 35_000, 41_000]);
    const m = Math.round(ft * 0.3048);
    const f = (n: number) => `${fr(n)} m`;
    return {
      prompt: `${fr(ft)} pieds (ft), c'est environ combien de mètres ?`,
      answer: m,
      answerText: f(m),
      tolerance: Math.max(1, m * 0.01),
      choices: qcm(rng, m, [Math.round(ft / 3.28 / 2), Math.round(ft * 0.5), Math.round(ft * 0.4)], f),
      why: `1 ft = 0,3048 m. Règle rapide : × 0,3, soit ${fr(ft * 0.3)} m ; valeur exacte ${fr(m)} m.`,
    };
  },
  vdt(rng, e) {
    const kind = rng.pick(['t', 'd', 'v']);
    const v = rng.pick(e <= 2 ? [120, 240, 300, 360, 480] : [150, 180, 210, 270, 420, 450, 540]);
    const tMin = rng.pick(e <= 2 ? [15, 20, 30, 45, 60, 90] : [10, 12, 25, 35, 40, 50, 75, 100]);
    const d = (v * tMin) / 60;
    if (kind === 't') {
      const f = (n: number) => `${fr(n)} min`;
      return {
        prompt: `Un avion vole à ${v} kt. Combien de temps pour parcourir ${fr(d, d % 1 ? 1 : 0)} NM ?`,
        answer: tMin,
        answerText: f(tMin),
        tolerance: 0.5,
        choices: qcm(rng, tMin, [tMin * 2, Math.round(tMin * 0.75), tMin + 10], f),
        why: `À ${v} kt, on fait ${fr(v / 60, v % 60 ? 1 : 0)} NM par minute. ${fr(d, d % 1 ? 1 : 0)} ÷ ${fr(v / 60, v % 60 ? 1 : 0)} = ${tMin} min.`,
      };
    }
    if (kind === 'd') {
      const f = (n: number) => `${fr(n, n % 1 ? 1 : 0)} NM`;
      return {
        prompt: `À ${v} kt pendant ${tMin} minutes, quelle distance parcourt-on ?`,
        answer: d,
        answerText: f(d),
        tolerance: 0.5,
        choices: qcm(rng, d, [d * 2, (v * tMin) / 100, d + 20], f),
        why: `${v} kt = ${fr(v / 60, v % 60 ? 1 : 0)} NM par minute. × ${tMin} min = ${fr(d, d % 1 ? 1 : 0)} NM.`,
      };
    }
    const f = (n: number) => `${fr(n)} kt`;
    return {
      prompt: `On parcourt ${fr(d, d % 1 ? 1 : 0)} NM en ${tMin} minutes. Quelle est la vitesse sol ?`,
      answer: v,
      answerText: f(v),
      tolerance: 1,
      choices: qcm(rng, v, [v / 2, v + 60, Math.round((d / tMin) * 100)], f),
      why: `${fr(d, d % 1 ? 1 : 0)} NM en ${tMin} min, soit ${frd(d / tMin)} NM par minute. Un nœud = 1 NM par heure : × 60 = ${v} kt.`,
    };
  },
  r3(rng, e) {
    const unit = rng.pick(['kg de carburant par minute', 'tonnes de fret par rotation']);
    const fuel = unit.startsWith('kg');
    // Ordres de grandeur plausibles : quelques dizaines de kg par minute ; quelques tonnes par rotation.
    const per = fuel ? rng.pick(e <= 2 ? [40, 50, 60, 80] : [35, 45, 65, 75, 90, 120]) : rng.pick(e <= 2 ? [2, 3, 4, 5] : [6, 7, 8, 12, 15]);
    const n1 = rng.pick([2, 3, 4, 5, 6]);
    const n2 = rng.pick(e <= 2 ? [8, 10, 12, 15] : [7, 9, 11, 14, 18]);
    const total1 = per * n1;
    const ans = (total1 / n1) * n2;
    const lab = fuel
      ? { a: `En ${n1} minutes, un avion consomme ${fr(total1)} kg de carburant.`, q: `Combien consomme-t-il en ${n2} minutes au même régime ?`, u: 'kg' }
      : { a: `En ${n1} rotations, un avion transporte ${fr(total1)} tonnes de fret.`, q: `Combien en ${n2} rotations ?`, u: 't' };
    const f = (n: number) => `${fr(n)} ${lab.u}`;
    return {
      prompt: `${lab.a} ${lab.q}`,
      answer: ans,
      answerText: f(ans),
      tolerance: 0.5,
      choices: qcm(rng, ans, [ans + per, ans - per, total1 * 2 === ans ? ans + 2 * per : total1 * 2], f),
      why: `On ramène à l'unité : ${fr(total1)} ÷ ${n1} = ${fr(total1 / n1)} ${lab.u} par ${lab.u === 'kg' ? 'minute' : 'rotation'}, puis × ${n2} = ${fr(ans)} ${lab.u}.`,
    };
  },
  multi(rng, e) {
    const v = rng.pick([240, 300, 360, 420, 480]);
    const d = (v / 60) * rng.pick(e <= 3 ? [20, 30, 40, 60] : [25, 35, 45, 50, 70]);
    const conso = rng.pick(e <= 3 ? [20, 30, 40, 50] : [25, 35, 45, 55]);
    const reserve = rng.pick([300, 400, 500, 600]);
    const tMin = (d / v) * 60;
    const ans = tMin * conso + reserve;
    const f = (n: number) => `${fr(n)} kg`;
    return {
      prompt: `Trajet de ${fr(d)} NM à ${v} kt. L'avion consomme ${conso} kg par minute et doit garder ${reserve} kg de réserve à l'arrivée. Quelle quantité minimale de carburant au départ ?`,
      answer: ans,
      answerText: f(ans),
      tolerance: 1,
      choices: qcm(rng, ans, [tMin * conso, ans + reserve, (d / 60) * conso + reserve], f),
      why: `Temps de vol : ${fr(d)} ÷ ${v} × 60 = ${fr(tMin)} min. Consommation : ${fr(tMin)} × ${conso} = ${fr(tMin * conso)} kg. Plus la réserve : ${fr(ans)} kg.`,
    };
  },
};

export function makeMathItem(skill: MathSkill, echelon: number, seed: number): MathItem {
  const e = E(echelon);
  const rng = makeRng(seed ^ (e * 2654435761));
  const body = GEN[skill](rng, e);
  return { key: `math:${skill}:${e}:${seed}`, skill, echelon: e, seed, ...body };
}

/** Lit une saisie française (« 12,5 », « 1 250 », « 1.250 » interprété comme 1250 seulement si trois chiffres suivent le point). */
export function parseAnswer(raw: string): number | null {
  const s = raw.replace(/\s| | /g, '').replace(/[a-zA-Z%/°]+$/g, '');
  if (!s) return null;
  let norm = s;
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) norm = s.replace(/\./g, '');
  norm = norm.replace(',', '.');
  const n = Number(norm);
  return Number.isFinite(n) ? n : null;
}

export function isCorrect(item: MathItem, given: string): boolean {
  if (item.choices) return given === item.answerText;
  const n = parseAnswer(given);
  if (n === null) return false;
  return Math.abs(n - item.answer) <= item.tolerance + 1e-9;
}
