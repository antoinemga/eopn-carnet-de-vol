// Palonnier (générateur, spec du fil Épreuves) : réflexe « pied du côté de la bille », puis maintien de la bille au centre.
// Approximation aux mains d'un test qui se passe aux pieds (EOPN-009).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { signal } from '../../design/stark/feedback';
import { Palonnier } from '../components/widgets/Palonnier';
import { useCarnet } from '../engine/carnet';
import { PALONNIER, PALONNIER_SKILL, bilanMaintien, bilanReflexe, makePalEssai, pas, type BilanMaintien, type BilanReflexe, type EssaiMaintien, type EssaiReflexe, type Reponse } from '../gen/palonnier';
import { newSeed } from '../lib/rng';
import type { Route } from '../lib/router';
import { Shell } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import './palonnier.css';
import './vol.css';

// ---------- Indicateur de bille ----------

const R = 395, CY = -343;
const yArc = (x: number) => CY + Math.sqrt(R * R - (x - 150) ** 2);
const arc = `M20 ${yArc(20).toFixed(1)} A${R} ${R} 0 0 0 280 ${yArc(280).toFixed(1)}`;

export function Bille({ b, repere = 0.1, clignote = false, taille = 300 }: { b: number; repere?: number; clignote?: boolean; taille?: number }) {
  const x = 150 + Math.max(-1, Math.min(1, b)) * 118;
  return (
    <svg viewBox="0 0 300 90" width={taille} height={(taille * 90) / 300} className="pal-bille" aria-hidden="true">
      <path d={arc} className="pal-tube-o" />
      <path d={arc} className="pal-tube-i" />
      {[-1, 1].map((s) => {
        const rx = 150 + s * (repere * 118 + 14);
        return <line key={s} x1={rx} x2={rx} y1={yArc(rx) - 19} y2={yArc(rx) + 19} className="pal-repere" />;
      })}
      <circle cx={x} cy={yArc(x)} r={12.5} className={`pal-boule${clignote ? ' clignote' : ''}`} />
    </svg>
  );
}

// ---------- Réflexe ----------

function Reflexe({ es, onFin }: { es: EssaiReflexe; onFin: (rep: Reponse[]) => void }) {
  const [i, setI] = useState(0);
  const [visible, setVisible] = useState(false);
  const [flash, setFlash] = useState<'' | 'ok' | 'bad' | 'tot'>('');
  const rep = useRef<Reponse[]>([]);
  const t0 = useRef(0);
  const minuterie = useRef<number>(0);
  const actif = useRef(false);

  const suivant = useCallback(
    (k: number) => {
      if (k >= es.signaux.length) return onFin(rep.current);
      setI(k);
      setVisible(false);
      actif.current = false;
      minuterie.current = window.setTimeout(() => {
        setVisible(true);
        actif.current = true;
        t0.current = performance.now();
        const lim = es.signaux[k].bille === 0 ? 1200 : es.limiteMs;
        minuterie.current = window.setTimeout(() => {
          if (!actif.current) return;
          actif.current = false;
          rep.current[k] = { pied: 0, ms: lim };
          setFlash(es.signaux[k].bille === 0 ? 'ok' : 'bad');
          suivant(k + 1);
        }, lim);
      }, es.signaux[k].attenteMs);
    },
    [es, onFin],
  );

  useEffect(() => {
    suivant(0);
    return () => clearTimeout(minuterie.current);
  }, [suivant]);

  const pied = (p: -1 | 0 | 1) => {
    if (p === 0) return;
    if (!actif.current) return setFlash('tot');
    actif.current = false;
    clearTimeout(minuterie.current);
    const s = es.signaux[i];
    rep.current[i] = { pied: p, ms: Math.round(performance.now() - t0.current) };
    setFlash(s.bille !== 0 && p === s.bille ? 'ok' : 'bad');
    suivant(i + 1);
  };

  const s = es.signaux[i];
  return (
    <div className="pal-jeu">
      <div className="pal-compteur mono muted">
        SIGNAL {Math.min(i + 1, es.signaux.length)}/{es.signaux.length}
        <span className={`pal-flash ${flash}`} key={i + flash}>
          {flash === 'ok' ? 'JUSTE' : flash === 'bad' ? 'ERREUR' : flash === 'tot' ? 'TROP TÔT' : ''}
        </span>
      </div>
      <div className={`pal-piste ${s.ecran}`}>
        <div className="pal-instr">{visible ? <Bille b={s.bille * 0.72} clignote={s.bille === 0} taille={260} /> : <Bille b={0} taille={260} />}</div>
      </div>
      <Palonnier onPied={pied} />
    </div>
  );
}

// ---------- Maintien ----------

function Maintien({ es, onFin }: { es: EssaiMaintien; onFin: (trace: number[]) => void }) {
  const [b, setB] = useState(0);
  const [t, setT] = useState(0);
  const pied = useRef<-1 | 0 | 1>(0);
  const trace = useRef<number[]>([]);
  useEffect(() => {
    let raf = 0;
    let bille = 0;
    let dernier = performance.now();
    const debut = dernier;
    let acc = 0;
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - dernier) / 1000);
      dernier = now;
      const tt = (now - debut) / 1000;
      bille = pas(es, bille, pied.current, tt, dt);
      acc += dt;
      while (acc >= 0.05) (trace.current.push(bille), (acc -= 0.05));
      setB(bille);
      setT(tt);
      if (tt >= es.dureeS) return onFin(trace.current);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [es, onFin]);
  const dedans = Math.abs(b) <= es.repere;
  return (
    <div className="pal-jeu">
      <div className="pal-compteur mono muted">
        {Math.max(0, Math.ceil(es.dureeS - t))} S
        <span className={`pal-flash ${dedans ? 'ok' : 'bad'}`}>{dedans ? 'DANS LES REPÈRES' : 'HORS REPÈRES'}</span>
      </div>
      <div className="pal-piste centre">
        <div className="pal-instr">
          <Bille b={b} repere={es.repere} taille={300} />
        </div>
      </div>
      <Palonnier onPied={(p) => (pied.current = p)} />
    </div>
  );
}

// ---------- Bilans ----------

function BilanR({ es, rep, b }: { es: EssaiReflexe; rep: Reponse[]; b: BilanReflexe }) {
  const W = 400, H = 90, max = es.limiteMs;
  return (
    <div className="pal-bilan">
      <div className="pal-stats">
        <div><span className="serif pal-big">{b.justes}/{es.signaux.length}</span><span className="mono muted">JUSTES</span></div>
        <div><span className={`serif pal-big${b.medianeMs <= es.cibleMs ? ' ok' : ''}`}>{b.medianeMs} ms</span><span className="mono muted">MÉDIANE · CIBLE {es.cibleMs}</span></div>
        <div><span className="serif pal-big">{b.cote}</span><span className="mono muted">CÔTÉ{es.echelon >= 2 ? ` · DONT ${b.incompatiblesRates} PIÈGES` : ''}</span></div>
        {es.echelon === 3 && <div><span className="serif pal-big">{b.inhibition}</span><span className="mono muted">RÉPONSES À TORT</span></div>}
        <div><span className="serif pal-big">{b.omissions}</span><span className="mono muted">OMISSIONS</span></div>
      </div>
      <svg viewBox={`0 0 ${W} ${H + 14}`} className="pal-graphe" aria-label="Temps de réaction par signal">
        <line x1={0} x2={W} y1={H - (es.cibleMs / max) * H} y2={H - (es.cibleMs / max) * H} className="pal-cible" />
        <text x={W - 2} y={H - (es.cibleMs / max) * H - 3} textAnchor="end" className="pal-axe-l">CIBLE</text>
        <text x={2} y={9} className="pal-axe-l">PLUS HAUT = PLUS LENT · EN BAS : SANS RÉPONSE</text>
        {es.signaux.map((s, i) => {
          const r = rep[i] ?? { pied: 0, ms: max };
          const ok = s.bille === 0 ? r.pied === 0 : r.pied === s.bille;
          const y = s.bille === 0 || r.pied === 0 ? H + 6 : H - (Math.min(r.ms, max) / max) * H;
          return <circle key={i} cx={6 + (i * (W - 12)) / (es.signaux.length - 1)} cy={y} r={3.2} className={ok ? 'ok' : 'bad'} />;
        })}
      </svg>
      <p className="feedback-text">
        {b.piege === 'palonnier-cote'
          ? 'Tu as suivi la position de l’instrument au lieu de la bille. Ne regarde que la bille : bille à droite, pied à droite, où que soit l’indicateur.'
          : b.piege === 'palonnier-inhibition'
            ? 'Bille au centre qui clignote : rien à corriger, donc aucun pied. Attends de voir la bille partir avant d’appuyer.'
            : 'Bille à droite, pied à droite : vise la régularité, puis la vitesse. Les erreurs coûtent plus que quelques millisecondes.'}
      </p>
    </div>
  );
}

function BilanM({ es, trace, b }: { es: EssaiMaintien; trace: number[]; b: BilanMaintien }) {
  const W = 400, H = 100;
  const y = (v: number) => H / 2 - v * (H / 2 - 4);
  const pts = trace.map((v, i) => `${((i / Math.max(1, trace.length - 1)) * W).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return (
    <div className="pal-bilan">
      <div className="pal-stats">
        <div><span className={`serif pal-big${b.ok ? ' ok' : ''}`}>{Math.round(b.dedans * 100)} %</span><span className="mono muted">DU TEMPS DANS LES REPÈRES · OBJECTIF 80</span></div>
        <div><span className="serif pal-big">{b.ecartMoyen.toLocaleString('fr-FR', { maximumFractionDigits: 2 })}</span><span className="mono muted">ÉCART MOYEN (1 = BUTÉE)</span></div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="pal-graphe" aria-label="Position de la bille pendant l’essai">
        <rect x={0} y={y(es.repere)} width={W} height={y(-es.repere) - y(es.repere)} className="pal-bande" />
        <line x1={0} x2={W} y1={H / 2} y2={H / 2} className="pal-cible" />
        {es.rafales.map((g, i) => (
          <rect key={i} x={(g.t / es.dureeS) * W} y={0} width={(g.d / es.dureeS) * W} height={H} className="pal-rafale" />
        ))}
        <polyline points={pts} className="pal-trace" />
      </svg>
      <p className="feedback-text">Corrige tôt et peu : un appui bref dès que la bille quitte le centre vaut mieux qu’un long appui quand elle touche la butée.{es.rafales.length ? ' Les bandes claires marquent les rafales.' : ''}</p>
    </div>
  );
}

// ---------- Essai ----------

export function PalonnierRun({ route, onExit }: { route: Route; onExit: () => void }) {
  const { etats, record, startSeance, closeSeance } = useCarnet();
  const echelon = Math.floor(etats.banque.skills[PALONNIER_SKILL]?.echelon ?? 1);
  const force = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('ech')) : 0;
  const es = useMemo(() => makePalEssai(force || echelon, newSeed()), [echelon, force]);
  const [phase, setPhase] = useState<'pret' | 'go' | 'fin'>('pret');
  const [res, setRes] = useState<{ rep?: Reponse[]; br?: BilanReflexe; trace?: number[]; bm?: BilanMaintien } | null>(null);
  const t0 = useRef(0);
  const started = useRef(false);
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      startSeance('libre');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finR = useCallback(
    (rep: Reponse[]) => {
      const e = es as EssaiReflexe;
      const b = bilanReflexe(e, rep);
      setRes({ rep, br: b });
      setPhase('fin');
      signal('fin');
      record({
        module: 'banque', skill: PALONNIER_SKILL, itemKey: e.key, eopn: PALONNIER.eopn, format: 'sprint', echelon: e.echelon, seed: e.seed,
        reponse: `${b.justes}/${e.signaux.length} justes · médiane ${b.medianeMs} ms`, resultat: b.ok ? 'juste' : 'faux', tempsMs: Math.round(performance.now() - t0.current), revision: false,
        ...(b.piege ? { piege: b.piege } : {}),
        sprint: { tentes: e.signaux.length, justes: b.justes, debit: Math.round(60000 / Math.max(1, b.medianeMs)), monte: b.monte, descend: b.descend },
      });
    },
    [es, record],
  );
  const finM = useCallback(
    (trace: number[]) => {
      const e = es as EssaiMaintien;
      const b = bilanMaintien(e, trace);
      setRes({ trace, bm: b });
      setPhase('fin');
      signal('fin');
      record({
        module: 'banque', skill: PALONNIER_SKILL, itemKey: e.key, eopn: PALONNIER.eopn, format: 'sprint', echelon: e.echelon, seed: e.seed,
        reponse: `${Math.round(b.dedans * 100)} % du temps dans les repères`, resultat: b.ok ? 'juste' : 'faux', tempsMs: e.dureeS * 1000, revision: false,
        sprint: { tentes: 100, justes: Math.round(b.dedans * 100), debit: 0, monte: b.monte, descend: b.descend },
      });
    },
    [es, record],
  );

  const fermer = async () => {
    await closeSeance();
    onExit();
  };
  const consigne =
    es.mode === 'maintien'
      ? `Garde la bille entre les repères pendant ${es.dureeS} s : maintiens le pied du côté de la bille pour la ramener au centre.${es.echelon === 5 ? ' Attention aux rafales.' : ''}`
      : es.echelon === 1
        ? 'Dès que la bille part d’un côté, appuie sur le pied du même côté : bille à droite, pied à droite (M) ; bille à gauche, pied à gauche (Q).'
        : es.echelon === 2
          ? 'Même règle, mais l’instrument change de place à l’écran : seule la bille compte, pas la position de l’instrument.'
          : 'Même règle ; si la bille reste au centre et clignote, ne touche à rien.';

  return (
    <Shell route={route} focus>
      <div className={`vol pal${phase === 'go' ? ' chrono' : ''}`}>
        <div className="route">
          <button type="button" className="route-abort" aria-label="Terminer" onClick={fermer}>
            <Icon d={ICON_PATHS.retour} size={16} />
            <span>Terminer</span>
          </button>
          <span className="mono accent wp-free">PALONNIER · ÉCHELON {es.echelon} · {es.mode === 'reflexe' ? 'RÉFLEXE' : 'MAINTIEN'}</span>
          <span className="mono route-count">{phase === 'fin' ? 'FIN' : phase === 'go' ? 'EN COURS' : 'PRÊT'}</span>
        </div>
        <div className="item pal-item">
          <p className="serif pal-q">{consigne}</p>
          {phase === 'pret' && (
            <div className="pal-pret">
              <Bille b={0.55} taille={260} />
              <p className="feedback-text">Le vrai test se passe aux pieds, sur un appareil. Ici, les mains remplacent les pieds : touches Q et M, ou les deux pédales à l’écran. Cela entraîne la règle et le réflexe, pas la coordination des jambes.</p>
              <button type="button" className="btn" onClick={() => ((t0.current = performance.now()), setPhase('go'))} autoFocus>
                Commencer
                <Icon d={ICON_PATHS.fleche} size={20} width={2} />
              </button>
            </div>
          )}
          {phase === 'go' && (es.mode === 'reflexe' ? <Reflexe es={es} onFin={finR} /> : <Maintien es={es} onFin={finM} />)}
          {phase === 'fin' && res && (
            <>
              {res.br && <BilanR es={es as EssaiReflexe} rep={res.rep!} b={res.br} />}
              {res.bm && <BilanM es={es as EssaiMaintien} trace={res.trace!} b={res.bm} />}
              <div className="launch-row">
                <button type="button" className="btn" onClick={fermer} autoFocus>
                  Terminer
                </button>
              </div>
            </>
          )}
          <p className="source-line mono">EOPN-009 · APPROXIMATION AUX MAINS D’UN TEST AUX PIEDS · RÈGLE : LE PIED CHASSE LA BILLE</p>
        </div>
      </div>
    </Shell>
  );
}
