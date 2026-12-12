// Frise (spec esc-frise du fil 09) : replacer 6 événements datés depuis 2022 sur une frise graduée en trimestres.
// Correction : la carte glisse à sa vraie date, son fantôme reste où l'élève l'a posée, l'écart est écrit en mois.
// Juste si écart ≤ tolérance (3 mois pour une date au jour, 1 pour une date au mois, 12 pour une année),
// proche si ≤ 2 × tolérance (calculé, jamais stocké).

import { useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { ConfidencePicker, SourceTag, Verdict, type Issue } from '../../../design/stark/components';
import { signal } from '../../../design/stark/feedback';
import type { Confiance } from '../../engine/types';
import { dateLisible, enMois, evenementsDepuis, tirerEvenements, type Evenement } from '../../gen/escadrons';
import { newSeed } from '../../lib/rng';
import { UNITES, sourcesDe } from './fiche';

const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const W = 1000;
const X0 = 30;
const X1 = W - 30;

export interface ResultatFrise {
  justes: number;
  total: number;
  ecartMoyen: number;
  ms: number;
  confiance: Confiance;
  reponse: string;
}

export const issueFrise = (ecart: number, tol: number): Issue => (ecart <= tol ? 'juste' : ecart <= 2 * tol ? 'proche' : 'faux');

export function FrisePlacer({ depuis = '2022-01-01', n = 6, seed, onFini, onSuite, suiteLabel }: { depuis?: string; n?: number; seed?: number; onFini?: (r: ResultatFrise) => void; onSuite?: () => void; suiteLabel?: string }) {
  const graine = useRef(seed ?? newSeed()).current;
  const evs = useMemo(() => tirerEvenements(evenementsDepuis(UNITES, depuis), n, graine), [depuis, n, graine]);
  const ordre = useMemo(() => [...evs].sort((a, b) => a.id.localeCompare(b.id)), [evs]); // pile mélangée, pas dans l'ordre des dates
  const debut = Math.floor(enMois(depuis));
  const aujourdHui = new Date();
  const fin = aujourdHui.getFullYear() * 12 + aujourdHui.getMonth() + 1;
  const xDe = (m: number) => X0 + ((m - debut) / (fin - debut)) * (X1 - X0);
  const mDe = (x: number) => Math.round(debut + ((x - X0) / (X1 - X0)) * (fin - debut));
  const [pose, setPose] = useState<Record<string, number>>({});
  const [sel, setSel] = useState<string | null>(ordre[0]?.id ?? null);
  const [survol, setSurvol] = useState<number | null>(null);
  const [conf, setConf] = useState<Confiance | null>(null);
  const [fini, setFini] = useState(false);
  const t0 = useRef(performance.now());
  const svg = useRef<SVGSVGElement>(null);
  const moisDuPointeur = (e: MouseEvent<SVGSVGElement> | PointerEvent<SVGSVGElement>) => {
    const r = svg.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    return Math.max(debut, Math.min(fin, mDe(x)));
  };
  const poser = (e: MouseEvent<SVGSVGElement>) => {
    if (!sel || fini) return;
    const m = moisDuPointeur(e);
    setPose((p) => ({ ...p, [sel]: m }));
    const suivant = ordre.find((x) => x.id !== sel && pose[x.id] === undefined);
    setSel(suivant?.id ?? null);
    signal('lock');
  };
  const ecart = (e: Evenement) => Math.abs((pose[e.id] ?? 0) + 0.5 - enMois(e.date));
  const res = evs.map((e) => ({ e, ec: Math.round(ecart(e)), issue: issueFrise(Math.round(ecart(e)), e.tol) }));
  const justes = res.filter((r) => r.issue === 'juste').length;
  const tous = evs.every((e) => pose[e.id] !== undefined);
  const verifier = () => {
    if (!conf) return;
    setFini(true);
    signal(justes === evs.length ? 'juste' : 'faux');
    onFini?.({
      justes,
      total: evs.length,
      ecartMoyen: res.reduce((s, r) => s + r.ec, 0) / res.length,
      ms: Math.round(performance.now() - t0.current),
      confiance: conf,
      reponse: evs.map((e) => `${e.id}@${pose[e.id]}`).join(','),
    });
  };
  const ticks: { m: number; an: boolean }[] = [];
  for (let m = Math.ceil(debut / 3) * 3; m <= fin; m += 3) ticks.push({ m, an: m % 12 === 0 });
  const num = (id: string) => ordre.findIndex((x) => x.id === id) + 1;
  const lisible = (m: number) => `${MOIS[((m % 12) + 12) % 12]} ${Math.floor(m / 12)}`;

  return (
    <div className="ob-frise">
      <p className="ob-reco-q">
        {fini
          ? `${justes} sur ${evs.length} à la bonne date.`
          : sel
            ? 'Touche la frise à la date de l’événement surligné.'
            : tous
              ? 'Tout est placé. Déclare ta confiance, puis vérifie.'
              : 'Touche un événement pour le placer.'}
      </p>
      <p className="mono faint ob-axe-aide">FAIS DÉFILER LA FRISE VERS LA DROITE POUR ATTEINDRE 2026</p>
      <div className="ob-axe-wrap">
      <svg
        ref={svg}
        viewBox={`0 0 ${W} 176`}
        className={`ob-axe${sel && !fini ? ' cible' : ''}`}
        onClick={poser}
        onPointerMove={(e) => sel && !fini && setSurvol(moisDuPointeur(e))}
        onPointerLeave={() => setSurvol(null)}
        role="img"
        aria-label="Frise de 2022 à aujourd’hui"
      >
        <line x1={X0} x2={X1} y1={92} y2={92} className="ob-axe-l" />
        {ticks.map((t) => (
          <g key={t.m}>
            <line x1={xDe(t.m)} x2={xDe(t.m)} y1={t.an ? 80 : 86} y2={98} className={t.an ? 'ob-axe-an' : 'ob-axe-t'} />
            {t.an && (
              <text x={xDe(t.m)} y={118} textAnchor="middle" className="ob-axe-txt">
                {t.m / 12}
              </text>
            )}
          </g>
        ))}
        <line x1={xDe(fin)} x2={xDe(fin)} y1={70} y2={98} className="ob-axe-auj" />
        <text x={xDe(fin)} y={150} textAnchor="end" className="ob-axe-txt">
          AUJOURD’HUI
        </text>
        {survol !== null && (
          <g className="ob-survol">
            <line x1={xDe(survol + 0.5)} x2={xDe(survol + 0.5)} y1={20} y2={98} />
            <text x={xDe(survol + 0.5)} y={168} textAnchor="middle">
              {lisible(survol).toUpperCase()}
            </text>
          </g>
        )}
        {evs.map((e, k) => {
          if (pose[e.id] === undefined) return null;
          const xp = xDe(pose[e.id] + 0.5);
          const xv = xDe(enMois(e.date));
          const r = res.find((x) => x.e.id === e.id)!;
          return (
            <g key={e.id}>
              {fini && (
                <>
                  <rect x={xDe(enMois(e.date) - e.tol)} width={xDe(enMois(e.date) + e.tol) - xDe(enMois(e.date) - e.tol)} y={86} height={12} className="ob-tol" />
                  <path d={`M${xp} 50 Q ${(xp + xv) / 2} ${22 - (k % 3) * 9} ${xv} 50`} className={`ob-ghost-l ${r.issue}`} />
                </>
              )}
              <g transform={`translate(${xp} 50)`} className={fini ? 'ob-fantome' : `ob-pin${sel === e.id ? ' on' : ''}`}>
                <line y1={8} y2={42} />
                <circle r={11} />
                <text y={4} textAnchor="middle">
                  {num(e.id)}
                </text>
              </g>
              {fini && (
                <g transform={`translate(${xv} 50)`} className={`ob-vrai ${r.issue}`}>
                  <line y1={8} y2={42} />
                  <circle r={11} />
                  <text y={4} textAnchor="middle">
                    {num(e.id)}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
      </div>
      <ol className="ob-pile">
        {ordre.map((e) => {
          const r = res.find((x) => x.e.id === e.id)!;
          return (
            <li key={e.id}>
              <button type="button" className={`ob-ev${sel === e.id ? ' on' : ''}${fini ? ` ${r.issue}` : pose[e.id] !== undefined ? ' pose' : ''}`} onClick={() => !fini && (setSel(e.id), signal('tick'))} disabled={fini} aria-pressed={sel === e.id}>
                <span className="mono ob-ev-n">{num(e.id)}</span>
                <span className="ob-ev-b">
                  <span className="ob-ev-u">{e.unite.designation}</span>
                  <span className="ob-ev-t">{e.texte}</span>
                  {pose[e.id] !== undefined && !fini && <span className="mono faint">POSÉ : {lisible(pose[e.id]).toUpperCase()}</span>}
                  {fini && (
                    <span className={`mono ob-ev-r ${r.issue}`}>
                      {dateLisible(e.date).toUpperCase()} · {r.ec === 0 ? 'PILE' : `${r.ec} MOIS ${pose[e.id] + 0.5 < enMois(e.date) ? 'TROP TÔT' : 'TROP TARD'}`}
                      {e.tol === 12 ? ' · DATE À L’ANNÉE' : ''}
                    </span>
                  )}
                </span>
              </button>
              {fini && <SourceTag statut={e.statut} sources={sourcesDe(e.sources)} />}
            </li>
          );
        })}
      </ol>
      {!fini && tous && (
        <div className="ob-check">
          <ConfidencePicker value={conf} onChange={setConf} />
          <button type="button" className="btn" disabled={!conf} onClick={verifier}>
            Vérifier
          </button>
        </div>
      )}
      {fini && (
        <Verdict
          issue={justes === evs.length ? 'juste' : justes >= evs.length / 2 ? 'proche' : 'faux'}
          attendu={`${justes} / ${evs.length}`}
          ecart={`Écart moyen : ${(res.reduce((s, r) => s + r.ec, 0) / res.length).toFixed(1).replace('.', ',')} mois`}
          pourquoi="Le fantôme marque ta pose, la pastille pleine la vraie date ; la bande claire est la tolérance (3 mois pour une date au jour, 1 mois pour une date au mois, 1 an pour une année)."
          actions={
            onSuite && (
              <button type="button" className="btn" onClick={onSuite}>
                {suiteLabel ?? 'Suivant'}
              </button>
            )
          }
        />
      )}
    </div>
  );
}
