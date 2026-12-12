// Salle d'opérations (générateur, spec du fil Épreuves) : règles de priorité, contacts radar, classement.
// Correction : le tri est rejoué règle par règle, les fiches glissent à chaque règle appliquée.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { signal } from '../../design/stark/feedback';
import { useCarnet } from '../engine/carnet';
import { Picker } from '../engine/mission';
import { dueRevisions } from '../engine/state';
import { REGLES, SALLEOPS_SKILL, SALLEOPS_SKILLS, makeSoItem, minutes, piegeSo, type Contact, type Etape, type SoItem } from '../gen/salleops';
import { localDay } from '../lib/day';
import { go, type Route } from '../lib/router';
import { Shell } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import './salleops.css';
import './vol.css';

// ---------- Radar ----------

const PORTEE = 60; // NM au bord de l'écran
// échelle radiale en racine carrée : la zone des 5 NM reste lisible au centre
const rayon = (d: number, r: number) => Math.sqrt(Math.min(d, PORTEE) / PORTEE) * r;
const IDENT_LIB = { hostile: 'HOSTILE', inconnu: 'INCONNU', ami: 'AMI' } as const;

function Plot({ c, r, on }: { c: Contact; r: number; on: boolean }) {
  const a = ((c.cap - 90) * Math.PI) / 180;
  const k = rayon(c.dist, r);
  const x = Math.cos(a) * k, y = Math.sin(a) * k;
  // vecteur vitesse : vers le centre s'il s'approche, longueur selon la vitesse (échelle logarithmique)
  const L = 6 + 6 * Math.log2(c.vit / 15 + 1);
  const s = c.sens === 'approche' ? -1 : 1;
  const vx = (Math.cos(a) * L * s), vy = (Math.sin(a) * L * s);
  return (
    <g className={`so-plot ${c.ident}${on ? ' on' : ''}`} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
      <line x1={0} y1={0} x2={vx} y2={vy} className="so-vec" />
      {c.ident === 'hostile' ? <path d="M0 -6L6 0L0 6L-6 0Z" /> : c.ident === 'inconnu' ? <rect x={-4.5} y={-4.5} width={9} height={9} /> : <circle r={5} />}
      <text x={8} y={-7} className="so-plot-l">
        {c.id}
      </text>
    </g>
  );
}

function Radar({ contacts, survol, taille = 300 }: { contacts: Contact[]; survol: string | null; taille?: number }) {
  const r = 140;
  return (
    <svg viewBox="-150 -150 300 300" width={taille} height={taille} className="so-radar" aria-hidden="true">
      <defs>
        <radialGradient id="so-fond">
          <stop offset="0" stopColor="var(--accent)" stopOpacity=".1" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="so-bal" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="var(--accent)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity=".35" />
        </linearGradient>
      </defs>
      <circle r={r} fill="url(#so-fond)" className="so-ring" />
      {[20, 40].map((d) => (
        <g key={d}>
          <circle r={rayon(d, r)} className="so-ring" />
          <text x={3} y={-rayon(d, r) - 3} className="so-ring-l">
            {d} NM
          </text>
        </g>
      ))}
      <circle r={rayon(5, r)} className="so-zone" />
      <text x={3} y={-rayon(5, r) - 4} className="so-ring-l accent">
        5 NM
      </text>
      <line x1={-r} y1={0} x2={r} y2={0} className="so-axe" />
      <line x1={0} y1={-r} x2={0} y2={r} className="so-axe" />
      <g className="so-balayage">
        <path d={`M0 0 L${r} 0 A${r} ${r} 0 0 0 ${(r * Math.cos(-0.5)).toFixed(1)} ${(r * Math.sin(-0.5)).toFixed(1)} Z`} fill="url(#so-bal)" />
      </g>
      <text x={0} y={-r + 12} className="so-ring-l" textAnchor="middle">
        N
      </text>
      {contacts.map((c) => (
        <Plot key={c.id} c={c} r={r} on={survol === c.id} />
      ))}
      <rect x={-3} y={-3} width={6} height={6} className="so-centre" />
    </svg>
  );
}

// ---------- Rejeu du tri ----------

function Rejeu({ etapes, donne }: { etapes: Etape[]; donne: string[] }) {
  const [k, setK] = useState(0);
  const [jeu, setJeu] = useState(0);
  useEffect(() => {
    setK(0);
    const iv = setInterval(() => setK((x) => (x + 1 >= etapes.length ? (clearInterval(iv), x) : x + 1)), 1100);
    return () => clearInterval(iv);
  }, [jeu, etapes.length]);
  const final = etapes.at(-1)!.ordre;
  const n = final.length;
  return (
    <div className="so-rejeu">
      <div className="so-rejeu-head">
        <span className="mono muted">TRI REJOUÉ RÈGLE PAR RÈGLE · {k + 1}/{etapes.length}</span>
        <button type="button" className="ep-link mono" onClick={() => setJeu((x) => x + 1)}>
          REJOUER
        </button>
      </div>
      <div className="so-rail" style={{ ['--n' as string]: n }}>
        {final.map((id) => {
          const pos = etapes[k].ordre.indexOf(id);
          return (
            <span key={id} className="so-chip mono" style={{ left: `calc(${pos} * (100% / var(--n)))` }}>
              {id}
            </span>
          );
        })}
      </div>
      <ol className="so-etapes">
        {etapes.map((e, i) => (
          <li key={i} className={i === k ? 'on' : i < k ? 'fait' : ''}>
            <button type="button" onClick={() => setK(i)}>
              {e.regle}
            </button>
          </li>
        ))}
      </ol>
      {donne.length > 1 && (
        <div className="so-compare">
          <span className="mono muted">TON ORDRE</span>
          <div className="so-compare-l">
            {donne.map((id, i) => (
              <span key={i} className={`so-chip-s mono ${id === final[i] ? 'ok' : 'bad'}`}>
                {id}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Temps({ cs, r5 }: { cs: Contact[]; r5: boolean }) {
  if (!r5) return null;
  return (
    <p className="feedback-text mono so-temps">
      {[...cs]
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((c) => (c.sens === 'eloigne' ? `${c.id} S’ÉLOIGNE` : `${c.id} ${c.dist}/${c.vit}×60 = ${minutes(c)} MIN`))
        .join(' · ')}
    </p>
  );
}

// ---------- Question ----------

const RATE: Record<string, string> = {
  'structuration-exception': 'Non : l’exception des 5 NM a été oubliée',
  'structuration-eloigne': 'Non : un contact qui s’éloigne recule d’un rang',
  'structuration-distance': 'Non : les rangs sont justes, le départage par la distance non',
  'structuration-temps': 'Non : le départage se fait au temps d’arrivée, pas à la distance',
};

function Fiche({ c, rang, chg, onClick, onHover, disabled, etat }: { c: Contact; rang?: number; chg?: boolean; onClick: () => void; onHover: (on: boolean) => void; disabled: boolean; etat?: 'ok' | 'bad' }) {
  return (
    <button
      type="button"
      className={`so-fiche ${c.ident}${rang !== undefined ? ' pris' : ''}${chg ? ' chg' : ''}${etat ? ` ${etat}` : ''}`}
      onClick={onClick}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      onFocus={() => onHover(true)}
      onBlur={() => onHover(false)}
      disabled={disabled}
      aria-label={`Contact ${c.id}`}
    >
      <span className="serif so-lettre">{c.id}</span>
      {rang !== undefined && <span className="mono so-rang">{rang + 1}</span>}
      <span className="so-type">{c.type}</span>
      <span className={`mono so-ident ${c.ident}`}>{IDENT_LIB[c.ident]}</span>
      <span className="mono so-data">
        {c.dist} NM · {c.vit} KT
      </span>
      <span className={`mono so-sens ${c.sens}`}>{c.sens === 'approche' ? '→● S’APPROCHE' : '●→ S’ÉLOIGNE'}</span>
    </button>
  );
}

export function SalleOpsQuestion({
  it,
  head,
  onAnswer,
  onNext,
  nextLabel,
}: {
  it: SoItem;
  head: string;
  onAnswer: (ok: boolean, reponse: string, ms: number, piege?: string) => void;
  onNext: () => void;
  nextLabel: string;
}) {
  const [phase, setPhase] = useState<1 | 2>(1);
  const [ordre, setOrdre] = useState<string[]>([]);
  const [p1, setP1] = useState<string[] | null>(null);
  const [fin, setFin] = useState<{ ok: boolean; piege?: string } | null>(null);
  const [survol, setSurvol] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const t0 = useRef(Date.now());
  const contacts = phase === 2 && it.maj ? it.maj.contacts : it.contacts;
  const attendu = phase === 2 && it.maj ? it.maj.attendu : it.attendu;
  const n = contacts.length;

  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(iv);
  }, []);

  const conclure = useCallback(
    (donne: string[]) => {
      if (it.maj && phase === 1) {
        setP1(donne);
        setOrdre([]);
        setPhase(2);
        signal('juste');
        return;
      }
      const d1 = it.maj ? p1! : donne;
      const ok1 = d1.join('') === (it.tache === 'prioritaire' ? it.attendu[0] : it.attendu.join(''));
      const ok2 = !it.maj || donne.join('') === it.maj.attendu.join('');
      const ok = ok1 && ok2;
      const piege = ok ? undefined : !ok1 ? piegeSo(it.contacts, it.regles, d1) : piegeSo(it.maj!.contacts, it.regles, donne);
      setFin({ ok, piege });
      signal(ok ? 'juste' : 'faux');
      onAnswer(ok, it.maj ? `${d1.join('')} / ${donne.join('')}` : donne.join(''), Date.now() - t0.current, piege);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [it, phase, p1, onAnswer],
  );

  const toucher = useCallback(
    (id: string) => {
      if (fin) return;
      if (it.tache === 'prioritaire') return conclure([id]);
      setOrdre((o) => (o.includes(id) ? (o.at(-1) === id ? o.slice(0, -1) : o) : [...o, id]));
    },
    [fin, it, conclure],
  );

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (fin) {
        if (e.key === 'Enter') (e.preventDefault(), onNext());
        return;
      }
      const L = e.key.toUpperCase();
      if (contacts.some((c) => c.id === L)) (e.preventDefault(), toucher(L));
      if (e.key === 'Backspace') (e.preventDefault(), setOrdre((o) => o.slice(0, -1)));
      if (e.key === 'Enter' && ordre.length === n) (e.preventDefault(), conclure(ordre));
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [fin, contacts, toucher, ordre, n, conclure, onNext]);

  const elapsed = (now - t0.current) / 1000;
  const fiches = useMemo(() => [...contacts].sort((a, b) => a.id.localeCompare(b.id)), [contacts]);

  return (
    <div className="item so">
      <div className="run-head">
        <span className="mono muted">{head}</span>
        <span className="mono muted">{it.limitS} S CONSEILLÉES</span>
      </div>
      <div className={`timebar${!fin && elapsed > it.limitS ? ' late' : ''}`}>
        <div style={{ width: `${fin ? 0 : Math.max(0, 100 - (elapsed / it.limitS) * 100)}%` }} />
      </div>
      <h2 className="serif run-q">
        {it.tache === 'prioritaire' ? 'Quel contact traiter en premier ?' : phase === 2 ? 'Mise à jour : reclasse tous les contacts.' : 'Classe tous les contacts, du plus prioritaire au moins prioritaire.'}
      </h2>

      {phase === 2 && it.maj && !fin && (
        <div className="so-maj pop">
          <span className="mono accent">MISE À JOUR</span>
          {it.maj.textes.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
      )}

      <div className="so-scene">
        <div className="so-ecran">
          <Radar contacts={contacts} survol={survol} />
          <ol className="so-regles">
            {it.regles.map((r) => (
              <li key={r}>
                <span className="mono accent">{r}</span> {REGLES[r]}
              </li>
            ))}
          </ol>
        </div>
        <div className="so-fiches">
          {fiches.map((c) => {
            const i = ordre.indexOf(c.id);
            const etat = fin && it.tache === 'classement' ? undefined : fin && it.tache === 'prioritaire' ? (c.id === attendu[0] ? 'ok' : undefined) : undefined;
            return (
              <Fiche
                key={c.id}
                c={c}
                rang={i >= 0 ? i : undefined}
                chg={phase === 2 && it.maj?.ids.includes(c.id)}
                onClick={() => toucher(c.id)}
                onHover={(on) => setSurvol(on ? c.id : null)}
                disabled={!!fin}
                etat={etat}
              />
            );
          })}
        </div>
      </div>

      {!fin && it.tache === 'classement' && (
        <div className="so-actions">
          <span className="mono muted">
            {ordre.length}/{n} · TOUCHE LES FICHES DANS L’ORDRE · RETOUCHER LA DERNIÈRE L’ANNULE
          </span>
          <button type="button" className="btn ghost small" onClick={() => setOrdre([])} disabled={!ordre.length}>
            Effacer
          </button>
          <button type="button" className="btn small" onClick={() => conclure(ordre)} disabled={ordre.length < n}>
            {it.maj && phase === 1 ? 'Valider, puis mise à jour' : 'Valider le classement'}
          </button>
        </div>
      )}

      {fin && (
        <div className="feedback pop">
          <span className={`feedback-title ${fin.ok ? 'ok' : 'bad'}`}>
            {fin.ok ? 'Juste' : RATE[fin.piege ?? ''] ?? 'Non'} · {((Date.now() - t0.current) / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} s
          </span>
          {it.maj ? (
            <>
              <span className="mono muted so-phase">AVANT LA MISE À JOUR</span>
              <Rejeu etapes={it.etapes} donne={p1 ?? []} />
              <Temps cs={it.contacts} r5={it.regles.includes('R5')} />
              <span className="mono muted so-phase">APRÈS : {it.maj.textes.join(' · ').toUpperCase()}</span>
              <Rejeu etapes={it.maj.etapes} donne={ordre} />
              <Temps cs={it.maj.contacts} r5={it.regles.includes('R5')} />
            </>
          ) : (
            <Rejeu etapes={it.etapes} donne={it.tache === 'classement' ? ordre : []} />
          )}
          <p className="feedback-text">{it.explication}</p>
          <button type="button" className="btn small" onClick={onNext} autoFocus>
            {nextLabel}
          </button>
        </div>
      )}
      <p className="source-line mono">APPROXIMATION D’ENTRAÎNEMENT : EOPN-014, FORMAT EXACT NON PUBLIÉ · SYMBOLES RADAR SIMPLIFIÉS</p>
    </div>
  );
}

// ---------- Série ----------

export function SalleOpsRun({ budget = 8, route, onExit }: { budget?: number; route: Route; onExit: () => void }) {
  const { etats, record, startSeance, closeSeance } = useCarnet();
  const picker = useMemo(
    () => new Picker<string>(etats.banque, [SALLEOPS_SKILL], dueRevisions(etats.banque, localDay()).filter((r) => r.itemKey.startsWith('salleops:'))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [cur, setCur] = useState<{ it: SoItem; review: boolean } | null>(null);
  const [n, setN] = useState(0);
  const started = useRef(false);

  const tirer = useCallback(() => {
    const p = picker.next();
    // En développement seulement : ?ech=N dans l'URL force l'échelon (vérification visuelle des 5 échelons)
    const force = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('ech')) : 0;
    setCur({ it: makeSoItem(force || p.echelon, p.seed), review: p.review });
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
      <div className="vol labo-run so-run">
        <div className="route">
          <button type="button" className="route-abort" aria-label="Terminer" onClick={finish}>
            <Icon d={ICON_PATHS.retour} size={16} />
            <span>Terminer</span>
          </button>
          <span className="mono accent wp-free">LIBRE · SALLE D’OPÉRATIONS</span>
          <span className="mono route-count">
            {Math.min(n + 1, budget)}/{budget}
          </span>
        </div>
        {cur && (
          <SalleOpsQuestion
            key={cur.it.key + n}
            it={cur.it}
            head={`SALLE D’OPÉRATIONS · ÉCHELON ${cur.it.echelon}${cur.review ? ' · REVANCHE' : ''}`}
            onAnswer={(ok, reponse, ms, piege) => {
              record({
                module: 'banque',
                skill: SALLEOPS_SKILL,
                itemKey: cur.it.key,
                eopn: SALLEOPS_SKILLS[SALLEOPS_SKILL].eopn,
                format: cur.it.tache === 'prioritaire' ? 'qcm' : 'ordre',
                echelon: cur.it.echelon,
                seed: cur.it.seed,
                reponse,
                resultat: ok ? 'juste' : 'faux',
                tempsMs: ms,
                revision: cur.review,
                ...(piege ? { piege } : {}),
              });
              picker.update(SALLEOPS_SKILL, ok, cur.review);
            }}
            onNext={next}
            nextLabel={n + 1 >= budget ? 'Terminer' : 'Suivant'}
          />
        )}
      </div>
    </Shell>
  );
}
