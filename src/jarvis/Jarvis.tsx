// JARVIS : un instructeur IA dans chaque menu. Le bouton ouvre un panneau vierge (aucun historique), la question part
// dans une discussion Claude neuve, préremplie avec le rôle propre au menu, les règles de fiabilité et les faits de l'écran.
// Gratuit au-delà de Claude Pro : rien ne passe par une API payante.

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Route } from '../lib/router';
import { useJarvisContexte } from './contexte';
import { RichText } from '../components/RichText';
import {
  DOMAINES,
  QUESTION_DEFAUT,
  RACCOURCIS,
  construireDemande,
  construireSysteme,
  demanderIntegre,
  ecrireReglages,
  lienClaude,
  lireReglages,
  normaliserUrl,
  type ReglagesJarvis,
} from './demande';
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
  const [reglages, setReglages] = useState<ReglagesJarvis | null>(() => lireReglages());
  const [etat, setEtat] = useState<'repos' | 'attente' | 'ok' | 'erreur'>('repos');
  const [reponse, setReponse] = useState('');
  const appel = useRef<AbortController | null>(null);
  useEffect(() => () => appel.current?.abort(), []);
  const demanderIci = async () => {
    if (!reglages || etat === 'attente') return;
    appel.current?.abort();
    const ac = new AbortController();
    appel.current = ac;
    setEtat('attente');
    setReponse('');
    try {
      const t = await demanderIntegre(reglages, construireSysteme(route, ctx), q.trim() || QUESTION_DEFAUT, ac.signal);
      setReponse(t.replace(/^#{1,6}\s*/gm, ''));
      setEtat('ok');
    } catch (e) {
      if (ac.signal.aborted) return;
      setReponse(e instanceof Error ? e.message : 'Erreur inconnue.');
      setEtat('erreur');
    }
  };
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
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              if (reglages) void demanderIci();
              else lien.current?.click();
            }
          }}
        />
        <div className="jv-raccourcis">
          {RACCOURCIS.map((r) => (
            <button key={r} type="button" className="jv-r" onClick={() => setQ(r)}>
              {r}
            </button>
          ))}
        </div>
        {reglages && (
          <div className="jv-actions">
            <button type="button" className="btn jv-go" onClick={demanderIci} disabled={etat === 'attente'}>
              {etat === 'attente' ? 'JARVIS réfléchit…' : 'Demander à JARVIS'}
            </button>
          </div>
        )}
        {reglages && etat !== 'repos' && (
          <div className={`jv-rep${etat === 'erreur' ? ' err' : ''}`} aria-live="polite">
            {etat === 'attente' ? <span className="jv-attente" aria-label="Réponse en cours" /> : <RichText text={reponse} />}
            {etat === 'ok' && <p className="jv-rep-note mono">GEMINI, SANS RECHERCHE WEB · À VÉRIFIER AVEC CLAUDE POUR UN FAIT DATÉ</p>}
          </div>
        )}
        <div className="jv-actions">
          <a
            ref={lien}
            className={`btn jv-go${reglages ? ' ghost small' : ''}`}
            href={lienClaude(demande)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              void copier();
              setTimeout(onClose, 50);
            }}
          >
            {reglages ? 'Demander à Claude (avec le web)' : 'Demander à Claude'}
          </a>
          <button type="button" className="btn ghost small" onClick={copier}>
            {copie === 'ok' ? 'Demande copiée' : copie === 'echec' ? 'Copie refusée' : 'Copier la demande'}
          </button>
        </div>
        <p className="jv-note">
          {reglages
            ? 'JARVIS répond ici, sans garder d’historique : fermer le panneau efface tout. Pour un fait daté, utilise Claude, qui cherche sur le web (compte dans ton abonnement Pro).'
            : 'Chaque question ouvre une discussion Claude neuve : rien de ce que tu as demandé avant ne s’affiche ici. Claude reçoit le rôle d’instructeur EOPN de ce menu, les faits vérifiés de l’écran et l’ordre de citer ses sources. Ça compte dans ton abonnement Claude Pro. Si le texte n’apparaît pas dans Claude, colle-le : il est copié.'}
        </p>
        <Branchement reglages={reglages} onChange={(r) => (ecrireReglages(r), setReglages(r), setEtat('repos'))} />
      </div>
    </div>,
    document.body,
  );
}

/** Brancher le panneau intégré : l'adresse du serveur Cloudflare et la phrase de passe, gardées sur cet appareil seulement. */
function Branchement({ reglages, onChange }: { reglages: ReglagesJarvis | null; onChange: (r: ReglagesJarvis | null) => void }) {
  const [url, setUrl] = useState(reglages?.url ?? '');
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const tester = async () => {
    const u = normaliserUrl(url);
    if (!u || !code.trim()) {
      setMsg('Il faut l’adresse en .workers.dev et ta phrase de passe.');
      return;
    }
    setMsg('Vérification…');
    try {
      await demanderIntegre({ url: u, code: code.trim() }, 'Réponds seulement : OK.', 'Test de connexion.');
      onChange({ url: u, code: code.trim() });
      setMsg('');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Connexion impossible.');
    }
  };
  if (reglages)
    return (
      <p className="jv-branche mono">
        JARVIS INTÉGRÉ BRANCHÉ ·{' '}
        <button type="button" className="jv-lien" onClick={() => onChange(null)}>
          DÉBRANCHER
        </button>
      </p>
    );
  return (
    <details className="jv-brancher">
      <summary className="mono">BRANCHER JARVIS DANS L’APPLI</summary>
      <label>
        <span>Adresse du serveur</span>
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="jarvis-eopn.ton-nom.workers.dev" inputMode="url" autoCapitalize="off" spellCheck={false} />
      </label>
      <label>
        <span>Phrase de passe</span>
        <input value={code} onChange={(e) => setCode(e.target.value)} type="password" autoComplete="off" />
      </label>
      <button type="button" className="btn ghost small" onClick={tester}>
        Vérifier et brancher
      </button>
      {msg && <p className="jv-note">{msg}</p>}
      <p className="jv-note">Gardées sur cet appareil seulement. Ta clé Gemini, elle, reste chez Cloudflare.</p>
    </details>
  );
}
