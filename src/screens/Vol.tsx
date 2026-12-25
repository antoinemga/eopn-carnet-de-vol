import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Choices } from '../components/Choices';
import { NumberEntry } from '../components/NumberEntry';
import { useCarnet } from '../engine/carnet';
import { APTITUDES, CARTE_MISSION, INST_ALL, Picker, planMission, type AptitudeSkill, type Duree, type LegPlan } from '../engine/mission';
import { makeMatItem } from '../gen/matrices';
import { makePatItem } from '../gen/patrons';
import { makeRotItem } from '../gen/rotation';
import { makeAttItem } from '../gen/attitude';
import { makeSoItem } from '../gen/salleops';
import { MatricesQuestion } from './Matrices';
import { PatronsQuestion } from './Patrons';
import { RotationQuestion } from './Rotation';
import { AttitudeQuestion } from './Attitude';
import { SalleOpsQuestion } from './SalleOps';
import { MENTAL, PROBLEMS, SKILLS, isCorrect, makeMathItem, type MathItem, type MathSkill } from '../gen/maths';
import { INST_SKILLS, makeInstItem, type InstItem, type InstSkill } from '../gen/instruments';
import { Panel } from '../instruments/Panel';
import { FlashPanel } from '../instruments/FlashPanel';
import { CarteQuestion, type CarteAnswer } from '../components/CarteQuestion';
import { CARTE_SKILLS, makeCarteItem, type CarteItem, type CarteSkill } from '../gen/carte';
import { localDay } from '../lib/day';
import { go } from '../lib/router';
import { Shell } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import './vol.css';

let pendingDuree: Duree = 15;
export function prepareMission(d: Duree) {
  pendingDuree = d;
}

type Phase = 'decollage' | 'intro' | 'run' | 'atterrissage';

export function Vol() {
  const { etats, startSeance, closeSeance, seance } = useCarnet();
  const [plan] = useState<LegPlan[]>(() => planMission(pendingDuree, etats, localDay()));
  const [legIdx, setLegIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>('decollage');
  const started = useRef(false);

  useEffect(() => {
    // Une séance d'un autre exercice restée ouverte (sortie par le bouton Retour) n'avale pas la mission.
    if (!started.current && seance?.contexte !== 'mission') {
      started.current = true;
      startSeance('mission', pendingDuree);
    }
    const t = setTimeout(() => setPhase('intro'), 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const leg = plan[legIdx];

  const finishLeg = useCallback(async () => {
    if (legIdx + 1 < plan.length) {
      setLegIdx((i) => i + 1);
      setPhase('intro');
    } else {
      setPhase('atterrissage');
      await closeSeance();
      setTimeout(() => go('debrief'), 900);
    }
  }, [legIdx, plan.length, closeSeance]);

  const abort = async () => {
    await closeSeance();
    go(seance && seance.tentatives.length ? 'debrief' : 'accueil');
  };

  return (
    <Shell route="accueil" focus>
      <div className="vol chrono">
        <div className="route">
          <button type="button" className="route-abort" aria-label="Interrompre" onClick={abort}>
            <Icon d={ICON_PATHS.retour} size={16} />
            <span>Interrompre</span>
          </button>
          <ol className="route-wps">
            {plan.map((l, i) => (
              <li key={l.kind} className={i < legIdx ? 'done' : i === legIdx ? 'now' : ''}>
                <span className="wp-dot" aria-hidden="true" />
                <span className="mono wp-name">{l.wp}</span>
              </li>
            ))}
          </ol>
          <span className="mono route-count">{seance ? `${seance.tentatives.length} RÉPONSES` : ''}</span>
        </div>

        {phase === 'decollage' && (
          <div className="takeoff" aria-live="polite">
            <svg viewBox="0 0 600 120" className="takeoff-svg" aria-hidden="true">
              <path className="draw" style={{ ['--len' as string]: 700 }} d="M10 100 C 180 100 260 90 360 50 S 520 14 590 10" fill="none" stroke="var(--accent)" strokeWidth="1.5" strokeDasharray="6 6" />
              <g className="takeoff-plane">
                <path d="M0 0 L-16 -6 L-11 0 L-16 6 Z" fill="var(--accent)" />
              </g>
            </svg>
            <span className="serif takeoff-h rise">Décollage.</span>
            <span className="mono muted rise d2">{plan.length} ÉTAPES · {pendingDuree} MIN</span>
          </div>
        )}

        {phase === 'intro' && leg && (
          <div className="leg-intro pop" key={`intro-${legIdx}`}>
            <span className="mono accent">{leg.wp}</span>
            <h2 className="serif leg-intro-h">{leg.name}</h2>
            <p className="leg-intro-p">{leg.what}</p>
            <p className="mono faint leg-intro-eopn">{leg.eopn.join(' · ')}</p>
            <button type="button" className="btn" autoFocus onClick={() => setPhase('run')}>
              {legIdx === 0 ? 'Go' : 'Étape suivante'}
              <Icon d={ICON_PATHS.fleche} size={20} width={2} />
            </button>
          </div>
        )}

        {phase === 'run' && leg?.kind === 'calcul' && <CalcSprint key={legIdx} leg={leg} onDone={finishLeg} />}
        {phase === 'run' && leg?.kind === 'cadrans' && <Cadrans key={legIdx} leg={leg} onDone={finishLeg} />}
        {phase === 'run' && leg?.kind === 'aptitude' && <AptitudeLeg key={legIdx} leg={leg} onDone={finishLeg} />}
        {phase === 'run' && leg?.kind === 'carte' && <CarteLeg key={legIdx} leg={leg} onDone={finishLeg} />}
        {phase === 'run' && leg?.kind === 'problemes' && <Problemes key={legIdx} leg={leg} onDone={finishLeg} />}

        {phase === 'atterrissage' && (
          <div className="takeoff">
            <span className="serif takeoff-h rise">Posé.</span>
            <span className="mono muted rise d2">DÉBRIEFING</span>
          </div>
        )}
      </div>
    </Shell>
  );
}

// ---------- Étape 1 : sprint de calcul mental ----------

export function CalcSprint({ leg, onDone, skills = MENTAL }: { leg: LegPlan; onDone: () => void; skills?: MathSkill[] }) {
  const { etats, record } = useCarnet();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const picker = useMemo(() => new Picker<MathSkill>(etats.maths, skills, leg.reviews), [leg.reviews]);
  const [item, setItem] = useState<{ it: MathItem; review: boolean } | null>(null);
  const [value, setValue] = useState('');
  const [flash, setFlash] = useState<'' | 'ok' | 'bad'>('');
  const [shown, setShown] = useState<string | null>(null);
  const [left, setLeft] = useState(leg.budget);
  const [score, setScore] = useState({ n: 0, ok: 0 });
  const t0 = useRef(Date.now());
  const ended = useRef(false);

  const nextItem = useCallback(() => {
    const p = picker.next();
    setItem({ it: makeMathItem(p.skill, p.echelon, p.seed), review: p.review });
    setValue('');
    setFlash('');
    setShown(null);
    t0.current = Date.now();
  }, [picker]);

  useEffect(() => {
    nextItem();
    const start = Date.now();
    const iv = setInterval(() => {
      const l = Math.max(0, leg.budget - Math.floor((Date.now() - start) / 1000));
      setLeft(l);
      if (l === 0 && !ended.current) {
        ended.current = true;
        clearInterval(iv);
        setTimeout(onDone, 700);
      }
    }, 200);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = () => {
    if (!item || flash || ended.current) return;
    const ok = isCorrect(item.it, value);
    const ms = Date.now() - t0.current;
    record({
      module: 'maths',
      skill: item.it.skill,
      itemKey: item.it.key,
      eopn: SKILLS[item.it.skill].eopn,
      format: 'saisie',
      echelon: item.it.echelon,
      seed: item.it.seed,
      reponse: value,
      resultat: ok ? 'juste' : 'faux',
      tempsMs: ms,
      revision: item.review,
    });
    picker.update(item.it.skill, ok, item.review);
    setScore((s) => ({ n: s.n + 1, ok: s.ok + (ok ? 1 : 0) }));
    setFlash(ok ? 'ok' : 'bad');
    if (!ok) setShown(item.it.answerText);
    setTimeout(nextItem, ok ? 260 : 1100);
  };

  const pct = (left / leg.budget) * 100;
  return (
    <div className="run run-calc">
      <div className="run-head">
        <span className="mono muted">SPRINT · {SKILLS[item?.it.skill ?? 'add'].name.toUpperCase()}{item?.review ? ' · REVANCHE' : ''}</span>
        <span className="mono run-score">
          {score.ok}/{score.n}
        </span>
      </div>
      <div className={`timebar${left <= 10 ? ' late' : ''}`}>
        <div style={{ width: `${pct}%` }} />
      </div>
      <div className="calc-clock mono" aria-live="off">
        {String(Math.floor(left / 60)).padStart(1, '0')}:{String(left % 60).padStart(2, '0')}
      </div>
      {item && (
        <div className={`calc-prompt serif${flash === 'bad' ? ' shake' : ''}`} key={item.it.key}>
          {item.it.prompt}
          <span className="calc-eq"> =</span>
        </div>
      )}
      <div className="calc-shown mono" aria-live="polite">{shown ? `Réponse : ${shown}` : ' '}</div>
      <NumberEntry value={value} onChange={setValue} onSubmit={submit} disabled={!!flash || left === 0} state={flash} />
    </div>
  );
}

// ---------- Étape 2 : lecture rapide des cadrans ----------

export function Cadrans({ leg, onDone, skills = INST_ALL }: { leg: LegPlan; onDone: () => void; skills?: InstSkill[] }) {
  const { etats, record } = useCarnet();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const picker = useMemo(() => new Picker<InstSkill>(etats.instruments, skills, leg.reviews), [leg.reviews]);
  const [item, setItem] = useState<{ it: InstItem; review: boolean } | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [count, setCount] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [ms, setMs] = useState(0);
  const [eteint, setEteint] = useState(false);
  const t0 = useRef(Date.now());

  const nextItem = useCallback(() => {
    const p = picker.next();
    setItem({ it: makeInstItem(p.skill, p.echelon, p.seed), review: p.review });
    setChosen(null);
    setEteint(false);
    t0.current = Date.now();
  }, [picker]);

  useEffect(() => {
    nextItem();
    const iv = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = (c: string) => {
    if (!item || chosen !== null || (item.it.flashS !== undefined && !eteint)) return;
    const ok = c === item.it.answerText;
    const t = Date.now() - t0.current;
    setMs(t);
    setChosen(c);
    record({
      module: 'instruments',
      skill: item.it.skill,
      itemKey: item.it.key,
      eopn: INST_SKILLS[item.it.skill].eopn,
      format: 'qcm',
      echelon: item.it.echelon,
      seed: item.it.seed,
      reponse: c,
      resultat: ok ? 'juste' : 'faux',
      tempsMs: t,
      revision: item.review,
    });
    picker.update(item.it.skill, ok, item.review);
  };

  const next = () => {
    const n = count + 1;
    setCount(n);
    if (n >= leg.budget) onDone();
    else nextItem();
  };

  useEffect(() => {
    if (chosen === null) return;
    const on = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });

  if (!item) return null;
  const flash = item.it.flashS !== undefined;
  const attente = flash && !eteint; // cadran fantôme : la question n'existe pas encore
  const elapsed = attente ? 0 : chosen === null ? (now - t0.current) / 1000 : ms / 1000;
  const ok = chosen === item.it.answerText;
  const late = elapsed > item.it.limitS;
  return (
    <div className="run run-cadrans">
      <div className="cadrans-panel">
        {flash && chosen === null ? (
          <FlashPanel
            key={item.it.key}
            st={item.it.st}
            flashS={item.it.flashS!}
            onEteint={() => {
              t0.current = Date.now();
              setEteint(true);
            }}
          />
        ) : (
          <Panel st={item.it.st} focus={item.it.focus ?? (item.it.sous === 'alt' ? 'alt' : item.it.sous === 'spd' ? 'asi' : item.it.sous === 'hdg' ? 'hdg' : item.it.sous === 'vs' ? 'vsi' : item.it.sous === 'turn' ? 'tc' : item.it.sous === 'att' ? 'ai' : null)} animate={!flash} soloOnPhone={!flash} />
        )}
      </div>
      <aside className="cadrans-side panel">
        <div className="run-head">
          <span className="mono muted">
            {flash ? 'CADRAN FANTÔME' : 'LECTURE RAPIDE'} · {Math.min(count + 1, leg.budget)}/{leg.budget}
            {item.review ? ' · REVANCHE' : ''}
          </span>
          <span className="mono muted">{flash ? `AFFICHÉ ${item.it.flashS!.toLocaleString('fr-FR')} S` : `${item.it.limitS.toLocaleString('fr-FR')} S CONSEILLÉES`}</span>
        </div>
        <div className={`timebar${late ? ' late' : ''}`}>
          <div style={{ width: `${Math.max(0, 100 - (elapsed / item.it.limitS) * 100)}%` }} />
        </div>
        {attente ? (
          <h2 className="serif run-q muted">Lis tout le tableau : la question arrive quand il s’éteint.</h2>
        ) : (
          <>
            <h2 className="serif run-q">{item.it.prompt}</h2>
            <Choices choices={item.it.choices} answer={item.it.answerText} chosen={chosen} onPick={pick} mono={!['att', 'turn'].includes(item.it.sous ?? item.it.skill)} />
          </>
        )}
        {chosen !== null && (
          <div className="feedback pop">
            <span className={`feedback-title ${ok ? 'ok' : 'bad'}`}>
              {ok ? (late ? 'Juste, mais lent : ' : 'Juste : ') + `${(ms / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} s` : `Non : ${item.it.answerText}`}
            </span>
            <p className="feedback-text">{item.it.why}</p>
            <button type="button" className="btn small" onClick={next} autoFocus>
              {count + 1 >= leg.budget ? 'Terminer l’étape' : 'Suivant'}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}

// ---------- Étape 3 : problèmes chiffrés ----------

export function Problemes({ leg, onDone, skills = PROBLEMS }: { leg: LegPlan; onDone: () => void; skills?: MathSkill[] }) {
  const { etats, record } = useCarnet();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const picker = useMemo(() => new Picker<MathSkill>(etats.maths, skills, leg.reviews), [leg.reviews]);
  const [item, setItem] = useState<{ it: MathItem; review: boolean } | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [count, setCount] = useState(0);
  const t0 = useRef(Date.now());
  const [ms, setMs] = useState(0);

  const nextItem = useCallback(() => {
    const p = picker.next();
    setItem({ it: makeMathItem(p.skill, p.echelon, p.seed), review: p.review });
    setChosen(null);
    t0.current = Date.now();
  }, [picker]);

  useEffect(() => {
    nextItem();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = (c: string) => {
    if (!item || chosen !== null) return;
    const ok = c === item.it.answerText;
    const t = Date.now() - t0.current;
    setMs(t);
    setChosen(c);
    record({
      module: 'maths',
      skill: item.it.skill,
      itemKey: item.it.key,
      eopn: SKILLS[item.it.skill].eopn,
      format: 'qcm',
      echelon: item.it.echelon,
      seed: item.it.seed,
      reponse: c,
      resultat: ok ? 'juste' : 'faux',
      tempsMs: t,
      revision: item.review,
    });
    picker.update(item.it.skill, ok, item.review);
  };

  const next = () => {
    const n = count + 1;
    setCount(n);
    if (n >= leg.budget) onDone();
    else nextItem();
  };

  useEffect(() => {
    if (chosen === null) return;
    const on = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });

  if (!item) return null;
  const ok = chosen === item.it.answerText;
  return (
    <div className="run run-prob">
      <div className="run-head">
        <span className="mono muted">
          {SKILLS[item.it.skill].name.toUpperCase()} · {Math.min(count + 1, leg.budget)}/{leg.budget}
          {item.review ? ' · REVANCHE' : ''}
        </span>
        <span className="mono muted">BROUILLON AUTORISÉ</span>
      </div>
      <p className="prob-text" key={item.it.key}>
        {item.it.prompt}
      </p>
      <Choices choices={item.it.choices ?? []} answer={item.it.answerText} chosen={chosen} onPick={pick} />
      {chosen !== null && (
        <div className="feedback pop">
          <span className={`feedback-title ${ok ? 'ok' : 'bad'}`}>
            {ok ? 'Juste' : `Non : ${item.it.answerText}`} · {(ms / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} s
          </span>
          <p className="feedback-text">{item.it.why}</p>
          <button type="button" className="btn small" onClick={next} autoFocus>
            {count + 1 >= leg.budget ? 'Atterrir' : 'Suivant'}
          </button>
        </div>
      )}
    </div>
  );
}

// ---------- Étape carte : localiser, reconnaître, naviguer ----------

export function CarteLeg({ leg, onDone, skills = CARTE_MISSION }: { leg: LegPlan; onDone: () => void; skills?: CarteSkill[] }) {
  const { etats, record } = useCarnet();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const picker = useMemo(() => new Picker<CarteSkill>(etats.carte, skills, leg.reviews), [leg.reviews]);
  const [item, setItem] = useState<{ it: CarteItem; review: boolean } | null>(null);
  const [count, setCount] = useState(0);

  const nextItem = useCallback(() => {
    const p = picker.next();
    setItem({ it: makeCarteItem(p.skill, p.echelon, p.seed), review: p.review });
  }, [picker]);

  useEffect(() => {
    nextItem();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!item) return null;
  const it = item.it;

  const onAnswer = (a: CarteAnswer) => {
    record({
      module: 'carte',
      skill: it.skill,
      itemKey: it.key,
      eopn: CARTE_SKILLS[it.skill].eopn,
      format: a.format,
      echelon: it.echelon,
      seed: it.seed,
      reponse: a.reponse,
      resultat: a.ok ? 'juste' : 'faux',
      tempsMs: a.ms,
      revision: item.review,
      ...(a.ecart !== undefined ? { ecart: a.ecart } : {}),
    });
    picker.update(it.skill, a.ok, item.review);
  };

  const next = () => {
    const n = count + 1;
    setCount(n);
    if (n >= leg.budget) onDone();
    else nextItem();
  };

  return (
    <CarteQuestion
      key={it.key + count}
      it={it}
      head={`${CARTE_SKILLS[it.skill].name.toUpperCase()} · ${Math.min(count + 1, leg.budget)}/${leg.budget}${item.review ? ' · REVANCHE' : ''}`}
      onAnswer={onAnswer}
      onNext={next}
      nextLabel={count + 1 >= leg.budget ? 'Terminer l’étape' : 'Suivant'}
    />
  );
}

// ---------- Étape « aptitudes » : un générateur à questions courtes, choisi pour la journée ----------

type AptCur =
  | { k: 'matrices'; it: ReturnType<typeof makeMatItem> }
  | { k: 'patrons-cube'; it: ReturnType<typeof makePatItem> }
  | { k: 'rotation-mentale'; it: ReturnType<typeof makeRotItem> }
  | { k: 'attitude-inverse'; it: ReturnType<typeof makeAttItem> }
  | { k: 'structuration'; it: ReturnType<typeof makeSoItem> };

function tirerApt(k: AptitudeSkill, e: number, seed: number): AptCur {
  switch (k) {
    case 'matrices':
      return { k, it: makeMatItem(e, seed) };
    case 'patrons-cube':
      return { k, it: makePatItem(e, seed) };
    case 'rotation-mentale':
      return { k, it: makeRotItem(e, seed) };
    case 'attitude-inverse':
      return { k, it: makeAttItem(e, seed) };
    case 'structuration':
      return { k, it: makeSoItem(e, seed) };
  }
}

export function AptitudeLeg({ leg, onDone }: { leg: LegPlan; onDone: () => void }) {
  const { etats, record } = useCarnet();
  const k = leg.skill!;
  const A = APTITUDES[k];
  const picker = useMemo(() => new Picker<AptitudeSkill>(etats.banque, [k], leg.reviews), [leg.reviews, k]);
  const tirer = () => {
    const p = picker.next();
    return { cur: tirerApt(k, p.echelon, p.seed), review: p.review };
  };
  const [item, setItem] = useState(tirer);
  const [count, setCount] = useState(0);

  const onAnswer = (ok: boolean, reponse: string, ms: number, piege?: string) => {
    const it = item.cur.it;
    record({
      module: 'banque',
      skill: k,
      itemKey: it.key,
      eopn: [...A.eopn],
      format: item.cur.k === 'structuration' && item.cur.it.tache !== 'prioritaire' ? 'ordre' : 'qcm',
      echelon: it.echelon,
      seed: it.seed,
      reponse,
      resultat: ok ? 'juste' : 'faux',
      tempsMs: ms,
      revision: item.review,
      ...(piege ? { piege } : {}),
    });
    picker.update(k, ok, item.review);
  };
  const next = () => {
    const n = count + 1;
    setCount(n);
    if (n >= leg.budget) onDone();
    else setItem(tirer());
  };
  const head = `${A.name.toUpperCase()} · ÉCHELON ${item.cur.it.echelon} · ${Math.min(count + 1, leg.budget)}/${leg.budget}${item.review ? ' · REVANCHE' : ''}`;
  const kk = item.cur.it.key + count;
  const p = { head, onAnswer, onNext: next, nextLabel: count + 1 >= leg.budget ? 'Terminer l’étape' : 'Suivant' };
  switch (item.cur.k) {
    case 'matrices':
      return <MatricesQuestion key={kk} {...p} it={item.cur.it} />;
    case 'patrons-cube':
      return <PatronsQuestion key={kk} {...p} it={item.cur.it} />;
    case 'rotation-mentale':
      return <RotationQuestion key={kk} {...p} it={item.cur.it} />;
    case 'attitude-inverse':
      return <AttitudeQuestion key={kk} {...p} it={item.cur.it} />;
    case 'structuration':
      return <SalleOpsQuestion key={kk} {...p} it={item.cur.it} />;
  }
}
