import './blanche.css';
// Épreuves : raisonnement, anglais, psychotechnique. Contenu livré par le fil Épreuves (content/epreuves/),
// plus les générateurs de l'appli (suites). Découvrir = leçons par épreuve ; S'entraîner = banques et générateurs.

import { useState } from 'react';
import { EpreuvesSelecteur } from '../components/EpreuvesSelecteur';
import { UnitesListe, unitesDe } from '../components/Unites';
import { BASES } from '../geo/carte-data';
import { BASES_OUTRE } from '../geo/bases-outre';
import { REGISTRE } from '../content/registry';
import type { TLecon } from '../content/schema';
import { useCarnet } from '../engine/carnet';
import { SUITE_SKILLS, type SuiteSkill } from '../gen/suites';
import { consumeParam } from '../lib/router';
import { Shell } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import { BanqueRun, LeconRun } from './Labo';
import { SuitesRun } from './Suites';
import { CodageRun } from './Codage';
import { BarrageRun } from './Barrage';
import { ComparaisonRun } from './Comparaison';
import { RotationRun } from './Rotation';
import { MatricesRun } from './Matrices';
import { PatronsRun } from './Patrons';
import { SalleOpsRun } from './SalleOps';
import { PalonnierRun } from './PalonnierEp';
import { MultitacheRun } from './Multitache';
import { PoursuiteRun } from './Poursuite';
import { SALLEOPS_SKILL } from '../gen/salleops';
import { PATRONS_SKILL } from '../gen/patrons';
import { MATRICES_SKILL } from '../gen/matrices';
import { ROTATION_SKILL } from '../gen/rotation';
import { COMPARAISON_SKILL } from '../gen/comparaison';
import { CODAGE_SKILLS, type CodageSkill } from '../gen/codage';
import './calcul.css';
import './cockpit.css';
import './epreuves.css';
import './labo.css';

type Dom = 'raisonnement' | 'psychotechnique' | 'anglais' | 'culture-aae' | 'oral';

/** Ce que l'on sait officiellement de chaque épreuve (référentiel EOPN vérifié le 10/12/2026). */
const EPREUVES: { dom: Dom; titre: string; eopn: string; cadre: string; officiel: string; methode: string[] }[] = [
  {
    dom: 'raisonnement',
    titre: 'Raisonnement',
    eopn: 'EOPN-001',
    cadre: 'TAMI-C · PRÉSÉLECTION',
    officiel: 'Le TAMI-C compte six tests. Leur contenu exact n’est pas publié : les exercices ici sont des approximations d’entraînement.',
    methode: ['Écris les écarts avant de deviner.', 'Nomme la relation, puis vérifie-la sur tous les termes.', 'Une réponse qui « marche » sur deux termes seulement est un leurre.'],
  },
  {
    dom: 'psychotechnique',
    titre: 'Psychotechnique',
    eopn: 'EOPN-001',
    cadre: 'TAMI-C · PRÉSÉLECTION',
    officiel: 'Vitesse et exactitude sous chrono. Contenu exact non publié : entraînement par approximation.',
    methode: ['Nomme chaque symbole pour ne plus relire la clé.', 'Garde un rythme régulier plutôt que des pointes.', 'Une erreur coûte plus qu’une case sautée.'],
  },
  {
    dom: 'anglais',
    titre: 'Anglais',
    eopn: 'EOPN-002',
    cadre: 'TEST DE CHAMBÉRY · PRÉSÉLECTION',
    officiel: '150 questions à choix multiple en 55 minutes, soit environ 22 secondes par question.',
    methode: ['Lis la phrase entière avant les choix.', 'Repère le marqueur de temps : since, ago, yet, already.', 'Au-delà de 30 secondes, choisis et avance.'],
  },
  {
    dom: 'culture-aae',
    titre: 'Culture AAE',
    eopn: 'EOPN-020',
    cadre: 'ESCADRONS, GRADES, INSTITUTION · ENTRETIENS',
    officiel: 'Pas d’épreuve écrite dédiée : savoir qui vole où, sur quoi et dans quelle institution nourrit les entretiens de sélection.',
    methode: ['Associe chaque base à ses appareils avant les noms d’escadrons.', 'Retiens les traditions d’un ou deux escadrons qui te parlent.', 'Vérifie la date : les implantations changent.'],
  },
  {
    dom: 'oral',
    titre: 'Entretiens',
    eopn: 'EOPN-017 · 018 · 019',
    cadre: 'CSSA · JURY ET PSYCHOLOGUE',
    officiel: 'Au CSSA de Tours, entretien avec un jury de deux personnels navigants et d’un officier psychologue du CERPAir.',
    methode: ['Réponds à voix haute, jamais dans ta tête.', 'Une idée, un exemple vécu, ce que tu en retiens.', 'Coche honnêtement la grille : c’est elle qui te fait progresser.'],
  },
];

/** Générateurs de l'appli rattachés à une épreuve. */
const GENERATEURS: Partial<Record<Dom, { skills: SuiteSkill[] }>> = {
  raisonnement: { skills: ['suites-nombres', 'suites-lettres'] },
};

const nbItems = (c: string) => [...REGISTRE.items.values()].filter((i) => i.competence === c).length;
const competencesDe = (d: Dom) => [...REGISTRE.competences.values()].filter((c) => c.domaine === d && nbItems(c.id) > 0);
const leconsDe = (d: Dom) => [...REGISTRE.lecons.values()].filter((l) => l.domaine === d).sort((a, b) => a.niveau - b.niveau);

type Run = { kind: 'banque'; c: string[]; n?: number } | { kind: 'suites'; s: SuiteSkill[] } | { kind: 'codage'; s: CodageSkill } | { kind: 'barrage' } | { kind: 'comparaison' } | { kind: 'rotation' } | { kind: 'matrices' } | { kind: 'patrons' } | { kind: 'salleops' } | { kind: 'palonnier' } | { kind: 'multitache' } | { kind: 'poursuite' } | { kind: 'lecon'; id: string };

export function Epreuves() {
  const { mode } = useCarnet();
  const quiz = mode === 'entrainer';
  const [run, setRun] = useState<Run | null>(() => {
    const l = consumeParam('lecon');
    if (l && REGISTRE.lecons.has(l)) return { kind: 'lecon', id: l };
    const t = consumeParam('train');
    if (t && t in SUITE_SKILLS) return { kind: 'suites', s: [t as SuiteSkill] };
    if (t && t in CODAGE_SKILLS) return { kind: 'codage', s: t as CodageSkill };
    if (t === 'barrage') return { kind: 'barrage' };
    if (t === COMPARAISON_SKILL) return { kind: 'comparaison' };
    if (t === ROTATION_SKILL) return { kind: 'rotation' };
    if (t === MATRICES_SKILL) return { kind: 'matrices' };
    if (t === PATRONS_SKILL) return { kind: 'patrons' };
    if (t === 'salle-operations' || t === SALLEOPS_SKILL) return { kind: 'salleops' };
    if (t === 'palonnier') return { kind: 'palonnier' };
    if (t === 'multitache') return { kind: 'multitache' };
    if (t === 'poursuite') return { kind: 'poursuite' };
    if (t && nbItems(t) > 0) return { kind: 'banque', c: [t], n: Math.min(10, nbItems(t)) };
    return null;
  });
  const exit = () => setRun(null);
  if (run?.kind === 'banque') return <BanqueRun competences={run.c} budget={run.n ?? 10} route="epreuves" onExit={exit} />;
  if (run?.kind === 'suites') return <SuitesRun skills={run.s} route="epreuves" onExit={exit} />;
  if (run?.kind === 'codage') return <CodageRun skill={run.s} route="epreuves" onExit={exit} />;
  if (run?.kind === 'barrage') return <BarrageRun route="epreuves" onExit={exit} />;
  if (run?.kind === 'comparaison') return <ComparaisonRun route="epreuves" onExit={exit} />;
  if (run?.kind === 'rotation') return <RotationRun route="epreuves" onExit={exit} />;
  if (run?.kind === 'matrices') return <MatricesRun route="epreuves" onExit={exit} />;
  if (run?.kind === 'patrons') return <PatronsRun route="epreuves" onExit={exit} />;
  if (run?.kind === 'salleops') return <SalleOpsRun route="epreuves" onExit={exit} />;
  if (run?.kind === 'palonnier') return <PalonnierRun route="epreuves" onExit={exit} />;
  if (run?.kind === 'multitache') return <MultitacheRun route="epreuves" onExit={exit} />;
  if (run?.kind === 'poursuite') return <PoursuiteRun route="epreuves" onExit={exit} />;
  if (run?.kind === 'lecon') return <LeconRun id={run.id} route="epreuves" onExit={exit} />;
  const presentes = EPREUVES.filter((e) => leconsDe(e.dom).length > 0 || competencesDe(e.dom).length > 0 || GENERATEURS[e.dom] || (e.dom === 'culture-aae' && REGISTRE.unites.size > 0));
  return (
    <Shell
      route="epreuves"
      hint={
        quiz
          ? 'Choisis une épreuve : sa jauge, ses leçons et tous les exercices qui l’entraînent. Chaque série suit ton échelon.'
          : 'Une leçon courte par piège : tu prédis, on vérifie, puis tu t’entraînes sur la compétence.'
      }
    >
      {quiz ? (
        <EpreuvesSelecteur onLecon={(id) => setRun({ kind: 'lecon', id })} />
      ) : (
        <div className="page">
          <Decouvrir list={presentes} onLecon={(id) => setRun({ kind: 'lecon', id })} onTrain={(c) => setRun({ kind: 'banque', c })} />
        </div>
      )}
    </Shell>
  );
}

// ---------- Découvrir ----------

function Decouvrir({ list, onLecon, onTrain }: { list: typeof EPREUVES; onLecon: (id: string) => void; onTrain: (c: string[]) => void }) {
  return (
    <>
      {list.map((e, k) => {
        const lecons = leconsDe(e.dom);
        return (
          <section key={e.dom} className={`ep-dossier rise d${Math.min(k + 1, 4)}`}>
            <header className="ep-head">
              <span className="serif ep-num">{String(k + 1).padStart(2, '0')}</span>
              <div className="ep-head-t">
                <span className="mono accent ep-cadre">
                  {e.eopn} · {e.cadre}
                </span>
                <h2 className="serif ep-h">{e.titre}</h2>
              </div>
              <p className="ep-officiel">{e.officiel}</p>
            </header>
            {lecons.length > 0 ? (
              <div className="labo-grid">
                {lecons.map((l) => (
                  <LeconCard key={l.id} l={l} onOpen={() => onLecon(l.id)} onTrain={l.competences.some((c) => nbItems(c) > 0) ? () => onTrain(l.competences.filter((c) => nbItems(c) > 0)) : undefined} />
                ))}
              </div>
            ) : null}
            {e.dom === 'culture-aae' && <QuiVoleOu />}
            {lecons.length === 0 && e.dom !== 'culture-aae' && (
              <p className="mono muted ep-vide">LEÇONS EN PRÉPARATION · L’ENTRAÎNEMENT EST DÉJÀ OUVERT</p>
            )}
          </section>
        );
      })}
    </>
  );
}

function LeconCard({ l, onOpen, onTrain }: { l: TLecon; onOpen: () => void; onTrain?: () => void }) {
  return (
    <div className="labo-card panel ep-lecon">
      <span className="mono accent">
        NIVEAU {l.niveau} · {l.dureeMin} MIN · {l.etapes.length} ÉTAPES
      </span>
      <button type="button" className="ep-lecon-open lock-hover" onClick={onOpen}>
        <span className="serif labo-t">{l.titre}</span>
      </button>
      <ul className="ep-obj">
        {l.objectifs.map((o) => (
          <li key={o}>{o}</li>
        ))}
      </ul>
      <div className="ep-lecon-row">
        <button type="button" className="btn small ep-btn" onClick={onOpen}>
          Ouvrir la leçon
          <Icon d={ICON_PATHS.fleche} size={16} width={2} />
        </button>
        {onTrain && (
          <button type="button" className="ep-link mono" onClick={onTrain}>
            S’ENTRAÎNER ENSUITE
          </button>
        )}
      </div>
    </div>
  );
}

// ---------- Qui vole où : unités par base ----------

function QuiVoleOu() {
  const [ouvert, setOuvert] = useState(false);
  const metro = BASES.filter((b) => unitesDe(b.id).length > 0).sort((a, b) => unitesDe(b.id).length - unitesDe(a.id).length || a.num.localeCompare(b.num));
  const outre = BASES_OUTRE.filter((b) => unitesDe(b.id).length > 0);
  const cartes = [
    ...metro.map((b) => ({ id: b.id, num: b.num, nom: b.nom, lieu: 'MÉTROPOLE' })),
    ...outre.map((b) => ({ id: b.id, num: b.num, nom: b.nom, lieu: `HORS MÉTROPOLE · ${b.pays.toUpperCase()}` })),
  ];
  const vus = ouvert ? cartes : cartes.slice(0, 6);
  return (
    <div className="qvo">
      <div className="qvo-head">
        <span className="mono accent ep-block-h">QUI VOLE OÙ · {[...REGISTRE.unites.values()].filter((u) => (u.etat ?? 'actif') === 'actif').length} UNITÉS ACTIVES SOURCÉES</span>
        <span className="mono muted ep-block-h">LES BASES SONT AUSSI SUR LA PLANCHE 04 CARTE</span>
      </div>
      <div className="qvo-grid">
        {vus.map((b) => (
          <section key={b.id} className={`panel qvo-base${b.lieu !== 'MÉTROPOLE' ? ' outre' : ''}`}>
            <span className="mono muted qvo-lieu">{b.lieu}</span>
            <h3 className="qvo-h">
              <span className="serif qvo-num">BA {b.num}</span> <span className="qvo-nom">{b.nom}</span>
            </h3>
            <UnitesListe base={b.id} detail={false} />
          </section>
        ))}
      </div>
      {cartes.length > 6 && (
        <button type="button" className="ep-link mono qvo-more" onClick={() => setOuvert(!ouvert)}>
          {ouvert ? 'RÉDUIRE' : `VOIR LES ${cartes.length} BASES`}
        </button>
      )}
    </div>
  );
}
