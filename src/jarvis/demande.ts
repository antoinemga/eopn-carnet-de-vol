// Construit la demande envoyée à Claude : rôle d'instructeur EOPN propre au menu, règles de fiabilité, faits de l'écran, question.
// Une discussion neuve à chaque fois : aucune question précédente ne s'affiche (ce qu'Antoine a demandé).

import type { Route } from '../lib/router';
import type { ContexteJarvis } from './contexte';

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
    `Ma question : ${question.trim() || 'Explique-moi ce que j’ai à l’écran, plus en profondeur.'}`,
  ]
    .filter((l, i, a) => l !== '' || a[i - 1] !== '')
    .join('\n');
}

export const lienClaude = (demande: string) => `https://claude.ai/new?q=${encodeURIComponent(demande)}`;
