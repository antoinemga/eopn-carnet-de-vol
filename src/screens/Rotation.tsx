// Rotation mentale (générateur, spec du fil Épreuves) : retrouver la même figure, seulement tournée.
// Correction animée : le modèle tourne sous les yeux jusqu'à la bonne réponse.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { signal } from '../../design/stark/feedback';
import { useCarnet } from '../engine/carnet';
import { Picker } from '../engine/mission';
import { dueRevisions } from '../engine/state';
import { ROTATION_SKILL, ROTATION_SKILLS, makeRotItem, tournerPoint, type C3, type Figure, type RotItem } from '../gen/rotation';
import { localDay } from '../lib/day';
import { go, type Route } from '../lib/router';
import { Shell } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import './comparaison.css';
import './rotation.css';
import './vol.css';

// ---------- Rendu ----------

type V3 = [number, number, number];
const ISO = ([x, y, z]: V3): [number, number] => [(x - y) * 0.866, (x + y) * 0.5 - z];
const LUM: V3 = (() => {
  const l: V3 = [0.5, 0.15, 1];
  const n = Math.hypot(...l);
  return [l[0] / n, l[1] / n, l[2] / n];
})();
const FACES: { n: V3; c: V3[] }[] = [
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [0, 0, -1], c: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]] },
  { n: [1, 0, 0], c: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { n: [0, 1, 0], c: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]] },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
];

/** Assemblage de cubes en axonométrie, éventuellement en cours de rotation (animation de correction). */
function Cubes({ cubes, rot = [], taille = 150 }: { cubes: C3[]; rot?: { axe: 'x' | 'y' | 'z'; deg: number }[]; taille?: number }) {
  const has = (x: number, y: number, z: number) => cubes.some((c) => c[0] === x && c[1] === y && c[2] === z);
  const cen: V3 = [0, 1, 2].map((i) => cubes.reduce((a, c) => a + c[i], 0) / cubes.length + 0.5) as V3;
  const tr = (p: V3): V3 => {
    let q: V3 = [p[0] - cen[0], p[1] - cen[1], p[2] - cen[2]];
    for (const r of rot) q = tournerPoint(q, r.axe, r.deg);
    return q;
  };
  const polys: { d: string; z: number; t: number }[] = [];
  for (const c of cubes)
    for (const f of FACES) {
      if (has(c[0] + f.n[0], c[1] + f.n[1], c[2] + f.n[2])) continue; // face cachée par un voisin
      const n = tr([f.n[0] + cen[0], f.n[1] + cen[1], f.n[2] + cen[2]]);
      if (n[0] + n[1] + n[2] <= 1e-6) continue; // face tournée vers l'arrière
      const pts = f.c.map((k) => tr([c[0] + k[0], c[1] + k[1], c[2] + k[2]]));
      const z = pts.reduce((a, p) => a + p[0] + p[1] + p[2], 0) / 4;
      const t = Math.max(0, n[0] * LUM[0] + n[1] * LUM[1] + n[2] * LUM[2]);
      polys.push({ d: 'M' + pts.map((p) => ISO(p).map((v) => v.toFixed(3)).join(' ')).join(' L') + ' Z', z, t });
    }
  polys.sort((a, b) => a.z - b.z);
  const R = 4.2; // demi-largeur de la fenêtre, en arêtes de cube : un assemblage de 10 cubes y tient dans toutes les orientations
  return (
    <svg viewBox={`${-R} ${-R} ${2 * R} ${2 * R}`} width={taille} height={taille} className="rot-fig" aria-hidden="true">
      {polys.map((p, i) => (
        <g key={i}>
          <path d={p.d} className="rot-face-fond" />
          <path d={p.d} className="rot-face" style={{ fillOpacity: 0.18 + 0.72 * p.t }} />
        </g>
      ))}
    </svg>
  );
}

function Cases({ fig, deg = 0, taille = 150 }: { fig: Extract<Figure, { d: 2 }>; deg?: number; taille?: number }) {
  const w = Math.max(...fig.cells.map((c) => c[0])) + 1;
  const h = Math.max(...fig.cells.map((c) => c[1])) + 1;
  const R = 3.4;
  return (
    <svg viewBox={`${-R} ${-R} ${2 * R} ${2 * R}`} width={taille} height={taille} className="rot-fig" aria-hidden="true">
      <g transform={`rotate(${fig.angle + deg}) translate(${-w / 2} ${-h / 2})`}>
        {fig.cells.map(([x, y], i) => (
          <rect key={i} x={x} y={y} width={1} height={1} className="rot-case" />
        ))}
      </g>
    </svg>
  );
}

export function FigureVue({ fig, taille, anim }: { fig: Figure; taille?: number; anim?: { axe: 'x' | 'y' | 'z'; deg: number }[] }) {
  if (fig.d === 2) return <Cases fig={fig} taille={taille} deg={anim?.reduce((a, r) => a + r.deg, 0) ?? 0} />;
  return <Cubes cubes={fig.cubes} rot={anim} taille={taille} />;
}

/** Animation de correction : interpole le trajet du modèle vers la bonne réponse. */
function useTrajet(trajet: RotItem['trajet'], actif: boolean, rejouer: number) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!actif) return setT(0);
    const dur = 700 * Math.max(1, trajet.length);
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      setT(k);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [actif, rejouer, trajet.length]);
  // découpe le temps entre les étapes, avec une douce accélération
  const n = trajet.length;
  return trajet.map((r, i) => {
    const local = Math.max(0, Math.min(1, t * n - i));
    const e = local < 0.5 ? 2 * local * local : 1 - (-2 * local + 2) ** 2 / 2;
    return { axe: r.axe, deg: r.deg * e };
  });
}

// ---------- Question ----------

export function RotationQuestion({
  it,
  head,
  onAnswer,
  onNext,
  nextLabel,
}: {
  it: RotItem;
  head: string;
  onAnswer: (ok: boolean, reponse: string, ms: number, piege?: string) => void;
  onNext: () => void;
  nextLabel: string;
}) {
  const [pris, setPris] = useState<number | null>(null);
  const [rejouer, setRejouer] = useState(0);
  const [now, setNow] = useState(Date.now());
  const t0 = useRef(Date.now());
  const fini = pris !== null;
  const anim = useTrajet(it.trajet, fini, rejouer);
  const lettres = ['A', 'B', 'C', 'D'];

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
      onAnswer(c.juste, c.libelle ?? lettres[k], Date.now() - t0.current, c.juste ? undefined : c.piege);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pris, it, onAnswer],
  );

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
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
  const ETI: Record<string, string> = { 'rotation-miroir': 'MIROIR', 'rotation-detail': 'UN CUBE DÉPLACÉ' };

  return (
    <div className="item rot">
      <div className="run-head">
        <span className="mono muted">{head}</span>
        <span className="mono muted">{it.limitS} S CONSEILLÉES</span>
      </div>
      <div className={`timebar${!fini && elapsed > it.limitS ? ' late' : ''}`}>
        <div style={{ width: `${fini ? 0 : Math.max(0, 100 - (elapsed / it.limitS) * 100)}%` }} />
      </div>
      <h2 className="serif run-q">{it.propose ? 'Même figure, seulement tournée, ou figure retournée ?' : 'Laquelle est la même figure, seulement tournée ?'}</h2>

      <div className={`rot-scene${it.propose ? ' duo' : ''}`}>
        <figure className="rot-modele">
          <FigureVue fig={it.modele} taille={190} anim={fini ? anim : undefined} />
          <figcaption className="mono muted">{fini && it.trajet.length ? 'MODÈLE · TOURNÉ VERS LA BONNE RÉPONSE' : 'MODÈLE'}</figcaption>
          {fini && it.trajet.length > 0 && (
            <button type="button" className="ep-link mono rot-rejouer" onClick={() => setRejouer((x) => x + 1)}>
              REVOIR LA ROTATION
            </button>
          )}
        </figure>
        {it.propose && (
          <figure className="rot-modele">
            <FigureVue fig={it.propose} taille={190} />
            <figcaption className="mono muted">FIGURE PROPOSÉE</figcaption>
          </figure>
        )}
      </div>

      {it.propose ? (
        <div className="rot-duo-btn">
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
        <div className="rot-choix">
          {it.choix.map((c, k) => (
            <button
              key={k}
              type="button"
              className={`rot-c${fini && c.juste ? ' ok' : ''}${fini && pris === k && !c.juste ? ' bad' : ''}`}
              onClick={() => choisir(k)}
              disabled={fini}
              aria-label={`Choix ${lettres[k]}`}
            >
              <span className="mono rot-l">{k + 1}</span>
              <FigureVue fig={c.fig} taille={150} />
              {fini && <span className="mono rot-eti">{c.juste ? 'TOURNÉE' : ETI[c.piege ?? 'rotation-miroir']}</span>}
            </button>
          ))}
        </div>
      )}

      {fini && (
        <div className="feedback pop">
          <span className={`feedback-title ${juste ? 'ok' : 'bad'}`}>
            {juste ? 'Juste' : it.choix[pris!].piege === 'rotation-detail' ? 'Non : un cube a changé de place' : 'Non : c’est le miroir'} · {((Date.now() - t0.current) / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} s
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

export function RotationRun({ budget = 10, route, onExit }: { budget?: number; route: Route; onExit: () => void }) {
  const { etats, record, startSeance, closeSeance } = useCarnet();
  const picker = useMemo(
    () => new Picker<string>(etats.banque, [ROTATION_SKILL], dueRevisions(etats.banque, localDay()).filter((r) => r.itemKey.startsWith('rotation:'))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [cur, setCur] = useState<{ it: RotItem; review: boolean } | null>(null);
  const [n, setN] = useState(0);
  const started = useRef(false);

  const tirer = useCallback(() => {
    const p = picker.next();
    // En développement seulement : ?ech=N dans l'URL force l'échelon (vérification visuelle des 5 échelons)
    const force = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('ech')) : 0;
    setCur({ it: makeRotItem(force || p.echelon, p.seed), review: p.review });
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
          <span className="mono accent wp-free">LIBRE · ROTATION</span>
          <span className="mono route-count">
            {Math.min(n + 1, budget)}/{budget}
          </span>
        </div>
        {cur && (
          <RotationQuestion
            key={cur.it.key + n}
            it={cur.it}
            head={`ROTATION MENTALE · ÉCHELON ${cur.it.echelon}${cur.it.echelon >= 4 ? ' · 3D' : ''}${cur.review ? ' · REVANCHE' : ''}`}
            onAnswer={(ok, reponse, ms, piege) => {
              record({
                module: 'banque',
                skill: ROTATION_SKILL,
                itemKey: cur.it.key,
                eopn: ROTATION_SKILLS[ROTATION_SKILL].eopn,
                format: 'qcm',
                echelon: cur.it.echelon,
                seed: cur.it.seed,
                reponse,
                resultat: ok ? 'juste' : 'faux',
                tempsMs: ms,
                revision: cur.review,
                ...(piege ? { piege } : {}),
              });
              picker.update(ROTATION_SKILL, ok, cur.review);
            }}
            onNext={next}
            nextLabel={n + 1 >= budget ? 'Terminer' : 'Suivant'}
          />
        )}
      </div>
    </Shell>
  );
}
