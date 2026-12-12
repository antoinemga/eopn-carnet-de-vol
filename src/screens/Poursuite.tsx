// Poursuite en double tâche (générateur, spec du fil Épreuves) : 8 essais de 50 s aux phases progressives.
// Manche en commande de vitesse (comme un avion, pas comme une souris), bille au palonnier, calcul, alarme à ignorer.
// On juge la progression : pente de l'erreur sur les 8 essais.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { signal } from '../../design/stark/feedback';
import { Palonnier } from '../components/widgets/Palonnier';
import { useCarnet } from '../engine/carnet';
import { allSeances } from '../engine/db';
import { PHASES, POURSUITE, POURSUITE_SKILL, bilanEssai, cibleP, makeSeance, pasP, pente, type BilanP, type EssaiP, type MesuresP } from '../gen/poursuite';
import { newSeed } from '../lib/rng';
import type { Route } from '../lib/router';
import { Shell } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import { Bille } from './PalonnierEp';
import './multitache.css';
import './poursuite.css';
import './vol.css';

// ---------- Manche virtuel ----------

function Manche({ onManche }: { onManche: (m: [number, number]) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [k, setK] = useState<[number, number]>([0, 0]);
  const actif = useRef(false);
  const lire = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    let x = ((e.clientX - r.left) / r.width) * 2 - 1, y = ((e.clientY - r.top) / r.height) * 2 - 1;
    const n = Math.hypot(x, y);
    if (n > 1) (x /= n, y /= n);
    setK([x, y]);
    onManche([x, y]);
  };
  const lacher = () => {
    actif.current = false;
    setK([0, 0]);
    onManche([0, 0]);
  };
  return (
    <div
      ref={ref}
      className="pr-manche"
      onPointerDown={(e) => {
        actif.current = true;
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        lire(e);
      }}
      onPointerMove={(e) => actif.current && lire(e)}
      onPointerUp={lacher}
      onPointerCancel={lacher}
      aria-label="Manche"
    >
      <span className="pr-manche-croix" />
      <span className="pr-manche-bouton" style={{ left: `${50 + k[0] * 38}%`, top: `${50 + k[1] * 38}%` }} />
      <span className="mono muted pr-manche-l">MANCHE · FLÈCHES</span>
    </div>
  );
}

// ---------- Un essai ----------

function Essai({ es, onFin }: { es: EssaiP; onFin: (m: MesuresP) => void }) {
  const [vue, setVue] = useState({ t: 0, c: [0, 0] as [number, number], r: [0, 0] as [number, number], b: 0, calc: -1, alarme: false });
  const manche = useRef<[number, number]>([0, 0]);
  const fleches = useRef({ g: false, d: false, h: false, b: false });
  const fl = useRef<[number, number]>([0, 0]);
  const pied = useRef<-1 | 0 | 1>(0);
  const m = useRef<MesuresP>({ err: [], bille: [], calc: [], alarme: 0 });
  const rep = useRef<Map<number, boolean>>(new Map());
  const tNow = useRef(0);

  useEffect(() => {
    let raf = 0;
    const debut = performance.now();
    let dernier = debut;
    let acc = 0;
    let s = { x: 0, y: 0, vx: 0, vy: 0, b: 0 };
    const step = (now: number) => {
      const t = (now - debut) / 1000;
      const dt = Math.min(0.05, (now - dernier) / 1000);
      dernier = now;
      tNow.current = t;
      // flèches : déflexion progressive (0 → plein débattement en 0,25 s)
      const f = fleches.current;
      const cible2 = [(f.d ? 1 : 0) - (f.g ? 1 : 0), (f.b ? 1 : 0) - (f.h ? 1 : 0)];
      fl.current = fl.current.map((v, i) => v + Math.max(-dt * 4, Math.min(dt * 4, cible2[i] - v))) as [number, number];
      const mm: [number, number] = [Math.max(-1, Math.min(1, manche.current[0] + fl.current[0])), Math.max(-1, Math.min(1, manche.current[1] + fl.current[1]))];
      s = pasP(es, s, mm, es.palonnier ? pied.current : 0, t, dt);
      const c = cibleP(es, t);
      acc += dt;
      while (acc >= 0.1) {
        acc -= 0.1;
        m.current.err.push(Math.hypot(c[0] - s.x, c[1] - s.y) / 2);
        if (es.palonnier) m.current.bille.push(Math.abs(s.b));
      }
      let calc = -1;
      es.calculs.forEach((k, i) => {
        if (t >= k.t && t < k.t + es.calcFenetreS && !rep.current.has(i)) calc = i;
        if (t >= k.t + es.calcFenetreS && !rep.current.has(i)) (rep.current.set(i, false), m.current.calc.push({ ok: false }));
      });
      setVue({ t, c, r: [s.x, s.y], b: s.b, calc, alarme: es.alarmes.some((a) => t >= a && t < a + 2.5) });
      if (t >= es.dureeS) return onFin(m.current);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [es, onFin]);

  const repondre = useCallback(
    (k: number) => {
      const i = es.calculs.findIndex((c, i) => tNow.current >= c.t && tNow.current < c.t + es.calcFenetreS && !rep.current.has(i));
      if (i < 0) return;
      const ok = k === es.calculs[i].juste;
      rep.current.set(i, ok);
      m.current.calc.push({ ok });
      signal(ok ? 'juste' : 'faux');
    },
    [es],
  );

  useEffect(() => {
    const K: Record<string, 'g' | 'd' | 'h' | 'b'> = { ArrowLeft: 'g', ArrowRight: 'd', ArrowUp: 'h', ArrowDown: 'b' };
    const bas = (e: KeyboardEvent) => {
      if (K[e.key]) (e.preventDefault(), (fleches.current[K[e.key]] = true));
      const c = ['j', 'k', 'l'].indexOf(e.key.toLowerCase());
      if (c >= 0 && es.calcul) (e.preventDefault(), repondre(c));
    };
    const haut = (e: KeyboardEvent) => {
      if (K[e.key]) fleches.current[K[e.key]] = false;
    };
    window.addEventListener('keydown', bas);
    window.addEventListener('keyup', haut);
    return () => (window.removeEventListener('keydown', bas), window.removeEventListener('keyup', haut));
  }, [es, repondre]);

  const pos = (v: number) => `${((v + 1) / 2) * 100}%`;
  const c = vue.calc >= 0 ? es.calculs[vue.calc] : null;
  return (
    <div className="mt-poste pr-poste">
      <div className="mt-prio">
        <span className="mono">ESSAI {es.n}/8</span>
        <span className="pr-phase">{PHASES[es.n - 1]}</span>
        <span className="mono muted mt-temps">{Math.max(0, Math.ceil(es.dureeS - vue.t))} S</span>
      </div>
      <div className="mt-grille">
        <div className="mt-zone pr-zone">
          <span className="mt-cible" style={{ left: pos(vue.c[0]), top: pos(vue.c[1]) }} />
          <span className="mt-reticule pr-reticule" style={{ left: pos(vue.r[0]), top: pos(vue.r[1]) }} />
          {es.calcul && (
            <div className="pr-calc">
              {c ? (
                <>
                  <span className="serif">{c.texte}</span>
                  {c.choix.map((v, k) => (
                    <button key={k} type="button" className="mt-c" onPointerDown={(e) => (e.preventDefault(), repondre(k))}>
                      {v}
                      <span className="mono muted">{'JKL'[k]}</span>
                    </button>
                  ))}
                </>
              ) : (
                <span className="mono muted">CALCUL</span>
              )}
            </div>
          )}
          {es.alarme && (
            <button type="button" className={`mt-leurre pr-alarme${vue.alarme ? ' on' : ''}`} onPointerDown={(e) => (e.preventDefault(), (m.current.alarme += 1), signal('faux'))} aria-label="Alarme">
              <span />
              <span className="mono">ALARME</span>
            </button>
          )}
        </div>
        <div className="mt-droite pr-droite">
          <Manche onManche={(v) => (manche.current = v)} />
          {es.palonnier && (
            <div className="pr-pal">
              <Bille b={vue.b} repere={0.25} taille={240} />
              <Palonnier onPied={(p) => (pied.current = p)} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- Séance ----------

export function PoursuiteRun({ route, onExit }: { route: Route; onExit: () => void }) {
  const { etats, record, startSeance, closeSeance } = useCarnet();
  const echelon = Math.floor(etats.banque.skills[POURSUITE_SKILL]?.echelon ?? 1);
  const force = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('ech')) : 0;
  const se = useMemo(() => makeSeance(force || echelon, newSeed()), [echelon, force]);
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<'pret' | 'go' | 'pause' | 'fin'>('pret');
  const [bilans, setBilans] = useState<BilanP[]>([]);
  const [avant, setAvant] = useState<number | null>(null);
  const started = useRef(false);
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      startSeance('libre');
      // moyenne de la dernière séance de poursuite, pour comparer
      void allSeances().then((ss) => {
        const prec = ss
          .filter((s) => s.tentatives?.some((t) => t.skill === POURSUITE_SKILL))
          .sort((a, b) => b.debut - a.debut)[0];
        if (!prec) return;
        const v = prec.tentatives.filter((t) => t.skill === POURSUITE_SKILL && t.sprint).map((t) => (100 - t.sprint!.justes) / 100);
        if (v.length) setAvant(v.reduce((a, b) => a + b, 0) / v.length);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const es = se.essais[i];
  const fin = useCallback(
    (m: MesuresP) => {
      const b = bilanEssai(es, m);
      const tous = [...bilans, b];
      setBilans(tous);
      const dernier = i === 7;
      const p = pente(tous.map((x) => x.rms));
      const fin2 = tous.slice(-2).reduce((s, x) => s + x.rms, 0) / Math.min(2, tous.length);
      record({
        module: 'banque', skill: POURSUITE_SKILL, itemKey: es.key, eopn: POURSUITE.eopn, format: 'sprint', echelon: se.echelon, seed: es.seed,
        reponse: `essai ${es.n}/8 · erreur ${Math.round(b.rms * 100)} %${b.billeCentree !== null ? ` · bille ${Math.round(b.billeCentree * 100)} %` : ''}${es.calcul ? ` · calcul ${b.calcJustes}/${b.calcTotal}` : ''}`,
        resultat: b.ok ? 'juste' : 'faux', tempsMs: es.dureeS * 1000, revision: false,
        ...(b.piege ? { piege: b.piege } : {}),
        // l'échelon ne bouge qu'à la fin de la séance : niveau des deux derniers essais et pente
        sprint: { tentes: 100, justes: Math.max(0, Math.round((1 - b.rms) * 100)), debit: 0, monte: dernier && fin2 < 0.07 && p <= 0.002, descend: dernier && fin2 > 0.18 },
      });
      signal('fin');
      setPhase(dernier ? 'fin' : 'pause');
    },
    [es, i, bilans, se, record],
  );

  const fermer = async () => {
    await closeSeance();
    onExit();
  };

  const b = bilans.at(-1);
  const p = pente(bilans.map((x) => x.rms));
  const moy = bilans.length ? bilans.reduce((s, x) => s + x.rms, 0) / bilans.length : 0;

  return (
    <Shell route={route} focus>
      <div className={`vol mt pr${phase === 'go' ? ' chrono' : ''}`}>
        <div className="route">
          <button type="button" className="route-abort" aria-label="Terminer" onClick={fermer}>
            <Icon d={ICON_PATHS.retour} size={16} />
            <span>Terminer</span>
          </button>
          <span className="mono accent wp-free">POURSUITE · ÉCHELON {se.echelon}{se.essais[0].inertie ? ' · INERTIE' : ''}</span>
          <span className="mono route-count">{phase === 'fin' ? 'FIN' : `${i + 1}/8`}</span>
        </div>
        {phase === 'pret' && (
          <div className="item mt-pret">
            <p className="serif mt-q">Garde le réticule sur la cible pendant 8 essais de 50 s. Le manche commande la vitesse du réticule, pas sa position : petites corrections, souvent.</p>
            <ul className="mt-consignes">
              <li>Essais 1-2 : manche seul. 3-4 : la bille glisse, centre-la au palonnier (bille à droite, pied à droite), sinon elle pousse le réticule de côté. 5-6 : calcul mental en plus. 7-8 : une alarme clignote, n’y touche pas.</li>
              <li>Ordinateur : flèches (ou le manche à la souris), Q et M pour les pieds, J K L pour les calculs. Téléphone : pouce gauche sur le manche, pouce droit pour les pieds et les calculs.</li>
              {se.essais[0].inertie > 0 && <li>Inertie : le réticule répond en retard. Anticipe, et relâche avant d’arriver sur la cible.</li>}
            </ul>
            <button type="button" className="btn" onClick={() => setPhase('go')} autoFocus>
              Commencer l’essai 1
              <Icon d={ICON_PATHS.fleche} size={20} width={2} />
            </button>
            <p className="source-line mono">EOPN-015 (SECPIL) · APPROXIMATION : LE VRAI TEST SE PASSE EN CABINE, MANCHE ET PALONNIER ; DÉROULÉ RAPPORTÉ PAR UNE SOURCE SECONDAIRE</p>
          </div>
        )}
        {phase === 'go' && <Essai key={i} es={es} onFin={fin} />}
        {phase === 'pause' && b && (
          <div className="item mt-pret">
            <span className="mono muted">ESSAI {i + 1} TERMINÉ</span>
            <div className="pal-stats">
              <div><span className="serif pal-big">{Math.round(b.rms * 100)} %</span><span className="mono muted">ERREUR (RMS, PART DE LA ZONE)</span></div>
              <div><span className="serif pal-big">{Math.round(b.surCible * 100)} %</span><span className="mono muted">DU TEMPS SUR LA CIBLE</span></div>
              {b.billeCentree !== null && <div><span className="serif pal-big">{Math.round(b.billeCentree * 100)} %</span><span className="mono muted">BILLE CENTRÉE</span></div>}
              {es.calcul && <div><span className="serif pal-big">{b.calcJustes}/{b.calcTotal}</span><span className="mono muted">CALCULS</span></div>}
              {es.alarme && <div><span className={`serif pal-big${b.alarme ? '' : ' ok'}`}>{b.alarme}</span><span className="mono muted">ALARME TOUCHÉE</span></div>}
            </div>
            <p className="feedback-text">Essai suivant : {PHASES[i + 1].toLowerCase()}.</p>
            <button type="button" className="btn" onClick={() => (setI(i + 1), setPhase('go'))} autoFocus>
              Essai {i + 2}
              <Icon d={ICON_PATHS.fleche} size={20} width={2} />
            </button>
          </div>
        )}
        {phase === 'fin' && (
          <div className="item mt-fin">
            <div className="mt-score">
              <span className={`serif mt-big${p < 0 ? ' ok' : ''}`}>{p < 0 ? 'En progrès' : p > 0.005 ? 'En recul' : 'Stable'}</span>
              <span className="mono muted">PENTE DE L’ERREUR SUR 8 ESSAIS : {(p * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1, signDisplay: 'always' })} POINT PAR ESSAI · MOYENNE {Math.round(moy * 100)} %{avant !== null ? ` · SÉANCE PRÉCÉDENTE ${Math.round(avant * 100)} %` : ''}</span>
            </div>
            <Courbe v={bilans.map((x) => x.rms)} />
            {bilans.some((x) => x.alarme) && <p className="feedback-title bad">Alarme touchée {bilans.reduce((s, x) => s + x.alarme, 0)} fois : elle ne demandait rien.</p>}
            <p className="feedback-text">{p < 0 ? 'Le jugement porte sur la progression : c’est la bonne direction, même si le niveau reste à monter. ' : ''}Petites corrections, souvent. Un grand coup de manche te fait dépasser la cible.</p>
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

function Courbe({ v }: { v: number[] }) {
  const W = 400, H = 120, max = Math.max(0.3, ...v);
  const x = (i: number) => 20 + (i / 7) * (W - 40);
  const y = (e: number) => H - 14 - (e / max) * (H - 28);
  const p = pente(v), my = v.reduce((s, e) => s + e, 0) / v.length, mx = (v.length - 1) / 2;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="pal-graphe pr-courbe" aria-label="Erreur par essai">
      <line x1={x(0)} x2={x(7)} y1={y(my - p * mx)} y2={y(my + p * (7 - mx))} className="pal-cible" />
      <polyline points={v.map((e, i) => `${x(i)},${y(e)}`).join(' ')} className="pal-trace" />
      {v.map((e, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(e)} r={3.5} className="mt-pt" />
          <text x={x(i)} y={H - 2} textAnchor="middle" className="pal-axe-l">{i + 1}</text>
          <text x={x(i)} y={y(e) - 7} textAnchor="middle" className="pal-axe-l">{Math.round(e * 100)}</text>
        </g>
      ))}
    </svg>
  );
}
