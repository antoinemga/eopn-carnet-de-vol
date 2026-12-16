// Épreuve blanche : composition des tests à partir du JSON du fil Épreuves (src/data/epreuves-blanches.json),
// tirée dans les banques et les générateurs de l'appli. Seuls les formats qui se passent « comme le jour J »
// (un choix, une saisie) entrent dans une blanche ; un test qui demande son propre moteur (rotation, barrage…)
// est listé à part avec un lien vers son exercice, jamais simulé à moitié.

import blanches from '../data/epreuves-blanches.json';
import { REGISTRE, imageUrl } from '../content/registry';
import type { TItem } from '../content/schema';
import { MENTAL, SKILLS as MATHS, makeMathItem, type MathSkill } from '../gen/maths';
import { SUITE_SKILLS, makeSuiteItem, type SuiteSkill } from '../gen/suites';
import { makeRng, type Rng } from '../lib/rng';
import type { Etat, Format, Module } from './types';

export interface ExamItem {
  id: string;
  enonce: string;
  /** Texte de lecture (anglais) ou phrase découpée : affiché au-dessus de la question */
  texte?: string;
  image?: { src: string; alt: string };
  choix?: string[];
  bonne?: number;
  pieges?: (string | null)[];
  saisie?: { attendu: number; tolerance: number; unite?: string; lettres?: boolean };
  /** Bonne réponse en clair, pour le débriefing */
  attendu: string;
  explication: string;
  rec: { module: Module; skill: string; itemKey: string; eopn: string[]; format: Format; echelon: number; seed: number };
}

export interface ExamTest {
  id: string;
  titre: string;
  dureeS: number;
  consigne: string;
  items: ExamItem[];
}

export interface TestHorsBlanche {
  titre: string;
  pourquoi: string;
  route: 'epreuves' | 'cockpit';
  train: string;
}

export interface EpreuveBlanche {
  id: string;
  titre: string;
  eopn: string[];
  officiel: string;
  /** Ce qui n'est pas publié : composition et durées, toujours affichées comme proposition */
  proposition: string;
  tests: { id: string; titre: string; dureeS: number; n: number }[];
  horsBlanche: TestHorsBlanche[];
  composer: (etats: Record<Module, Etat>, seed: number) => ExamTest[];
}

type Json = (typeof blanches.epreuves)[number];
const json = (id: string) => blanches.epreuves.find((e) => e.id === id) as Json;
export const REGLES = blanches.reglesCommunes;

const lettre = (v: number) => String.fromCharCode(64 + ((((v - 1) % 26) + 26) % 26) + 1);
const nf = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 3 });

/* ---------- Banques : un item de contenu devient une ou plusieurs questions d'examen ---------- */

function depuisBanque(item: TItem, echelon: number, rng: Rng): ExamItem[] {
  const rec = { module: 'banque' as Module, skill: item.competence, itemKey: item.id, eopn: item.eopn, format: item.format as Format, echelon, seed: 0 };
  const media = item.media[0];
  // Un média recadré cache volontairement une partie de l'image : sans le recadrage, la question changerait. On l'écarte.
  if (media && (media.recadrage || !media.image)) return [];
  const src = media?.image ? imageUrl(REGISTRE.fil.get(item.id) ?? '', media.image.fichier) : undefined;
  const image = src && media?.image ? { src, alt: media.image.alt } : undefined;
  const base = { enonce: item.enonce, explication: item.explication + (item.attention ? ` Piège : ${item.attention}` : ''), rec, ...(image ? { image } : {}) };
  switch (item.format) {
    case 'qcm': {
      const c = rng.shuffle(item.choix);
      return [{ id: item.id, ...base, choix: c.map((x) => x.texte), bonne: c.findIndex((x) => x.juste), pieges: c.map((x) => (x.juste ? null : (x.piege ?? null))), attendu: c.find((x) => x.juste)!.texte }];
    }
    case 'vrai-faux':
      return [{ id: item.id, ...base, choix: ['Vrai', 'Faux'], bonne: item.reponse ? 0 : 1, pieges: [null, null], attendu: item.reponse ? 'Vrai' : 'Faux', explication: `${item.justification} ${base.explication}` }];
    case 'nombre':
      return [{ id: item.id, ...base, saisie: { attendu: item.reponse, tolerance: item.tolerance, unite: item.unite }, attendu: `${nf(item.reponse)}${item.unite ? ` ${item.unite}` : ''}` }];
    case 'erreur':
      return [
        {
          id: item.id,
          ...base,
          enonce: `${item.enonce} Touche le passage fautif.`,
          choix: item.segments,
          bonne: item.fautif,
          pieges: item.segments.map(() => null),
          attendu: `${item.segments[item.fautif]} → ${item.correction}`,
        },
      ];
    case 'lecture':
      return item.questions.map((q, k) => {
        const c = q.format === 'qcm' ? rng.shuffle(q.choix) : null;
        return {
          id: `${item.id}#${k}`,
          enonce: q.enonce,
          texte: item.texte,
          explication: q.explication,
          rec,
          ...(c
            ? { choix: c.map((x) => x.texte), bonne: c.findIndex((x) => x.juste), pieges: c.map((x) => (x.juste ? null : (x.piege ?? null))), attendu: c.find((x) => x.juste)!.texte }
            : { choix: ['Vrai', 'Faux'], bonne: q.format === 'vrai-faux' && q.reponse ? 0 : 1, pieges: [null, null], attendu: q.format === 'vrai-faux' && q.reponse ? 'Vrai' : 'Faux' }),
        };
      });
    default:
      return []; // association, ordre, carte, repérer, multi, oral : pas de format d'examen fidèle
  }
}

/** Tire `n` questions dans des compétences de banque, sans répétition ; un texte de lecture compte pour ses questions. */
function tirerBanque(competences: string[], n: number, etats: Record<Module, Etat>, rng: Rng, deja: Set<string>): ExamItem[] {
  const items = rng.shuffle([...REGISTRE.items.values()].filter((i) => competences.includes(i.competence) && !deja.has(i.id)));
  const out: ExamItem[] = [];
  for (const it of items) {
    if (out.length >= n) break;
    const qs = depuisBanque(it, Math.round(etats.banque.skills[it.competence]?.echelon ?? 1), rng);
    if (!qs.length || out.length + qs.length > n + 1) continue;
    deja.add(it.id);
    out.push(...qs);
  }
  return out;
}

/* ---------- Générateurs : échelon courant, figé pour toute l'épreuve ---------- */

function depuisMaths(skill: MathSkill, etats: Record<Module, Etat>, seed: number): ExamItem {
  const e = Math.max(1, Math.min(5, Math.round(etats.maths.skills[skill]?.echelon ?? 1)));
  const m = makeMathItem(skill, e, seed);
  const rec = { module: 'maths' as Module, skill, itemKey: m.key, eopn: MATHS[skill].eopn, format: (m.choices ? 'qcm' : 'saisie') as Format, echelon: e, seed };
  if (m.choices) {
    return { id: m.key, enonce: m.prompt, choix: m.choices, bonne: m.choices.indexOf(m.answerText), pieges: m.choices.map(() => null), attendu: m.answerText, explication: m.why, rec };
  }
  return { id: m.key, enonce: m.prompt, saisie: { attendu: m.answer, tolerance: m.tolerance, unite: m.unit }, attendu: m.answerText, explication: m.why, rec };
}

function depuisSuite(skill: SuiteSkill, etats: Record<Module, Etat>, seed: number, rng: Rng): ExamItem {
  const e = Math.max(1, Math.min(5, Math.round(etats.banque.skills[skill]?.echelon ?? 1)));
  const s = makeSuiteItem(skill, e, seed);
  const txt = (v: number) => (s.lettres ? lettre(v) : nf(v));
  const options = rng.shuffle([{ v: s.reponse, piege: null as string | null }, ...s.leurres.slice(0, 3).map((l) => ({ v: l.valeur, piege: l.piege }))]);
  return {
    id: s.key,
    enonce: `${s.termes.map((t) => (t === null ? '?' : txt(t))).join('  ·  ')}`,
    choix: options.map((o) => txt(o.v)),
    bonne: options.findIndex((o) => o.piege === null),
    pieges: options.map((o) => o.piege),
    attendu: s.reponseTexte,
    explication: s.regle,
    rec: { module: 'banque', skill, itemKey: s.key, eopn: SUITE_SKILLS[skill].eopn, format: 'qcm', echelon: e, seed },
  };
}

function serie<T>(n: number, rng: Rng, f: (k: number, seed: number) => T | null): T[] {
  const out: T[] = [];
  for (let k = 0; out.length < n && k < n * 4; k++) {
    const x = f(k, rng.int(1, 2 ** 30));
    if (x) out.push(x);
  }
  return out;
}

/* ---------- Les épreuves ---------- */

const anglais = json('blanc-anglais');
const tami = json('blanc-tami-c');
const cssa = json('blanc-cssa-cognitif');
const culture = json('blanc-culture');

type PartieTami = { test: string; generateurs?: string[]; banques?: string[]; nbItems: number | string; dureeS: number };
const partieTami = (t: string) => (tami.composition.parties as PartieTami[]).find((p) => p.test === t)!;
const partieCssa = (t: string) => (cssa.composition.parties as PartieTami[]).find((p) => p.test === t)!;

export const EPREUVES_BLANCHES: EpreuveBlanche[] = [
  {
    id: anglais.id,
    titre: anglais.titre,
    eopn: anglais.eopn,
    officiel: '150 questions à choix multiple en 55 minutes, sur ordinateur (devenir-aviateur.fr).',
    proposition: 'Répartition par thème et absence de pénalité : non publiées, choix d’entraînement.',
    tests: [{ id: 'anglais', titre: 'Anglais', dureeS: 3300, n: 150 }],
    horsBlanche: [],
    composer: (etats, seed) => {
      const rng = makeRng(seed);
      const deja = new Set<string>();
      const parties = anglais.composition.parties as { competence: string; nbQuestions: number }[];
      const items = parties.flatMap((p) => tirerBanque([p.competence], p.nbQuestions, etats, rng, deja));
      // Les textes de lecture comptent pour toutes leurs questions : on ajuste à 150 avec des questions courtes.
      const total = anglais.composition.totalQuestions ?? 150;
      if (items.length < total) items.push(...tirerBanque(parties.map((p) => p.competence).filter((c) => c !== 'anglais-lecture'), total - items.length, etats, rng, deja));
      while (items.length > total) items.splice(items.findLastIndex((i) => !i.texte), 1);
      // Les textes de lecture en dernier, comme au test : la grammaire d'abord, à 22 s la question.
      const [lecture, reste] = [items.filter((i) => i.texte), items.filter((i) => !i.texte)];
      return [
        {
          id: 'anglais',
          titre: 'Anglais',
          dureeS: 3300,
          consigne: 'Une seule réponse juste. Environ 22 secondes par question : au-delà de 30 secondes, choisis et avance. Les textes de lecture sont à la fin.',
          items: [...rng.shuffle(reste), ...lecture],
        },
      ];
    },
  },
  {
    id: tami.id,
    titre: 'TAMI-C · 3 tests sur 6',
    eopn: tami.eopn,
    officiel: '6 tests : raisonnement, spatial, arithmétique, verbal, attention, vitesse de codage. Durées et contenu non publiés.',
    proposition: 'Nombre d’items et durée de chaque test : proposition d’entraînement.',
    tests: [
      { id: 'raisonnement', titre: 'Raisonnement · suites', dureeS: partieTami('raisonnement').dureeS, n: 20 },
      { id: 'arithmetique', titre: 'Arithmétique', dureeS: partieTami('arithmetique').dureeS, n: 20 },
      { id: 'verbal', titre: 'Verbal', dureeS: partieTami('verbal').dureeS, n: 20 },
    ],
    horsBlanche: [
      { titre: 'Spatial', pourquoi: 'rotation mentale et patrons de cube ont leur propre moteur', route: 'epreuves', train: 'rotation-mentale' },
      { titre: 'Attention', pourquoi: 'planche de barrage chronométrée', route: 'epreuves', train: 'barrage' },
      { titre: 'Vitesse de codage', pourquoi: 'sprint de codage symbole-chiffre', route: 'epreuves', train: 'codage-symboles' },
    ],
    composer: (etats, seed) => {
      const rng = makeRng(seed);
      const suites: SuiteSkill[] = ['suites-nombres', 'suites-lettres'];
      const arith = (partieTami('arithmetique').generateurs ?? []) as MathSkill[];
      return [
        {
          id: 'raisonnement',
          titre: 'Raisonnement · suites',
          dureeS: partieTami('raisonnement').dureeS,
          consigne: 'Trouve le terme qui remplace le point d’interrogation. Nomme la relation avant de choisir.',
          items: serie(20, rng, (k, s) => depuisSuite(suites[k % 2], etats, s, rng)),
        },
        {
          id: 'arithmetique',
          titre: 'Arithmétique',
          dureeS: partieTami('arithmetique').dureeS,
          consigne: 'Calcul de tête, sans calculatrice. Les calculs simples se tapent au clavier, les problèmes se choisissent.',
          items: serie(20, rng, (k, s) => depuisMaths(arith[k % arith.length], etats, s)),
        },
        {
          id: 'verbal',
          titre: 'Verbal',
          dureeS: partieTami('verbal').dureeS,
          consigne: 'Analogies, sens des mots, intrus. Une seule réponse juste.',
          items: tirerBanque(partieTami('verbal').banques ?? [], 20, etats, rng, new Set()),
        },
      ];
    },
  },
  {
    id: 'blanc-cssa-problemes',
    titre: 'CSSA · problèmes arithmétiques',
    eopn: ['EOPN-012'],
    officiel: 'Problèmes arithmétiques au CSSA (BA 705 Tours, jours 1 et 2). Durée et nombre d’items non publiés.',
    proposition: '15 problèmes en 15 minutes : proposition d’entraînement.',
    tests: [{ id: 'problemes', titre: 'Problèmes arithmétiques', dureeS: partieCssa('problemes').dureeS, n: 15 }],
    horsBlanche: [
      { titre: 'Attitude (EOPN-010)', pourquoi: 'se joue sur l’horizon artificiel', route: 'cockpit', train: 'attitude-inverse' },
      { titre: 'Multitâche (EOPN-013)', pourquoi: 'poste multitâche en temps réel', route: 'epreuves', train: 'multitache' },
      { titre: 'Structuration (EOPN-014)', pourquoi: 'salle d’opérations', route: 'epreuves', train: 'structuration' },
    ],
    composer: (etats, seed) => {
      const rng = makeRng(seed);
      const p = partieCssa('problemes');
      const gens = (p.generateurs ?? []) as MathSkill[];
      const banque = tirerBanque(p.banques ?? [], 5, etats, rng, new Set());
      const gen = serie(15 - banque.length, rng, (k, s) => depuisMaths(gens[k % gens.length], etats, s));
      return [{ id: 'problemes', titre: 'Problèmes arithmétiques', dureeS: p.dureeS, consigne: 'Brouillon autorisé. Pose les données avec leurs unités, contrôle l’ordre de grandeur avant de répondre.', items: rng.shuffle([...gen, ...banque]) }];
    },
  },
  {
    id: culture.id,
    titre: culture.titre,
    eopn: culture.eopn,
    officiel: 'Pas d’épreuve écrite de culture : elle nourrit les entretiens (jury de deux PN, psychologue).',
    proposition: '30 questions en 15 minutes, réparties par famille : proposition d’entraînement.',
    tests: [{ id: 'culture', titre: 'Culture AAE', dureeS: culture.composition.dureeTotaleS, n: 30 }],
    horsBlanche: [{ titre: 'Question de jury à l’oral', pourquoi: 'préparation et parole chronométrées, grille d’auto-évaluation', route: 'epreuves', train: 'oral-entretien' }],
    composer: (etats, seed) => {
      const rng = makeRng(seed);
      const deja = new Set<string>();
      const parties = culture.composition.parties as { competences: string[]; nbItems: number }[];
      return [
        {
          id: 'culture',
          titre: 'Culture AAE',
          dureeS: culture.composition.dureeTotaleS,
          consigne: 'Bases, escadrons, appareils, institution, principes du vol. Réponds vite : au jury, l’hésitation se voit.',
          items: rng.shuffle(parties.flatMap((p) => tirerBanque(p.competences, p.nbItems, etats, rng, deja))),
        },
      ];
    },
  },
];

export const estMental = (s: string) => MENTAL.includes(s as MathSkill);
