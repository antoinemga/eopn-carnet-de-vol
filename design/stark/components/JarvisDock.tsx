// JARVIS, panneau d'instructeur ancré. Non modal : l'écran reste lisible et utilisable à côté
// (ordinateur : colonne à droite ; téléphone : feuille du bas). Aucun historique affiché : une question, une réponse.
//
// Ce que le composant ne fait pas : il n'appelle aucun service. L'appli lui passe `demander` (Worker JARVIS)
// et `lienClaude` (discussion Claude neuve préremplie). Sans `demander`, il passe en mode « via Claude ».

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { JarvisCore, LIBELLE_ETAT, type EtatJarvis } from './JarvisCore';
import { JarvisReponse } from './JarvisReponse';

export interface FaitJarvis {
  /** Identifiant stable que le modèle cite entre crochets : « [hg:rafale-b:envergure] ». */
  id?: string;
  texte: string;
  source?: { titre: string; editeur?: string; date?: string; url?: string };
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
  /**
   * Appel au Worker. Absent = JARVIS non branché : tout passe par Claude.
   * Peut renvoyer, avec le texte, les faits du corpus transmis au modèle (citables en plus de ceux de l'écran).
   */
  demander?: (question: string, faits: FaitJarvis[], signal: AbortSignal) => Promise<string | { texte: string; faits: FaitJarvis[] }>;
  lienClaude: (question: string, faits: FaitJarvis[]) => string;
  /** Mention sous la réponse (modèle, limites). */
  mention?: string;
  /** Envoyer la question dès l'ouverture (bouton « Pourquoi ? »). */
  envoyerDesOuverture?: boolean;
  /** Bas du panneau (réglages du branchement, etc.). */
  pied?: ReactNode;
}

type Reco = {
  start(): void;
  stop(): void;
  abort(): void;
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};
const Reconnaissance: (new () => Reco) | undefined =
  typeof window !== 'undefined'
    ? (((window as unknown as Record<string, unknown>).SpeechRecognition ?? (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as
        | (new () => Reco)
        | undefined)
    : undefined;

const DEFAUT = 'Explique-moi ce que j’ai à l’écran, plus en profondeur.';

export function JarvisDock({
  open,
  onClose,
  domaine,
  sujet,
  faits,
  raccourcis,
  questionInitiale,
  demander,
  lienClaude,
  mention,
  envoyerDesOuverture,
  pied,
}: JarvisDockProps) {
  const [q, setQ] = useState(questionInitiale ?? '');
  const [exclus, setExclus] = useState<Set<number>>(new Set());
  const [etat, setEtat] = useState<EtatJarvis>(demander ? 'veille' : 'horsligne');
  const [reponse, setReponse] = useState('');
  const [battement, setBattement] = useState(0);
  const zone = useRef<HTMLTextAreaElement>(null);
  const appel = useRef<AbortController | null>(null);
  const retenus = useMemo(() => faits.filter((_, i) => !exclus.has(i)), [faits, exclus]);
  const [envoyes, setEnvoyes] = useState<FaitJarvis[]>([]);
  const [micro, setMicro] = useState<string | null>(null); // message d'erreur de la dictée
  const reco = useRef<Reco | null>(null);
  const blocRep = useRef<HTMLElement>(null);
  const [voirFaits, setVoirFaits] = useState(false);
  // Une fois la question partie, la liste des faits se replie en une ligne et la réponse vient à l'écran.
  const replie = (etat === 'analyse' || etat === 'reponse' || etat === 'lecture' || etat === 'erreur') && !voirFaits;
  useEffect(() => {
    if (etat === 'analyse') requestAnimationFrame(() => blocRep.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  }, [etat]);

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
  useEffect(() => () => (appel.current?.abort(), reco.current?.abort()), []);
  useEffect(() => {
    if (open && envoyerDesOuverture && questionInitiale) envoyer(questionInitiale);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, envoyerDesOuverture, questionInitiale]);

  // Dictée : API du navigateur, gratuite. Le texte arrive dans la zone de saisie ; rien ne part sans Entrée.
  const dicter = () => {
    if (!Reconnaissance) return;
    if (etat === 'dictee') return reco.current?.stop();
    const r = new Reconnaissance();
    r.lang = 'fr-FR';
    r.interimResults = true;
    r.continuous = false;
    const base = q.trim() ? `${q.trim()} ` : '';
    r.onresult = (e) => {
      setQ(base + Array.from(e.results, (x) => x[0].transcript).join(''));
      setBattement((b) => b + 1);
    };
    r.onerror = (e) =>
      setMicro(
        e.error === 'not-allowed' || e.error === 'service-not-allowed'
          ? 'Micro refusé par le navigateur.'
          : e.error === 'no-speech'
            ? 'Je n’ai rien entendu.'
            : 'Dictée indisponible ici.',
      );
    r.onend = () => (setEtat((x) => (x === 'dictee' ? 'ecoute' : x)), zone.current?.focus());
    reco.current = r;
    setMicro(null);
    setEtat('dictee');
    try {
      r.start();
    } catch {
      setEtat('ecoute');
      setMicro('Dictée indisponible ici.');
    }
  };

  const envoyer = async (question = q) => {
    if (!demander || etat === 'analyse') return;
    appel.current?.abort();
    const ac = new AbortController();
    appel.current = ac;
    setEtat('analyse');
    setReponse('');
    setEnvoyes(retenus);
    try {
      const t = await demander(question.trim() || DEFAUT, retenus, ac.signal);
      if (typeof t === 'string') setReponse(t);
      else {
        setEnvoyes([...retenus, ...t.faits]);
        setReponse(t.texte);
      }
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
        {replie ? (
          <button type="button" className="jd-voit-r" onClick={() => setVoirFaits(true)}>
            {faits.map((f, i) => (
              <i key={i} className={`src-dot src-${f.statut ?? 'secondaire'}${exclus.has(i) ? ' off' : ''}`} aria-hidden="true" />
            ))}
            <span className="mono">Revoir les faits</span>
          </button>
        ) : (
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
        )}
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
        {Reconnaissance && (
          <button
            type="button"
            className={`jd-micro press${etat === 'dictee' ? ' on' : ''}`}
            onClick={dicter}
            aria-pressed={etat === 'dictee'}
            aria-label={etat === 'dictee' ? 'Arrêter la dictée' : 'Dicter la question'}
            title="Dictée du navigateur : le son est traité par Google (Chrome) ou Apple (Safari)."
          >
            {etat === 'dictee' ? (
              <span className="jd-onde" aria-hidden="true" key={battement}>
                <i />
                <i />
                <i />
                <i />
              </span>
            ) : (
              <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
                <path
                  d="M8 2a2 2 0 0 1 2 2v4a2 2 0 0 1-4 0V4a2 2 0 0 1 2-2z M4 7.5a4 4 0 0 0 8 0 M8 11.5V14"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.3"
                />
              </svg>
            )}
          </button>
        )}
        {micro && <p className="mono jd-micro-err">{micro}</p>}
        <div className={`jd-racc${replie ? ' replie' : ''}`}>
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

      {(etat === 'analyse' || etat === 'reponse' || etat === 'lecture' || etat === 'erreur') && (
        <section ref={blocRep} className={`jd-rep${etat === 'erreur' ? ' err' : ''}`} aria-live="polite">
          {etat === 'analyse' ? (
            <ol className="jd-etapes" aria-label="Réflexion en cours">
              <li className="ok">
                <span className="mono">✓</span> Corpus vérifié : {envoyes.length} fait{envoyes.length > 1 ? 's' : ''} transmis avec leur source
              </li>
              <li className="encours">
                <span className="mono">›</span> Rédaction, chaque phrase rattachée à un fait
                <div className="jd-scan">
                  <span />
                  <span />
                </div>
              </li>
            </ol>
          ) : etat === 'erreur' ? (
            <p className="jd-texte">{reponse}</p>
          ) : (
            <JarvisReponse texte={reponse} faits={envoyes} onLecture={(on) => setEtat(on ? 'lecture' : 'reponse')} />
          )}
          {(etat === 'reponse' || etat === 'lecture') && (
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
      {pied}
    </aside>
  );
}
