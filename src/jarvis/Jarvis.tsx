// JARVIS : un instructeur IA dans chaque menu. Le bouton ouvre un panneau vierge (aucun historique), la question part
// dans une discussion Claude neuve, préremplie avec le rôle propre au menu, les règles de fiabilité et les faits de l'écran.
// Gratuit au-delà de Claude Pro : rien ne passe par une API payante.

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Route } from '../lib/router';
import { ouvrirJarvis, useJarvisContexte, useOuvertureJarvis, type OuvertureJarvis } from './contexte';
import { decouperCitations, source } from './corpus';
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
import { synchroniser } from '../engine/sync';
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

export function JarvisBouton({ focus }: { route: Route; focus: boolean }) {
  const ctx = useJarvisContexte();
  if (focus && !ctx?.pendantFocus) return null;
  return (
    <button type="button" className="theme-toggle jv-b" onClick={() => ouvrirJarvis({ question: '' })} aria-label="Demander à JARVIS" aria-haspopup="dialog">
      <Glyphe />
      <span className="mono">JARVIS</span>
    </button>
  );
}

/** Toujours monté dans la coquille : ouvre le panneau à la demande, même pendant un exercice (bouton « Pourquoi ? »). */
export function JarvisHote({ route }: { route: Route }) {
  const o = useOuvertureJarvis();
  if (!o) return null;
  return <JarvisPanneau key={`${o.question}\u0000${o.contexte?.sujet ?? ''}`} route={route} ouverture={o} onClose={() => ouvrirJarvis(null)} />;
}

// ---------- Voix : dictée et lecture (API du navigateur, gratuites, rien ne passe par nos serveurs) ----------

type Reco = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };
const RecoCtor = (): (new () => Reco) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => Reco; webkitSpeechRecognition?: new () => Reco };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};
const CLE_VOIX = 'eopn.jarvis.voix';
const lireVoix = () => {
  try {
    return localStorage.getItem(CLE_VOIX) === '1';
  } catch {
    return false;
  }
};
/** Texte lu à voix haute : sans ids de sources ni balisage. */
const aDire = (t: string) => t.replace(/\[[a-z0-9][a-z0-9 ,;-]*\]/g, '').replace(/\*\*|\*/g, '').replace(/\(hors fiches, à vérifier\)/g, '');
function parler(t: string) {
  if (!('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(aDire(t));
  u.lang = 'fr-FR';
  const v = speechSynthesis.getVoices().find((x) => x.lang.startsWith('fr'));
  if (v) u.voice = v;
  u.rate = 1.05;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

function Reponse({ texte }: { texte: string }) {
  const paras = texte.split(/\n{2,}/).filter((p) => p.trim());
  return (
    <>
      {paras.map((p, i) => (
        <p key={i} className="jv-p">
          {decouperCitations(p).map((m, j) =>
            'texte' in m ? (
              <RichText key={j} text={m.texte} />
            ) : (
              m.ids.map((id) => {
                const s = source(id);
                return (
                  <a key={`${j}-${id}`} className="jv-cite mono" href={s?.url ?? undefined} target="_blank" rel="noopener noreferrer" title={s ? `${s.editeur}, « ${s.titre} »${s.publie ? `, ${s.publie}` : ''}` : id}>
                    {(s?.editeur ?? id).split(/[,(]/)[0].trim().slice(0, 28)}
                  </a>
                );
              })
            ),
          )}
        </p>
      ))}
    </>
  );
}

function SourcesCitees({ texte }: { texte: string }) {
  const ids = [...new Set(decouperCitations(texte).flatMap((m) => ('ids' in m ? m.ids : [])))];
  if (!ids.length) return null;
  return (
    <ol className="jv-srcs">
      {ids.map((id) => {
        const s = source(id);
        if (!s) return null;
        return (
          <li key={id}>
            {s.url ? (
              <a href={s.url} target="_blank" rel="noopener noreferrer">
                {s.editeur}, « {s.titre} »
              </a>
            ) : (
              `${s.editeur}, « ${s.titre} »`
            )}
            {s.publie ? ` · ${s.publie}` : ''} <span className="mono">{s.type === 'primaire' ? 'PRIMAIRE' : 'SECONDAIRE'}</span>
          </li>
        );
      })}
    </ol>
  );
}

function JarvisPanneau({ route, ouverture, onClose }: { route: Route; ouverture: OuvertureJarvis; onClose: () => void }) {
  const ecran = useJarvisContexte();
  const ctx = ouverture.contexte ?? ecran;
  const [q, setQ] = useState(ouverture.question);
  const [copie, setCopie] = useState<'non' | 'ok' | 'echec'>('non');
  const [reglages, setReglages] = useState<ReglagesJarvis | null>(() => lireReglages());
  const [etat, setEtat] = useState<'repos' | 'ecoute' | 'attente' | 'ok' | 'erreur'>('repos');
  const [reponse, setReponse] = useState('');
  const [nFiches, setNFiches] = useState(0);
  const [voix, setVoix] = useState(lireVoix);
  const appel = useRef<AbortController | null>(null);
  const reco = useRef<Reco | null>(null);
  useEffect(
    () => () => {
      appel.current?.abort();
      reco.current?.stop();
      if ('speechSynthesis' in window) speechSynthesis.cancel();
    },
    [],
  );
  const demanderIci = async (question = q) => {
    if (!reglages || etat === 'attente') return;
    appel.current?.abort();
    const ac = new AbortController();
    appel.current = ac;
    setEtat('attente');
    setReponse('');
    const qq = question.trim() || QUESTION_DEFAUT;
    const { systeme, fiches } = construireSysteme(route, ctx, qq);
    setNFiches(fiches.length);
    try {
      const t = (await demanderIntegre(reglages, systeme, qq, ac.signal)).replace(/^#{1,6}\s*/gm, '');
      setReponse(t);
      setEtat('ok');
      if (lireVoix()) parler(t);
    } catch (e) {
      if (ac.signal.aborted) return;
      setReponse(e instanceof Error ? e.message : 'Erreur inconnue.');
      setEtat('erreur');
    }
  };
  // « Pourquoi ? » : la question part toute seule quand JARVIS est branché
  const parti = useRef(false);
  useEffect(() => {
    if (ouverture.envoyer && reglages && !parti.current) {
      parti.current = true;
      void demanderIci(ouverture.question);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const Ctor = typeof window !== 'undefined' ? RecoCtor() : null;
  const dicter = () => {
    if (!Ctor) return;
    if (etat === 'ecoute') {
      reco.current?.stop();
      return;
    }
    const r = new Ctor();
    reco.current = r;
    r.lang = 'fr-FR';
    r.interimResults = true;
    r.continuous = false;
    const base = q ? `${q.trim()} ` : '';
    let fin = '';
    r.onresult = (e) => {
      let t = '';
      for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
      fin = t;
      setQ(base + t);
    };
    r.onend = () => {
      reco.current = null;
      setEtat((x) => (x === 'ecoute' ? 'repos' : x));
      if (fin.trim() && reglages) void demanderIci(base + fin);
    };
    r.onerror = () => setEtat((x) => (x === 'ecoute' ? 'repos' : x));
    setEtat('ecoute');
    r.start();
  };

  const zone = useRef<HTMLTextAreaElement>(null);
  const lien = useRef<HTMLAnchorElement>(null);
  const d = DOMAINES[route] ?? DOMAINES.accueil;
  const demande = construireDemande(route, ctx, q);

  useEffect(() => {
    if (!ouverture.envoyer) zone.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose, ouverture.envoyer]);

  const copier = async () => {
    try {
      await navigator.clipboard.writeText(demande);
      setCopie('ok');
    } catch {
      setCopie('echec');
    }
  };
  const basculerVoix = () => {
    const v = !voix;
    setVoix(v);
    try {
      localStorage.setItem(CLE_VOIX, v ? '1' : '0');
    } catch {
      /* stockage indisponible */
    }
    if (v && etat === 'ok') parler(reponse);
    if (!v && 'speechSynthesis' in window) speechSynthesis.cancel();
  };

  return createPortal(
    <div className="jv-fond" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`jv jv-etat-${etat}`} role="dialog" aria-modal="true" aria-labelledby="jv-titre">
        <div className="jv-tete">
          <span className="jv-kick mono">
            <span className="jv-iris" aria-hidden="true">
              <Glyphe />
            </span>{' '}
            JARVIS · {d.nom.toUpperCase()}
          </span>
          <span className="jv-tete-d">
            {'speechSynthesis' in window && (
              <button type="button" className={`jv-x jv-voix${voix ? ' on' : ''}`} onClick={basculerVoix} aria-pressed={voix} aria-label={voix ? 'Ne plus lire les réponses' : 'Lire les réponses à voix haute'} title="Lecture à voix haute">
                <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
                  <path d="M3 8h3l4-3v10l-4-3H3z" fill="currentColor" />
                  {voix && <path d="M13 7.5a3.5 3.5 0 0 1 0 5M15 5.5a6.5 6.5 0 0 1 0 9" stroke="currentColor" strokeWidth="1.3" fill="none" />}
                </svg>
              </button>
            )}
            <button type="button" className="jv-x" onClick={onClose} aria-label="Fermer">
              ×
            </button>
          </span>
        </div>
        <h2 id="jv-titre" className="serif jv-h">
          {etat === 'ecoute' ? 'Je t’écoute.' : etat === 'attente' ? 'Je consulte les fiches…' : 'Que veux-tu comprendre ?'}
        </h2>
        {ctx && (
          <details className="jv-ctx">
            <summary>
              <span className="mono">{ouverture.contexte ? 'TA RÉPONSE' : 'À L’ÉCRAN'}</span> {ctx.sujet}
            </summary>
            <pre>{ctx.faits}</pre>
          </details>
        )}
        <div className="jv-qz">
          <textarea
            ref={zone}
            className="jv-q"
            rows={3}
            value={q}
            placeholder={Ctor ? 'Pose ta question, ou touche le micro.' : 'Pose ta question, comme à un instructeur.'}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                if (reglages) void demanderIci();
                else lien.current?.click();
              }
            }}
          />
          {Ctor && (
            <button type="button" className={`jv-micro${etat === 'ecoute' ? ' on' : ''}`} onClick={dicter} aria-label={etat === 'ecoute' ? 'Arrêter la dictée' : 'Dicter la question'} aria-pressed={etat === 'ecoute'}>
              <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                <rect x="7" y="2.5" width="6" height="10" rx="3" fill="currentColor" />
                <path d="M4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v2.5" stroke="currentColor" strokeWidth="1.4" fill="none" strokeLinecap="round" />
              </svg>
            </button>
          )}
        </div>
        <div className="jv-raccourcis">
          {RACCOURCIS.map((r) => (
            <button
              key={r}
              type="button"
              className="jv-r"
              onClick={() => {
                setQ(r);
                if (reglages) void demanderIci(r);
              }}
            >
              {r}
            </button>
          ))}
        </div>
        {reglages && (
          <div className="jv-actions">
            <button type="button" className="btn jv-go" onClick={() => void demanderIci()} disabled={etat === 'attente'}>
              {etat === 'attente' ? 'JARVIS réfléchit…' : 'Demander à JARVIS'}
            </button>
          </div>
        )}
        {reglages && (etat === 'attente' || etat === 'ok' || etat === 'erreur') && (
          <div ref={(el) => el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })} className={`jv-rep${etat === 'erreur' ? ' err' : ''}`} aria-live="polite">
            {etat === 'attente' ? (
              <>
                <span className="jv-attente" aria-hidden="true" />
                <p className="jv-rep-note mono">{nFiches} FICHES VÉRIFIÉES CONSULTÉES</p>
              </>
            ) : etat === 'ok' ? (
              <>
                <Reponse texte={reponse} />
                <SourcesCitees texte={reponse} />
                <p className="jv-rep-note mono">GEMINI SUR {nFiches} FICHES DE L’APPLI · SANS WEB · « HORS FICHES » = À VÉRIFIER</p>
              </>
            ) : (
              <RichText text={reponse} />
            )}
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
            ? 'Aucun historique : fermer le panneau efface tout. JARVIS répond d’après les fiches sourcées de l’appli et cite leurs sources ; pour un fait daté absent des fiches, Claude cherche sur le web.'
            : 'Chaque question ouvre une discussion Claude neuve : rien de ce que tu as demandé avant ne s’affiche ici. Claude reçoit le rôle d’instructeur EOPN de ce menu, les faits de l’écran et les fiches sourcées les plus proches. Ça compte dans ton abonnement Claude Pro. Si le texte n’apparaît pas dans Claude, colle-le : il est copié.'}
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
