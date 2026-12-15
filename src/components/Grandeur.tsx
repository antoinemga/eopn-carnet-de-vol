// Une valeur avec son unité d'aviation : la conversion s'affiche à côté, et un appui ouvre la convention
// (définition, calcul de tête appliqué à cette valeur, pourquoi l'aviation l'emploie). Le but : que la conversion devienne un réflexe.

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CONVENTIONS, calculMental, convertir, fmtGrandeur, type UniteAero } from '../lib/grandeurs';
import './grandeurs.css';

const nf = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

export function Grandeur({ v, u, children, conv = true }: { v: number; u: UniteAero; children?: ReactNode; conv?: boolean }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; haut: boolean }>({ left: 0, top: 0, haut: false });
  const id = useId();
  const c = convertir(v, u);
  const cv = CONVENTIONS[u];

  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    const w = Math.min(320, window.innerWidth - 16);
    const h = pop.current?.offsetHeight ?? 220;
    const left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 8));
    const haut = r.bottom + h + 12 > window.innerHeight && r.top - h - 12 > 0;
    setPos({ left, top: haut ? r.top - h - 8 : r.bottom + 8, haut });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const fermer = (e: Event) => {
      if (e.type === 'keydown' && (e as KeyboardEvent).key !== 'Escape') return;
      if (e.type === 'pointerdown' && (pop.current?.contains(e.target as Node) || btn.current?.contains(e.target as Node))) return;
      setOpen(false);
    };
    const opts = { capture: true, passive: true };
    window.addEventListener('pointerdown', fermer, opts);
    window.addEventListener('keydown', fermer);
    window.addEventListener('scroll', fermer, opts);
    window.addEventListener('resize', fermer);
    return () => {
      window.removeEventListener('pointerdown', fermer, opts);
      window.removeEventListener('keydown', fermer);
      window.removeEventListener('scroll', fermer, opts);
      window.removeEventListener('resize', fermer);
    };
  }, [open]);

  const mental = calculMental(v, u);
  return (
    <span className="grd">
      <button
        ref={btn}
        type="button"
        className="grd-b"
        aria-expanded={open}
        aria-controls={id}
        title={`${cv.abr} : ${cv.nom}. Touche pour la convention.`}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
      >
        {children ?? fmtGrandeur(v, u)}
      </button>
      {conv && c && (
        <span className="grd-c" aria-label={`soit environ ${nf(c.v)} ${c.u}`}>
          ≈&nbsp;{nf(c.v)}&nbsp;{c.u}
        </span>
      )}
      {open &&
        createPortal(
          <div ref={pop} id={id} role="dialog" aria-label={`Convention : ${cv.nom}`} className={`grd-pop${pos.haut ? ' haut' : ''}`} style={{ left: pos.left, top: pos.top }}>
            <span className="mono grd-k">
              {cv.abr} · {cv.nom.toUpperCase()}
            </span>
            <p className="grd-def">{cv.definition}</p>
            {c && (
              <p className="grd-ici">
                <span className="mono">ICI</span> {fmtGrandeur(v, u)} ≈ {nf(c.v)} {c.u}
              </p>
            )}
            {mental && (
              <p className="grd-tete">
                <span className="mono">DE TÊTE</span> {mental}
              </p>
            )}
            {cv.regle && <p className="grd-regle">{cv.regle}</p>}
            {cv.pourquoi && <p className="grd-pq">{cv.pourquoi}</p>}
          </div>,
          document.body,
        )}
    </span>
  );
}

/** Le mémo complet des unités, pour une page ou une leçon. */
export function MemoUnites({ unites = ['NM', 'kt', 'ft', 'ft/min', 'FL', 'Mach'] as UniteAero[] }: { unites?: UniteAero[] }) {
  return (
    <dl className="grd-memo">
      {unites.map((u) => {
        const c = CONVENTIONS[u];
        return (
          <div key={u} className="grd-memo-l">
            <dt>
              <span className="serif grd-memo-abr">{c.abr}</span>
              <span className="mono grd-memo-nom">{c.nom}</span>
            </dt>
            <dd>
              <p>{c.definition}</p>
              {c.regle && <p className="grd-regle">{c.regle}</p>}
              {c.vers && CONVENTIONS[c.vers].regle && <p className="grd-regle">{CONVENTIONS[c.vers].regle}</p>}
              {c.pourquoi && <p className="grd-pq">{c.pourquoi}</p>}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
