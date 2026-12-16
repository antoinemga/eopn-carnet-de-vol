// « Qui forme qui » (Découvrir, spec du fil 09) : de Salon à l'escadron, chaque trait est un lien officiel et sourcé.
// Toucher une école allume tout son chemin (amont et aval) et ouvre sa fiche ; « Éclater » montre l'avion sur lequel on arrive à chaque étape.
// Les traits sont dessinés en SVG par-dessus une grille HTML, mesurée (colonnes sur grand écran, rangées au téléphone).

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { signal } from '../../../design/stark/feedback';
import { nomBase } from '../../gen/escadrons';
import { chemin, colonnes, LIENS, NOEUDS_SEULS, profondeurs, type LienFormation } from '../../gen/quiforme';
import { SourceLine } from '../ItemView';
import { uniteDe } from './fiche';

const ETAPES = ['FORMATION INITIALE', 'TRONC COMMUN', 'ÉCOLES', 'ESCADRONS'];

interface Trait {
  i: number;
  d: string;
}

export function QuiFormeQui({ selected, onSelect }: { selected?: string | null; onSelect?: (id: string) => void }) {
  const cols = useMemo(() => colonnes(), []);
  const prof = useMemo(() => profondeurs(), []);
  const [eclate, setEclate] = useState(false);
  const [survol, setSurvol] = useState<string | null>(null);
  const [choisi, setChoisi] = useState<string | null>(selected && prof.has(selected) ? selected : null);
  const actif = survol ?? choisi;
  const lumiere = useMemo(() => (actif ? chemin(actif) : null), [actif]);
  const boite = useRef<HTMLDivElement>(null);
  const noeuds = useRef(new Map<string, HTMLButtonElement>());
  const [traits, setTraits] = useState<{ w: number; h: number; t: Trait[] }>({ w: 0, h: 0, t: [] });

  // Mesure : chaque trait part du bord du nœud amont et arrive au bord du nœud aval.
  useLayoutEffect(() => {
    const el = boite.current;
    if (!el) return;
    const mesurer = () => {
      const o = el.getBoundingClientRect();
      const r = (id: string) => {
        const b = noeuds.current.get(id)!.getBoundingClientRect();
        return { l: b.left - o.left, r: b.right - o.left, t: b.top - o.top, b: b.bottom - o.top, cx: (b.left + b.right) / 2 - o.left, cy: (b.top + b.bottom) / 2 - o.top };
      };
      const haut = Math.min(...[...noeuds.current.keys()].map((id) => r(id).t));
      const t = LIENS.map((l, i): Trait => {
        const a = r(l.de), b = r(l.vers);
        const saut = prof.get(l.vers)! - prof.get(l.de)! > 1;
        const horizontal = b.l >= a.r - 2;
        let p: number[];
        if (horizontal) {
          const dx = (b.l - a.r) / 2;
          // un lien qui saute une colonne passe au-dessus de l'arbre, jamais à travers un nœud
          p = saut ? [a.r, a.cy, a.r + dx * 0.3, haut - 40, b.l - dx * 0.3, haut - 40, b.l, b.cy] : [a.r, a.cy, a.r + dx, a.cy, b.l - dx, b.cy, b.l, b.cy];
        } else {
          const dy = (b.t - a.b) / 2;
          p = saut ? [a.l, a.cy, 2, a.cy, 2, b.cy, b.l, b.cy] : [a.cx, a.b, a.cx, a.b + dy, b.cx, b.t - dy, b.cx, b.t];
        }
        return { i, d: `M${p[0]},${p[1]} C${p[2]},${p[3]} ${p[4]},${p[5]} ${p[6]},${p[7]}` };
      });
      setTraits({ w: el.scrollWidth, h: el.scrollHeight, t });
    };
    mesurer();
    const ro = new ResizeObserver(mesurer);
    ro.observe(el);
    return () => ro.disconnect();
  }, [prof, eclate]);

  const toucher = (id: string) => {
    setChoisi((x) => (x === id ? null : id));
    onSelect?.(id);
    signal('lock');
  };
  const entrants = (id: string) => LIENS.filter((l) => l.vers === id);
  const sortants = (id: string) => LIENS.filter((l) => l.de === id);
  const nom = (id: string) => uniteDe(id)?.designation ?? id;

  return (
    <div className={`qf${eclate ? ' eclate' : ''}${actif ? ' focus' : ''}`}>
      <div className="ob-orga-tools">
        <button type="button" className={`ob-chip${eclate ? ' on' : ''}`} aria-pressed={eclate} onClick={() => (setEclate((x) => !x), signal('projeter'))}>
          Éclater : l’avion de chaque étape
        </button>
        <span className="mono faint qf-regle">CHAQUE TRAIT = UNE SOURCE OFFICIELLE</span>
      </div>
      <div className="qf-arbre" ref={boite}>
        <svg className="qf-svg" width={traits.w} height={traits.h} aria-hidden="true">
          {traits.t.map((t) => (
            <path key={t.i} d={t.d} pathLength={1} className={`qf-l${lumiere ? (lumiere.liens.has(t.i) ? ' on' : ' off') : ''}`} style={{ animationDelay: `${prof.get(LIENS[t.i].de)! * 160}ms` }} />
          ))}
        </svg>
        {cols.map((c, k) => (
          <div key={k} className="qf-col">
            <span className="mono faint qf-etape">{ETAPES[k] ?? `ÉTAPE ${k + 1}`}</span>
            {c.map((id, j) => {
              const u = uniteDe(id);
              return (
                <button
                  key={id}
                  type="button"
                  ref={(b) => {
                    if (b) noeuds.current.set(id, b);
                    else noeuds.current.delete(id);
                  }}
                  className={`qf-n lock-hover${choisi === id ? ' on' : ''}${lumiere ? (lumiere.noeuds.has(id) ? ' lit' : ' off') : ''}`}
                  style={{ animationDelay: `${k * 160 + j * 60}ms` }}
                  onClick={() => toucher(id)}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setSurvol(id)}
                  onPointerLeave={() => setSurvol(null)}
                  aria-pressed={choisi === id}
                >
                  <span className="qf-n-t">{u?.designation ?? id}</span>
                  <span className="mono faint qf-n-b">{u ? nomBase(u.base) : ''}</span>
                  {eclate && entrants(id).length > 0 && (
                    <span className="mono qf-n-av" style={{ animationDelay: `${k * 160 + 120}ms` }}>
                      SUR {[...new Set(entrants(id).map((l) => l.appareilVers))].join(' · ').toUpperCase()}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {choisi ? (
        <div className="qf-detail" key={choisi}>
          <span className="cap accent">{nom(choisi)}</span>
          {[...entrants(choisi).map((l) => ({ l, sens: 'Pour y arriver' })), ...sortants(choisi).map((l) => ({ l, sens: 'Ensuite' }))].map(({ l, sens }: { l: LienFormation; sens: string }) => (
            <div key={`${l.de}>${l.vers}`} className="qf-pas">
              <span className="mono faint">
                {sens.toUpperCase()} · {nom(l.de)} → {nom(l.vers)} · {l.appareilVers.toUpperCase()}
              </span>
              <p>{l.texte}</p>
              <SourceLine ids={l.sources} statut={l.statut} />
            </div>
          ))}
        </div>
      ) : (
        <p className="faint qf-aide">Touche une école ou un escadron : tout son chemin s’allume, et sa fiche s’ouvre.</p>
      )}

      <div className="qf-seuls">
        <span className="cap faint">Hors de l’arbre : aucune source ne dit d’où l’on vient ni où l’on va ensuite</span>
        {NOEUDS_SEULS.map((n) => (
          <div key={n.id} className="qf-seul">
            <button type="button" className={`qf-n lock-hover${selected === n.id ? ' on' : ''}`} onClick={() => (onSelect?.(n.id), signal('tick'))}>
              <span className="qf-n-t">{nom(n.id)}</span>
              <span className="mono faint qf-n-b">{uniteDe(n.id) ? nomBase(uniteDe(n.id)!.base) : ''}</span>
            </button>
            <div>
              <p>{n.texte.split(' ; ')[0].replace(/[.]?$/, '.')}</p>
              <SourceLine ids={n.sources} statut="officiel" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
