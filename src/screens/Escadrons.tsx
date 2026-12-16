// Planche Escadres et escadrons. Contenu : content/escadrons/ (fil 09) ; design : révision S-3 du fil Design.
// Découvrir : carte des bases, organigramme qui s'éclate, chronologie 2022 → aujourd'hui, fiche « lire le nom », leçons.
// S'entraîner : Qui suis-je ?, Lire une désignation, Reconstituer l'ordre de bataille, Replacer sur la frise, banque.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConfidencePicker, Verdict } from '../../design/stark/components';
import { signal } from '../../design/stark/feedback';
import { SkillTable } from '../components/Skills';
import { Chronologie, CarteUnites } from '../components/escadrons/Carte';
import { FrisePlacer } from '../components/escadrons/Frise';
import { OrgaDecouvrir, OrgaReconstituer } from '../components/escadrons/Organigramme';
import { UNITES, UniteFiche, nomAv } from '../components/escadrons/fiche';
import '../components/escadrons/escadrons.css';
import { REGISTRE } from '../content/registry';
import type { TUnite } from '../content/schema';
import { useCarnet } from '../engine/carnet';
import { marquer } from '../engine/decouverte';
import { Picker } from '../engine/mission';
import { dueRevisions } from '../engine/state';
import type { Confiance } from '../engine/types';
import { actif, DESIGNATION_SKILL, ESC_EOPN, estEscadre, makeDesig, nomBase, makeQsj, pointsQsj, QSJ_SKILL, type DesigItem, type QsjItem } from '../gen/escadrons';
import { localDay } from '../lib/day';
import { newSeed } from '../lib/rng';
import { consumeParam, go, type Route } from '../lib/router';
import { Shell, SectionHead } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import { BanqueRun, LeconRun } from './Labo';
import { PerimeRun } from './Perime';
import { SiglesRun } from './Sigles';
import { ParcoursRun } from './Parcours';
import { SIGLES_SKILL } from '../gen/sigles';
import './calcul.css';
import './comparaison.css';
import './labo.css';
import './vol.css';

const ROUTE: Route = 'escadrons';
const COMPETENCES = ['esc-ordre-de-bataille', 'esc-organisation', 'esc-traditions', 'esc-actualite', 'esc-mission', 'esc-parcours'];
const LECONS = () => [...REGISTRE.lecons.values()].filter((l) => l.id.startsWith('lecon-esc-'));

type Run = { k: 'qsj' } | { k: 'desig' } | { k: 'perime' } | { k: 'sigles' } | { k: 'parcours' } | { k: 'orga'; types: TUnite['type'][]; base?: string } | { k: 'frise' } | { k: 'banque'; competences: string[] };

export function Escadrons() {
  const { mode, setMode } = useCarnet();
  const [lecon, setLecon] = useState<string | null>(() => {
    const l = consumeParam('lecon');
    return l && REGISTRE.lecons.has(l) ? l : null;
  });
  const [run, setRun] = useState<Run | null>(() => {
    const t = consumeParam('train');
    return t === 'perime' ? { k: 'perime' } : t === 'sigles' ? { k: 'sigles' } : t === 'parcours' ? { k: 'parcours' } : t === 'qsj' ? { k: 'qsj' } : t === 'desig' ? { k: 'desig' } : t === 'frise' ? { k: 'frise' } : t === 'orga' ? { k: 'orga', types: ['chasse'] } : t === 'orga-cognac' ? { k: 'orga', types: [], base: 'ba709' } : null;
  });
  const [unite, setUnite] = useState<string | null>(() => {
    const u = consumeParam('unite');
    return u && REGISTRE.unites.has(u) ? u : 'ec-2-4-la-fayette';
  });
  useEffect(() => {
    if (unite && /[?&]unite=/.test(location.hash) && mode !== 'decouvrir') setMode('decouvrir');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (lecon) return <LeconRun id={lecon} route={ROUTE} onExit={() => setLecon(null)} />;
  if (run?.k === 'banque') return <BanqueRun competences={run.competences} route={ROUTE} onExit={() => setRun(null)} />;
  if (run?.k === 'qsj') return <QsjRun onExit={() => setRun(null)} />;
  if (run?.k === 'perime') return <PerimeRun onExit={() => setRun(null)} />;
  if (run?.k === 'sigles') return <SiglesRun onExit={() => setRun(null)} />;
  if (run?.k === 'parcours') return <ParcoursRun onExit={() => setRun(null)} />;
  if (run?.k === 'desig') return <DesigRun onExit={() => setRun(null)} />;
  if (run?.k === 'orga') return <OrgaRun types={run.types} base={run.base} onExit={() => setRun(null)} />;
  if (run?.k === 'frise') return <FriseRun onExit={() => setRun(null)} />;
  const quiz = mode === 'entrainer';
  return (
    <Shell
      route={ROUTE}
      hint={
        quiz
          ? 'Indices, désignations, ordre de bataille, dates : chaque réponse vient des fiches sourcées des unités.'
          : 'Touche une base, une escadre ou un événement : la fiche de l’unité s’ouvre à droite, chaque fait avec sa source.'
      }
    >
      {quiz ? <Entrainer onRun={setRun} /> : <Decouvrir unite={unite} setUnite={setUnite} onLecon={setLecon} />}
    </Shell>
  );
}

// ---------- Découvrir ----------

type Vue = 'carte' | 'organigramme' | 'chronologie';
const VUES: { id: Vue; label: string; k: string }[] = [
  { id: 'carte', label: 'Carte des bases', k: 'OÙ' },
  { id: 'organigramme', label: 'Organigramme', k: 'QUI DÉPEND DE QUI' },
  { id: 'chronologie', label: 'Depuis 2022', k: 'CE QUI A BOUGÉ' },
];

function Decouvrir({ unite, setUnite, onLecon }: { unite: string | null; setUnite: (id: string) => void; onLecon: (id: string) => void }) {
  const [vue, setVue] = useState<Vue>('carte');
  const [sommeil, setSommeil] = useState(false);
  const u = unite ? REGISTRE.unites.get(unite) : undefined;
  const actives = UNITES.filter(actif);
  const nEscadres = actives.filter(estEscadre).length;
  const nUnites = actives.length - nEscadres;
  const nBases = new Set(actives.map((x) => x.base)).size;
  // Fiche regardée 8 s = unité découverte.
  useEffect(() => {
    if (!unite) return;
    const t = window.setTimeout(() => marquer(`unite:${unite}`, 'lu'), 8000);
    return () => window.clearTimeout(t);
  }, [unite]);
  const choisir = (id: string) => {
    setUnite(id);
    // au téléphone, la fiche est sous la vue : on la fait venir
    if (window.innerWidth < 1000) requestAnimationFrame(() => document.querySelector('.ob-side')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  return (
    <div className="page ob-page">
      <div className="ob-top rise">
        <div className="ob-stats">
          <div>
            <span className="serif ob-big">{nEscadres}</span>
            <span className="cap faint">escadres</span>
          </div>
          <div>
            <span className="serif ob-big">{nUnites}</span>
            <span className="cap faint">escadrons et unités</span>
          </div>
          <div>
            <span className="serif ob-big">{nBases}</span>
            <span className="cap faint">bases</span>
          </div>
        </div>
        <div className="ob-vues" role="tablist" aria-label="Vue">
          {VUES.map((v) => (
            <button key={v.id} type="button" role="tab" aria-selected={vue === v.id} className={`ob-vue${vue === v.id ? ' on' : ''}`} onClick={() => (setVue(v.id), signal('projeter'))}>
              <span className="mono faint">{v.k}</span>
              <span>{v.label}</span>
            </button>
          ))}
        </div>
        {vue !== 'chronologie' && (
          <label className="ob-aide mono">
            <input type="checkbox" checked={sommeil} onChange={(e) => setSommeil(e.target.checked)} /> UNITÉS EN SOMMEIL
          </label>
        )}
      </div>
      <div className="ob-grid">
        <section className="ob-main" key={vue}>
          {vue === 'carte' && <CarteUnites sommeil={sommeil} selected={unite} onSelect={choisir} />}
          {vue === 'organigramme' && <OrgaDecouvrir sommeil={sommeil} selected={unite} onSelect={choisir} />}
          {vue === 'chronologie' && <Chronologie onSelect={choisir} />}
        </section>
        <aside className="ob-side">{u ? <UniteFiche u={u} onSelect={choisir} key={u.id} /> : null}</aside>
      </div>
      <SectionHead title="Leçons" caption={`${LECONS().length} leçons · fil Escadres et escadrons`} />
      <div className="labo-grid ob-lecons">
        {LECONS().map((l) => (
          <button key={l.id} type="button" className="labo-card panel lock-hover" onClick={() => onLecon(l.id)}>
            <span className="mono accent">
              {l.dureeMin} MIN · {l.eopn.join(' · ')}
            </span>
            <span className="serif labo-t">{l.titre}</span>
            <span className="mono muted">{l.objectifs[0]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------- S'entraîner ----------

function Entrainer({ onRun }: { onRun: (r: Run) => void }) {
  const { etats } = useCarnet();
  const count = (c: string) => [...REGISTRE.items.values()].filter((i) => i.competence === c).length;
  const opts = COMPETENCES.filter((c) => REGISTRE.competences.has(c)).map((c) => ({ id: c, name: REGISTRE.competences.get(c)!.nom }));
  const [familles, setFamilles] = useState<'chasse' | 'transport'>('chasse');
  const nItems = COMPETENCES.reduce((s, c) => s + count(c), 0);
  return (
    <div className="page">
      <div className="ob-train-grid">
        <section className="launch panel rise d1 ob-launch">
          <span className="mono accent launch-eopn">GÉNÉRÉ · ADAPTATIF · {QSJ_SKILL.toUpperCase()}</span>
          <h2 className="serif launch-h">Qui suis-je ?</h2>
          <p className="launch-p">Cinq indices, du plus rare au plus évident : une escadrille, une date, une base. Moins tu en ouvres, plus tu marques. Une erreur coûte un indice, deux perdent l’unité.</p>
          <div className="launch-row">
            <button type="button" className="btn" onClick={() => onRun({ k: 'qsj' })}>
              8 unités
              <Icon d={ICON_PATHS.fleche} size={20} width={2} />
            </button>
          </div>
        </section>
        <section className="launch panel rise d1 ob-launch">
          <span className="mono accent launch-eopn">GÉNÉRÉ · ADAPTATIF · {DESIGNATION_SKILL.toUpperCase()}</span>
          <h2 className="serif launch-h">Lire une désignation</h2>
          <p className="launch-p">EC 2/4, ET 2/64, EH 1/67 : décoder le sigle, le rang, l’escadre et la base, puis composer la désignation et sa forme administrative (02.064).</p>
          <div className="launch-row">
            <button type="button" className="btn" onClick={() => onRun({ k: 'desig' })}>
              10 désignations
              <Icon d={ICON_PATHS.fleche} size={20} width={2} />
            </button>
          </div>
        </section>
        <section className="launch panel rise d1 ob-launch">
          <span className="mono accent launch-eopn">CARTE · ESC-PARCOURS</span>
          <h2 className="serif launch-h">Trace ton parcours</h2>
          <p className="launch-p">Transport, chasse, navigatrice de Rafale : touche les bases dans l’ordre, de Salon à l’escadron. Chaque étape s’ouvre (avion, unité), puis place le macaron et récite le parcours en 15 secondes.</p>
          <div className="launch-row">
            <button type="button" className="btn" onClick={() => onRun({ k: 'parcours' })}>
              3 parcours
              <Icon d={ICON_PATHS.fleche} size={20} width={2} />
            </button>
          </div>
        </section>
        <section className="launch panel rise d1 ob-launch">
          <span className="mono accent launch-eopn">GÉNÉRÉ · CHRONOMÉTRÉ · {SIGLES_SKILL.toUpperCase()}</span>
          <h2 className="serif launch-h">Décodeur de sigles</h2>
          <p className="launch-p">ERVTS, EDCA, CIEH : un mot sous chaque lettre, validé lettre par lettre, puis le développement et une unité d’exemple. Dix sigles contre la montre.</p>
          <div className="launch-row">
            <button type="button" className="btn" onClick={() => onRun({ k: 'sigles' })}>
              10 sigles
              <Icon d={ICON_PATHS.fleche} size={20} width={2} />
            </button>
          </div>
        </section>
        <section className="launch panel rise d2 ob-launch">
          <span className="mono accent launch-eopn">ORDRE DE BATAILLE · ESC-ORDRE-DE-BATAILLE</span>
          <h2 className="serif launch-h">Reconstituer les escadres</h2>
          <p className="launch-p">Range chaque escadron actif sous son escadre, ou dans « sans escadre ». Les jetons montrent le nom de tradition : le numéro est une aide que tu peux afficher.</p>
          <div className="va-fams">
            <button type="button" className={`va-fam${familles === 'chasse' ? ' on' : ''}`} onClick={() => setFamilles('chasse')}>
              Chasse
            </button>
            <button type="button" className={`va-fam${familles === 'transport' ? ' on' : ''}`} onClick={() => setFamilles('transport')}>
              Transport et ravitaillement
            </button>
          </div>
          <div className="launch-row">
            <button type="button" className="btn" onClick={() => onRun({ k: 'orga', types: familles === 'chasse' ? ['chasse'] : ['transport', 'ravitaillement'] })}>
              Reconstituer
              <Icon d={ICON_PATHS.fleche} size={20} width={2} />
            </button>
            <button type="button" className="btn ghost" onClick={() => onRun({ k: 'orga', types: [], base: 'ba709' })}>
              Variante : une base, Cognac
            </button>
          </div>
        </section>
        <section className="launch panel rise d2 ob-launch">
          <span className="mono accent launch-eopn">« VOTRE INFO DATE DE QUAND ? » · ESC-ACTUALITE</span>
          <h2 className="serif launch-h">Vrai ou périmé ?</h2>
          <p className="launch-p">Une fiche de révision datée, une affirmation : encore à jour, ou périmée par un changement officiel ? La frise se déroule jusqu’à aujourd’hui et montre ce qui a changé, avec sa source.</p>
          <div className="launch-row">
            <button type="button" className="btn" onClick={() => onRun({ k: 'perime' })}>
              8 fiches
              <Icon d={ICON_PATHS.fleche} size={20} width={2} />
            </button>
          </div>
        </section>
        <section className="launch panel rise d2 ob-launch">
          <span className="mono accent launch-eopn">DEPUIS 2022 · ESC-ACTUALITE</span>
          <h2 className="serif launch-h">Replacer sur la frise</h2>
          <p className="launch-p">Six événements datés et sourcés : créations, mises en sommeil, changements de code. Place-les à la bonne date ; l’écart s’affiche en mois.</p>
          <div className="launch-row">
            <button type="button" className="btn" onClick={() => onRun({ k: 'frise' })}>
              6 événements
              <Icon d={ICON_PATHS.fleche} size={20} width={2} />
            </button>
          </div>
        </section>
        <section className="launch panel rise d3 ob-launch ob-launch-large">
          <span className="mono accent launch-eopn">BANQUE · EOPN-020 · EOPN-017</span>
          <h2 className="serif launch-h">Questions du fil Escadres</h2>
          <p className="launch-p">Organisation, ordre de bataille, traditions, actualité, composer une mission : QCM, cartes, associations, avec la correction sourcée.</p>
          <div className="launch-row">
            <button type="button" className="btn" onClick={() => onRun({ k: 'banque', competences: COMPETENCES })}>
              Lancer
              <Icon d={ICON_PATHS.fleche} size={20} width={2} />
            </button>
            <span className="mono muted">{nItems} QUESTIONS</span>
          </div>
        </section>
      </div>
      <details className="prep-comp rise d3">
        <summary>
          <span className="cap">Détail par compétence</span>
          <span className="mono faint">Échelon de 1 à 5</span>
        </summary>
        <div className="table-wrap">
        <SkillTable etat={etats.banque} options={opts} eopn={(id) => REGISTRE.competences.get(id)?.eopn.join(' · ') ?? ''} />
      </div>
      </details>
    </div>
  );
}

// ---------- Cadre commun des exercices ----------

function useRun(onExit: () => void) {
  const { startSeance, closeSeance } = useCarnet();
  const started = useRef(false);
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      startSeance('libre');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return async () => {
    const s = await closeSeance();
    if (s) go('debrief');
    else onExit();
  };
}

function RunHead({ label, n, total, onFin }: { label: string; n?: number; total?: number; onFin: () => void }) {
  return (
    <div className="route">
      <button type="button" className="route-abort" aria-label="Terminer" onClick={onFin}>
        <Icon d={ICON_PATHS.retour} size={16} />
        <span>Terminer</span>
      </button>
      <span className="mono accent wp-free">{label}</span>
      {total !== undefined && (
        <span className="mono route-count">
          {Math.min((n ?? 0) + 1, total)}/{total}
        </span>
      )}
    </div>
  );
}

// ---------- Qui suis-je ? ----------

const RUBRIQUE: Record<string, string> = { escadrille: 'ESCADRILLE', histoire: 'HISTOIRE', recent: 'RÉCENT', base: 'BASE ET APPAREILS', numero: 'NUMÉRO' };

function QsjRun({ onExit, budget = 8 }: { onExit: () => void; budget?: number }) {
  const { etats, record } = useCarnet();
  const fin = useRun(onExit);
  const picker = useMemo(
    () => new Picker<string>(etats.banque, [QSJ_SKILL], dueRevisions(etats.banque, localDay()).filter((r) => r.itemKey.startsWith('esc-qui-suis-je:'))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const tirer = useCallback(() => {
    const p = picker.next();
    const force = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('ech')) : 0;
    return { it: makeQsj(UNITES, force || p.echelon, p.seed, nomAv), review: p.review };
  }, [picker]);
  const [cur, setCur] = useState(tirer);
  const [n, setN] = useState(0);
  const [score, setScore] = useState(0);
  return (
    <Shell route={ROUTE} focus>
      <div className="vol labo-run">
        <RunHead label={`QUI SUIS-JE ? · ${score} PTS`} n={n} total={budget} onFin={fin} />
        <QsjQuestion
          key={cur.it.key + n}
          it={cur.it}
          review={cur.review}
          onAnswer={(trouve, vus, reponse, ms, conf) => {
            setScore((s) => s + pointsQsj(vus, trouve));
            record({ module: 'banque', skill: QSJ_SKILL, itemKey: cur.it.key, eopn: ESC_EOPN, format: 'qcm', echelon: cur.it.echelon, seed: cur.it.seed, reponse, resultat: trouve ? 'juste' : 'faux', tempsMs: ms, revision: cur.review, confiance: conf, ecart: vus });
            picker.update(QSJ_SKILL, trouve && vus <= 3, cur.review);
          }}
          onNext={() => {
            if (n + 1 >= budget) void fin();
            else (setN(n + 1), setCur(tirer()));
          }}
          last={n + 1 >= budget}
        />
      </div>
    </Shell>
  );
}

function QsjQuestion({ it, review, onAnswer, onNext, last }: { it: QsjItem; review: boolean; onAnswer: (trouve: boolean, vus: number, reponse: string, ms: number, conf: Confiance) => void; onNext: () => void; last: boolean }) {
  const [vus, setVus] = useState(1);
  const [fautes, setFautes] = useState<string[]>([]);
  const [conf, setConf] = useState<Confiance | null>(null);
  const [issue, setIssue] = useState<'trouve' | 'perdu' | null>(null);
  const t0 = useRef(performance.now());
  const total = it.indices.length;
  const repondre = (id: string) => {
    if (!conf || issue) return;
    if (id === it.u.id) {
      setIssue('trouve');
      signal('juste');
      onAnswer(true, vus, [...fautes, id].join(','), Math.round(performance.now() - t0.current), conf);
      return;
    }
    signal('faux');
    const f = [...fautes, id];
    setFautes(f);
    if (f.length >= 2 || vus >= total) {
      setIssue('perdu');
      setVus(total);
      onAnswer(false, vus, f.join(','), Math.round(performance.now() - t0.current), conf);
    } else setVus((v) => Math.min(total, v + 1));
  };
  const pts = pointsQsj(vus, true);
  return (
    <div className="ob-qsj">
      <div className="ob-qsj-q">
        <span className="mono accent">
          ÉCHELON {it.echelon}
          {review ? ' · REVANCHE' : ''} · {issue ? (issue === 'trouve' ? `+${pts} POINTS` : '0 POINT') : `${pts} POINT${pts > 1 ? 'S' : ''} EN JEU`}
        </span>
        <h2 className="serif ob-qsj-h">Qui suis-je ?</h2>
        <ol className="ob-indices">
          {it.indices.map((ind, k) => (
            <li key={k} className={k < vus ? 'on' : ''}>
              <span className="mono ob-ind-k">{k < vus ? RUBRIQUE[ind.rubrique] : `INDICE ${k + 1}`}</span>
              <span className="ob-ind-t">{k < vus ? ind.texte : 'Verrouillé'}</span>
            </li>
          ))}
        </ol>
        {!issue && vus < total && (
          <button type="button" className="btn ghost" onClick={() => (setVus((v) => v + 1), signal('tick'))}>
            Indice suivant · −1 point
          </button>
        )}
      </div>
      <div className="ob-qsj-r">
        {!issue && <ConfidencePicker value={conf} onChange={setConf} />}
        <div className="ob-choix" role="group" aria-label="Réponses">
          {it.choix.map((c) => {
            const etat = issue && c.id === it.u.id ? ' ok' : fautes.includes(c.id) ? ' bad' : '';
            return (
              <button key={c.id} type="button" className={`ob-choix-b${etat}`} disabled={!conf || !!issue || fautes.includes(c.id)} onClick={() => repondre(c.id)}>
                <span className="serif">{c.designation}</span>
                <span className="mono faint">{c.appareils.map(nomAv).join(' · ') || ' '}</span>
              </button>
            );
          })}
        </div>
        {!conf && !issue && <p className="mono faint ob-hint">DÉCLARE TA CONFIANCE POUR RÉPONDRE</p>}
        {issue && (
          <>
            <Verdict
              issue={issue === 'trouve' ? 'juste' : 'faux'}
              attendu={it.u.designation}
              ecart={issue === 'trouve' ? `Trouvé au ${vus === 1 ? '1er' : `${vus}e`} indice` : fautes.length >= 2 ? 'Deux erreurs : unité perdue' : 'Indices épuisés'}
              pourquoi="Chaque indice est rangé ci-dessous dans la fiche de l’unité : relis la rubrique surlignée."
              actions={
                <button type="button" className="btn" onClick={onNext}>
                  {last ? 'Terminer' : 'Unité suivante'}
                </button>
              }
            />
            <UniteFiche u={it.u} surligne={new Set(it.indices.slice(0, vus).map((i) => i.rubrique))} />
          </>
        )}
      </div>
    </div>
  );
}

// ---------- Lire une désignation ----------

function DesigRun({ onExit, budget = 10 }: { onExit: () => void; budget?: number }) {
  const { etats, record } = useCarnet();
  const fin = useRun(onExit);
  const picker = useMemo(
    () => new Picker<string>(etats.banque, [DESIGNATION_SKILL], dueRevisions(etats.banque, localDay()).filter((r) => r.itemKey.startsWith('esc-designation:'))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const tirer = useCallback(() => {
    const p = picker.next();
    const force = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('ech')) : 0;
    return { it: makeDesig(UNITES, force || p.echelon, p.seed), review: p.review };
  }, [picker]);
  const [cur, setCur] = useState(tirer);
  const [n, setN] = useState(0);
  return (
    <Shell route={ROUTE} focus>
      <div className="vol labo-run">
        <RunHead label="LIRE UNE DÉSIGNATION" n={n} total={budget} onFin={fin} />
        <DesigQuestion
          key={cur.it.key + n}
          it={cur.it}
          review={cur.review}
          onAnswer={(ok, reponse, ms, conf, piege) => {
            record({ module: 'banque', skill: DESIGNATION_SKILL, itemKey: cur.it.key, eopn: ESC_EOPN, format: cur.it.choix ? 'qcm' : cur.it.admin ? 'saisie' : 'ordre', echelon: cur.it.echelon, seed: cur.it.seed, reponse, resultat: ok ? 'juste' : 'faux', tempsMs: ms, revision: cur.review, confiance: conf, ...(piege ? { piege } : {}) });
            picker.update(DESIGNATION_SKILL, ok, cur.review);
          }}
          onNext={() => {
            if (n + 1 >= budget) void fin();
            else (setN(n + 1), setCur(tirer()));
          }}
          last={n + 1 >= budget}
        />
      </div>
    </Shell>
  );
}

function DesigQuestion({ it, review, onAnswer, onNext, last }: { it: DesigItem; review: boolean; onAnswer: (ok: boolean, reponse: string, ms: number, conf: Confiance, piege?: string) => void; onNext: () => void; last: boolean }) {
  const [conf, setConf] = useState<Confiance | null>(null);
  const [choix, setChoix] = useState<number | null>(null);
  const [suite, setSuite] = useState<number[]>([]);
  const [admin, setAdmin] = useState('');
  const [res, setRes] = useState<{ ok: boolean; piege?: string; pourquoi?: string } | null>(null);
  const t0 = useRef(performance.now());
  const pret = it.choix ? choix !== null : it.tuiles ? suite.length === it.attendu!.length : admin.trim().length > 0;
  const valider = () => {
    if (!conf || !pret || res) return;
    let ok = false;
    let piege: string | undefined;
    let pourquoi: string | undefined;
    let reponse = '';
    if (it.choix) {
      const c = it.choix[choix!];
      ok = c.juste;
      piege = c.piege;
      pourquoi = c.pourquoi;
      reponse = c.texte;
    } else if (it.tuiles) {
      const r = suite.map((i) => it.tuiles![i]);
      reponse = r.join(' ');
      ok = r.join('|') === it.attendu!.join('|');
      if (!ok && r[1] === it.attendu![3] && r[3] === it.attendu![1]) piege = 'inversion-numero';
    } else {
      reponse = admin.trim();
      ok = reponse.replace(/\s/g, '') === it.admin;
    }
    setRes({ ok, piege, pourquoi });
    signal(ok ? 'juste' : 'faux');
    onAnswer(ok, reponse, Math.round(performance.now() - t0.current), conf, piege);
  };
  const attendu = it.choix ? it.choix.find((c) => c.juste)!.texte : it.attendu ? it.u.designation : it.admin!;
  return (
    <div className="ob-desig">
      <span className="mono accent">
        ÉCHELON {it.echelon}
        {review ? ' · REVANCHE' : ''} · {it.sens === 'composer' ? 'COMPOSER' : it.sens === 'admin' ? 'FORME ADMINISTRATIVE' : 'DÉCODER'}
      </span>
      <h2 className="serif ob-desig-q">{it.enonce}</h2>
      {it.choix && (
        <div className="ob-choix" role="radiogroup">
          {it.choix.map((c, i) => (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={choix === i}
              className={`ob-choix-b${choix === i ? ' sel' : ''}${res ? (c.juste ? ' ok' : choix === i ? ' bad' : '') : ''}`}
              disabled={!!res}
              onClick={() => (setChoix(i), signal('tick'))}
            >
              <span>{c.texte}</span>
            </button>
          ))}
        </div>
      )}
      {it.tuiles && (
        <>
          <div className="ob-compo" aria-label="Ta désignation">
            {it.attendu!.map((_, k) => (
              <button key={k} type="button" className={`ob-slot${suite[k] !== undefined ? ' plein' : ''}`} disabled={!!res || suite[k] === undefined} onClick={() => setSuite((s) => s.slice(0, k))}>
                {suite[k] !== undefined ? it.tuiles![suite[k]] : '·'}
              </button>
            ))}
          </div>
          <div className="ob-tuiles">
            {it.tuiles.map((t, i) => (
              <button key={i} type="button" className="ob-tuile" disabled={!!res || suite.includes(i) || suite.length >= it.attendu!.length} onClick={() => (setSuite((s) => [...s, i]), signal('tick'))}>
                {t}
              </button>
            ))}
          </div>
        </>
      )}
      {it.admin && (
        <input className="ob-admin mono" inputMode="decimal" placeholder="00.000" value={admin} onChange={(e) => setAdmin(e.target.value)} disabled={!!res} onKeyDown={(e) => e.key === 'Enter' && valider()} aria-label="Forme administrative" />
      )}
      {!res && (
        <div className="ob-check">
          <ConfidencePicker value={conf} onChange={setConf} />
          <button type="button" className="btn" disabled={!conf || !pret} onClick={valider}>
            Valider
          </button>
        </div>
      )}
      {res && (
        <Verdict
          issue={res.ok ? 'juste' : 'faux'}
          attendu={attendu}
          ecart={res.piege === 'inversion-numero' ? 'Piège : escadron et escadre inversés' : res.piege === 'ancien-numero' ? 'Piège : ancien numéro' : undefined}
          pourquoi={`${res.pourquoi ? `${res.pourquoi} ` : ''}${it.explication}`}
          actions={
            <button type="button" className="btn" onClick={onNext}>
              {last ? 'Terminer' : 'Suivant'}
            </button>
          }
        />
      )}
    </div>
  );
}

// ---------- Reconstituer, frise ----------

function OrgaRun({ types, base, onExit }: { types: TUnite['type'][]; base?: string; onExit: () => void }) {
  const { record } = useCarnet();
  const fin = useRun(onExit);
  const [seed] = useState(newSeed);
  return (
    <Shell route={ROUTE} focus>
      <div className="vol labo-run ob-run-large">
        <RunHead label={`RECONSTITUER · ${base ? `UNE BASE : ${nomBase(base).toUpperCase()}` : types.includes('chasse') ? 'CHASSE' : 'TRANSPORT ET RAVITAILLEMENT'}`} onFin={fin} />
        <OrgaReconstituer
          types={types}
          base={base}
          seed={seed}
          onFini={(r) =>
            record({ module: 'banque', skill: QSJ_SKILL, itemKey: `esc-organigramme:${base ? `base-${base}` : types.join('+')}:${seed}`, eopn: ESC_EOPN, format: 'association', echelon: r.aide ? 1 : 3, seed, reponse: `${r.justes}/${r.total}${r.aide ? ' avec numéros' : ''}`, resultat: r.justes === r.total ? 'juste' : 'faux', tempsMs: r.ms, revision: false, confiance: r.confiance, ecart: r.total - r.justes })
          }
          onSuite={() => void fin()}
          suiteLabel="Terminer"
        />
      </div>
    </Shell>
  );
}

function FriseRun({ onExit }: { onExit: () => void }) {
  const { record } = useCarnet();
  const fin = useRun(onExit);
  const [seed] = useState(newSeed);
  return (
    <Shell route={ROUTE} focus>
      <div className="vol labo-run ob-run-large">
        <RunHead label="FRISE · DEPUIS 2022" onFin={fin} />
        <FrisePlacer
          seed={seed}
          onFini={(r) =>
            record({ module: 'banque', skill: 'esc-actualite', itemKey: `esc-frise:2022:${seed}`, eopn: ['EOPN-020', 'EOPN-017'], format: 'ordre', echelon: 3, seed, reponse: `${r.justes}/${r.total} · écart moyen ${r.ecartMoyen.toFixed(1)} mois`, resultat: r.justes === r.total ? 'juste' : 'faux', tempsMs: r.ms, revision: false, confiance: r.confiance, ecart: Math.round(r.ecartMoyen * 10) / 10 })
          }
          onSuite={() => void fin()}
          suiteLabel="Terminer"
        />
      </div>
    </Shell>
  );
}
