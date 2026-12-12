// Carte des bases et de leurs unités (Découvrir) et chronologie 2022 → aujourd'hui sur la même carte
// (spec esc-frise, deuxième vue). Les bases hors métropole n'ont pas de coordonnées : elles sont en puces.

import { useEffect, useMemo, useState } from 'react';
import { SourceTag } from '../../../design/stark/components';
import { signal } from '../../../design/stark/feedback';
import type { TUnite } from '../../content/schema';
import { BASES, FRANCE_PATH, VOISINS_PATH } from '../../geo/carte-data';
import { BASES_OUTRE } from '../../geo/bases-outre';
import { actif, dateLisible, evenementsDepuis, nomBase, TYPES } from '../../gen/escadrons';
import { UNITES, nomAv, sourcesDe } from './fiche';

const VB = '20 0 1200 1060';

function Fond() {
  return (
    <>
      <path d={VOISINS_PATH} className="m-voisins" />
      <path d={FRANCE_PATH} className="m-france" />
    </>
  );
}

function Verrou({ x, y, label }: { x: number; y: number; label: string }) {
  return (
    <g className="ob-lock" transform={`translate(${x} ${y})`} aria-hidden="true">
      {[0, 90, 180, 270].map((a) => (
        <path key={a} d="M -34 -22 L -34 -34 L -22 -34" transform={`rotate(${a})`} />
      ))}
      <text x={0} y={-46} textAnchor="middle" className="ob-lock-l">
        {label}
      </text>
    </g>
  );
}

export function CarteUnites({ sommeil, selected, onSelect }: { sommeil: boolean; selected: string | null; onSelect: (id: string) => void }) {
  const [type, setType] = useState<TUnite['type'] | null>(null);
  const visibles = UNITES.filter((u) => u.rang !== 'escadre' && (sommeil || actif(u)) && (!type || u.type === type));
  const parBase = useMemo(() => {
    const m = new Map<string, TUnite[]>();
    for (const u of visibles) m.set(u.base, [...(m.get(u.base) ?? []), u]);
    return m;
  }, [visibles]);
  const uSel = UNITES.find((u) => u.id === selected);
  const [base, setBase] = useState<string | null>(uSel?.base ?? 'ba113');
  const ici = (base ? (parBase.get(base) ?? []) : []).sort((a, b) => a.designation.localeCompare(b.designation, 'fr'));
  const escadresIci = base ? UNITES.filter((u) => u.rang === 'escadre' && u.base === base && (sommeil || actif(u))) : [];
  const sel = BASES.find((b) => b.id === base);
  const choisir = (id: string) => {
    setBase(id);
    signal('lock');
  };
  return (
    <div className="ob-carte-col">
      <div className="va-fams" role="group" aria-label="Type d’unité">
        <button type="button" className={`va-fam${!type ? ' on' : ''}`} onClick={() => setType(null)}>
          Toutes <span className="mono faint">{UNITES.filter((u) => u.rang !== 'escadre' && (sommeil || actif(u))).length}</span>
        </button>
        {TYPES.filter((t) => UNITES.some((u) => u.type === t.id && u.rang !== 'escadre')).map((t) => (
          <button key={t.id} type="button" className={`va-fam${type === t.id ? ' on' : ''}`} aria-pressed={type === t.id} onClick={() => (setType((x) => (x === t.id ? null : t.id)), signal('tick'))}>
            {t.label} <span className="mono faint">{UNITES.filter((u) => u.type === t.id && u.rang !== 'escadre' && (sommeil || actif(u))).length}</span>
          </button>
        ))}
      </div>
      <div className="ob-carte">
        <svg viewBox={VB} role="img" aria-label="Carte des bases et de leurs unités">
          <Fond />
          {BASES.map((b) => {
            const n = parBase.get(b.id)?.length ?? 0;
            if (!n) return <circle key={b.id} cx={b.x} cy={b.y} r={3.5} className="ob-vide" />;
            const on = base === b.id;
            const r = 12 + n * 2.6;
            return (
              <g
                key={b.id}
                className={`ob-b${on ? ' on' : ''}`}
                role="button"
                tabIndex={0}
                aria-pressed={on}
                aria-label={`BA ${b.num} ${b.nom} : ${n} unité${n > 1 ? 's' : ''}`}
                onClick={() => choisir(b.id)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), choisir(b.id))}
              >
                <title>{`BA ${b.num} ${b.nom}`}</title>
                <circle cx={b.x} cy={b.y} r={Math.max(26, r + 6)} className="ob-hit" />
                <circle cx={b.x} cy={b.y} r={r} className="ob-dot" />
                <text x={b.x} y={b.y + 5.5} textAnchor="middle" className="ob-n">
                  {n}
                </text>
              </g>
            );
          })}
          {sel && <Verrou key={sel.id} x={sel.x} y={sel.y} label={`BA ${sel.num} ${sel.nom}`} />}
        </svg>
        <div className="ob-hors">
          <span className="cap faint">Hors métropole</span>
          {BASES_OUTRE.filter((o) => parBase.get(o.id)?.length).map((o) => (
            <button key={o.id} type="button" className={`va-fam${base === o.id ? ' on' : ''}`} onClick={() => choisir(o.id)}>
              {nomBase(o.id)} <span className="mono faint">· {parBase.get(o.id)!.length}</span>
            </button>
          ))}
        </div>
      </div>
      {base && (ici.length > 0 || escadresIci.length > 0) && (
        <div className="ob-liste">
          <span className="cap faint">{nomBase(base)}</span>
          <div className="ob-cartes" key={`${base}-${type}`}>
            {[...escadresIci, ...ici].map((x, i) => (
              <button
                key={x.id}
                type="button"
                className={`ob-uc lock-hover${selected === x.id ? ' on' : ''}${actif(x) ? '' : ' dort'}${x.rang === 'escadre' ? ' esc' : ''}`}
                style={{ animationDelay: `${i * 50}ms` }}
                onClick={() => (onSelect(x.id), signal('tick'))}
              >
                <span className="mono ob-sig">{x.rang === 'escadre' ? 'ESCADRE' : TYPES.find((t) => t.id === x.type)!.label.toUpperCase()}</span>
                <span className="ob-uc-n">{x.designation}</span>
                <span className="mono faint ob-uc-av">{x.appareils.map(nomAv).join(' · ') || ' '}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- Chronologie (curseur de temps) ----------

export function Chronologie({ onSelect }: { onSelect: (id: string) => void }) {
  const evs = useMemo(() => evenementsDepuis(UNITES, '2022-01-01'), []);
  const [i, setI] = useState(0);
  const [lecture, setLecture] = useState(false);
  useEffect(() => {
    if (!lecture) return;
    const t = setTimeout(() => {
      if (i >= evs.length - 1) setLecture(false);
      else setI(i + 1);
    }, 2200);
    return () => clearTimeout(t);
  }, [lecture, i, evs.length]);
  const ev = evs[i];
  const date = ev.date;
  // unités mises en sommeil avant ou à la date du curseur : elles s'éteignent sur la carte
  const eteintes = UNITES.filter((u) => !actif(u) && u.fin && u.fin <= date.padEnd(10, '-31'));
  const passes = evs.slice(0, i + 1);
  const parBase = new Map<string, number>();
  for (const e of passes) parBase.set(e.unite.base, (parBase.get(e.unite.base) ?? 0) + 1);
  const b = BASES.find((x) => x.id === ev.unite.base);
  const annees = [...new Set(evs.map((e) => e.date.slice(0, 4)))];
  return (
    <div className="ob-chrono">
      <div className="ob-chrono-carte">
        <svg viewBox={VB} role="img" aria-label={`Carte au ${dateLisible(date)}`}>
          <Fond />
          {BASES.map((x) => {
            const n = parBase.get(x.id) ?? 0;
            const off = eteintes.some((u) => u.base === x.id) && !UNITES.some((u) => u.base === x.id && actif(u));
            return (
              <g key={x.id} className={`ob-cb${n ? ' vu' : ''}${off ? ' off' : ''}`}>
                <circle cx={x.x} cy={x.y} r={n ? 7 + n * 2 : 4} />
              </g>
            );
          })}
          {b && (
            <g key={ev.id} className="ob-onde" transform={`translate(${b.x} ${b.y})`} aria-hidden="true">
              <circle r={20} />
              <circle r={20} style={{ animationDelay: '300ms' }} />
            </g>
          )}
          {b && <Verrou key={`v-${ev.id}`} x={b.x} y={b.y} label={`BA ${b.num} ${b.nom}`} />}
        </svg>
        {!b && <p className="mono accent ob-chrono-hors">HORS MÉTROPOLE · {nomBase(ev.unite.base).toUpperCase()}</p>}
      </div>
      <div className="ob-chrono-side">
        <div className="ob-chrono-ev" key={ev.id}>
          <span className="serif ob-chrono-d">{dateLisible(ev.date)}</span>
          <button type="button" className="ob-lien ob-chrono-u" onClick={() => onSelect(ev.unite.id)}>
            {ev.unite.designation}
          </button>
          <p className="ob-chrono-t">{ev.texte}</p>
          <SourceTag statut={ev.statut} sources={sourcesDe(ev.sources)} />
        </div>
        <div className="ob-chrono-ctl">
          <button type="button" className="btn ghost" onClick={() => setI((k) => Math.max(0, k - 1))} disabled={i === 0} aria-label="Événement précédent">
            ←
          </button>
          <button type="button" className="btn" onClick={() => (i >= evs.length - 1 ? (setI(0), setLecture(true)) : setLecture((l) => !l))}>
            {lecture ? 'Pause' : i >= evs.length - 1 ? 'Rejouer' : 'Lecture'}
          </button>
          <button type="button" className="btn ghost" onClick={() => setI((k) => Math.min(evs.length - 1, k + 1))} disabled={i === evs.length - 1} aria-label="Événement suivant">
            →
          </button>
          <span className="mono faint">
            {i + 1} / {evs.length}
          </span>
        </div>
        <input
          type="range"
          className="ob-curseur"
          min={0}
          max={evs.length - 1}
          value={i}
          onChange={(e) => (setI(Number(e.target.value)), setLecture(false))}
          aria-label="Curseur de temps"
          aria-valuetext={dateLisible(date)}
        />
        <div className="ob-annees mono faint" aria-hidden="true">
          {annees.map((a) => (
            <span key={a}>{a}</span>
          ))}
        </div>
        {eteintes.length > 0 && (
          <p className="ob-eteintes">
            <span className="cap faint">En sommeil à cette date</span>{' '}
            {eteintes.map((u) => (
              <span key={u.id} className="ob-eteinte">
                {u.designation} ({dateLisible(u.fin!)})
              </span>
            ))}
          </p>
        )}
        <ol className="ob-chrono-l">
          {evs.map((e, k) => (
            <li key={e.id} className={k === i ? 'on' : k < i ? 'vu' : ''}>
              <button type="button" onClick={() => (setI(k), setLecture(false))}>
                <span className="mono">{dateLisible(e.date)}</span>
                <span>{e.unite.designation}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

