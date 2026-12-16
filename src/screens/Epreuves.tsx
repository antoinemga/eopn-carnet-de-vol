import './blanche.css';
// Épreuves : raisonnement, anglais, psychotechnique. Contenu livré par le fil Épreuves (content/epreuves/),
// plus les générateurs de l'appli (suites). Découvrir = leçons par épreuve ; S'entraîner = banques et générateurs.

import { useState } from 'react';
import { SkillChips, SkillTable } from '../components/Skills';
import { UnitesListe, unitesDe } from '../components/Unites';
import { BASES } from '../geo/carte-data';
import { BASES_OUTRE } from '../geo/bases-outre';
import { REGISTRE } from '../content/registry';
import type { TLecon } from '../content/schema';
import { useCarnet } from '../engine/carnet';
import { SUITE_SKILLS, type SuiteSkill } from '../gen/suites';
import { consumeParam, go } from '../lib/router';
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
import { ROTATION_SKILL, ROTATION_SKILLS } from '../gen/rotation';
import { COMPARAISON_SKILL, COMPARAISON_SKILLS } from '../gen/comparaison';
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
          ? 'Chaque série suit ton échelon. Une erreur revient dès le lendemain, puis à intervalles croissants.'
          : 'Une leçon courte par piège : tu prédis, on vérifie, puis tu t’entraînes sur la compétence.'
      }
    >
      <div className="page">
        {quiz ? (
          <>
            <BlancheCarte />
            <Entrainer list={presentes} onRun={setRun} />
          </>
        ) : (
          <Decouvrir list={presentes} onLecon={(id) => setRun({ kind: 'lecon', id })} onTrain={(c) => setRun({ kind: 'banque', c })} />
        )}
      </div>
    </Shell>
  );
}

/** Accès à l'épreuve blanche : les conditions du jour J, correction à la fin. */
function BlancheCarte() {
  return (
    <section className="ep-blanche panel rise d1">
      <div>
        <span className="mono accent">ÉPREUVE BLANCHE · CONDITIONS DU JOUR J</span>
        <h2 className="serif ep-blanche-h">Tout enchaîner, corriger à la fin.</h2>
        <p className="muted">Anglais en entier (150 questions, 55 min), TAMI-C, problèmes du CSSA, culture pour les entretiens. Un chrono par test, pas de retour en arrière.</p>
      </div>
      <button type="button" className="btn" onClick={() => go('blanche')}>
        Choisir une épreuve
        <Icon d={ICON_PATHS.fleche} size={20} width={2} />
      </button>
    </section>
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

// ---------- S'entraîner ----------

function Entrainer({ list, onRun }: { list: typeof EPREUVES; onRun: (r: Run) => void }) {
  const { etats } = useCarnet();
  const all = list.flatMap((e) => [
    ...competencesDe(e.dom).map((c) => ({ id: c.id, name: c.nom })),
    ...(GENERATEURS[e.dom]?.skills ?? []).filter((s) => !REGISTRE.competences.has(s) || nbItems(s) === 0).map((s) => ({ id: s, name: SUITE_SKILLS[s].name })),
    ...(e.dom === 'psychotechnique' ? (Object.keys(CODAGE_SKILLS) as CodageSkill[]).filter((s) => nbItems(s) === 0).map((s) => ({ id: s, name: CODAGE_SKILLS[s].name })) : []),
    ...(e.dom === 'raisonnement' && nbItems(ROTATION_SKILL) === 0 ? [{ id: ROTATION_SKILL, name: ROTATION_SKILLS[ROTATION_SKILL].name }] : []),
    ...(e.dom === 'psychotechnique' && nbItems(COMPARAISON_SKILL) === 0 ? [{ id: COMPARAISON_SKILL, name: COMPARAISON_SKILLS[COMPARAISON_SKILL].name }] : []),
  ]);
  const opts = all.filter((o, i) => all.findIndex((x) => x.id === o.id) === i);
  return (
    <>
      <div className="ep-train">
        {list.map((e, k) => (
          <Lanceur key={e.dom} e={e} k={k} onRun={onRun} />
        ))}
      </div>
      <details className="prep-comp rise d3">
        <summary>
          <span className="cap">Détail par compétence</span>
          <span className="mono faint">Échelon de 1 à 5, banques et générateurs</span>
        </summary>
        <div className="table-wrap">
        <SkillTable
          etat={etats.banque}
          options={opts}
          eopn={(id) => REGISTRE.competences.get(id)?.eopn.join(' · ') ?? SUITE_SKILLS[id as SuiteSkill]?.eopn.join(' · ') ?? CODAGE_SKILLS[id as CodageSkill]?.eopn.join(' · ') ?? COMPARAISON_SKILLS[id]?.eopn.join(' · ') ?? ROTATION_SKILLS[id]?.eopn.join(' · ') ?? ''}
        />
      </div>
      </details>
    </>
  );
}

function Lanceur({ e, k, onRun }: { e: (typeof EPREUVES)[number]; k: number; onRun: (r: Run) => void }) {
  const [skill, setSkill] = useState<string | null>(null);
  const [gen, setGen] = useState<string | null>(null);
  const comps = competencesDe(e.dom);
  const opts = comps.map((c) => ({ id: c.id, name: c.nom }));
  const total = skill ? nbItems(skill) : opts.reduce((s, o) => s + nbItems(o.id), 0);
  const g = GENERATEURS[e.dom];
  return (
    <section className={`launch panel ep-launch rise d${Math.min(k + 1, 4)}`}>
      <span className="mono accent launch-eopn">
        {e.eopn} · {e.cadre}
      </span>
      <h2 className="serif launch-h">{e.titre}</h2>
      {opts.length > 0 && (
        <div className="ep-block">
          <span className="mono muted ep-block-h">BANQUE SOURCÉE · {total} QUESTIONS</span>
          <SkillChips options={opts} value={skill} onChange={setSkill} />
          <div className="launch-row">
            <button type="button" className="btn" onClick={() => onRun({ kind: 'banque', c: skill ? [skill] : opts.map((o) => o.id), n: Math.min(10, total) })}>
              Lancer {Math.min(10, total)} question{Math.min(10, total) > 1 ? 's' : ''}
              <Icon d={ICON_PATHS.fleche} size={20} width={2} />
            </button>
          </div>
        </div>
      )}
      {g && (
        <div className="ep-block ep-gen">
          <span className="mono muted ep-block-h">GÉNÉRATEUR · SÉRIES INFINIES, SANS AMBIGUÏTÉ</span>
          <p className="ep-gen-p">Trouve le terme manquant, puis nomme la règle. Une valeur juste avec une mauvaise règle compte comme une erreur : c’est le hasard, pas la méthode.</p>
          <SkillChips options={g.skills.map((s) => ({ id: s, name: SUITE_SKILLS[s].name }))} value={gen} onChange={setGen} />
          <div className="launch-row">
            <button type="button" className="btn ghost" onClick={() => onRun({ kind: 'suites', s: gen ? [gen as SuiteSkill] : g.skills })}>
              Lancer les suites
              <Icon d={ICON_PATHS.fleche} size={20} width={2} />
            </button>
          </div>
        </div>
      )}
      {e.dom === 'raisonnement' && <MatricesBloc onRun={onRun} />}
      {e.dom === 'raisonnement' && <RotationBloc onRun={onRun} />}
      {e.dom === 'raisonnement' && <PatronsBloc onRun={onRun} />}
      {e.dom === 'psychotechnique' && <CodageBloc onRun={onRun} />}
      {e.dom === 'psychotechnique' && <SalleOpsBloc onRun={onRun} />}
      {e.dom === 'psychotechnique' && <MultitacheBloc onRun={onRun} />}
      {e.dom === 'psychotechnique' && <PalonnierBloc onRun={onRun} />}
      {e.dom === 'psychotechnique' && <PoursuiteBloc onRun={onRun} />}
      <ol className="howto ep-howto">
        {e.methode.map((m) => (
          <li key={m}>{m}</li>
        ))}
      </ol>
    </section>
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

function MatricesBloc({ onRun }: { onRun: (r: Run) => void }) {
  const { etats } = useCarnet();
  const e = Math.floor(etats.banque.skills[MATRICES_SKILL]?.echelon ?? 1);
  return (
    <div className="ep-block ep-gen">
      <span className="mono muted ep-block-h">GÉNÉRATEUR · MATRICES · ÉCH. {e}</span>
      <p className="ep-gen-p">Grille 3×3, dernière case à trouver : forme, nombre, remplissage, orientation, taille, puis superposition de traits. Chaque leurre ne trompe que sur un attribut : la correction dit lequel.</p>
      <div className="launch-row">
        <button type="button" className="btn ghost" onClick={() => onRun({ kind: 'matrices' })}>
          Lancer 10 grilles
          <Icon d={ICON_PATHS.fleche} size={20} width={2} />
        </button>
      </div>
    </div>
  );
}

function PatronsBloc({ onRun }: { onRun: (r: Run) => void }) {
  const { etats } = useCarnet();
  const e = Math.floor(etats.banque.skills[PATRONS_SKILL]?.echelon ?? 1);
  return (
    <div className="ep-block ep-gen">
      <span className="mono muted ep-block-h">GÉNÉRATEUR · PATRONS DE CUBE · ÉCH. {e}</span>
      <p className="ep-gen-p">Faces opposées, patron qui se plie ou non, cube obtenu, puis patron d’un cube donné. Chaque réponse est calculée par pliage, et la correction replie le patron en 3D sous tes yeux.</p>
      <div className="launch-row">
        <button type="button" className="btn ghost" onClick={() => onRun({ kind: 'patrons' })}>
          Lancer 10 patrons
          <Icon d={ICON_PATHS.fleche} size={20} width={2} />
        </button>
      </div>
    </div>
  );
}

function SalleOpsBloc({ onRun }: { onRun: (r: Run) => void }) {
  const { etats } = useCarnet();
  const e = Math.floor(etats.banque.skills[SALLEOPS_SKILL]?.echelon ?? 1);
  return (
    <div className="ep-block ep-gen">
      <span className="mono muted ep-block-h">GÉNÉRATEUR · SALLE D’OPÉRATIONS · ÉCH. {e}</span>
      <p className="ep-gen-p">Une carte de règles, des contacts sur le radar : trouve le prioritaire, puis classe-les tous, exceptions et temps d’arrivée compris. La correction rejoue le tri règle par règle.</p>
      <div className="launch-row">
        <button type="button" className="btn ghost" onClick={() => onRun({ kind: 'salleops' })}>
          Lancer 8 situations
          <Icon d={ICON_PATHS.fleche} size={20} width={2} />
        </button>
      </div>
    </div>
  );
}

function MultitacheBloc({ onRun }: { onRun: (r: Run) => void }) {
  const { etats } = useCarnet();
  const e = Math.floor(etats.banque.skills.multitache?.echelon ?? 1);
  return (
    <div className="ep-block ep-gen">
      <span className="mono muted ep-block-h">GÉNÉRATEUR · POSTE MULTITÂCHE · ÉCH. {e}</span>
      <p className="ep-gen-p">Poursuite, jauges qui dérivent, calculs, et une priorité qui change en cours d’essai : le circuit visuel du pilote. Score composé, une barre par tâche et la courbe de tes derniers essais.</p>
      <div className="launch-row">
        <button type="button" className="btn ghost" onClick={() => onRun({ kind: 'multitache' })}>
          Lancer un essai
          <Icon d={ICON_PATHS.fleche} size={20} width={2} />
        </button>
      </div>
    </div>
  );
}

function PoursuiteBloc({ onRun }: { onRun: (r: Run) => void }) {
  const { etats } = useCarnet();
  const e = Math.floor(etats.banque.skills.poursuite?.echelon ?? 1);
  return (
    <div className="ep-block ep-gen">
      <span className="mono muted ep-block-h">GÉNÉRATEUR · POURSUITE EN DOUBLE TÂCHE · ÉCH. {e}</span>
      <p className="ep-gen-p">Inspiré du SECPIL : 8 essais de 50 s, manche en commande de vitesse, puis bille au palonnier, calcul mental et alarme à ignorer. On mesure ta progression d’un essai à l’autre (environ 8 min).</p>
      <div className="launch-row">
        <button type="button" className="btn ghost" onClick={() => onRun({ kind: 'poursuite' })}>
          Lancer une séance
          <Icon d={ICON_PATHS.fleche} size={20} width={2} />
        </button>
      </div>
    </div>
  );
}

function PalonnierBloc({ onRun }: { onRun: (r: Run) => void }) {
  const { etats } = useCarnet();
  const e = Math.floor(etats.banque.skills.palonnier?.echelon ?? 1);
  return (
    <div className="ep-block ep-gen">
      <span className="mono muted ep-block-h">GÉNÉRATEUR · PALONNIER · ÉCH. {e}</span>
      <p className="ep-gen-p">Bille à droite, pied à droite : 40 signaux en réflexe (pièges de côté, signaux à ignorer), puis 60 s à garder la bille entre les repères malgré la dérive et les rafales. Aux mains (Q et M), le vrai test se passe aux pieds.</p>
      <div className="launch-row">
        <button type="button" className="btn ghost" onClick={() => onRun({ kind: 'palonnier' })}>
          Lancer un essai
          <Icon d={ICON_PATHS.fleche} size={20} width={2} />
        </button>
      </div>
    </div>
  );
}

function RotationBloc({ onRun }: { onRun: (r: Run) => void }) {
  const { etats } = useCarnet();
  const e = Math.floor(etats.banque.skills[ROTATION_SKILL]?.echelon ?? 1);
  return (
    <div className="ep-block ep-gen">
      <span className="mono muted ep-block-h">GÉNÉRATEUR · ROTATION MENTALE · ÉCH. {e}</span>
      <p className="ep-gen-p">La même figure, seulement tournée, ou son miroir ? Formes planes puis assemblages de cubes en 3D. La correction fait tourner le modèle sous tes yeux.</p>
      <div className="launch-row">
        <button type="button" className="btn ghost" onClick={() => onRun({ kind: 'rotation' })}>
          Lancer 10 figures
          <Icon d={ICON_PATHS.fleche} size={20} width={2} />
        </button>
      </div>
    </div>
  );
}

function CodageBloc({ onRun }: { onRun: (r: Run) => void }) {
  const { etats } = useCarnet();
  const [s, setS] = useState<CodageSkill>('codage-symboles');
  const ech = (k: CodageSkill) => Math.floor(etats.banque.skills[k]?.echelon ?? 1);
  return (
    <div className="ep-block ep-gen">
      <span className="mono muted ep-block-h">GÉNÉRATEUR · CODAGE · 90 S</span>
      <p className="ep-gen-p">Traduire le plus de codes possible, sans retour pendant l’effort. Aux échelons 4 et 5, la clé se mémorise puis se cache.</p>
      <div className="chips" role="radiogroup" aria-label="Sprint">
        {(Object.keys(CODAGE_SKILLS) as CodageSkill[]).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={s === k} className={`chip${s === k ? ' on' : ''}`} onClick={() => setS(k)}>
            {k === 'codage-symboles' ? 'Symboles' : 'Mots'} · éch. {ech(k)}
          </button>
        ))}
      </div>
      <div className="launch-row">
        <button type="button" className="btn ghost" onClick={() => onRun({ kind: 'codage', s })}>
          Lancer le sprint
          <Icon d={ICON_PATHS.fleche} size={20} width={2} />
        </button>
      </div>
      <span className="mono muted ep-block-h">GÉNÉRATEUR · BARRAGE · ÉCH. {Math.floor(etats.banque.skills.barrage?.echelon ?? 1)}</span>
      <p className="ep-gen-p">Une planche de 120 à 196 cases : barrer toutes les cibles, aucune de trop. Lettres, miroirs b/d, signes à deux traits, puis une règle.</p>
      <div className="launch-row">
        <button type="button" className="btn ghost" onClick={() => onRun({ kind: 'barrage' })}>
          Lancer une planche
          <Icon d={ICON_PATHS.fleche} size={20} width={2} />
        </button>
      </div>
      <span className="mono muted ep-block-h">GÉNÉRATEUR · COMPARAISON · 60 S · ÉCH. {Math.floor(etats.banque.skills[COMPARAISON_SKILL]?.echelon ?? 1)}</span>
      <p className="ep-gen-p">Immatriculations, indicatifs, fréquences, positions : identiques ou pas ? Sosies O/0 et S/5, inversions, caractère en trop. Aux échelons 4 et 5, compter les différences dans une liste.</p>
      <div className="launch-row">
        <button type="button" className="btn ghost" onClick={() => onRun({ kind: 'comparaison' })}>
          Lancer le sprint
          <Icon d={ICON_PATHS.fleche} size={20} width={2} />
        </button>
      </div>
    </div>
  );
}
