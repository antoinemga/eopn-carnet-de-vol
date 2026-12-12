// Poste multitâche (générateur, spec du fil Épreuves) : poursuite, jauges, calcul, priorité qui change, voyant leurre.
// Téléphone : pouce gauche sur la poursuite, pouce droit sur jauges et calculs. Ordinateur : souris, touches 1-4 et J K L.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { signal } from '../../design/stark/feedback';
import { useCarnet } from '../engine/carnet';
import { allSeances } from '../engine/db';
import { MULTI, MULTI_SKILL, NOM_TACHE, cible, deriveJauge, makeMultiEssai, prioriteA, scorer, type EssaiMulti, type Mesures, type ScoreMulti } from '../gen/multitache';
import { newSeed } from '../lib/rng';
import type { Route } from '../lib/router';
import { Shell } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import './multitache.css';
import './vol.css';

interface Etat {
  t: number;
  tgt: [number, number];
  ret: [number, number];
  jauges: number[];
  calc: number; // index du calcul affiché, −1 sinon
  leurre: boolean;
}

function Poste({ es, onFin }: { es: EssaiMulti; onFin: (m: Mesures) => void }) {
  const [vue, setVue] = useState<Etat>({ t: 0, tgt: [0, 0], ret: [0, 0], jauges: es.jauges.map(() => 0), calc: -1, leurre: false });
  const ret = useRef<[number, number]>([0, 0]);
  const jauges = useRef<number[]>(es.jauges.map(() => 0));
  const rougeDepuis = useRef<(number | null)[]>(es.jauges.map(() => null));
  const m = useRef<Mesures>({ echantillons: [], rouges: [], reponses: [], leurreTouche: 0 });
  const calcRep = useRef<Map<number, boolean>>(new Map());
  const tNow = useRef(0);
  const zone = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    let raf = 0;
    const debut = performance.now();
    let dernier = debut;
    let acc = 0;
    const step = (now: number) => {
      const t = (now - debut) / 1000;
      const dt = Math.min(0.05, (now - dernier) / 1000);
      dernier = now;
      tNow.current = t;
      const tgt = cible(es, t);
      // jauges : dérive, entrée en zone rouge, non traitée en 5 s
      jauges.current = jauges.current.map((v, j) => {
        const nv = Math.max(-1, Math.min(1, v + deriveJauge(es, j, t) * dt));
        const rouge = Math.abs(nv) > es.rouge;
        if (rouge && rougeDepuis.current[j] === null) rougeDepuis.current[j] = t;
        const d = rougeDepuis.current[j];
        if (d !== null && d >= 0 && t - d >= 5) {
          m.current.rouges.push({ t: d, rt: 5 });
          rougeDepuis.current[j] = -1; // compté ; reste rouge jusqu'au prochain toucher
        }
        return nv;
      });
      // échantillon de poursuite toutes les 100 ms
      acc += dt;
      while (acc >= 0.1) {
        acc -= 0.1;
        m.current.echantillons.push({ t, err: Math.hypot(ret.current[0] - tgt[0], ret.current[1] - tgt[1]) / 2 });
      }
      // calcul affiché, réponse manquée
      let calc = -1;
      es.calculs.forEach((c, i) => {
        if (t >= c.t && t < c.t + es.calcFenetreS && !calcRep.current.has(i)) calc = i;
        if (t >= c.t + es.calcFenetreS && !calcRep.current.has(i)) {
          calcRep.current.set(i, false);
          m.current.reponses.push({ t: c.t, ok: false, ms: null });
        }
      });
      const leurre = es.leurres.some((l) => t >= l && t < l + 2);
      setVue({ t, tgt, ret: [...ret.current], jauges: [...jauges.current], calc, leurre });
      if (t >= es.dureeS) {
        // calculs encore affichés : sans réponse
        return onFin(m.current);
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [es, onFin]);

  const toucherJauge = useCallback(
    (j: number) => {
      const d = rougeDepuis.current[j];
      if (d !== null && d >= 0) m.current.rouges.push({ t: d, rt: tNow.current - d });
      rougeDepuis.current[j] = null;
      jauges.current[j] = 0;
    },
    [],
  );
  const repondre = useCallback(
    (k: number) => {
      const i = es.calculs.findIndex((c, i) => tNow.current >= c.t && tNow.current < c.t + es.calcFenetreS && !calcRep.current.has(i));
      if (i < 0) return;
      const c = es.calculs[i];
      const ok = k === c.juste;
      calcRep.current.set(i, ok);
      m.current.reponses.push({ t: c.t, ok, ms: Math.round((tNow.current - c.t) * 1000) });
      signal(ok ? 'juste' : 'faux');
    },
    [es],
  );

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const j = Number(k) - 1;
      if (j >= 0 && j < es.jauges.length) (e.preventDefault(), toucherJauge(j));
      const c = ['j', 'k', 'l'].indexOf(k);
      if (c >= 0) (e.preventDefault(), repondre(c));
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [es, toucherJauge, repondre]);

  // Poursuite : souris = position absolue ; doigt = glisser relatif (le pouce ne cache pas le réticule)
  const bouge = (e: React.PointerEvent) => {
    const z = zone.current!.getBoundingClientRect();
    if (e.pointerType === 'mouse') {
      ret.current = [Math.max(-1, Math.min(1, ((e.clientX - z.left) / z.width) * 2 - 1)), Math.max(-1, Math.min(1, ((e.clientY - z.top) / z.height) * 2 - 1))];
      return;
    }
    if (!drag.current) return;
    const dx = ((e.clientX - drag.current.x) / z.width) * 2;
    const dy = ((e.clientY - drag.current.y) / z.height) * 2;
    drag.current = { x: e.clientX, y: e.clientY };
    ret.current = [Math.max(-1, Math.min(1, ret.current[0] + dx)), Math.max(-1, Math.min(1, ret.current[1] + dy))];
  };

  const prio = prioriteA(es, vue.t);
  const changement = es.priorites.some((p) => p.t > 0 && vue.t >= p.t && vue.t < p.t + 3);
  const c = vue.calc >= 0 ? es.calculs[vue.calc] : null;
  const pos = (v: number) => `${((v + 1) / 2) * 100}%`;

  return (
    <div className="mt-poste">
      <div className={`mt-prio${changement ? ' change' : ''}`}>
        <span className="mono">PRIORITÉ</span>
        <span className="serif">{NOM_TACHE[prio]}</span>
        <span className="mono muted mt-temps">{Math.max(0, Math.ceil(es.dureeS - vue.t))} S</span>
      </div>
      <div className="mt-grille">
        <div
          ref={zone}
          className={`mt-zone${prio === 'poursuite' ? ' prio' : ''}`}
          onPointerMove={bouge}
          onPointerDown={(e) => {
            (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY };
            bouge(e);
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        >
          <span className="mt-cible" style={{ left: pos(vue.tgt[0]), top: pos(vue.tgt[1]) }} />
          <span className="mt-reticule" style={{ left: pos(vue.ret[0]), top: pos(vue.ret[1]) }} />
          <span className="mono muted mt-zone-l">POURSUITE · GARDE LE RÉTICULE SUR LA CIBLE</span>
        </div>
        <div className="mt-droite">
          <div className={`mt-jauges${prio === 'jauges' ? ' prio' : ''}`}>
            {vue.jauges.map((v, j) => (
              <button key={j} type="button" className={`mt-jauge${Math.abs(v) > es.rouge ? ' rouge' : ''}`} onPointerDown={(e) => (e.preventDefault(), toucherJauge(j))} aria-label={`Jauge ${j + 1}`}>
                <span className="mt-j-rouge haut" />
                <span className="mt-j-rouge bas" />
                <span className="mt-j-zero" />
                <span className="mt-aiguille" style={{ top: `${((1 - v) / 2) * 100}%` }} />
                <span className="mono mt-j-l">{j + 1}</span>
              </button>
            ))}
            {es.echelon === 5 && (
              <button type="button" className={`mt-leurre${vue.leurre ? ' on' : ''}`} onPointerDown={(e) => (e.preventDefault(), (m.current.leurreTouche += 1), signal('faux'))} aria-label="Voyant">
                <span />
                <span className="mono">VOYANT</span>
              </button>
            )}
          </div>
          {es.calculs.length > 0 && (
            <div className={`mt-calc${prio === 'calcul' ? ' prio' : ''}`}>
              {c ? (
                <>
                  <span className="serif mt-op">{c.texte}</span>
                  <div className="mt-choix">
                    {c.choix.map((v, k) => (
                      <button key={k} type="button" className="mt-c" onPointerDown={(e) => (e.preventDefault(), repondre(k))}>
                        {v}
                        <span className="mono muted">{'JKL'[k]}</span>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <span className="mono muted mt-attente">CALCUL · EN ATTENTE</span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Barre({ nom, v, prio, detail }: { nom: string; v: number; prio: number; detail: string }) {
  return (
    <div className="mt-barre">
      <span className="mono">{nom.toUpperCase()}{prio ? ` · PRIORITÉ ${Math.round(prio)} S` : ''}</span>
      <div className="mt-barre-r">
        <span style={{ width: `${Math.round(v * 100)}%` }} />
      </div>
      <span className="mono mt-barre-v">{Math.round(v * 100)} %</span>
      <span className="mt-barre-d">{detail}</span>
    </div>
  );
}

export function MultitacheRun({ route, onExit }: { route: Route; onExit: () => void }) {
  const { etats, record, startSeance, closeSeance } = useCarnet();
  const echelon = Math.floor(etats.banque.skills[MULTI_SKILL]?.echelon ?? 1);
  const force = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('ech')) : 0;
  const es = useMemo(() => makeMultiEssai(force || echelon, newSeed()), [echelon, force]);
  const [phase, setPhase] = useState<'pret' | 'go' | 'fin'>('pret');
  const [score, setScore] = useState<ScoreMulti | null>(null);
  const [histo, setHisto] = useState<number[]>([]);
  const started = useRef(false);
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      startSeance('libre');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fin = useCallback(
    (m: Mesures) => {
      const s = scorer(es, m);
      setScore(s);
      setPhase('fin');
      signal('fin');
      record({
        module: 'banque', skill: MULTI_SKILL, itemKey: es.key, eopn: MULTI.eopn, format: 'sprint', echelon: es.echelon, seed: es.seed,
        reponse: `score ${Math.round(s.compose * 100)} % · poursuite ${Math.round(s.poursuite * 100)} · jauges ${Math.round(s.jauges * 100)}${s.calcul !== null ? ` · calcul ${Math.round(s.calcul * 100)}` : ''}`,
        resultat: s.ok ? 'juste' : 'faux', tempsMs: es.dureeS * 1000, revision: false,
        ...(s.piege ? { piege: s.piege } : {}),
        sprint: { tentes: 100, justes: Math.round(s.compose * 100), debit: 0, monte: s.monte, descend: s.descend },
      });
      void allSeances().then((ss) =>
        setHisto(
          ss
            .flatMap((x) => x.tentatives ?? [])
            .filter((t) => t.skill === MULTI_SKILL && t.sprint)
            .sort((a, b) => a.ts - b.ts)
            .slice(-12)
            .map((t) => t.sprint!.justes),
        ),
      );
    },
    [es, record],
  );

  const fermer = async () => {
    await closeSeance();
    onExit();
  };
  const dureePrio = (t: string) => es.priorites.reduce((s, p, i) => s + (p.tache === t ? (es.priorites[i + 1]?.t ?? es.dureeS) - p.t : 0), 0);
  const prios = es.priorites.map((p) => `${NOM_TACHE[p.tache]}${p.t ? ` à ${p.t} s` : ''}`).join(', puis ');

  return (
    <Shell route={route} focus>
      <div className={`vol mt${phase === 'go' ? ' chrono' : ''}`}>
        <div className="route">
          <button type="button" className="route-abort" aria-label="Terminer" onClick={fermer}>
            <Icon d={ICON_PATHS.retour} size={16} />
            <span>Terminer</span>
          </button>
          <span className="mono accent wp-free">MULTITÂCHE · ÉCHELON {es.echelon} · {es.dureeS} S</span>
          <span className="mono route-count">{phase === 'fin' ? 'FIN' : phase === 'go' ? 'EN COURS' : 'PRÊT'}</span>
        </div>
        {phase === 'pret' && (
          <div className="item mt-pret">
            <p className="serif mt-q">Trois tâches en même temps. Garde le réticule sur la cible, recentre une jauge dès que son aiguille entre dans le rouge{es.calculs.length ? ', réponds aux calculs' : ''}. La tâche prioritaire compte double.</p>
            <ul className="mt-consignes">
              <li>Priorité : {prios}{es.priorites.length > 1 ? ' (le bandeau change : adapte-toi tout de suite)' : ''}.</li>
              <li>Ordinateur : souris pour la poursuite, touches 1 à {es.jauges.length} pour les jauges{es.calculs.length ? ', J K L pour les calculs' : ''}. Téléphone : pouce gauche qui glisse sur la poursuite, pouce droit pour le reste.</li>
              {es.echelon === 5 && <li>Un voyant clignotera : il ne demande rien, n’y touche pas.</li>}
            </ul>
            <button type="button" className="btn" onClick={() => setPhase('go')} autoFocus>
              Commencer
              <Icon d={ICON_PATHS.fleche} size={20} width={2} />
            </button>
            <p className="source-line mono">EOPN-013 · APPROXIMATION D’ENTRAÎNEMENT : NOM ET CONTENU DU TEST RAPPORTÉS PAR DES SOURCES SECONDAIRES SEULEMENT</p>
          </div>
        )}
        {phase === 'go' && <Poste es={es} onFin={fin} />}
        {phase === 'fin' && score && (
          <div className="item mt-fin">
            <div className="mt-score">
              <span className={`serif mt-big${score.ok ? ' ok' : ''}`}>{Math.round(score.compose * 100)} %</span>
              <span className="mono muted">SCORE COMPOSÉ · RÉUSSI À PARTIR DE 70 % (SEUIL PROVISOIRE)</span>
            </div>
            <Barre nom="poursuite" v={score.poursuite} prio={dureePrio('poursuite')} detail={`erreur moyenne ${score.errMoy.toFixed(0)} % de la zone · ${Math.round(score.surCible * 100)} % du temps sur la cible`} />
            <Barre nom="jauges" v={score.jauges} prio={dureePrio('jauges')} detail={score.rtMoy === null ? 'aucune aiguille dans le rouge' : `réaction moyenne ${score.rtMoy.toFixed(1)} s · ${score.nonTraites} non traitée${score.nonTraites > 1 ? 's' : ''} en 5 s`} />
            {score.calcul !== null && <Barre nom="calcul" v={score.calcul} prio={dureePrio('calcul')} detail={`${score.calcJustes}/${score.calcTotal} justes`} />}
            {score.piege && (
              <p className="feedback-title bad">
                {score.piege === 'multitache-leurre' ? 'Voyant leurre touché : il ne demandait rien.' : 'Changement de priorité suivi trop tard : la nouvelle tâche prioritaire a été négligée plus de 5 s.'}
              </p>
            )}
            {histo.length > 1 && (
              <svg viewBox="0 0 300 70" className="mt-histo" aria-label="Scores des derniers essais">
                <line x1={0} x2={300} y1={70 - 0.7 * 64} y2={70 - 0.7 * 64} className="mt-seuil" />
                <polyline points={histo.map((v, i) => `${(i / (histo.length - 1)) * 290 + 5},${70 - (v / 100) * 64}`).join(' ')} className="mt-courbe" />
                {histo.map((v, i) => (
                  <circle key={i} cx={(i / (histo.length - 1)) * 290 + 5} cy={70 - (v / 100) * 64} r={2.6} className="mt-pt" />
                ))}
              </svg>
            )}
            <p className="feedback-text">Ne fixe jamais une seule tâche plus de 2 secondes : fais tourner ton regard poursuite, jauges, calcul, comme un circuit visuel de pilote.</p>
            <div className="launch-row">
              <button type="button" className="btn" onClick={fermer} autoFocus>
                Terminer
              </button>
            </div>
          </div>
        )}
      </div>
    </Shell>
  );
}
