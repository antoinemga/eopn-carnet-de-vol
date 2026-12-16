// Tableau de préparation branché sur le vrai carnet : une seule vérité sur « où j'en suis » et « que faire aujourd'hui »,
// lue par le Carnet, l'Accueil et la tête de chaque planche. Le calcul pur est celui du fil Design (design/stark/preparation.ts).

import { useEffect, useMemo, useState } from 'react';
import { aFaireAujourdhui, preparation, type Jauge } from '../../design/stark/preparation';
import { REGISTRE } from '../content/registry';
import { ATTITUDE_SKILL } from '../gen/attitude';
import { CARTE_SKILLS } from '../gen/carte';
import { CODAGE_SKILLS } from '../gen/codage';
import { COMPARAISON_SKILL } from '../gen/comparaison';
import { INST_SKILLS } from '../gen/instruments';
import { SKILLS as MATHS } from '../gen/maths';
import { MATRICES_SKILL } from '../gen/matrices';
import { MULTI_SKILL } from '../gen/multitache';
import { PALONNIER_SKILL } from '../gen/palonnier';
import { PATRONS_SKILL } from '../gen/patrons';
import { PANNES_SKILL } from '../gen/pannes';
import { TETE, TETE_SKILL } from '../gen/calcultete';
import { SIGLES_NOM, SIGLES_SKILL } from '../gen/sigles';
import { PILOTAGE_SKILL } from '../gen/pilotage';
import { POURSUITE_SKILL } from '../gen/poursuite';
import { ROTATION_SKILL } from '../gen/rotation';
import { SALLEOPS_SKILL } from '../gen/salleops';
import { SUITE_SKILLS } from '../gen/suites';
import { ouvrirJarvis } from '../jarvis/contexte';
import { localDay } from '../lib/day';
import { go, type Route } from '../lib/router';
import { useCarnet } from './carnet';
import { allSeances } from './db';
import { dueRevisions } from './state';
import { MODULES, type Module, type Tentative } from './types';

const GENERATEURS: Record<string, string> = {
  [PALONNIER_SKILL]: 'Palonnier',
  [MULTI_SKILL]: 'Multitâche',
  [POURSUITE_SKILL]: 'Poursuite en double tâche',
  [SALLEOPS_SKILL]: 'Salle d’opérations',
  [ATTITUDE_SKILL]: 'Attitude inverse',
  [PILOTAGE_SKILL]: 'Pilotage tête haute',
  [PANNES_SKILL]: 'Diagnostic de panne',
  [TETE_SKILL]: TETE.nom,
  [SIGLES_SKILL]: SIGLES_NOM,
  [COMPARAISON_SKILL]: 'Comparaison de chaînes',
  [ROTATION_SKILL]: 'Rotation mentale',
  [MATRICES_SKILL]: 'Matrices',
  [PATRONS_SKILL]: 'Patrons de cube',
  barrage: 'Barrage',
  ...Object.fromEntries(Object.entries(SUITE_SKILLS).map(([k, v]) => [k, v.name])),
  ...Object.fromEntries(Object.entries(CODAGE_SKILLS).map(([k, v]) => [k, v.name])),
};

export function nomCompetence(m: Module, s: string): string {
  if (m === 'maths') return MATHS[s as keyof typeof MATHS]?.name ?? s;
  if (m === 'instruments') return INST_SKILLS[s as keyof typeof INST_SKILLS]?.name ?? s;
  if (m === 'carte') return CARTE_SKILLS[s as keyof typeof CARTE_SKILLS]?.name ?? s;
  return GENERATEURS[s] ?? REGISTRE.competences.get(s)?.nom ?? s;
}

/** Ce qu'on lance pour calibrer une épreuve jamais mesurée (clé « module:compétence »). */
export const CALIBRAGE: Record<string, string[]> = {
  'EOPN-001': ['maths:mul'],
  'EOPN-002': ['banque:anglais-temps'],
  'EOPN-009': [`banque:${PALONNIER_SKILL}`],
  'EOPN-010': [`banque:${ATTITUDE_SKILL}`],
  'EOPN-011': ['instruments:alt'],
  'EOPN-012': ['maths:vdt'],
  'EOPN-013': [`banque:${MULTI_SKILL}`],
  'EOPN-014': [`banque:${SALLEOPS_SKILL}`],
  'EOPN-015': [`banque:${POURSUITE_SKILL}`],
  'EOPN-017': ['banque:hangar-oral'],
  'EOPN-018': ['banque:oral-entretien'],
  'EOPN-019': ['banque:oral-entretien'],
  'EOPN-020': ['banque:culture-aae'],
};

/** Ouvre l'exercice d'une clé « module:compétence » sur la bonne planche. */
export function lancerCle(cle: string): void {
  const [m, s] = cle.split(':') as [Module, string];
  if (s === SIGLES_SKILL) return go('escadrons', { train: 'sigles' });
  const route: Route =
    m === 'maths' || s === TETE_SKILL ? 'calcul' : m === 'instruments' || s === ATTITUDE_SKILL || s === PILOTAGE_SKILL || s === PANNES_SKILL ? 'cockpit' : m === 'carte' ? 'carte' : 'epreuves';
  go(route, { train: s });
}

/**
 * Anciennes étiquettes : la carte et la navigation portaient EOPN-019 (entretien de motivation) sans l'entraîner.
 * Corrigé dans les générateurs le 16/12 ; on retire aussi l'étiquette des tentatives déjà enregistrées.
 */
const nettoyer = (t: Tentative): Tentative =>
  t.module !== 'banque' && t.eopn.includes('EOPN-019') ? { ...t, eopn: t.eopn.filter((e) => e !== 'EOPN-019') } : t;

const fr1 = (x: number) =>
  x.toLocaleString('fr-FR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

export function pourquoiNiveau(j: Jauge): void {
  const faits = [
    `Épreuve : ${j.ref.nom} (${j.ref.id}, ${j.ref.statut}).`,
    j.echelon === null ? 'Pas encore mesurée.' : `Échelon d’entraînement ${fr1(j.echelon)} sur 5 (cible 4, convention de l’appli), mesure ${j.mesure}.`,
    j.delta !== null ? `Évolution sur 14 jours : ${j.delta > 0 ? '+' : ''}${fr1(j.delta)}.` : '',
    `${j.tentatives14} réponses sur ${j.jours14} jours ces 14 derniers jours${j.reussite14 === null ? '' : `, ${Math.round(j.reussite14 * 100)} % justes`}.`,
    j.faibles.length ? `Points faibles : ${j.faibles.map((f) => `${f.nom} (${Math.round(f.reussite * 100)} %)`).join(', ')}.` : 'Aucun point faible sous 70 %.',
    j.piege ? `Piège récurrent : ${j.piege.etiquette} (${j.piege.fois} fois en 30 jours).` : '',
    j.action ? `Action proposée : ${j.action.libelle} (${j.action.minutes} min).` : '',
  ]
    .filter(Boolean)
    .join('\n');
  ouvrirJarvis({
    question: `Explique mon niveau en ${j.ref.court} (${j.ref.id}) et dis-moi quoi travailler en priorité cette semaine, concrètement.`,
    contexte: {
      sujet: `ton tableau de préparation, épreuve ${j.ref.court}`,
      faits,
    },
    envoyer: true,
  });
}

export function lancerJauge(j: Jauge): void {
  if (j.action?.cibles[0]) lancerCle(j.action.cibles[0]);
}

/** Toutes les jauges, recalculées quand le carnet change (fin de séance, import, synchronisation). */
export function usePreparation(): {
  jauges: Jauge[];
  jour: ReturnType<typeof aFaireAujourdhui>;
  pret: boolean;
} {
  const { etats, ready } = useCarnet();
  const [journal, setJournal] = useState<Tentative[] | null>(null);
  useEffect(() => {
    if (!ready) return;
    let vivant = true;
    void allSeances().then((ss) => {
      if (vivant) setJournal(ss.filter((s) => s.fin !== null).flatMap((s) => s.tentatives.map(nettoyer)));
    });
    return () => {
      vivant = false;
    };
  }, [ready, etats]);
  return useMemo(() => {
    const today = localDay();
    const dues = MODULES.flatMap((m) => dueRevisions(etats[m], today));
    const jauges = preparation(journal ?? [], dues, today, {
      nomDe: nomCompetence,
      echelonDe: (m, s) => etats[m].skills[s]?.echelon,
      calibrage: CALIBRAGE,
    });
    return { jauges, jour: aFaireAujourdhui(jauges), pret: journal !== null };
  }, [journal, etats]);
}
