// JARVIS : un instructeur IA dans chaque menu. Le bouton ouvre un panneau vierge (aucun historique), la question part
// dans une discussion Claude neuve, préremplie avec le rôle propre au menu, les règles de fiabilité et les faits de l'écran.
// Gratuit au-delà de Claude Pro : rien ne passe par une API payante.

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Route } from '../lib/router';
import { useJarvisContexte } from './contexte';
import { DOMAINES, RACCOURCIS, construireDemande, lienClaude } from './demande';
import './jarvis.css';

function Glyphe() {
  return (
    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" className="jv-glyphe">
      <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="10" cy="10" r="4.2" fill="none" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2.2 1.6" />
      <circle cx="10" cy="10" r="1.6" fill="currentColor" />
    </svg>
  );
}

export function JarvisBouton({ route, focus }: { route: Route; focus: boolean }) {
  const ctx = useJarvisContexte();
  const [open, setOpen] = useState(false);
  if (focus && !ctx?.pendantFocus) return null;
  return (
    <>
      <button type="button" className="theme-toggle jv-b" onClick={() => setOpen(true)} aria-label="Demander à JARVIS" aria-haspopup="dialog">
        <Glyphe />
        <span className="mono">JARVIS</span>
      </button>
      {open && <JarvisPanneau route={route} onClose={() => setOpen(false)} />}
    </>
  );
}

function JarvisPanneau({ route, onClose }: { route: Route; onClose: () => void }) {
  const ctx = useJarvisContexte();
  const [q, setQ] = useState('');
  const [copie, setCopie] = useState<'non' | 'ok' | 'echec'>('non');
  const zone = useRef<HTMLTextAreaElement>(null);
  const lien = useRef<HTMLAnchorElement>(null);
  const d = DOMAINES[route] ?? DOMAINES.accueil;
  const demande = construireDemande(route, ctx, q);

  useEffect(() => {
    zone.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  const copier = async () => {
    try {
      await navigator.clipboard.writeText(demande);
      setCopie('ok');
    } catch {
      setCopie('echec');
    }
  };

  return createPortal(
    <div className="jv-fond" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="jv" role="dialog" aria-modal="true" aria-labelledby="jv-titre">
        <div className="jv-tete">
          <span className="jv-kick mono">
            <Glyphe /> JARVIS · {d.nom.toUpperCase()}
          </span>
          <button type="button" className="jv-x" onClick={onClose} aria-label="Fermer">
            ×
          </button>
        </div>
        <h2 id="jv-titre" className="serif jv-h">
          Que veux-tu comprendre ?
        </h2>
        {ctx && (
          <details className="jv-ctx">
            <summary>
              <span className="mono">À L’ÉCRAN</span> {ctx.sujet}
            </summary>
            <pre>{ctx.faits}</pre>
          </details>
        )}
        <textarea
          ref={zone}
          className="jv-q"
          rows={4}
          value={q}
          placeholder="Pose ta question, comme à un instructeur."
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) lien.current?.click();
          }}
        />
        <div className="jv-raccourcis">
          {RACCOURCIS.map((r) => (
            <button key={r} type="button" className="jv-r" onClick={() => setQ(r)}>
              {r}
            </button>
          ))}
        </div>
        <div className="jv-actions">
          <a
            ref={lien}
            className="btn jv-go"
            href={lienClaude(demande)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              void copier();
              setTimeout(onClose, 50);
            }}
          >
            Demander à Claude
          </a>
          <button type="button" className="btn ghost small" onClick={copier}>
            {copie === 'ok' ? 'Demande copiée' : copie === 'echec' ? 'Copie refusée' : 'Copier la demande'}
          </button>
        </div>
        <p className="jv-note">
          Chaque question ouvre une discussion Claude neuve : rien de ce que tu as demandé avant ne s’affiche ici. Claude reçoit le rôle d’instructeur EOPN de ce menu, les
          faits vérifiés de l’écran et l’ordre de citer ses sources. Ça compte dans ton abonnement Claude Pro. Si le texte n’apparaît pas dans Claude, colle-le : il est
          copié.
        </p>
      </div>
    </div>,
    document.body,
  );
}
