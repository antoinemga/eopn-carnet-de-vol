// Patrons de cube (générateur, spec du fil Épreuves). Correction : le patron se replie en 3D sous les yeux,
// puis le cube tourne jusqu'à la vue juste ; un curseur permet de rejouer le pliage pas à pas.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { signal } from '../../design/stark/feedback';
import { useCarnet } from '../engine/carnet';
import { Picker } from '../engine/mission';
import { dueRevisions } from '../engine/state';
import { PATRONS_SKILL, PATRONS_SKILLS, VISIBLES, makePatItem, opposee, plier, type CaseP, type M3, type PatItem, type Signe, type V3, type Vue } from '../gen/patrons';
import type { C2 } from '../gen/rotation';
import { localDay } from '../lib/day';
import { go, type Route } from '../lib/router';
import { Shell } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import './comparaison.css';
import './patrons.css';
import './vol.css';

// ---------- Signes (repère [-1, 1], y vers le bas, « haut » du signe = −y) ----------

export function Glyphe({ s }: { s: Signe }) {
  const t = { className: 'pat-g', vectorEffect: 'non-scaling-stroke' as const };
  const p = { className: 'pat-gp' };
  switch (s) {
    case 'disque':
      return <circle r={0.68} {...p} />;
    case 'cercle':
      return <circle r={0.66} {...t} />;
    case 'plus':
      return <path d="M-.72 0H.72M0 -.72V.72" {...t} />;
    case 'carre':
      return <rect x={-0.5} y={-0.5} width={1} height={1} {...p} />;
    case 'losange':
      return <path d="M0 -.76L.76 0L0 .76L-.76 0Z" {...t} />;
    case 'cible':
      return (
        <>
          <circle r={0.7} {...t} />
          <circle r={0.24} {...p} />
        </>
      );
    case 'fleche':
      return <path d="M0 .74V-.66M-.46 -.2L0 -.7L.46 -.2" {...t} />;
    case 'triangle':
      return <path d="M0 -.72L.66 .56H-.66Z" {...p} />;
    case 'demi':
      return (
        <>
          <path d="M-.68 -.68H.68V.68H-.68Z" {...t} />
          <path d="M-.68 -.68H.68L-.68 .68Z" {...p} />
        </>
      );
  }
}

// ---------- Patron à plat ----------

export function NetVue({ net, cell = 44, marque, ok, bad }: { net: CaseP[]; cell?: number; marque?: number; ok?: number; bad?: number[] }) {
  const w = Math.max(...net.map((k) => k.c)) + 1;
  const h = Math.max(...net.map((k) => k.r)) + 1;
  return (
    <svg viewBox={`-0.06 -0.06 ${w + 0.12} ${h + 0.12}`} width={cell * (w + 0.12)} height={cell * (h + 0.12)} className="pat-net" aria-hidden="true">
      {net.map((k, i) => (
        <g key={i} transform={`translate(${k.c} ${k.r})`}>
          <rect width={1} height={1} className={`pat-cell${i === marque ? ' marque' : ''}${i === ok ? ' ok' : ''}${bad?.includes(i) ? ' bad' : ''}`} />
          {k.s && (
            <g transform={`translate(.5 .5) rotate(${(k.rot ?? 0) * 90}) scale(.3)`}>
              <Glyphe s={k.s} />
            </g>
          )}
        </g>
      ))}
    </svg>
  );
}

// ---------- 3D ----------

const ISO = ([x, y, z]: V3): [number, number] => [(x - y) * 0.866, (x + y) * 0.5 - z];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const sc = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const ap = (m: M3, [x, y, z]: V3): V3 => [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
const mm = (a: M3, b: M3): M3 => [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]));
function rodrigues(k: V3, th: number): M3 {
  const [x, y, z] = k;
  const c = Math.cos(th), s = Math.sin(th), C = 1 - c;
  return [c + x * x * C, x * y * C - z * s, x * z * C + y * s, y * x * C + z * s, c + y * y * C, y * z * C - x * s, z * x * C - y * s, z * y * C + x * s, c + z * z * C];
}
/** Axe et angle d'une rotation entière du cube (pour l'interpoler). */
function axeAngle(S: M3): { k: V3; th: number } {
  const tr = S[0] + S[4] + S[8];
  const th = Math.acos(Math.max(-1, Math.min(1, (tr - 1) / 2)));
  if (th < 1e-6) return { k: [0, 0, 1], th: 0 };
  if (Math.PI - th < 1e-6) {
    const k: V3 = [Math.sqrt(Math.max(0, (S[0] + 1) / 2)), Math.sqrt(Math.max(0, (S[4] + 1) / 2)), Math.sqrt(Math.max(0, (S[8] + 1) / 2))];
    const i = k.indexOf(Math.max(...k));
    // signes relatifs lus sur les termes hors diagonale
    if (i === 0) (k[1] *= Math.sign(S[1]) || 1, k[2] *= Math.sign(S[2]) || 1);
    if (i === 1) (k[0] *= Math.sign(S[1]) || 1, k[2] *= Math.sign(S[5]) || 1);
    if (i === 2) (k[0] *= Math.sign(S[2]) || 1, k[1] *= Math.sign(S[5]) || 1);
    return { k, th };
  }
  const k: V3 = [S[7] - S[5], S[2] - S[6], S[3] - S[1]];
  const n = Math.hypot(...k);
  return { k: sc(k, 1 / n), th };
}
const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);

interface Poly {
  d: string;
  z: number;
  dehors: boolean;
  lum: number;
  signe?: { s: Signe; m: string };
  cls: string;
}

function scene(net: CaseP[], S: M3, t: number, doublon?: [number, number]): Poly[] {
  const cells = net.map((k) => [k.c, k.r] as C2);
  const p = plier(cells);
  const phi = (Math.PI / 2) * ease(t / 0.6);
  const { k: axe, th } = axeAngle(S);
  const G = rodrigues(axe, th * ease((t - 0.6) / 0.4));
  // transformations par case : composition des charnières depuis la racine
  const T: { M: M3; t: V3 }[] = Array(cells.length);
  const ordre = [p.racine];
  T[p.racine] = { M: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] };
  for (let q = 0; q < ordre.length; q++) {
    const i = ordre[q];
    cells.forEach((c, j) => {
      if (p.parent[j] !== i) return;
      const d: V3 = [c[0] - cells[i][0], -(c[1] - cells[i][1]), 0];
      const h: V3 = add([cells[i][0] + 0.5, -cells[i][1] - 0.5, 0], sc(d, 0.5));
      const Rk = rodrigues(cross([0, 0, 1], d), phi);
      const Mp = T[i].M;
      T[j] = { M: mm(Mp, Rk), t: add(ap(Mp, sub(h, ap(Rk, h))), T[i].t) };
      ordre.push(j);
    });
  }
  const centre: V3 = [cells[p.racine][0] + 0.5, -cells[p.racine][1] - 0.5, -0.5 * Math.sin(phi)];
  const monde = (i: number, v: V3): V3 => ap(G, sub(add(ap(T[i].M, v), T[i].t), centre));
  const L: V3 = (() => {
    const l: V3 = [0.5, 0.15, 1];
    return sc(l, 1 / Math.hypot(...l));
  })();
  return cells
    .map(([c, r], i) => {
      const pts = ([[0, 0], [1, 0], [1, 1], [0, 1]] as const).map(([a, b]) => monde(i, [c + a, -r - b, 0]));
      const n = ap(G, ap(T[i].M, [0, 0, 1]));
      const dehors = dot(n, [1, 1, 1]) > 0;
      const z = pts.reduce((s, q) => s + q[0] + q[1] + q[2], 0) / 4;
      const d = 'M' + pts.map((q) => ISO(q).map((v) => v.toFixed(3)).join(' ')).join(' L') + ' Z';
      const k = net[i];
      let signe: Poly['signe'];
      if (k.s && dehors) {
        const th2 = ((k.rot ?? 0) * Math.PI) / 2;
        const sS = 0.3;
        const P = (u: number, v: number) => {
          const X = c + 0.5 + sS * (u * Math.cos(th2) - v * Math.sin(th2));
          const Y = r + 0.5 + sS * (u * Math.sin(th2) + v * Math.cos(th2));
          return ISO(monde(i, [X, -Y, 0]));
        };
        const o = P(0, 0), ex = P(1, 0), ey = P(0, 1);
        signe = { s: k.s, m: `matrix(${[ex[0] - o[0], ex[1] - o[1], ey[0] - o[0], ey[1] - o[1], o[0], o[1]].map((v) => v.toFixed(4)).join(' ')})` };
      }
      return { d, z, dehors, lum: Math.max(0, dot(sc(n, dehors ? 1 : -1), L)), signe, cls: doublon?.includes(i) ? ' bad' : i === p.racine ? ' racine' : '' };
    })
    .sort((a, b) => a.z - b.z);
}

export function Pliage({ net, S, doublon, taille = 230, auto = true }: { net: CaseP[]; S: M3; doublon?: [number, number]; taille?: number; auto?: boolean }) {
  const [t, setT] = useState(auto ? 0 : 1);
  const [jeu, setJeu] = useState(0);
  useEffect(() => {
    if (!auto && jeu === 0) return;
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 2400);
      setT(k);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [jeu, auto]);
  const polys = scene(net, S, t, doublon);
  // cadrage recalculé à chaque image : le patron à plat puis le cube remplissent la fenêtre (zoom continu)
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of polys)
    for (const m of p.d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)) {
      const x = Number(m[1]), y = Number(m[2]);
      (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
    }
  const R = Math.max(x1 - x0, y1 - y0) / 2 + 0.2;
  const vb = `${((x0 + x1) / 2 - R).toFixed(3)} ${((y0 + y1) / 2 - R).toFixed(3)} ${(2 * R).toFixed(3)} ${(2 * R).toFixed(3)}`;
  return (
    <div className="pat-pliage">
      <svg viewBox={vb} width={taille} height={taille} className="pat-3d" aria-hidden="true">
        {polys.map((p, i) => (
          <g key={i}>
            <path d={p.d} className={`pat-face-fond${p.dehors ? '' : ' dedans'}`} />
            <path d={p.d} className={`pat-face${p.dehors ? '' : ' dedans'}${p.cls}`} style={{ fillOpacity: (p.dehors ? 0.1 : 0.04) + 0.3 * p.lum }} />
            {p.signe && (
              <g transform={p.signe.m}>
                <Glyphe s={p.signe.s} />
              </g>
            )}
          </g>
        ))}
      </svg>
      <div className="pat-ctrl">
        <input type="range" min={0} max={100} value={Math.round(t * 100)} onChange={(e) => setT(Number(e.target.value) / 100)} aria-label="Avancement du pliage" />
        <button type="button" className="ep-link mono" onClick={() => setJeu((x) => x + 1)}>
          REJOUER
        </button>
      </div>
    </div>
  );
}

/** Cube vu en axonométrie : dessus, face avant droite (+x), face avant gauche (+y). */
export function CubeVue({ vue, taille = 120 }: { vue: Vue; taille?: number }) {
  const faces = vue.map((f) => {
    const n = VISIBLES[f.w];
    const U = f.up;
    const Rt = cross(U, n);
    const c = sc(n, 0.5);
    const pts = [add(add(c, sc(Rt, -0.5)), sc(U, 0.5)), add(add(c, sc(Rt, 0.5)), sc(U, 0.5)), add(add(c, sc(Rt, 0.5)), sc(U, -0.5)), add(add(c, sc(Rt, -0.5)), sc(U, -0.5))];
    const s = 0.3;
    const o = ISO(c), pr = ISO(Rt), pu = ISO(U);
    const m = `matrix(${[s * pr[0], s * pr[1], -s * pu[0], -s * pu[1], o[0], o[1]].map((v) => v.toFixed(4)).join(' ')})`;
    return { d: 'M' + pts.map((q) => ISO(q).map((v) => v.toFixed(3)).join(' ')).join(' L') + ' Z', m, s: f.s, w: f.w };
  });
  return (
    <svg viewBox="-1.05 -1.1 2.1 2.2" width={taille} height={taille * 1.05} className="pat-3d" aria-hidden="true">
      {faces.map((f) => (
        <g key={f.w}>
          <path d={f.d} className="pat-face-fond" />
          <path d={f.d} className={`pat-face w${f.w}`} />
          <g transform={f.m}>
            <Glyphe s={f.s} />
          </g>
        </g>
      ))}
    </svg>
  );
}

// ---------- Question ----------

const ETI: Record<string, string> = {
  'patron-voisine': 'VOISINE',
  'patron-opposees': 'FACES OPPOSÉES',
  'patron-orientation': 'SIGNE MAL TOURNÉ',
  'patron-ordre': 'ORDRE INVERSÉ',
};
const RATE: Record<string, string> = {
  'patron-voisine': 'Non : cette face touche la face marquée',
  'patron-opposees': 'Non : ce cube montre deux faces opposées ensemble',
  'patron-orientation': 'Non : un signe est mal tourné',
  'patron-ordre': 'Non : les faces tournent dans le mauvais sens autour du coin',
  'patron-pliage': 'Non',
};

export function PatronsQuestion({
  it,
  head,
  onAnswer,
  onNext,
  nextLabel,
}: {
  it: PatItem;
  head: string;
  onAnswer: (ok: boolean, reponse: string, ms: number, piege?: string) => void;
  onNext: () => void;
  nextLabel: string;
}) {
  const [pris, setPris] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const t0 = useRef(Date.now());
  const fini = pris !== null;

  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(iv);
  }, []);

  const choisir = useCallback(
    (k: number) => {
      if (pris !== null) return;
      const c = it.choix[k];
      setPris(k);
      signal(c.juste ? 'juste' : 'faux');
      onAnswer(c.juste, c.libelle ?? String(k + 1), Date.now() - t0.current, c.juste ? undefined : c.piege);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pris, it, onAnswer],
  );

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (pris !== null) {
        if (e.key === 'Enter') (e.preventDefault(), onNext());
        return;
      }
      const k = Number(e.key) - 1;
      if (k >= 0 && k < it.choix.length) (e.preventDefault(), choisir(k));
      if (it.choix.length === 2 && e.key === 'ArrowLeft') choisir(0);
      if (it.choix.length === 2 && e.key === 'ArrowRight') choisir(1);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [pris, it, choisir, onNext]);

  const elapsed = (now - t0.current) / 1000;
  const juste = fini && it.choix[pris!].juste;
  // case opposée à la case marquée (échelon 1), révélée à la correction
  const opp = useMemo(() => {
    if (it.marque === undefined || !it.net) return undefined;
    const p = plier(it.net.map((k) => [k.c, k.r] as C2));
    return p.face.indexOf(opposee(p.face[it.marque]));
  }, [it]);
  const deuxChoix = it.choix.length === 2;

  return (
    <div className="item pat">
      <div className="run-head">
        <span className="mono muted">{head}</span>
        <span className="mono muted">{it.limitS} S CONSEILLÉES</span>
      </div>
      <div className={`timebar${!fini && elapsed > it.limitS ? ' late' : ''}`}>
        <div style={{ width: `${fini ? 0 : Math.max(0, 100 - (elapsed / it.limitS) * 100)}%` }} />
      </div>
      <h2 className="serif run-q">{it.question}</h2>

      <div className="pat-scene">
        {it.net && (
          <figure className="pat-fig">
            <NetVue net={it.net} marque={it.marque} ok={fini ? opp : undefined} bad={fini && it.pliage.doublon ? it.pliage.doublon : undefined} />
            <figcaption className="mono muted">{it.marque !== undefined ? 'PATRON · FACE MARQUÉE EN COULEUR' : 'PATRON'}</figcaption>
          </figure>
        )}
        {it.vues?.map((v, i) => (
          <figure key={i} className="pat-fig">
            <CubeVue vue={v} taille={150} />
            <figcaption className="mono muted">{i === 0 ? 'VUE 1' : 'VUE 2 · CUBE RETOURNÉ'}</figcaption>
          </figure>
        ))}
        {fini && (
          <figure className="pat-fig pop">
            <Pliage net={it.pliage.net} S={it.pliage.S} doublon={it.pliage.doublon} />
            <figcaption className="mono muted">{it.echelon >= 3 ? 'PLIAGE · LE CUBE TOURNE VERS LA BONNE VUE' : 'PLIAGE'}</figcaption>
          </figure>
        )}
      </div>

      {deuxChoix ? (
        <div className="rot-duo-btn pat-duo">
          {it.choix.map((c, k) => (
            <button
              key={k}
              type="button"
              className={`cmp-btn${fini && c.juste ? ' ok' : ''}${fini && pris === k && !c.juste ? ' bad' : ''}`}
              onClick={() => choisir(k)}
              disabled={fini}
            >
              <span className="mono muted">{k === 0 ? '←' : ''}</span> {c.libelle} <span className="mono muted">{k === 1 ? '→' : ''}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className={`pat-choix${it.echelon === 5 ? ' nets' : ''}`}>
          {it.choix.map((c, k) => (
            <button
              key={k}
              type="button"
              className={`pat-c${fini && c.juste ? ' ok' : ''}${fini && pris === k && !c.juste ? ' bad' : ''}`}
              onClick={() => choisir(k)}
              disabled={fini}
              aria-label={`Choix ${k + 1}`}
            >
              <span className="mono pat-l">{k + 1}</span>
              {c.signe && (
                <svg viewBox="-1 -1 2 2" width={56} height={56} className="pat-signe" aria-hidden="true">
                  <Glyphe s={c.signe} />
                </svg>
              )}
              {c.vue && <CubeVue vue={c.vue} />}
              {c.net && <NetVue net={c.net} cell={30} />}
              {fini && <span className="mono pat-eti">{c.juste ? 'JUSTE' : ETI[c.piege ?? ''] ?? ''}</span>}
            </button>
          ))}
        </div>
      )}

      {fini && (
        <div className="feedback pop">
          <span className={`feedback-title ${juste ? 'ok' : 'bad'}`}>
            {juste ? 'Juste' : RATE[it.choix[pris!].piege ?? ''] ?? 'Non'} · {((Date.now() - t0.current) / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} s
          </span>
          <p className="feedback-text">{it.explication}</p>
          <button type="button" className="btn small" onClick={onNext} autoFocus>
            {nextLabel}
          </button>
        </div>
      )}
      <p className="source-line mono">APPROXIMATION D’ENTRAÎNEMENT : LES FORMATS EXACTS DU TAMI-C ET DU CSSA NE SONT PAS PUBLIÉS</p>
    </div>
  );
}

// ---------- Série ----------

export function PatronsRun({ budget = 10, route, onExit }: { budget?: number; route: Route; onExit: () => void }) {
  const { etats, record, startSeance, closeSeance } = useCarnet();
  const picker = useMemo(
    () => new Picker<string>(etats.banque, [PATRONS_SKILL], dueRevisions(etats.banque, localDay()).filter((r) => r.itemKey.startsWith('patrons:'))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [cur, setCur] = useState<{ it: PatItem; review: boolean } | null>(null);
  const [n, setN] = useState(0);
  const started = useRef(false);

  const tirer = useCallback(() => {
    const p = picker.next();
    // En développement seulement : ?ech=N dans l'URL force l'échelon (vérification visuelle des 5 échelons)
    const force = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('ech')) : 0;
    setCur({ it: makePatItem(force || p.echelon, p.seed), review: p.review });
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
          <span className="mono accent wp-free">LIBRE · PATRONS</span>
          <span className="mono route-count">
            {Math.min(n + 1, budget)}/{budget}
          </span>
        </div>
        {cur && (
          <PatronsQuestion
            key={cur.it.key + n}
            it={cur.it}
            head={`PATRONS DE CUBE · ÉCHELON ${cur.it.echelon}${cur.review ? ' · REVANCHE' : ''}`}
            onAnswer={(ok, reponse, ms, piege) => {
              record({
                module: 'banque',
                skill: PATRONS_SKILL,
                itemKey: cur.it.key,
                eopn: PATRONS_SKILLS[PATRONS_SKILL].eopn,
                format: 'qcm',
                echelon: cur.it.echelon,
                seed: cur.it.seed,
                reponse,
                resultat: ok ? 'juste' : 'faux',
                tempsMs: ms,
                revision: cur.review,
                ...(piege ? { piege } : {}),
              });
              picker.update(PATRONS_SKILL, ok, cur.review);
            }}
            onNext={next}
            nextLabel={n + 1 >= budget ? 'Terminer' : 'Suivant'}
          />
        )}
      </div>
    </Shell>
  );
}

