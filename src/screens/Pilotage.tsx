// Pilotage tête haute (Cockpit, S'entraîner) : un vrai exercice de pilotage au vecteur vitesse.
// Séance de 4 missions selon l'échelon (palier, virage au cap, mise en palier, couloir de portes, consignes combinées).
// Chaque mission : briefing (la loi à appliquer, chiffrée), vol, débriefing rejouable (vue de dessus, profil, curseur).
// Règle chrono pendant le vol : aucun effet de plus de 90 ms, son seulement pour une porte passée ou manquée.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SourceTag } from '../../design/stark/components';
import { signal } from '../../design/stark/feedback';
import { useCarnet } from '../engine/carnet';
import {
  PILOTAGE, PILOTAGE_SKILL, avanceAlt, avanceCap, bilan, charge, cibleA, clamp, echantillon, ecartCap, franchir, incidence, makeMission,
  makeSeance, pas, tauxVirage, turbulence, varioFtMin, verdictSeance,
  type Avion, type BilanPil, type Echantillon, type Franchissement, type Mission,
} from '../gen/pilotage';
import { Hud, type Bugs, type Geo, type Vol } from '../instruments/Hud';
import { dessinerManche, lireInverse, useManche, INVERSE_KEY } from '../instruments/manche';
import { newSeed } from '../lib/rng';
import type { Route } from '../lib/router';
import { Shell } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import './hud.css';
import './multitache.css';
import './palonnier.css';
import './pilotage.css';
import './vol.css';

const R = Math.PI / 180;
const fr = (v: number, d = 0) => v.toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: d });
const pad3 = (h: number) => String(Math.round(((h % 360) + 360) % 360) % 360).padStart(3, '0');

/** État de simulation → ce que dessine le collimateur. L'assiette affichée pose le vecteur vitesse sur le barreau de sa pente. */
export function versVol(s: Avion): Vol {
  const a = incidence(s.spd, charge(s.bank, s.gamma));
  return { pitch: s.gamma + a * Math.cos(s.bank * R), bank: s.bank, hdg: s.hdg, spd: s.spd, alt: s.alt, thr: s.thr, gamma: s.gamma, alpha: a, nord: s.n, est: s.e };
}

/** Projection d'un point du monde (ft) dans le collimateur, ou null s'il est derrière. */
/** Direction (angle écran) d'un point du monde, même derrière l'avion : sert à la flèche de rappel au bord du collimateur. */
export function directionEcran(s: Avion, g: Geo, n: number, e: number, alt: number) {
  const dn = n - s.n, de = e - s.e, du = alt - s.alt;
  const ps = Math.sin(s.hdg * R), pc = Math.cos(s.hdg * R);
  const F = dn * pc + de * ps, Rt = -dn * ps + de * pc;
  const th = g.v.pitch * R, ph = s.bank * R;
  const u1 = -F * Math.sin(th) + du * Math.cos(th);
  const r2 = Rt * Math.cos(ph) - u1 * Math.sin(ph);
  const u2 = u1 * Math.cos(ph) + Rt * Math.sin(ph);
  return Math.atan2(-u2, r2);
}

export function projeter(s: Avion, g: Geo, n: number, e: number, alt: number) {
  const dn = n - s.n, de = e - s.e, du = alt - s.alt;
  const ps = Math.sin(s.hdg * R), pc = Math.cos(s.hdg * R);
  const F = dn * pc + de * ps, Rt = -dn * ps + de * pc;
  const th = g.v.pitch * R, ph = s.bank * R;
  const x1 = F * Math.cos(th) + du * Math.sin(th);
  const u1 = -F * Math.sin(th) + du * Math.cos(th);
  if (x1 < 60) return null;
  const r2 = Rt * Math.cos(ph) - u1 * Math.sin(ph);
  const u2 = u1 * Math.cos(ph) + Rt * Math.sin(ph);
  const f = g.ppd / R;
  return { x: g.cx + (f * r2) / x1, y: g.cy - (f * u2) / x1, d: x1 };
}

function dessinerPortes(ctx: CanvasRenderingContext2D, g: Geo, s: Avion, m: Mission, k: number, guide: boolean) {
  // porte suivante hors champ (ou derrière) : flèche laiton au bord du collimateur, dans sa direction
  if (k < m.portes.length) {
    const p = m.portes[k];
    const c = projeter(s, g, p.n, p.e, p.alt);
    const ax = g.W * 0.3, ay = g.H * 0.36;
    const dedans = c && Math.abs(c.x - g.cx) < ax && Math.abs(c.y - g.cy) < ay;
    if (!dedans) {
      const a = c ? Math.atan2(c.y - g.cy, c.x - g.cx) : directionEcran(s, g, p.n, p.e, p.alt);
      const x = g.cx + Math.cos(a) * ax, y = g.cy + Math.sin(a) * ay;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      ctx.fillStyle = g.ACC;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-6, -9);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-6, 9);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  for (let i = Math.min(m.portes.length - 1, k + 3); i >= k; i--) {
    const p = m.portes[i];
    const rx = -Math.sin(p.hdg * R), ry = Math.cos(p.hdg * R); // droite de la porte, en (n, e)
    const coins = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([a, b]) => projeter(s, g, p.n + rx * a * (p.l / 2), p.e + ry * a * (p.l / 2), p.alt + b * (p.h / 2)));
    if (coins.some((c) => !c)) continue;
    const next = i === k;
    ctx.strokeStyle = next ? g.HOLO : g.FAINT;
    ctx.lineWidth = next ? 2.2 : 1.2;
    ctx.beginPath();
    coins.forEach((c, j) => (j ? ctx.lineTo(c!.x, c!.y) : ctx.moveTo(c!.x, c!.y)));
    ctx.closePath();
    ctx.stroke();
    if (next) {
      // coins marqués et losange au centre : le point à viser avec le vecteur vitesse
      const c = projeter(s, g, p.n, p.e, p.alt);
      if (c) {
        ctx.strokeStyle = g.ACC;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(c.x, c.y - 6);
        ctx.lineTo(c.x + 6, c.y);
        ctx.lineTo(c.x, c.y + 6);
        ctx.lineTo(c.x - 6, c.y);
        ctx.closePath();
        ctx.stroke();
        if (guide) {
          // aux échelons 1 et 2 : trait du vecteur vitesse vers le centre de la porte
          const fy = g.cy + (g.v.alpha ?? 0) * g.ppd;
          ctx.setLineDash([2, 5]);
          ctx.strokeStyle = g.FAINT;
          ctx.beginPath();
          ctx.moveTo(g.cx, fy);
          ctx.lineTo(c.x, c.y);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    }
  }
}

// ---------- Vol ----------

interface Resultat {
  trace: Echantillon[];
  franch: Franchissement[];
  b: BilanPil;
}

export function VolHud({ m, inverse, onFin }: { m: Mission; inverse: boolean; onFin: (r: Resultat) => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const [parti, setParti] = useState(false);
  const etat = useRef<Avion>({ ...m.init });
  const turb = useMemo(() => turbulence(m.seed, m.turb), [m.seed, m.turb]);
  const manche = useManche(stage, { actif: true, thr0: m.init.thr, inverse });
  const trace = useRef<Echantillon[]>([echantillon(m.init)]);
  const franch = useRef<Franchissement[]>([]);
  const kPorte = useRef(0);
  const fini = useRef(false);
  const [hud, setHud] = useState({ t: 0, k: 0, porte: 0, indice: '' as '' | 'cap' | 'alt', passees: 0, flash: '' as '' | 'ok' | 'rate' });
  const vol = useRef<Vol>(versVol(m.init));
  const bugs = useRef<Bugs | null>(null);
  const partiRef = useRef(false);
  const flashT = useRef(0);
  partiRef.current = parti;

  // départ : n'importe quelle commande, Espace ou le bouton
  useEffect(() => {
    if (parti) return;
    const k = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') (e.preventDefault(), setParti(true));
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [parti]);

  useEffect(() => {
    let raf = 0;
    let t0 = performance.now();
    let acc = 0, ui = 0;
    const DT = 1 / 120;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (t - t0) / 1000);
      t0 = t;
      const cmd = manche.lire(dt);
      if (!partiRef.current) {
        if (manche.brut.source) setParti(true);
        vol.current = versVol(etat.current);
      } else if (!fini.current) {
        acc += dt;
        while (acc >= DT) {
          acc -= DT;
          const a = etat.current;
          const b = pas(a, cmd, DT, turb);
          const k = kPorte.current;
          if (k < m.portes.length) {
            const f = franchir(m.portes[k], k, a, b);
            if (f) {
              franch.current.push(f);
              kPorte.current++;
              signal(f.ok ? 'juste' : 'faux', true);
              flashT.current = performance.now();
              setHud((h) => ({ ...h, flash: f.ok ? 'ok' : 'rate', passees: h.passees + (f.ok ? 1 : 0) }));
            }
          }
          etat.current = b;
          if (b.t - trace.current[trace.current.length - 1].t >= 0.1) trace.current.push(echantillon(b));
          if (b.t >= m.dureeS || b.alt <= 0) {
            fini.current = true;
            trace.current.push(echantillon(b));
            const res = { trace: trace.current, franch: franch.current, b: bilan(m, trace.current, franch.current) };
            signal('fin');
            onFin(res);
            break;
          }
        }
        vol.current = versVol(etat.current);
      }
      // consignes en laiton
      const s = etat.current;
      let indice: '' | 'cap' | 'alt' = '';
      if (m.cibles.length) {
        const ci = cibleA(m, s.t);
        const c = m.cibles[ci];
        const dh = c.hdg !== undefined ? ecartCap(c.hdg, s.hdg) : 0;
        const da = c.alt !== undefined ? c.alt - s.alt : 0;
        const enVirage = c.bank !== undefined && Math.abs(dh) > avanceCap(c.bank, s.spd);
        bugs.current = {
          hdg: c.hdg,
          alt: c.alt,
          spd: c.spd,
          bank: enVirage ? Math.sign(dh) * c.bank! : c.bank !== undefined ? 0 : undefined,
          gamma: c.alt !== undefined ? clamp(da * 0.01, -5, 5) : undefined,
        };
        if (m.indice && ci > 0) {
          if (Math.abs(s.bank) > 8 && Math.abs(dh) > 0.5 && Math.abs(dh) <= avanceCap(s.bank, s.spd) + 1) indice = 'cap';
          else if (Math.abs(s.gamma) > 1.5 && Math.sign(da) === Math.sign(s.gamma) && Math.abs(da) <= avanceAlt(s.spd, s.gamma) + 30) indice = 'alt';
        }
      } else bugs.current = null;
      ui += dt;
      if (ui > 0.1) {
        ui = 0;
        setHud((h) => ({ ...h, t: s.t, k: m.cibles.length ? cibleA(m, s.t) : 0, porte: kPorte.current, indice, flash: performance.now() - flashT.current < 350 ? h.flash : '' }));
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [m, turb, manche, onFin]);

  const get = useCallback(() => vol.current, []);
  const overlay = useCallback(
    (ctx: CanvasRenderingContext2D, g: Geo) => {
      if (m.portes.length) dessinerPortes(ctx, g, etat.current, m, kPorte.current, m.indice);
      const r = g.mob ? 20 : 26;
      dessinerManche(ctx, manche.brut, 24 + r, g.H - 30 - r, r, g.HOLO, g.FAINT, g.ACC);
    },
    [m, manche],
  );

  const c = m.cibles[hud.k];
  const reste = Math.max(0, Math.ceil(m.dureeS - hud.t));
  return (
    <div className="pil-vol">
      <div ref={stage} className="hudv-stage pil-stage">
        <div className="combiner" aria-hidden="true" />
        <Hud get={get} bugs={bugs.current} overlay={overlay} />
        <div className="pil-strip mono" aria-live="polite">
          <span className="accent">{m.portes.length ? `PORTE ${Math.min(hud.porte + 1, m.portes.length)}/${m.portes.length}` : c?.texte}</span>
          <span className="muted">{m.portes.length ? `${hud.passees} PASSÉE${hud.passees > 1 ? 'S' : ''}` : hud.k > 0 ? `CONSIGNE ${hud.k}/${m.cibles.length - 1}` : 'TIENS'}</span>
          <span className="muted">{reste} S</span>
        </div>
        {hud.indice && <div className="pil-indice mono">{hud.indice === 'cap' ? 'REMETS À PLAT' : 'VECTEUR VERS L’HORIZON'}</div>}
        {hud.flash && <div className={`pil-flash ${hud.flash}`} aria-hidden="true" />}
        {!parti && (
          <div className="pil-go">
            <p className="mono">Commande pour partir : flèches, ZQSD, glisser sur le collimateur, manette de jeu ou Espace</p>
            <button type="button" className="btn" onClick={() => setParti(true)} autoFocus>
              Partir
              <Icon d={ICON_PATHS.fleche} size={20} width={2} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- Débriefing rejouable ----------

export function Relecture({ m, r }: { m: Mission; r: Resultat }) {
  const { trace, franch, b } = r;
  const [t, setT] = useState(trace[trace.length - 1].t);
  const s = trace.reduce((best, x) => (Math.abs(x.t - t) < Math.abs(best.t - t) ? x : best), trace[0]);
  const ci = m.cibles.length ? cibleA(m, s.t) : -1;
  const c = ci >= 0 ? m.cibles[ci] : null;

  // Vue de dessus : nord en haut, échelle commune
  const W = 360, H = 240, P = 16;
  const pts = [...trace.map((x) => [x.e, x.n]), ...m.portes.map((p) => [p.e, p.n])];
  const minE = Math.min(...pts.map((p) => p[0])), maxE = Math.max(...pts.map((p) => p[0]));
  const minN = Math.min(...pts.map((p) => p[1])), maxN = Math.max(...pts.map((p) => p[1]));
  const k = Math.min((W - 2 * P) / Math.max(1, maxE - minE), (H - 2 * P) / Math.max(1, maxN - minN));
  const X = (e: number) => P + (e - minE) * k + (W - 2 * P - (maxE - minE) * k) / 2;
  const Y = (n: number) => H - P - (n - minN) * k - (H - 2 * P - (maxN - minN) * k) / 2;

  // Profil : cap pour un virage, altitude sinon
  const capMode = m.type === 'virage';
  const val = (x: Echantillon) => (capMode ? x.hdg : x.alt);
  const cibleVal = (x: Echantillon) => {
    if (!m.cibles.length) return null;
    const cc = m.cibles[cibleA(m, x.t)];
    return capMode ? cc.hdg ?? null : cc.alt ?? null;
  };
  // le cap est déroulé pour éviter le saut 359 → 0
  const vals: number[] = [];
  trace.forEach((x, i) => {
    if (!capMode || i === 0) vals.push(val(x));
    else vals.push(vals[i - 1] + ecartCap(x.hdg, trace[i - 1].hdg));
  });
  const ciblesV = trace.map((x, i) => {
    const v = cibleVal(x);
    if (v === null) return null;
    return capMode ? vals[i] + ecartCap(v, x.hdg) : v;
  });
  const portesAlt = m.portes.map((p, i) => ({ t: franch.find((f) => f.porte === i)?.t ?? null, alt: p.alt }));
  const all = [...vals, ...(ciblesV.filter((v) => v !== null) as number[]), ...(capMode ? [] : portesAlt.map((p) => p.alt))];
  const tol = capMode ? m.tol.hdg : m.tol.alt;
  const lo = Math.min(...all) - tol * 2, hi = Math.max(...all) + tol * 2;
  const PW = 360, PH = 160;
  const tx = (tt: number) => 30 + (tt / m.dureeS) * (PW - 40);
  const ty = (v: number) => PH - 16 - ((v - lo) / Math.max(1, hi - lo)) * (PH - 30);
  const iS = trace.indexOf(s);
  // bande de tolérance, seulement sur le temps noté (après la capture de chaque consigne)
  let bande = '';
  if (m.cibles.length) {
    let haut: string[] = [], bas: string[] = [];
    const fermer = () => {
      if (haut.length > 1) bande += `M${haut.join(' L')} L${bas.reverse().join(' L')} Z `;
      haut = [];
      bas = [];
    };
    trace.forEach((x, i) => {
      const c = m.cibles[cibleA(m, x.t)];
      const v = ciblesV[i];
      const note = v !== null && x.t >= c.t0 + c.capture;
      if (i > 0 && cibleA(m, x.t) !== cibleA(m, trace[i - 1].t)) fermer();
      if (!note) return fermer();
      haut.push(`${tx(x.t).toFixed(1)},${ty(v + tol).toFixed(1)}`);
      bas.push(`${tx(x.t).toFixed(1)},${ty(v - tol).toFixed(1)}`);
    });
    fermer();
  }

  return (
    <div className="pil-relecture">
      <div className="pil-graphes">
        <figure className="pil-fig">
          <figcaption className="mono muted">VUE DE DESSUS · NORD EN HAUT</figcaption>
          <svg viewBox={`0 0 ${W} ${H}`} className="pil-svg" role="img" aria-label="Trajectoire vue de dessus">
            {m.portes.map((p, i) => {
              const f = franch.find((x) => x.porte === i);
              const rx = -Math.sin(p.hdg * R), ry = Math.cos(p.hdg * R);
              const l = Math.max(4, (p.l / 2) * k);
              return (
                <line
                  key={i}
                  x1={X(p.e) - ry * l}
                  y1={Y(p.n) + rx * l}
                  x2={X(p.e) + ry * l}
                  y2={Y(p.n) - rx * l}
                  className={`pil-porte${f ? (f.ok ? ' ok' : ' rate') : ''}`}
                />
              );
            })}
            <polyline points={trace.map((x) => `${X(x.e).toFixed(1)},${Y(x.n).toFixed(1)}`).join(' ')} className="pil-trace" />
            {b.anticipations.map((a, i) => {
              const x = trace.find((y) => y.t >= a.t);
              return x ? <circle key={i} cx={X(x.e)} cy={Y(x.n)} r={4.5} className="pil-anti" /> : null;
            })}
            <g transform={`translate(${X(s.e)} ${Y(s.n)}) rotate(${s.hdg})`}>
              <path d="M0 -9 L5 6 L0 3 L-5 6 Z" className="pil-plot" />
            </g>
          </svg>
        </figure>
        <figure className="pil-fig">
          <figcaption className="mono muted">{capMode ? 'CAP' : 'ALTITUDE'} EN FONCTION DU TEMPS · BANDE = TOLÉRANCE</figcaption>
          <svg viewBox={`0 0 ${PW} ${PH}`} className="pil-svg" role="img" aria-label={capMode ? 'Cap en fonction du temps' : 'Altitude en fonction du temps'}>
            <path d={bande} className="pil-bande" />
            <polyline
              points={trace.map((x, i) => (ciblesV[i] === null ? null : `${tx(x.t).toFixed(1)},${ty(ciblesV[i]!).toFixed(1)}`)).filter(Boolean).join(' ')}
              className="pil-cible"
            />
            <polyline points={trace.map((x, i) => `${tx(x.t).toFixed(1)},${ty(vals[i]).toFixed(1)}`).join(' ')} className="pil-trace" />
            {!capMode && portesAlt.map((p, i) => (p.t !== null ? <rect key={i} x={tx(p.t) - 1.5} y={ty(p.alt + m.portes[i].h / 2)} width={3} height={Math.max(2, ty(p.alt - m.portes[i].h / 2) - ty(p.alt + m.portes[i].h / 2))} className={`pil-porte-p${franch.find((f) => f.porte === i)?.ok ? ' ok' : ' rate'}`} /> : null))}
            {b.anticipations
              .filter((a) => (capMode ? a.grandeur === 'cap' : a.grandeur === 'alt'))
              .map((a, i) => (
                <line key={i} x1={tx(a.t)} x2={tx(a.t)} y1={8} y2={PH - 16} className="pil-anti-l" />
              ))}
            {b.depassements
              .filter((d) => (capMode ? d.grandeur === 'cap' : d.grandeur === 'alt'))
              .map((d, i) => {
                const j = trace.findIndex((x) => x.t >= d.t);
                return j >= 0 ? <circle key={i} cx={tx(trace[j].t)} cy={ty(vals[j])} r={4} className="pil-dep" /> : null;
              })}
            <line x1={tx(s.t)} x2={tx(s.t)} y1={6} y2={PH - 16} className="pil-curseur" />
            <text x={30} y={PH - 3} className="pil-axe">0 s</text>
            <text x={PW - 10} y={PH - 3} textAnchor="end" className="pil-axe">{m.dureeS} s</text>
          </svg>
        </figure>
      </div>
      <label className="pil-slider mono muted">
        <span>RELECTURE</span>
        <input type="range" min={0} max={trace[trace.length - 1].t} step={0.1} value={t} onChange={(e) => setT(Number(e.target.value))} aria-label="Instant relu" />
        <span>{fr(s.t, 1)} s</span>
      </label>
      <div className="pil-lu mono">
        <span>CAP {pad3(s.hdg)}{c?.hdg !== undefined ? ` (${pad3(c.hdg)})` : ''}</span>
        <span>ALT {fr(Math.round(s.alt / 10) * 10)} ft{c?.alt !== undefined ? ` (${fr(c.alt)})` : ''}</span>
        <span>{Math.round(s.spd)} kt{c?.spd !== undefined ? ` (${c.spd})` : ''}</span>
        <span>INCL. {Math.round(s.bank)}°</span>
        <span>PENTE {fr(s.gamma, 1)}° · {fr(Math.round(varioFtMin(s.spd, s.gamma) / 10) * 10)} ft/min</span>
        <span>VIRAGE {fr(Math.abs(tauxVirage(s.bank, s.spd)), 1)}°/s</span>
      </div>
      {iS >= 0 && b.anticipations.length > 0 && (
        <p className="pil-legende mono muted">
          <span className="pil-anti-k" /> MOMENT OÙ IL FALLAIT COMMENCER LA SORTIE (CALCULÉ) · <span className="pil-dep-k" /> DÉPASSEMENT MAXIMAL
        </p>
      )}
    </div>
  );
}

// ---------- Séance ----------

type Phase = 'pret' | 'brief' | 'vol' | 'bilan' | 'fin';

export function PilotageRun({ route, onExit }: { route: Route; onExit: () => void }) {
  const { etats, record, startSeance, closeSeance } = useCarnet();
  const echelon = Math.floor(etats.banque.skills[PILOTAGE_SKILL]?.echelon ?? 1);
  const force = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('ech')) : 0;
  const seul = import.meta.env.DEV ? (new URLSearchParams(location.search).get('pil') as Mission['type'] | null) : null; // essai d'un seul type, en dev
  const se = useMemo(() => {
    const x = makeSeance(force || echelon, newSeed());
    return seul ? { ...x, missions: x.missions.map((mm, j) => makeMission(seul, x.echelon, mm.seed, j)) } : x;
  }, [echelon, force, seul]);
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<Phase>('pret');
  const [res, setRes] = useState<Resultat[]>([]);
  const [rejeu, setRejeu] = useState(0); // revanche : même mission, même graine
  const [inverse, setInverse] = useState(lireInverse);
  const started = useRef(false);
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      startSeance('libre');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const m = se.missions[i];
  const fin = useCallback(
    (r: Resultat) => {
      const tous = rejeu ? res : [...res, r];
      const dernier = i === se.missions.length - 1;
      const v = verdictSeance(tous.map((x) => x.b.score));
      record({
        module: 'banque', skill: PILOTAGE_SKILL, itemKey: m.key, eopn: PILOTAGE.eopn, format: 'sprint', echelon: se.echelon, seed: m.seed,
        reponse: `${m.titre} · score ${Math.round(r.b.score * 100)} %${r.b.portes ? ` · portes ${r.b.portes.passees}/${r.b.portes.total}` : ''}${r.b.depassements.length ? ` · dépassement ${r.b.depassements.map((d) => `${d.grandeur} ${d.valeur}`).join(', ')}` : ''}`,
        resultat: r.b.ok ? 'juste' : 'faux', tempsMs: m.dureeS * 1000, revision: rejeu > 0,
        sprint: { tentes: 100, justes: Math.round(r.b.score * 100), debit: 0, monte: dernier && !rejeu && v.monte, descend: dernier && !rejeu && v.descend },
      });
      if (rejeu) setRes((x) => x.map((y, j) => (j === i ? r : y)));
      else setRes(tous);
      setPhase('bilan');
    },
    [res, i, se, m, record, rejeu],
  );

  const fermer = async () => {
    await closeSeance();
    onExit();
  };

  const r = res[i];
  const moy = res.length ? res.reduce((a, x) => a + x.b.score, 0) / res.length : 0;

  return (
    <Shell route={route} focus>
      <div className={`vol pil${phase === 'vol' ? ' chrono' : ''}`}>
        <div className="route">
          <button type="button" className="route-abort" aria-label="Terminer" onClick={fermer}>
            <Icon d={ICON_PATHS.retour} size={16} />
            <span>Terminer</span>
          </button>
          <span className="mono accent wp-free">PILOTAGE · ÉCHELON {se.echelon}</span>
          <span className="mono route-count">{phase === 'fin' ? 'FIN' : `${i + 1}/${se.missions.length}`}</span>
        </div>

        {phase === 'pret' && (
          <div className="item mt-pret">
            <p className="serif mt-q">Pilote au vecteur vitesse : pose le petit avion rond là où tu veux aller, puis tiens-le.</p>
            <ul className="mt-consignes">
              <li>
                Les commandes sont électriques, comme sur un avion de combat moderne : le manche commande un <b>taux</b> de roulis et de pente. Au neutre, l’avion
                garde son inclinaison et sa pente. Petites touches, souvent.
              </li>
              <li>
                Ordinateur : flèches ou ZQSD (WASD en QWERTY), ↑ = manche poussé = piqué. Gaz : R et F. Souris : appuie n’importe où sur le collimateur et glisse,
                le manche revient au neutre quand tu lâches. Manette de jeu : stick gauche, gâchettes pour les gaz.
              </li>
              <li>Téléphone : pose le pouce sur le collimateur et glisse ; lâche pour revenir au neutre.</li>
              <li>Les consignes s’affichent en laiton sur les bandes. Le vecteur en pointillés laiton montre où poser le vecteur vitesse.</li>
            </ul>
            <label className="pil-inv mono muted">
              <input
                type="checkbox"
                checked={inverse}
                onChange={(e) => {
                  setInverse(e.target.checked);
                  try {
                    localStorage.setItem(INVERSE_KEY, e.target.checked ? '1' : '0');
                  } catch {
                    /* stockage indisponible */
                  }
                }}
              />
              INVERSER LE TANGAGE (↑ = CABRÉ)
            </label>
            <ol className="pil-programme">
              {se.missions.map((x) => (
                <li key={x.i}>
                  <b>{x.titre}</b> <span className="muted">· {x.dureeS} s</span>
                </li>
              ))}
            </ol>
            <button type="button" className="btn" onClick={() => setPhase('brief')} autoFocus>
              Briefing de la mission 1
              <Icon d={ICON_PATHS.fleche} size={20} width={2} />
            </button>
            <p className="source-line mono">EOPN-015 (SECPIL) · EOPN-010 · APPROXIMATION D’ENTRAÎNEMENT : MODÈLE DE VOL SIMPLIFIÉ, PAS UN SIMULATEUR CERTIFIÉ</p>
          </div>
        )}

        {phase === 'brief' && (
          <div className="item mt-pret pil-brief">
            <span className="mono muted">MISSION {i + 1} · {m.titre.toUpperCase()}</span>
            <p className="serif mt-q">{m.but}</p>
            <div className="pil-loi">
              <span className="mono accent">LA LOI À APPLIQUER</span>
              <p>{m.loi}</p>
              <SourceTag statut="calcule" methode="formules de mécanique du vol appliquées au modèle de l’exercice" />
            </div>
            {m.cibles.length > 1 && (
              <ol className="pil-programme">
                {m.cibles.slice(1).map((c, j) => (
                  <li key={j} className="mono">{c.texte}</li>
                ))}
              </ol>
            )}
            <p className="feedback-text">
              Tolérances : {m.tol.alt} ft, {m.tol.hdg}°{m.cibles.some((c) => c.spd !== undefined) ? `, ${m.tol.spd} kt` : ''}. Turbulence {m.turb < 0.3 ? 'faible' : m.turb < 0.55 ? 'modérée' : 'forte'}.
              {m.indice && m.cibles.length > 1 ? ' Un indice t’avertit quand commencer la sortie.' : m.indice && m.portes.length ? ' Un trait relie ton vecteur vitesse au centre de la porte suivante.' : ''}
            </p>
            <button type="button" className="btn" onClick={() => setPhase('vol')} autoFocus>
              En vol
              <Icon d={ICON_PATHS.fleche} size={20} width={2} />
            </button>
          </div>
        )}

        {phase === 'vol' && <VolHud key={`${i}-${rejeu}`} m={m} inverse={inverse} onFin={fin} />}

        {phase === 'bilan' && r && (
          <div className="item mt-pret pil-bilan">
            <span className="mono muted">MISSION {i + 1} · {m.titre.toUpperCase()}</span>
            <div className="pal-stats">
              <div>
                <span className={`serif pal-big${r.b.ok ? ' ok' : ''}`}>{Math.round(r.b.score * 100)} %</span>
                <span className="mono muted">SCORE</span>
              </div>
              {r.b.tenue !== null && (
                <div>
                  <span className="serif pal-big">{Math.round(r.b.tenue * 100)} %</span>
                  <span className="mono muted">DU TEMPS DANS LES TOLÉRANCES</span>
                </div>
              )}
              {r.b.ecartAlt !== null && (
                <div>
                  <span className="serif pal-big">{fr(Math.round(r.b.ecartAlt / 10) * 10)} ft</span>
                  <span className="mono muted">ÉCART MOYEN D’ALTITUDE</span>
                </div>
              )}
              {r.b.ecartCap !== null && (
                <div>
                  <span className="serif pal-big">{fr(r.b.ecartCap, 1)}°</span>
                  <span className="mono muted">ÉCART MOYEN DE CAP</span>
                </div>
              )}
              {r.b.portes && (
                <div>
                  <span className="serif pal-big">{r.b.portes.passees}/{r.b.portes.total}</span>
                  <span className="mono muted">PORTES · CENTRAGE {Math.round(r.b.portes.centrage * 100)} %</span>
                </div>
              )}
            </div>
            <p className={`feedback-title${r.b.ok ? ' ok' : ' bad'}`}>{r.b.ok ? 'Mission réussie.' : 'Mission à reprendre.'}</p>
            <p className="feedback-text">{r.b.conseil}</p>
            <Relecture m={m} r={r} />
            <div className="launch-row">
              <button type="button" className="btn ghost" onClick={() => (setRejeu((x) => x + 1), setPhase('vol'))}>
                Rejouer la même mission
              </button>
              {i < se.missions.length - 1 ? (
                <button type="button" className="btn" onClick={() => (setI(i + 1), setRejeu(0), setPhase('brief'))} autoFocus>
                  Mission {i + 2}
                  <Icon d={ICON_PATHS.fleche} size={20} width={2} />
                </button>
              ) : (
                <button type="button" className="btn" onClick={() => setPhase('fin')} autoFocus>
                  Bilan de la séance
                  <Icon d={ICON_PATHS.fleche} size={20} width={2} />
                </button>
              )}
            </div>
          </div>
        )}

        {phase === 'fin' && (
          <div className="item mt-fin">
            <div className="mt-score">
              <span className={`serif mt-big${moy >= 0.8 ? ' ok' : ''}`}>{Math.round(moy * 100)} %</span>
              <span className="mono muted">
                MOYENNE DES {res.length} MISSIONS ·{' '}
                {verdictSeance(res.map((x) => x.b.score)).monte ? 'ÉCHELON EN HAUSSE' : verdictSeance(res.map((x) => x.b.score)).descend ? 'ÉCHELON EN BAISSE' : 'ÉCHELON STABLE'}
              </span>
            </div>
            <ol className="pil-programme">
              {res.map((x, j) => (
                <li key={j}>
                  <b>{se.missions[j].titre}</b> <span className={x.b.ok ? 'ok' : 'bad'}>· {Math.round(x.b.score * 100)} %</span>
                  <span className="muted"> · {x.b.conseil}</span>
                </li>
              ))}
            </ol>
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

/** Mission isolée (vol libre guidé depuis Découvrir), sans journal. */
export const missionDemo = (seed: number) => makeMission('couloir', 1, seed);
