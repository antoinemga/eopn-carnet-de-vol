// JARVIS : un instructeur IA dans chaque menu, en panneau ancré non modal (JarvisDock du fil Design, S-4 · 2).
// Branché : Gemini via le Worker, sur les faits de l'écran et les fiches sourcées ; réponse phrase par phrase avec ses sources.
// Non branché : la question part dans une discussion Claude neuve, préremplie. Aucun historique.
// Gratuit au-delà de Claude Pro : rien ne passe par une API payante.

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ecouterDemandesJarvis } from '../../design/stark/components/JarvisBus';
import { JarvisCore } from '../../design/stark/components/JarvisCore';
import { JarvisDock, type FaitJarvis } from '../../design/stark/components/JarvisDock';
import { JarvisSelection } from '../../design/stark/components/JarvisSelection';
import type { Route } from '../lib/router';
import { ouverture_ as ouverture, ouvrirJarvis, useJarvisContexte, useOuvertureJarvis, type OuvertureJarvis } from './contexte';
import { source, type Fiche } from './corpus';
import {
  DOMAINES,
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
import { synchroniser } from '../engine/sync';
import './jarvis.css';

/** Bouton d'en-tête : l'instrument de JARVIS (en veille si branché, « via Claude » sinon). ⌘J ouvre et ferme. */
export function JarvisBouton({ focus }: { route: Route; focus: boolean }) {
  const ctx = useJarvisContexte();
  const ouvert = useOuvertureJarvis();
  const branche = !!lireReglages();
  if (focus && !ctx?.pendantFocus) return null;
  return (
    <button
      type="button"
      className="theme-toggle jv-b jv-b2 press"
      aria-expanded={!!ouvert}
      onClick={() => ouvrirJarvis(ouvert ? null : { question: '' })}
      aria-label="JARVIS (⌘J)"
      title="JARVIS (⌘J)"
    >
      <JarvisCore etat={branche ? 'veille' : 'horsligne'} size={24} />
      <span className="mono">JARVIS</span>
      <i className={`jv-pt${branche ? '' : ' off'}`} aria-hidden="true" />
    </button>
  );
}

/** Les faits de l'écran, une ligne = un fait cochable. */
const versFaits = (faits: string): FaitJarvis[] =>
  faits
    .split('\n')
    .map((l) => l.replace(/^[-•]\s*/, '').trim())
    // un intertitre seul (« Caractéristiques : ») n'est pas un fait
    .filter((l) => l && !(l.endsWith(':') && l.split(/\s+/).length <= 4))
    .map((texte) => ({ texte, statut: 'ecran' }));

/** Une source citable : le fait du corpus qui la porte (statut réel) ou, à défaut, sa notice. */
function faitDeSource(id: string, fiches: Fiche[]): FaitJarvis | null {
  const s = source(id);
  if (!s) return null;
  const f = fiches.find((x) => x.sources.includes(id));
  return {
    id,
    texte: f ? (f.texte.length > 420 ? `${f.texte.slice(0, 420)}…` : f.texte) : `${s.editeur}, « ${s.titre} »`,
    statut: f?.statut ?? s.type,
    source: { titre: s.titre, editeur: s.editeur, date: s.publie ?? undefined, url: s.url ?? undefined },
  };
}

/** Toujours monté dans la coquille : le panneau ancré (non modal), ⌘J, la sélection de texte et le bus du design. */
export function JarvisHote({ route }: { route: Route }) {
  const o = useOuvertureJarvis();
  const ecran = useJarvisContexte();
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        ouvrirJarvis(ouverture() ? null : { question: '' });
      }
    };
    window.addEventListener('keydown', touche);
    const fin = ecouterDemandesJarvis((d) =>
      ouvrirJarvis({
        question: d.question,
        contexte: d.sujet || d.faits ? { sujet: d.sujet ?? '', faits: (d.faits ?? []).map((f) => f.texte).join('\n') } : undefined,
        envoyer: d.envoyer,
      }),
    );
    return () => {
      window.removeEventListener('keydown', touche);
      fin();
    };
  }, []);
  return (
    <>
      {o && <JarvisPanneau key={`${o.question}\u0000${o.contexte?.sujet ?? ecran?.sujet ?? ''}`} route={route} ouverture={o} onClose={() => ouvrirJarvis(null)} />}
      <JarvisSelection zone=".main" onDemander={(t) => ouvrirJarvis({ question: `Explique-moi : « ${t} »` })} />
    </>
  );
}

function JarvisPanneau({ route, ouverture: ouv, onClose }: { route: Route; ouverture: OuvertureJarvis; onClose: () => void }) {
  const ecran = useJarvisContexte();
  const ctx = ouv.contexte ?? ecran;
  const [reglages, setReglages] = useState<ReglagesJarvis | null>(() => lireReglages());
  const [nFiches, setNFiches] = useState(0);
  const d = DOMAINES[route] ?? DOMAINES.accueil;
  const faits = useMemo(() => versFaits(ctx?.faits ?? ''), [ctx?.faits]);
  useEffect(() => {
    document.body.dataset.jarvis = '1';
    return () => {
      delete document.body.dataset.jarvis;
      if ('speechSynthesis' in window) speechSynthesis.cancel();
    };
  }, []);
  const ctxDe = (retenus: FaitJarvis[]) => (ctx ? { ...ctx, faits: retenus.map((f) => f.texte).join('\n') } : null);

  const demander = async (question: string, retenus: FaitJarvis[], signal: AbortSignal) => {
    const { systeme, fiches } = construireSysteme(route, ctxDe(retenus), question);
    setNFiches(fiches.length);
    const texte = (await demanderIntegre(reglages!, systeme, question, signal)).replace(/^#{1,6}\s*/gm, '');
    // Citables : toutes les sources des fiches transmises, plus toute source réelle citée (faits de l'écran).
    const ids = new Set([...fiches.flatMap((f) => f.sources), ...[...texte.matchAll(/\[([^\]]+)\]/g)].flatMap((m) => m[1].split(/\s*[,;]\s*/))]);
    return { texte, faits: [...ids].map((id) => faitDeSource(id, fiches)).filter((f): f is FaitJarvis => !!f) };
  };

  return createPortal(
    <JarvisDock
      open
      onClose={onClose}
      domaine={d.nom.toUpperCase()}
      sujet={ctx?.sujet}
      faits={faits}
      raccourcis={RACCOURCIS}
      questionInitiale={ouv.question}
      envoyerDesOuverture={!!ouv.envoyer && !!reglages}
      demander={reglages ? demander : undefined}
      lienClaude={(q, retenus) => lienClaude(construireDemande(route, ctxDe(retenus), q))}
      mention={`GEMINI SUR ${nFiches} FICHES DE L’APPLI · SANS WEB · AUCUN HISTORIQUE`}
      pied={<Branchement reglages={reglages} onChange={(r) => (ecrireReglages(r), setReglages(r))} />}
    />,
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
      void synchroniser();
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
