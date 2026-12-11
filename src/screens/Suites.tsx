// Entraînement aux suites logiques (générateur) : trouver le terme manquant, puis nommer la règle.
// Un essai chanceux ne compte pas : l'item n'est juste que si la valeur ET la règle le sont.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Choices } from '../components/Choices';
import { NumberEntry } from '../components/NumberEntry';
import { useCarnet } from '../engine/carnet';
import { Picker } from '../engine/mission';
import { dueRevisions } from '../engine/state';
import { SUITE_SKILLS, lettre, lireReponse, makeSuiteItem, type SuiteItem, type SuiteSkill } from '../gen/suites';
import { localDay } from '../lib/day';
import { go, type Route } from '../lib/router';
import { Shell } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import './suites.css';
import './vol.css';

export function SuitesRun({ skills, budget = 10, route, onExit }: { skills: SuiteSkill[]; budget?: number; route: Route; onExit: () => void }) {
  const { etats, record, startSeance, closeSeance } = useCarnet();
  const picker = useMemo(
    () => new Picker<SuiteSkill>(etats.banque, skills, dueRevisions(etats.banque, localDay()).filter((r) => r.itemKey.startsWith('suites:'))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [cur, setCur] = useState<{ it: SuiteItem; review: boolean } | null>(null);
  const [n, setN] = useState(0);
  const started = useRef(false);

  const tirer = useCallback(() => {
    const p = picker.next();
    setCur({ it: makeSuiteItem(p.skill, p.echelon, p.seed), review: p.review });
  }, [picker]);

  useEffect(() => {
    if (!started.current) {
      started.current = true;
      startSeance('libre');
      tirer();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = async () => {
    const s = await closeSeance();
    if (s) go('debrief');
    else onExit();
  };

  const next = () => {
    const m = n + 1;
    setN(m);
    if (m >= budget) void finish();
    else tirer();
  };

  return (
    <Shell route={route} focus>
      <div className="vol labo-run">
        <div className="route">
          <button type="button" className="route-abort" aria-label="Terminer" onClick={finish}>
            <Icon d={ICON_PATHS.retour} size={16} />
            <span>Terminer</span>
          </button>
          <span className="mono accent wp-free">LIBRE · SUITES</span>
          <span className="mono route-count">
            {Math.min(n + 1, budget)}/{budget}
          </span>
        </div>
        {cur && (
          <SuiteQuestion
            key={cur.it.key + n}
            it={cur.it}
            head={`${SUITE_SKILLS[cur.it.skill].name.toUpperCase()} · ÉCHELON ${cur.it.echelon}${cur.review ? ' · REVANCHE' : ''}`}
            onAnswer={(ok, reponse, ms, piege) => {
              record({
                module: 'banque',
                skill: cur.it.skill,
                itemKey: cur.it.key,
                eopn: SUITE_SKILLS[cur.it.skill].eopn,
                format: 'saisie',
                echelon: cur.it.echelon,
                seed: cur.it.seed,
                reponse,
                resultat: ok ? 'juste' : 'faux',
                tempsMs: ms,
                revision: cur.review,
                ...(piege ? { piege } : {}),
              });
              picker.update(cur.it.skill, ok, cur.review);
            }}
            onNext={next}
            nextLabel={n + 1 >= budget ? 'Terminer' : 'Suivant'}
          />
        )}
      </div>
    </Shell>
  );
}

export function SuiteQuestion({
  it,
  head,
  onAnswer,
  onNext,
  nextLabel,
}: {
  it: SuiteItem;
  head: string;
  onAnswer: (ok: boolean, reponse: string, ms: number, piege?: string) => void;
  onNext: () => void;
  nextLabel: string;
}) {
  const [value, setValue] = useState('');
  const [phase, setPhase] = useState<'valeur' | 'regle' | 'fini'>('valeur');
  const [valOk, setValOk] = useState<boolean | null>(null);
  const [regle, setRegle] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const t0 = useRef(Date.now());
  const tVal = useRef(0);

  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    if (phase !== 'fini') return;
    const on = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        onNext();
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [phase, onNext]);

  const txt = (v: number) => (it.lettres ? lettre(v) : v.toLocaleString('fr-FR'));

  const submitValeur = () => {
    const v = lireReponse(it, value);
    if (v === null) return;
    tVal.current = Date.now() - t0.current;
    const ok = v === it.reponse;
    setValOk(ok);
    if (ok) setPhase('regle');
    else {
      setPhase('fini');
      const leurre = it.leurres.find((l) => l.valeur === v);
      onAnswer(false, txt(v), tVal.current, leurre?.piege);
    }
  };

  const pickRegle = (r: string) => {
    setRegle(r);
    setPhase('fini');
    const ok = r === it.regle;
    onAnswer(ok, ok ? txt(it.reponse) : `${txt(it.reponse)}, règle fausse`, Date.now() - t0.current, ok ? undefined : 'suite-hasard');
  };

  const elapsed = (now - t0.current) / 1000;
  const fini = phase === 'fini';
  const juste = valOk && regle === it.regle;

  return (
    <div className="item suites">
      <div className="run-head">
        <span className="mono muted">{head}</span>
        <span className="mono muted">{it.limitS} S CONSEILLÉES</span>
      </div>
      <div className={`timebar${!fini && elapsed > it.limitS ? ' late' : ''}`}>
        <div style={{ width: `${fini ? 0 : Math.max(0, 100 - (elapsed / it.limitS) * 100)}%` }} />
      </div>
      <h2 className="serif run-q">{phase === 'regle' ? 'Juste. Quelle règle as-tu vue ?' : it.manquant === it.termes.length - 1 ? 'Quel terme vient ensuite ?' : 'Quel terme manque ?'}</h2>

      <div className="suite-row" style={{ ['--n' as string]: it.termes.length }}>
        {it.termes.map((t, i) => (
          <div key={i} className="suite-cell">
            <span className={`suite-t mono${t === null ? ' gap' : ''}${t === null && fini ? (valOk ? ' ok' : ' bad') : ''}`}>{t === null ? (fini || phase === 'regle' ? txt(it.reponse) : '?') : txt(t)}</span>
            {fini && !it.ops2 && i < it.termes.length - 1 && <span className="suite-op mono pop">{it.ops[i]}</span>}
          </div>
        ))}
      </div>
      {fini && it.ops2 && (
        <p className="suite-ops2 mono pop">
          RANGS 1, 3, 5… : {it.ops2.filter((_, i) => i % 2 === 0).join('  ')} · RANGS 2, 4, 6… : {it.ops2.filter((_, i) => i % 2 === 1).join('  ')}
        </p>
      )}

      {phase === 'valeur' &&
        (it.lettres ? (
          <form
            className="lettre-entry"
            onSubmit={(e) => {
              e.preventDefault();
              submitValeur();
            }}
          >
            <input
              className="entry-field mono"
              value={value}
              maxLength={1}
              autoFocus
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              aria-label="Lettre manquante"
              onChange={(e) => setValue(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
            />
            <button type="submit" className="btn" disabled={!value}>
              Valider
            </button>
          </form>
        ) : (
          <NumberEntry value={value} onChange={setValue} onSubmit={submitValeur} />
        ))}

      {phase === 'regle' && <Choices choices={it.regleChoix} answer={it.regle} chosen={null} onPick={pickRegle} mono={false} />}

      {fini && (
        <div className="feedback pop">
          <span className={`feedback-title ${juste ? 'ok' : 'bad'}`}>
            {juste ? 'Juste, et pour la bonne raison.' : valOk ? 'Bonne valeur, mauvaise règle : on la reverra.' : `Non : ${txt(it.reponse)}`}
          </span>
          <p className="feedback-text">{it.why}</p>
          {!juste && <p className="feedback-text attention">Méthode : calcule les écarts. S’ils ne sont pas constants, regarde leurs écarts, puis les rapports, puis un terme sur deux.</p>}
          <p className="source-line mono suite-approx">APPROXIMATION D’ENTRAÎNEMENT : LE CONTENU EXACT DU TAMI-C N’EST PAS PUBLIÉ</p>
          <button type="button" className="btn small" onClick={onNext} autoFocus>
            {nextLabel}
          </button>
        </div>
      )}
    </div>
  );
}
