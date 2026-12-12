// Matrices (générateur, spec du fil Épreuves) : trouver la case manquante d'une grille 3×3.
// Correction : lignes 1 et 2 surlignées, une règle par attribut ; toucher une règle affiche la valeur de cet attribut sous chaque case.

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { signal } from '../../design/stark/feedback';
import { useCarnet } from '../engine/carnet';
import { Picker } from '../engine/mission';
import { dueRevisions } from '../engine/state';
import { MATRICES_SKILL, MATRICES_SKILLS, NOM_ATTR, lib, makeMatItem, type Attr, type Case, type CaseFig, type MatItem } from '../gen/matrices';
import { localDay } from '../lib/day';
import { go, type Route } from '../lib/router';
import { Shell } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import './comparaison.css';
import './matrices.css';
import './vol.css';

// ---------- Rendu d'une case ----------

const POS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[29, 50], [71, 50]],
  3: [[50, 28], [27, 70], [73, 70]],
};
const BASE: Record<number, number> = { 1: 36, 2: 21, 3: 20 };
const ECHELLE = [0.58, 0.8, 1];

function pts(n: number, r: number, a0: number, ry = r) {
  return Array.from({ length: n }, (_, k) => {
    const a = ((a0 + (360 / n) * k) * Math.PI) / 180;
    return `${(r * Math.cos(a)).toFixed(2)},${(ry * Math.sin(a)).toFixed(2)}`;
  }).join(' ');
}

function Forme({ c, r, hatch }: { c: CaseFig; r: number; hatch: string }) {
  const fill = c.rempli === 'plein' ? 'var(--text)' : c.rempli === 'raye' ? `url(#${hatch})` : 'none';
  const p = { fill, stroke: 'var(--text)', strokeWidth: 2.2, strokeLinejoin: 'round' as const, vectorEffect: 'non-scaling-stroke' as const };
  switch (c.forme) {
    case 'cercle':
      return <circle r={r * 0.88} {...p} />;
    case 'carre':
      return <rect x={-r * 0.78} y={-r * 0.78} width={r * 1.56} height={r * 1.56} {...p} />;
    case 'triangle':
      return <polygon points={pts(3, r, -90)} transform="translate(0 2)" {...p} />;
    case 'losange':
      return <polygon points={`0,${-r} ${r * 0.56},0 0,${r} ${-r * 0.56},0`} {...p} />;
    case 'hexagone':
      return <polygon points={pts(6, r * 0.92, 0)} {...p} />;
  }
}

// Échelon 5 : 8 segments possibles dans un carré (côtés, diagonales, médianes)
const SEG: [number, number, number, number][] = [
  [22, 22, 78, 22],
  [78, 22, 78, 78],
  [22, 78, 78, 78],
  [22, 22, 22, 78],
  [22, 22, 78, 78],
  [78, 22, 22, 78],
  [50, 22, 50, 78],
  [22, 50, 78, 50],
];

export function CaseVue({ c, hatch, taille = 96 }: { c: Case; hatch: string; taille?: number }) {
  return (
    <svg viewBox="0 0 100 100" width={taille} height={taille} className="mat-svg" aria-hidden="true">
      {c.t === 'traits' ? (
        <>
          <rect x={22} y={22} width={56} height={56} className="mat-guide" />
          {c.s.map((k) => (
            <line key={k} x1={SEG[k][0]} y1={SEG[k][1]} x2={SEG[k][2]} y2={SEG[k][3]} className="mat-trait" />
          ))}
        </>
      ) : (
        POS[c.nombre].map(([x, y], i) => (
          <g key={i} transform={`translate(${x} ${y}) rotate(${c.orient})`}>
            <Forme c={c} r={BASE[c.nombre] * ECHELLE[c.taille]} hatch={hatch} />
          </g>
        ))
      )}
    </svg>
  );
}

function Hachures({ id }: { id: string }) {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <pattern id={id} patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="5" stroke="var(--text)" strokeWidth="1.6" />
        </pattern>
      </defs>
    </svg>
  );
}

const ETI: Record<string, string> = {
  'matrice-forme': 'FORME',
  'matrice-nombre': 'NOMBRE',
  'matrice-rempli': 'REMPLISSAGE',
  'matrice-orient': 'ORIENTATION',
  'matrice-taille': 'TAILLE',
  'matrice-copie': 'COPIE',
  'matrice-superposition': 'TRAITS',
};
const RATE = (piege?: string) =>
  piege === 'matrice-copie'
    ? 'Non : c’est la copie de la case du dessus'
    : piege === 'matrice-superposition'
      ? 'Non : la superposition n’est pas respectée'
      : piege
        ? `Non : ${NOM_ATTR[piege.slice(8) as Attr].toLowerCase()} faux, le reste était juste`
        : 'Non';

// ---------- Question ----------

export function MatricesQuestion({
  it,
  head,
  onAnswer,
  onNext,
  nextLabel,
}: {
  it: MatItem;
  head: string;
  onAnswer: (ok: boolean, reponse: string, ms: number, piege?: string) => void;
  onNext: () => void;
  nextLabel: string;
}) {
  const hatch = 'h' + useId().replace(/:/g, '');
  const [pris, setPris] = useState<number | null>(null);
  const [loupe, setLoupe] = useState<Attr | null>(null);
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
      setLoupe(it.regles[0]?.a ?? null);
      signal(c.juste ? 'juste' : 'faux');
      onAnswer(c.juste, String(k + 1), Date.now() - t0.current, c.juste ? undefined : c.piege);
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
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [pris, it, choisir, onNext]);

  const elapsed = (now - t0.current) / 1000;
  const juste = fini && it.choix[pris!].juste;
  const valeur = (c: Case) => (loupe && c.t === 'fig' ? lib(loupe, (c as unknown as Record<string, string | number>)[loupe]) : null);

  return (
    <div className="item mat">
      <Hachures id={hatch} />
      <div className="run-head">
        <span className="mono muted">{head}</span>
        <span className="mono muted">{it.limitS} S CONSEILLÉES</span>
      </div>
      <div className={`timebar${!fini && elapsed > it.limitS ? ' late' : ''}`}>
        <div style={{ width: `${fini ? 0 : Math.max(0, 100 - (elapsed / it.limitS) * 100)}%` }} />
      </div>
      <h2 className="serif run-q">{it.echelon === 5 ? 'Quelle case complète la grille ? Lis chaque ligne : case 1 et case 2 donnent la case 3.' : 'Quelle case complète la grille ?'}</h2>

      <div className="mat-scene">
        <div className={`mat-grille${fini ? ' corrige' : ''}`}>
          {it.grille.map((c, i) => {
            const derniere = i === 8;
            return (
              <div key={i} className={`mat-case${fini && i < 6 ? ' lue' : ''}${derniere ? (fini ? ' rep' : ' vide') : ''}`}>
                {derniere && !fini ? <span className="serif mat-q">?</span> : <CaseVue c={c} hatch={hatch} />}
                {fini && valeur(c) !== null && <span className="mono mat-val">{valeur(c)}</span>}
              </div>
            );
          })}
        </div>
        {fini && (
          <ul className="mat-regles">
            {it.regles.map((g) =>
              g.a ? (
                <li key={g.texte}>
                  <button type="button" className={`mat-regle${loupe === g.a ? ' on' : ''}`} onClick={() => setLoupe(loupe === g.a ? null : g.a)} aria-pressed={loupe === g.a}>
                    {g.texte}
                  </button>
                </li>
              ) : (
                <li key={g.texte} className="mat-regle fixe">
                  {g.texte}
                </li>
              ),
            )}
            {it.regles.some((g) => g.a) && <li className="mono muted mat-aide">TOUCHE UNE RÈGLE : SA VALEUR S’AFFICHE SOUS CHAQUE CASE</li>}
          </ul>
        )}
      </div>

      <div className={`mat-choix${it.choix.length > 6 ? ' huit' : ''}`}>
        {it.choix.map((c, k) => (
          <button
            key={k}
            type="button"
            className={`mat-c${fini && c.juste ? ' ok' : ''}${fini && pris === k && !c.juste ? ' bad' : ''}`}
            onClick={() => choisir(k)}
            disabled={fini}
            aria-label={`Choix ${k + 1}`}
          >
            <span className="mono mat-l">{k + 1}</span>
            <CaseVue c={c.c} hatch={hatch} taille={84} />
            {fini && <span className="mono mat-eti">{c.juste ? 'JUSTE' : ETI[c.piege ?? ''] ?? ''}</span>}
          </button>
        ))}
      </div>

      {fini && (
        <div className="feedback pop">
          <span className={`feedback-title ${juste ? 'ok' : 'bad'}`}>
            {juste ? 'Juste' : RATE(it.choix[pris!].piege)} · {((Date.now() - t0.current) / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} s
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

export function MatricesRun({ budget = 10, route, onExit }: { budget?: number; route: Route; onExit: () => void }) {
  const { etats, record, startSeance, closeSeance } = useCarnet();
  const picker = useMemo(
    () => new Picker<string>(etats.banque, [MATRICES_SKILL], dueRevisions(etats.banque, localDay()).filter((r) => r.itemKey.startsWith('matrices:'))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [cur, setCur] = useState<{ it: MatItem; review: boolean } | null>(null);
  const [n, setN] = useState(0);
  const started = useRef(false);

  const tirer = useCallback(() => {
    const p = picker.next();
    // En développement seulement : ?ech=N dans l'URL force l'échelon (vérification visuelle des 5 échelons)
    const force = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('ech')) : 0;
    setCur({ it: makeMatItem(force || p.echelon, p.seed), review: p.review });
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
          <span className="mono accent wp-free">LIBRE · MATRICES</span>
          <span className="mono route-count">
            {Math.min(n + 1, budget)}/{budget}
          </span>
        </div>
        {cur && (
          <MatricesQuestion
            key={cur.it.key + n}
            it={cur.it}
            head={`MATRICES · ÉCHELON ${cur.it.echelon}${cur.it.echelon === 5 ? ' · SUPERPOSITION' : ''}${cur.review ? ' · REVANCHE' : ''}`}
            onAnswer={(ok, reponse, ms, piege) => {
              record({
                module: 'banque',
                skill: MATRICES_SKILL,
                itemKey: cur.it.key,
                eopn: MATRICES_SKILLS[MATRICES_SKILL].eopn,
                format: 'qcm',
                echelon: cur.it.echelon,
                seed: cur.it.seed,
                reponse,
                resultat: ok ? 'juste' : 'faux',
                tempsMs: ms,
                revision: cur.review,
                ...(piege ? { piege } : {}),
              });
              picker.update(MATRICES_SKILL, ok, cur.review);
            }}
            onNext={next}
            nextLabel={n + 1 >= budget ? 'Terminer' : 'Suivant'}
          />
        )}
      </div>
    </Shell>
  );
}
