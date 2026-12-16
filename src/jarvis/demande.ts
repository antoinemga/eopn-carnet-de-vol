// Construit la demande envoyée à Claude : rôle d'instructeur EOPN propre au menu, règles de fiabilité, faits de l'écran, question.
// Une discussion neuve à chaque fois : aucune question précédente ne s'affiche (ce qu'Antoine a demandé).

import type { Route } from '../lib/router';
import type { ContexteJarvis } from './contexte';
import { blocCorpus, chercher, type Fiche } from './corpus';

export interface Domaine {
  nom: string;
  consigne: string;
}

export const DOMAINES: Record<Route, Domaine> = {
  accueil: { nom: 'Préparation EOPN', consigne: 'Préparation générale aux sélections EOPN : déroulement, épreuves, méthode de travail.' },
  vol: { nom: 'Préparation EOPN', consigne: 'Préparation générale aux sélections EOPN.' },
  debrief: { nom: 'Débriefing', consigne: 'Analyse de mes erreurs à l’entraînement et façon de progresser.' },
  calcul: {
    nom: 'Mathématiques',
    consigne:
      'Mathématiques des épreuves : arithmétique et calcul mental (TAMI-C), problèmes arithmétiques (CSSA), conversions. Montre la méthode de tête la plus rapide, étape par étape, puis vérifie le résultat exact.',
  },
  cockpit: {
    nom: 'Pilotage et instruments',
    consigne:
      'Pilotage et instruments de vol : lecture des cadrans, principes physiques, mécanique du vol, tenue machine. Précise quand une règle vaut pour l’avion léger et pas pour un avion d’armes.',
  },
  carte: {
    nom: 'Navigation',
    consigne: 'Navigation aérienne (distances, routes vraies et magnétiques, temps de vol, carburant, unités) et géographie des bases aériennes françaises.',
  },
  hangar: {
    nom: 'Aéronefs de l’AAE',
    consigne:
      'Aéronefs de l’armée de l’Air et de l’Espace : missions, caractéristiques, motorisation, capteurs, armement, histoire, place dans la flotte. Priorité aux fiches du ministère des Armées puis aux constructeurs.',
  },
  escadrons: {
    nom: 'Escadres et escadrons',
    consigne:
      'Organisation de l’armée de l’Air et de l’Espace : commandements, bases, escadres, escadrons, escadrilles, traditions et actualité depuis 2022. Les unités changent souvent : vérifie toute affirmation sur leur situation actuelle.',
  },
  epreuves: {
    nom: 'Épreuves de sélection',
    consigne:
      'Épreuves de sélection EOPN : tests psychotechniques (logique, spatial, mémoire, attention), anglais, entretiens, culture aéronautique et militaire. Ne prétends pas connaître le contenu exact d’un test s’il n’est pas public.',
  },
  blanche: {
    nom: 'Épreuve blanche',
    consigne:
      'Débriefing d’une épreuve blanche (conditions du jour J, correction à la fin). Explique la méthode qui donne la bonne réponse vite, puis le réflexe qui évite le piège. Ne prétends jamais connaître le barème ou le contenu officiel : ils ne sont pas publiés.',
  },
  carnet: { nom: 'Méthode', consigne: 'Méthode d’entraînement, planification des révisions, analyse de ma progression.' },
  labo: { nom: 'Préparation EOPN', consigne: 'Préparation générale aux sélections EOPN.' },
};

export const RACCOURCIS = [
  'Explique-moi ça plus simplement, avec une image concrète.',
  'Donne-moi un exemple chiffré, résolu pas à pas.',
  'Quels pièges peut-on me tendre là-dessus en sélection ?',
  'Pose-moi 3 questions pour vérifier que j’ai compris, puis corrige-moi.',
];

const REGLES = [
  'Réponds en français, clairement et de façon structurée, pour un candidat de 21 ans qui découvre l’aéronautique.',
  'N’invente rien. Si tu n’es pas sûr, dis-le et explique ce qu’il faudrait vérifier.',
  'Classe chaque fait : officiel (sources de l’État : armée de l’Air et de l’Espace, ministère des Armées, DGA), constructeur, ou secondaire.',
  'Pour tout fait daté (effectifs, unités, bases, matériels en service, déroulement des sélections), fais une recherche web et cite la source avec sa date.',
  'À chaque valeur en kt, NM, ft, km/h, km ou m, donne la conversion et le calcul de tête (1 NM = 1,852 km ; 1 kt = 1,852 km/h ; 1 ft = 0,3048 m).',
  'Si les faits de l’écran ci-dessous contredisent une source plus sûre ou plus récente, signale-le.',
  'Termine par « À retenir pour l’épreuve » en une ou deux lignes.',
];

/** Plafond prudent : Claude tronque le texte prérempli vers 14 000 caractères. */
const MAX_FAITS = 5_000;
const QUESTION_DEFAUT_ = 'Explique-moi ce que j’ai à l’écran, plus en profondeur.';

/** Le rôle, les règles, les faits de l'écran et les fiches du corpus proches de la question (instruction du panneau intégré). */
export function construireSysteme(route: Route, ctx: ContexteJarvis | null, question = ''): { systeme: string; fiches: Fiche[] } {
  const d = DOMAINES[route] ?? DOMAINES.accueil;
  const faits = ctx?.faits ? (ctx.faits.length > MAX_FAITS ? `${ctx.faits.slice(0, MAX_FAITS)}…` : ctx.faits) : '';
  const fiches = chercher(question || QUESTION_DEFAUT_, ctx?.sujet ?? '', 12);
  const systeme = [
    `Tu es JARVIS, instructeur spécialisé dans la préparation aux sélections EOPN (élève officier du personnel navigant, filière pilote) de l’armée de l’Air et de l’Espace. Domaine de cette question : ${d.nom}. ${d.consigne}`,
    '',
    'Règles :',
    ...REGLES_INTEGRE.map((r) => `- ${r}`),
    '',
    ctx ? `Ce que l’élève a à l’écran dans son appli d’entraînement : ${ctx.sujet}.` : '',
    faits ? `Faits affichés (vérifiés et sourcés dans l’appli) :\n${faits}` : '',
    '',
    blocCorpus(fiches),
  ]
    .filter((l, i, a) => l !== '' || a[i - 1] !== '')
    .join('\n');
  return { systeme, fiches };
}

/** Sans recherche web : le modèle gratuit répond sur les faits de l'écran et ses connaissances, et renvoie vers Claude pour le daté. */
const REGLES_INTEGRE = [
  'Réponds en français, de façon claire, structurée et concise (moins de 220 mots sauf demande contraire), en tutoyant l’élève. Pas de titres Markdown.',
  'Appuie-toi d’abord sur les faits de l’écran et les fiches vérifiées ci-dessous. Après chaque phrase qui en vient, écris l’id de sa source entre crochets, exactement comme dans la fiche, par exemple [hg-sirpa-rafale-2019]. N’invente jamais d’id.',
  'Ce qui ne vient pas des fiches (tes connaissances générales) : signale-le une fois par « (hors fiches, à vérifier) ». N’invente rien ; si tu n’es pas sûr, dis-le.',
  'Si deux fiches se contredisent, dis-le et donne les deux valeurs avec leurs sources.',
  'Tu n’as pas accès au web : pour un fait daté absent des fiches (effectifs, unités, bases, déroulement des sélections), dis qu’il faut le vérifier avec le bouton « Demander à Claude ».',
  'À chaque valeur en kt, NM, ft, km/h, km ou m, donne la conversion et le calcul de tête (1 NM = 1,852 km ; 1 kt = 1,852 km/h ; 1 ft = 0,3048 m).',
  'Termine par une ligne « À retenir : » d’une phrase.',
];

export function construireDemande(route: Route, ctx: ContexteJarvis | null, question: string): string {
  const d = DOMAINES[route] ?? DOMAINES.accueil;
  const faits = ctx?.faits ? (ctx.faits.length > MAX_FAITS ? `${ctx.faits.slice(0, MAX_FAITS)}…` : ctx.faits) : '';
  return [
    `Tu es JARVIS, instructeur spécialisé dans la préparation aux sélections EOPN (élève officier du personnel navigant, filière pilote) de l’armée de l’Air et de l’Espace. Domaine de cette question : ${d.nom}. ${d.consigne}`,
    '',
    'Règles :',
    ...REGLES.map((r) => `- ${r}`),
    '',
    ctx ? `Ce que j’ai à l’écran dans mon appli d’entraînement : ${ctx.sujet}.` : '',
    faits ? `Faits affichés (vérifiés et sourcés dans l’appli) :\n${faits}` : '',
    '',
    blocCorpus(chercher(question.trim() || QUESTION_DEFAUT_, ctx?.sujet ?? '', 8)),
    '',
    `Ma question : ${question.trim() || QUESTION_DEFAUT_}`,
  ]
    .filter((l, i, a) => l !== '' || a[i - 1] !== '')
    .join('\n');
}

export const lienClaude = (demande: string) => `https://claude.ai/new?q=${encodeURIComponent(demande)}`;

export const QUESTION_DEFAUT = 'Explique-moi ce que j’ai à l’écran, plus en profondeur.';

// ---------- Panneau intégré : réglages locaux (adresse du serveur et phrase de passe, jamais la clé) ----------

const CLE_REGLAGES = 'eopn.jarvis';
export interface ReglagesJarvis {
  url: string;
  code: string;
}
export function lireReglages(): ReglagesJarvis | null {
  try {
    const r = JSON.parse(localStorage.getItem(CLE_REGLAGES) ?? 'null');
    return r && typeof r.url === 'string' && typeof r.code === 'string' && r.url && r.code ? r : null;
  } catch {
    return null;
  }
}
export function ecrireReglages(r: ReglagesJarvis | null) {
  try {
    if (r) localStorage.setItem(CLE_REGLAGES, JSON.stringify(r));
    else localStorage.removeItem(CLE_REGLAGES);
  } catch {
    /* stockage indisponible */
  }
}

/** Adresse saisie par l'élève, normalisée : https obligatoire, domaine workers.dev attendu. */
export function normaliserUrl(u: string): string | null {
  const t = u.trim().replace(/\/+$/, '');
  const avec = /^https?:\/\//.test(t) ? t : `https://${t}`;
  try {
    const x = new URL(avec);
    if (x.protocol !== 'https:') return null;
    return x.origin;
  } catch {
    return null;
  }
}

export const MSG_INJOIGNABLE =
  "JARVIS est injoignable d'ici. Soit l'adresse est fausse ou le réseau coupé, soit tu es dans l'aperçu Claude : il interdit à l'appli d'appeler un autre site. Le panneau intégré marchera dans la version hébergée de l'appli. En attendant, le bouton « Demander à Claude » marche partout.";

export async function demanderIntegre(r: ReglagesJarvis, systeme: string, question: string, signal?: AbortSignal): Promise<string> {
  let res: Response;
  try {
    res = await fetch(r.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Jarvis-Code': r.code },
      body: JSON.stringify({ systeme, question }),
      signal,
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    // Réseau coupé, adresse fausse, ou page qui interdit d'appeler un autre site (aperçu Claude).
    throw new Error(MSG_INJOIGNABLE);
  }
  let d: { texte?: string; erreur?: string } = {};
  try {
    d = await res.json();
  } catch {
    /* corps vide */
  }
  if (!res.ok) throw new Error(d.erreur ?? `Le serveur JARVIS a répondu ${res.status}.`);
  return d.texte ?? '';
}
