// Attitude inverse (générateur, spec du fil Épreuves, EOPN-010) : on voit un vrai Rafale B de l'extérieur,
// on choisit le seul tableau de bord qui correspond. Correction : toucher un tableau superpose, en pointillés, l'avion qu'il décrit.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { signal } from '../../design/stark/feedback';
import { useCarnet } from '../engine/carnet';
import { Picker } from '../engine/mission';
import { dueRevisions } from '../engine/state';
import { ATTITUDE_SKILL, ATTITUDE_SKILLS, RATE, makeAttItem, type AttItem, type AttPiege } from '../gen/attitude';
import { CREDIT } from '../gen/rafale-b';
import { Gauge, GAUGE_SHORT } from '../instruments/Gauge';
import { NOM_PLAN, Vue3D, VuePlan } from '../instruments/Exterieur';
import { localDay } from '../lib/day';
import { go, type Route } from '../lib/router';
import { Shell } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import type { FlightState } from '../gen/instruments';
import './attitude.css';
import './vol.css';

const LETTRE = ['A', 'B', 'C', 'D'];
const ETI: Record<AttPiege, string> = {
  'attitude-inclinaison-inversee': 'INCLINAISON INVERSÉE',
  'attitude-inclinaison-valeur': 'INCLINAISON FAUSSE',
  'attitude-assiette': 'ASSIETTE INVERSÉE',
  'attitude-vario': 'VARIO CONTRADICTOIRE',
  'attitude-cap': 'CAP FAUX',
};

export function SceneAttitude({ it, fantome }: { it: AttItem; fantome?: FlightState | null }) {
  if (it.vue === 'troisquarts')
    return (
      <div className="att-scene">
        <figure className="att-vue">
          <figcaption className="mono">VUE 3/4 ARRIÈRE · ROSE DES CAPS AU SOL</figcaption>
          <Vue3D st={it.st} azimut={it.azimut} fantome={fantome} />
        </figure>
        <span className="mono att-credit">{CREDIT.toUpperCase()}</span>
      </div>
    );
  return (
    <div className={`att-scene${it.vues.length === 2 ? ' deux' : it.vues.length === 3 ? ' trois' : ''}`}>
      {it.vues.map((v) => (
        <figure key={v} className={`att-vue ${v}`}>
          <figcaption className="mono">{NOM_PLAN[v]}</figcaption>
          <VuePlan plan={v} st={it.st} fantome={fantome} />
        </figure>
      ))}
      <span className="mono att-credit">{CREDIT.toUpperCase()}</span>
    </div>
  );
}

export function AttitudeQuestion({
  it,
  head,
  onAnswer,
  onNext,
  nextLabel,
}: {
  it: AttItem;
  head: string;
  onAnswer: (ok: boolean, reponse: string, ms: number, piege?: string) => void;
  onNext: () => void;
  nextLabel: string;
}) {
  const [pris, setPris] = useState<number | null>(null);
  const [vu, setVu] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const t0 = useRef(Date.now());
  const fini = pris !== null;

  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(iv);
  }, []);

  const choisir = useCallback(
    (k: number) => {
      if (pris !== null) {
        setVu(vu === k ? null : k);
        return;
      }
      const c = it.choix[k];
      setPris(k);
      setVu(c.juste ? null : k);
      signal(c.juste ? 'juste' : 'faux');
      onAnswer(c.juste, LETTRE[k], Date.now() - t0.current, c.juste ? undefined : c.piege);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pris, vu, it, onAnswer],
  );

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (pris !== null && e.key === 'Enter') return void (e.preventDefault(), onNext());
      const k = /^[1-4]$/.test(e.key) ? Number(e.key) - 1 : LETTRE.indexOf(e.key.toUpperCase());
      if (k >= 0 && k < 4) (e.preventDefault(), choisir(k));
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [pris, choisir, onNext]);

  const elapsed = (now - t0.current) / 1000;
  const juste = fini && it.choix[pris!].juste;
  const fantome = vu !== null && !it.choix[vu].juste ? it.choix[vu].st : null;

  return (
    <div className="item att">
      <div className="run-head">
        <span className="mono muted">{head}</span>
        <span className="mono muted">{it.limitS} S CONSEILLÉES</span>
      </div>
      <div className={`timebar${!fini && elapsed > it.limitS ? ' late' : ''}`}>
        <div style={{ width: `${fini ? 0 : Math.max(0, 100 - (elapsed / it.limitS) * 100)}%` }} />
      </div>
      <h2 className="serif run-q">Quel tableau de bord correspond à cet avion ?</h2>
      <div className="att-corps">
        <SceneAttitude it={it} fantome={fantome} />
        <div className="att-choix">
          {it.choix.map((c, k) => (
            <button
              key={k}
              type="button"
              className={`att-c${fini && c.juste ? ' ok' : ''}${fini && pris === k && !c.juste ? ' bad' : ''}${fini && vu === k ? ' vu' : ''}`}
              onClick={() => choisir(k)}
              aria-label={`Tableau ${LETTRE[k]}`}
              aria-pressed={fini ? vu === k : undefined}
            >
              <span className="mono att-l">{LETTRE[k]}</span>
              <div className="att-g">
                {it.cadrans.map((g) => (
                  <div key={g} title={GAUGE_SHORT[g]}>
                    <Gauge kind={g} st={c.st} animate={false} />
                  </div>
                ))}
              </div>
              {fini && <span className="mono att-eti">{c.juste ? 'JUSTE' : ETI[c.piege!]}</span>}
            </button>
          ))}
        </div>
      </div>
      {fini && (
        <div className="feedback pop">
          <span className={`feedback-title ${juste ? 'ok' : 'bad'}`}>
            {juste ? 'Juste' : RATE[it.choix[pris!].piege!]} · {((Date.now() - t0.current) / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} s
          </span>
          <p className="feedback-text">{it.explication}</p>
          <p className="mono muted att-aide">TOUCHE UN AUTRE TABLEAU : L’AVION QU’IL DÉCRIT S’AFFICHE EN POINTILLÉS SUR LA VUE</p>
          <button type="button" className="btn small" onClick={onNext} autoFocus>
            {nextLabel}
          </button>
        </div>
      )}
      <p className="source-line mono">APPROXIMATION D’ENTRAÎNEMENT : LE FORMAT EXACT DU TEST EOPN N’EST PAS PUBLIÉ</p>
    </div>
  );
}

export function AttitudeRun({ budget = 10, route, onExit }: { budget?: number; route: Route; onExit: () => void }) {
  const { etats, record, startSeance, closeSeance } = useCarnet();
  const picker = useMemo(
    () => new Picker<string>(etats.banque, [ATTITUDE_SKILL], dueRevisions(etats.banque, localDay()).filter((r) => r.itemKey.startsWith('attitude:'))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [cur, setCur] = useState<{ it: AttItem; review: boolean } | null>(null);
  const [n, setN] = useState(0);
  const started = useRef(false);

  const tirer = useCallback(() => {
    const p = picker.next();
    const force = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('ech')) : 0;
    setCur({ it: makeAttItem(force || p.echelon, p.seed), review: p.review });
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
          <span className="mono accent wp-free">LIBRE · ATTITUDE INVERSE</span>
          <span className="mono route-count">
            {Math.min(n + 1, budget)}/{budget}
          </span>
        </div>
        {cur && (
          <AttitudeQuestion
            key={cur.it.key + n}
            it={cur.it}
            head={`ATTITUDE INVERSE · ÉCHELON ${cur.it.echelon}${cur.it.echelon === 5 ? ' · 3/4 ARRIÈRE' : ''}${cur.review ? ' · REVANCHE' : ''}`}
            onAnswer={(ok, reponse, ms, piege) => {
              record({
                module: 'banque',
                skill: ATTITUDE_SKILL,
                itemKey: cur.it.key,
                eopn: ATTITUDE_SKILLS[ATTITUDE_SKILL].eopn,
                format: 'qcm',
                echelon: cur.it.echelon,
                seed: cur.it.seed,
                reponse,
                resultat: ok ? 'juste' : 'faux',
                tempsMs: ms,
                revision: cur.review,
                ...(piege ? { piege } : {}),
              });
              picker.update(ATTITUDE_SKILL, ok, cur.review);
            }}
            onNext={next}
            nextLabel={n + 1 >= budget ? 'Terminer' : 'Suivant'}
          />
        )}
      </div>
    </Shell>
  );
}
