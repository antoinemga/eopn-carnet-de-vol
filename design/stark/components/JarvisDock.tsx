// JARVIS, panneau d'instructeur ancré. Non modal : l'écran reste lisible et utilisable à côté
// (ordinateur : colonne à droite ; téléphone : feuille du bas). Aucun historique affiché : une question, une réponse.
//
// Ce que le composant ne fait pas : il n'appelle aucun service. L'appli lui passe `demander` (Worker JARVIS)
// et `lienClaude` (discussion Claude neuve préremplie). Sans `demander`, il passe en mode « via Claude ».

import { useEffect, useMemo, useRef, useState } from 'react';
import { JarvisCore, LIBELLE_ETAT, type EtatJarvis } from './JarvisCore';

export interface FaitJarvis {
  texte: string;
  /** officiel | constructeur | secondaire | incertain | calcule : la pastille de couleur du fait */
  statut?: string;
}

export interface JarvisDockProps {
  open: boolean;
  onClose: () => void;
  /** « AÉRONEFS DE L’AAE », « NAVIGATION »… */
  domaine: string;
  /** Ce qui est à l'écran, en quelques mots. */
  sujet?: string;
  /** Les faits montrés à l'écran, que JARVIS recevra (décochables). */
  faits: FaitJarvis[];
  raccourcis: string[];
  /** Question préremplie (sélection de texte, « Explique-moi ce chiffre »…). */
  questionInitiale?: string;
  /** Appel au Worker. Absent = JARVIS non branché : tout passe par Claude. */
  demander?: (question: string, faits: FaitJarvis[], signal: AbortSignal) => Promise<string>;
  lienClaude: (question: string, faits: FaitJarvis[]) => string;
  /** Mention sous la réponse (modèle, limites). */
  mention?: string;
}

const DEFAUT = 'Explique-moi ce que j’ai à l’écran, plus en profondeur.';

export function JarvisDock({ open, onClose, domaine, sujet, faits, raccourcis, questionInitiale, demander, lienClaude, mention }: JarvisDockProps) {
  const [q, setQ] = useState(questionInitiale ?? '');
  const [exclus, setExclus] = useState<Set<number>>(new Set());
  const [etat, setEtat] = useState<EtatJarvis>(demander ? 'veille' : 'horsligne');
  const [reponse, setReponse] = useState('');
  const [battement, setBattement] = useState(0);
  const zone = useRef<HTMLTextAreaElement>(null);
  const appel = useRef<AbortController | null>(null);
  const retenus = useMemo(() => faits.filter((_, i) => !exclus.has(i)), [faits, exclus]);

  // une nouvelle question préremplie (sélection) remplace la précédente
  useEffect(() => {
    if (questionInitiale !== undefined) setQ(questionInitiale);
  }, [questionInitiale]);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => zone.current?.focus(), 260);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => (clearTimeout(t), window.removeEventListener('keydown', esc));
  }, [open, onClose]);
  useEffect(() => () => appel.current?.abort(), []);

  const envoyer = async (question = q) => {
    if (!demander || etat === 'analyse') return;
    appel.current?.abort();
    const ac = new AbortController();
    appel.current = ac;
    setEtat('analyse');
    setReponse('');
    try {
      const t = await demander(question.trim() || DEFAUT, retenus, ac.signal);
      setReponse(t);
      setEtat('reponse');
    } catch (e) {
      if (ac.signal.aborted) return;
      setReponse(e instanceof Error ? e.message : 'Erreur inconnue.');
      setEtat('erreur');
    }
  };
  const lien = lienClaude(q.trim() || DEFAUT, retenus);

  if (!open) return null;
  return (
    <aside className={`jd jd-${etat}`} role="complementary" aria-label="JARVIS">
      <header className="jd-tete">
        <JarvisCore etat={etat} battement={battement} />
        <div className="jd-id">
          <span className="mono jd-nom">JARVIS · {domaine}</span>
          <span className="mono jd-etat" aria-live="polite">
            <i className="jd-led" /> {LIBELLE_ETAT[etat]}
          </span>
        </div>
        <button type="button" className="jd-x" onClick={onClose} aria-label="Fermer JARVIS (Échap)">
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path d="M3 3 L13 13 M13 3 L3 13" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </button>
      </header>

      <section className="jd-voit" aria-label="Ce que JARVIS voit à l’écran">
        <div className="jd-voit-t">
          <span className="cap faint">Ce que je vois</span>
          <span className="mono faint">
            {retenus.length}/{faits.length} faits transmis
          </span>
        </div>
        {sujet && <p className="jd-sujet">{sujet}</p>}
        <ul className="jd-faits">
          {faits.map((f, i) => (
            <li key={i} style={{ animationDelay: `${120 + i * 60}ms` }}>
              <label className={exclus.has(i) ? 'off' : ''}>
                <input
                  type="checkbox"
                  checked={!exclus.has(i)}
                  onChange={() =>
                    setExclus((s) => {
                      const n = new Set(s);
                      if (n.has(i)) n.delete(i);
                      else n.add(i);
                      return n;
                    })
                  }
                />
                <i className={`src-dot src-${f.statut ?? 'secondaire'}`} aria-hidden="true" />
                <span>{f.texte}</span>
              </label>
            </li>
          ))}
        </ul>
      </section>

      <div className="jd-q">
        <textarea
          ref={zone}
          value={q}
          rows={3}
          placeholder="Pose ta question, comme à un instructeur."
          onChange={(e) => {
            setQ(e.target.value);
            setBattement((b) => b + 1);
            if (etat === 'veille') setEtat('ecoute');
          }}
          onBlur={() => etat === 'ecoute' && !q && setEtat('veille')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && demander) {
              e.preventDefault();
              envoyer();
            }
          }}
          aria-label="Ta question à JARVIS"
        />
        <div className="jd-racc">
          {raccourcis.map((r) => (
            <button key={r} type="button" className="jd-r" onClick={() => (setQ(r), setBattement((b) => b + 1), demander && envoyer(r))}>
              {r}
            </button>
          ))}
        </div>
        <div className="jd-actions">
          {demander ? (
            <>
              <button type="button" className="btn small press" onClick={() => envoyer()} disabled={etat === 'analyse'}>
                Demander
              </button>
              <a className="btn ghost small press" href={lien} target="_blank" rel="noreferrer">
                Ouvrir dans Claude
              </a>
            </>
          ) : (
            <a className="btn small press" href={lien} target="_blank" rel="noreferrer">
              Demander à Claude
            </a>
          )}
          <span className="mono faint jd-kbd">{demander ? 'ENTRÉE · ÉCHAP' : 'ÉCHAP'}</span>
        </div>
      </div>

      {(etat === 'analyse' || etat === 'reponse' || etat === 'erreur') && (
        <section className={`jd-rep${etat === 'erreur' ? ' err' : ''}`} aria-live="polite">
          {etat === 'analyse' ? (
            <div className="jd-scan" aria-label="Réponse en cours">
              <span />
              <span />
              <span />
            </div>
          ) : (
            <Devoile texte={reponse} />
          )}
          {etat === 'reponse' && (
            <>
              {mention && <p className="mono jd-mention">{mention}</p>}
              <div className="jd-actions">
                <button type="button" className="btn ghost small press" onClick={() => envoyer(`Approfondis ta réponse précédente : ${q.trim() || DEFAUT}`)}>
                  Approfondir
                </button>
                <a className="btn ghost small press" href={lien} target="_blank" rel="noreferrer">
                  Vérifier avec Claude
                </a>
              </div>
            </>
          )}
        </section>
      )}
      {etat === 'horsligne' && (
        <p className="jd-note">
          JARVIS n’est pas branché sur cet appareil : la question part dans une discussion Claude neuve, avec le rôle d’instructeur, les règles de fiabilité et
          les faits cochés.
        </p>
      )}
    </aside>
  );
}

/** La réponse est déjà là : on la dévoile mot à mot, vite (1,2 s au plus). Un clic la montre en entier. */
function Devoile({ texte }: { texte: string }) {
  const mots = useMemo(() => texte.split(/(\s+)/), [texte]);
  const reduit = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [n, setN] = useState(reduit ? mots.length : 0);
  useEffect(() => {
    if (reduit) return;
    const duree = Math.min(1200, mots.length * 14);
    const t0 = performance.now();
    let raf = 0;
    const pas = (t: number) => {
      const k = Math.min(1, (t - t0) / duree);
      setN(Math.ceil(k * mots.length));
      if (k < 1) raf = requestAnimationFrame(pas);
    };
    raf = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(raf);
  }, [mots, reduit]);
  const fini = n >= mots.length;
  return (
    <div className={`jd-texte${fini ? '' : ' encours'}`} onClick={() => setN(mots.length)}>
      {texte
        .slice(0, mots.slice(0, n).join('').length)
        .split(/\n{2,}/)
        .map((p, i) => (
          <p key={i}>{p}</p>
        ))}
    </div>
  );
}
