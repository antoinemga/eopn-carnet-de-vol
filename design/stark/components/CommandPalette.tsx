import { useEffect, useMemo, useRef, useState } from 'react';
import { signal } from '../feedback';

export interface Commande {
  id: string;
  label: string;
  groupe: string;
  /** Mots-clés de recherche supplémentaires. */
  mots?: string;
  hint?: string;
  run: () => void;
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Commande (⌘K / Ctrl K). Aller n'importe où en trois frappes :
 * une leçon, un exercice, un appareil, un réglage. C'est le « JARVIS » de
 * l'appli, mais sobre : une liste filtrée, rien qui parle tout seul.
 */
export function CommandPalette({ commandes, open, setOpen }: { commandes: Commande[]; open: boolean; setOpen: (o: boolean) => void }) {
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!open);
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, setOpen]);

  useEffect(() => {
    if (open) {
      setQ('');
      setI(0);
      signal('projeter');
      requestAnimationFrame(() => input.current?.focus());
    }
  }, [open]);

  const list = useMemo(() => {
    const n = norm(q.trim());
    if (!n) return commandes;
    const parts = n.split(/\s+/);
    return commandes.filter((c) => {
      const hay = norm(`${c.label} ${c.groupe} ${c.mots ?? ''}`);
      return parts.every((p) => hay.includes(p));
    });
  }, [q, commandes]);

  if (!open) return null;
  const run = (c: Commande | undefined) => {
    if (!c) return;
    signal('lock');
    setOpen(false);
    c.run();
  };
  return (
    <div className="cmdk-veil" onClick={() => setOpen(false)}>
      <div className="cmdk holo holo-from-top" role="dialog" aria-modal="true" aria-label="Commande" onClick={(e) => e.stopPropagation()}>
        <span className="holo-sweep" aria-hidden="true" />
        <div className="cmdk-in">
          <span className="cap">Aller à</span>
          <input
            ref={input}
            value={q}
            placeholder="Leçon, exercice, appareil, réglage…"
            aria-label="Rechercher une commande"
            onChange={(e) => {
              setQ(e.target.value);
              setI(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setI((x) => Math.min(list.length - 1, x + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setI((x) => Math.max(0, x - 1));
              } else if (e.key === 'Enter') run(list[i]);
              else if (e.key === 'Escape') setOpen(false);
            }}
          />
          <kbd className="mono">Échap</kbd>
        </div>
        <ul className="cmdk-list" role="listbox">
          {list.length === 0 && <li className="cmdk-empty">Rien ne correspond. Essaie « altimètre », « carte » ou « son ».</li>}
          {list.map((c, k) => {
            const head = k === 0 || list[k - 1].groupe !== c.groupe;
            return (
              <li key={c.id}>
                {head && <div className="cap cmdk-g">{c.groupe}</div>}
                <button type="button" role="option" aria-selected={k === i} className={k === i ? 'on' : ''} onMouseEnter={() => setI(k)} onClick={() => run(c)}>
                  <span>{c.label}</span>
                  {c.hint && <span className="mono cmdk-hint">{c.hint}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
