// « Trace ton parcours » : toucher les bases d'un parcours de formation dans l'ordre ; chaque touche juste trace
// un segment et ouvre l'étape (avion, unité, ce qu'on y fait). Puis le macaron, puis le récit à dire en 15 s.

import { useEffect, useMemo, useRef, useState } from 'react';
import { signal } from '../../design/stark/feedback';
import { SourceLine, useEnregistreur } from '../components/ItemView';
import { REGISTRE } from '../content/registry';
import { useCarnet } from '../engine/carnet';
import { Picker } from '../engine/mission';
import { dueRevisions } from '../engine/state';
import { BASES, FRANCE_PATH, VOISINS_PATH } from '../geo/carte-data';
import { ESC_EOPN } from '../gen/escadrons';
import { BASES_CARTE, distanceKm, makeParcours, PARCOURS, PARCOURS_SKILL, ROLE_BASE, type ParcoursItem } from '../gen/parcours';
import { localDay } from '../lib/day';
import { go } from '../lib/router';
import { Shell } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import './parcours.css';

const SERIE = 3;
const VB = '250 220 780 720';
const base = (id: string) => BASES.find((b) => b.id === id)!;
const COURT: Record<string, string> = { ba701: 'Salon', ba709: 'Cognac', ba702: 'Avord', ba115: 'Orange', ba113: 'Saint-Dizier', ba123: 'Orléans' };
const court = (id: string) => COURT[id] ?? base(id).nom;

export function ParcoursRun({ onExit }: { onExit: () => void }) {
  const { etats, record, startSeance, closeSeance } = useCarnet();
  const parti = useRef(false);
  useEffect(() => {
    if (!parti.current) {
      parti.current = true;
      startSeance('libre');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const fin = async () => {
    const s = await closeSeance();
    if (s) go('debrief');
    else onExit();
  };
  const picker = useMemo(
    () => new Picker<string>(etats.banque, [PARCOURS_SKILL], dueRevisions(etats.banque, localDay()).filter((r) => r.itemKey.startsWith(`${PARCOURS_SKILL}:`))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  // Les trois parcours, dans un ordre tiré au hasard.
  const ordre = useMemo(() => [...PARCOURS].sort(() => Math.random() - 0.5).map((p) => p.id), []);
  const tirer = (i: number) => {
    const p = picker.next();
    const force = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('ech')) : 0;
    return { it: makeParcours(force || p.echelon, p.seed, ordre[i]), review: p.review };
  };
  const [cur, setCur] = useState(() => tirer(0));
  const [n, setN] = useState(0);
  const [justes, setJustes] = useState(0);
  return (
    <Shell route="escadrons" focus>
      <div className="vol labo-run">
        <div className="route">
          <button type="button" className="route-abort" aria-label="Terminer" onClick={() => void fin()}>
            <Icon d={ICON_PATHS.retour} size={16} />
            <span>Terminer</span>
          </button>
          <span className="mono accent wp-free">
            TRACE TON PARCOURS · {justes} SANS FAUTE
          </span>
          <span className="mono route-count">
            {n + 1}/{SERIE}
          </span>
        </div>
        <Trace
          key={cur.it.key + n}
          it={cur.it}
          review={cur.review}
          last={n + 1 >= SERIE}
          onFini={(erreurs, reponse, ms) => {
            const ok = erreurs === 0;
            if (ok) setJustes((j) => j + 1);
            record({
              module: 'banque',
              skill: PARCOURS_SKILL,
              itemKey: cur.it.key,
              eopn: ESC_EOPN,
              format: 'carte',
              echelon: cur.it.echelon,
              seed: cur.it.seed,
              reponse,
              resultat: ok ? 'juste' : 'faux',
              tempsMs: ms,
              revision: cur.review,
              ecart: erreurs,
              ...(ok ? {} : { piege: 'ordre-parcours' }),
            });
            picker.update(PARCOURS_SKILL, ok, cur.review);
          }}
          onNext={() => {
            if (n + 1 >= SERIE) void fin();
            else (setN(n + 1), setCur(tirer(n + 1)));
          }}
        />
      </div>
    </Shell>
  );
}

type Phase = 'trace' | 'avion' | 'macaron' | 'fini';

function Trace({ it, review, last, onFini, onNext }: { it: ParcoursItem; review: boolean; last: boolean; onFini: (erreurs: number, reponse: string, ms: number) => void; onNext: () => void }) {
  const etapes = it.p.etapes;
  const [atteintes, setAtteintes] = useState(0);
  const [phase, setPhase] = useState<Phase>('trace');
  const [erreurs, setErreurs] = useState(0);
  const [flash, setFlash] = useState<{ base: string; texte: string } | null>(null);
  const [macaron, setMacaron] = useState<number | null>(null);
  const [avionsChoisis, setAvionsChoisis] = useState<string[]>([]);
  const [rangs, setRangs] = useState<number[]>([]); // échelon 1 : cartes déjà placées
  const t0 = useRef(performance.now());
  const enregistre = useRef(false);

  const atteindre = () => {
    signal('lock');
    setFlash(null);
    const k = atteintes + 1;
    setAtteintes(k);
    if (it.avions) setPhase('avion');
    else if (k >= etapes.length) setPhase(it.macaron ? 'macaron' : 'fini');
  };
  const faute = (b: string | null, texte: string) => {
    signal('faux');
    setErreurs((x) => x + 1);
    setFlash({ base: b ?? '', texte });
  };
  const toucherBase = (b: string) => {
    if (phase === 'macaron') {
      const i = etapes.findIndex((s, j) => j < atteintes && s.base === b);
      if (i < 0) return;
      setMacaron(i);
      const bon = etapes[i].macaron;
      if (!bon) {
        const vrai = etapes.findIndex((s) => s.macaron);
        faute(b, `Le macaron se reçoit à ${court(etapes[vrai].base)}, à la fin de l’école : ${etapes[vrai].quoi.toLowerCase()}.`);
        setMacaron(vrai);
      } else signal('juste');
      setPhase('fini');
      return;
    }
    if (phase !== 'trace' || it.vrac) return;
    if (b === etapes[atteintes].base) atteindre();
    else faute(b, ROLE_BASE[b] ?? court(b));
  };
  const toucherCarte = (i: number) => {
    if (phase !== 'trace') return;
    if (i === atteintes) {
      setRangs([...rangs, i]);
      atteindre();
    } else faute(null, 'Ce n’est pas l’étape suivante : quelle école vient d’abord ?');
  };
  const choisirAvion = (a: string) => {
    const bon = etapes[atteintes - 1].avion;
    if (a !== bon) faute(null, `À ${court(etapes[atteintes - 1].base)}, c’est ${bon}.`);
    else signal('tick');
    setAvionsChoisis([...avionsChoisis, a]);
    if (atteintes >= etapes.length) setPhase(it.macaron ? 'macaron' : 'fini');
    else setPhase('trace');
  };

  useEffect(() => {
    if (phase !== 'fini' || enregistre.current) return;
    enregistre.current = true;
    if (erreurs === 0) signal('juste');
    onFini(erreurs, etapes.map((s) => court(s.base)).join(' → ') + (macaron !== null ? ` · macaron ${court(etapes[macaron].base)}` : ''), Math.round(performance.now() - t0.current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const consigne =
    phase === 'macaron'
      ? 'Où reçoit-on le macaron ? Touche l’étape sur la carte.'
      : phase === 'avion'
        ? `Sur quel avion à ${court(etapes[atteintes - 1].base)} ?`
        : phase === 'fini'
          ? 'Parcours tracé.'
          : it.vrac
            ? `Remets les étapes dans l’ordre : étape ${atteintes + 1} sur ${etapes.length}.`
            : `Touche les bases dans l’ordre : étape ${atteintes + 1} sur ${etapes.length}.`;

  const trace = etapes.slice(0, atteintes);
  return (
    <div className="pc">
      <div className="pc-tete">
        <span className="mono pc-kick">
          PARCOURS · ÉCHELON {it.echelon}
          {review ? ' · REVANCHE' : ''}
        </span>
        <h2 className="serif pc-titre">{it.p.titre}</h2>
        <p className="pc-consigne" aria-live="polite">
          {consigne}
        </p>
      </div>
      <div className="pc-grille">
        <div className="pc-carte">
          <svg viewBox={VB} role="img" aria-label="Carte des bases du parcours">
            <path d={VOISINS_PATH} className="m-voisins" />
            <path d={FRANCE_PATH} className="m-france" />
            {trace.slice(1).map((s, i) => {
              const a = base(trace[i].base);
              const b = base(s.base);
              return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="pc-seg" />;
            })}
            {BASES_CARTE.map((id) => {
              const b = base(id);
              const rang = trace.findIndex((s) => s.base === id);
              const on = rang >= 0;
              const err = flash?.base === id;
              const cliquable = phase === 'macaron' ? on : phase === 'trace' && !it.vrac;
              return (
                <g
                  key={id}
                  className={`pc-b${on ? ' on' : ''}${err ? ' err' : ''}${cliquable ? ' clic' : ''}`}
                  role={cliquable ? 'button' : undefined}
                  tabIndex={cliquable ? 0 : undefined}
                  aria-label={it.noms || on ? `BA ${b.num} ${b.nom}` : 'Base'}
                  onClick={() => cliquable && toucherBase(id)}
                  onKeyDown={(e) => cliquable && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), toucherBase(id))}
                >
                  <circle cx={b.x} cy={b.y} r={30} className="pc-hit" />
                  <circle cx={b.x} cy={b.y} r={on ? 13 : 9} className="pc-dot" />
                  {on && (
                    <text x={b.x} y={b.y + 5} textAnchor="middle" className="pc-num">
                      {etapes.findIndex((s) => s.base === id) + 1}
                    </text>
                  )}
                  {(it.noms || on || err) && (
                    <text x={b.x + 20} y={b.y - 16} className="pc-nom">
                      {court(id).toUpperCase()}
                    </text>
                  )}
                </g>
              );
            })}
            {macaron !== null && (
              <g className="pc-macaron" transform={`translate(${base(etapes[macaron].base).x} ${base(etapes[macaron].base).y - 62})`}>
                <rect x={-50} y={-16} width={100} height={26} rx={2} />
                <text x={0} y={2} textAnchor="middle">
                  MACARON
                </text>
              </g>
            )}
          </svg>
        </div>

        <aside className="pc-cote">
          {flash && (
            <p className="pc-flash" role="alert">
              {flash.texte}
            </p>
          )}
          {it.vrac && phase === 'trace' && (
            <div className="pc-vrac">
              {it.vrac.map((i) =>
                rangs.includes(i) ? null : (
                  <button key={i} type="button" className="pc-carte-e press" onClick={() => toucherCarte(i)}>
                    <span>{etapes[i].quoi}</span>
                    <span className="mono faint">{etapes[i].avion.toUpperCase()}</span>
                  </button>
                ),
              )}
            </div>
          )}
          {phase === 'avion' && it.avions && (
            <div className="pc-avions">
              {it.avions[atteintes - 1].map((a) => (
                <button key={a} type="button" className="sg-t press" onClick={() => choisirAvion(a)}>
                  {a}
                </button>
              ))}
            </div>
          )}
          <ol className="pc-etapes">
            {trace.map((s, i) => {
              const u = s.unite ? REGISTRE.unites.get(s.unite) : undefined;
              return (
                <li key={i} className="pc-etape">
                  <span className="mono pc-e-n">{i + 1}</span>
                  <div>
                    <strong>
                      {court(s.base)}
                      {i > 0 && s.base !== trace[i - 1].base && <span className="mono faint pc-km"> · ≈ {Math.round(distanceKm(trace[i - 1].base, s.base) / 10) * 10} KM, CALCULÉ</span>}
                    </strong>
                    <span>{s.quoi}</span>
                    <span className="mono faint">
                      {(phase !== 'avion' || i < atteintes - 1) && (!it.avions || avionsChoisis[i] !== undefined) ? s.avion.toUpperCase() : '?'}
                      {u ? ` · ${u.designation.toUpperCase()}` : ''}
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
          {phase === 'fini' && <Recit it={it} erreurs={erreurs} last={last} onNext={onNext} />}
        </aside>
      </div>
    </div>
  );
}

function Recit({ it, erreurs, last, onNext }: { it: ParcoursItem; erreurs: number; last: boolean; onNext: () => void }) {
  const [micro, setMicro] = useState(false);
  const enr = useEnregistreur(micro);
  return (
    <section className={`pc-recit${erreurs ? ' bad' : ' ok'}`}>
      <span className="mono pc-verdict">{erreurs ? `${erreurs} ERREUR${erreurs > 1 ? 'S' : ''}` : 'SANS FAUTE'}</span>
      <span className="mono faint">À DIRE EN 15 SECONDES</span>
      <p className="serif pc-phrase">{it.p.recit}</p>
      <div className="pc-micro">
        <button type="button" className="btn ghost" onClick={() => setMicro((m) => !m)}>
          {micro ? 'Arrêter' : 'M’enregistrer'}
        </button>
        {enr.err && <span className="mono faint">{enr.err}</span>}
        {!micro && enr.url && <audio controls src={enr.url} />}
      </div>
      <SourceLine ids={it.p.sources} />
      <button type="button" className="btn" onClick={onNext} autoFocus>
        {last ? 'Terminer' : 'Parcours suivant'}
        <Icon d={ICON_PATHS.fleche} size={18} width={2} />
      </button>
    </section>
  );
}
