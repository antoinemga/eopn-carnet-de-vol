// Réponse sourcée de JARVIS : chaque phrase porte ses pastilles de sources, une phrase sans source est signalée.
// Le modèle reçoit les faits avec leur identifiant et doit citer « [id] » après chaque phrase qui s'en sert.
// Le rendu ne fait confiance qu'aux identifiants envoyés : un identifiant inventé est retiré et compté.

import { useEffect, useMemo, useRef, useState } from 'react';
import type { FaitJarvis } from './JarvisDock';

export interface Phrase {
  texte: string;
  /** Numéros des sources citées (1, 2…), dans l'ordre de première apparition dans la réponse. */
  cites: number[];
  /** Phrase sans source, ou marquée « hors fiches » par le modèle : soulignée en pointillé. */
  sans: boolean;
}
export interface ReponseAnalysee {
  paragraphes: Phrase[][];
  sources: { n: number; fait: FaitJarvis }[];
  /** Identifiants cités qui ne correspondent à aucun fait envoyé : retirés. */
  inventes: string[];
  sansSource: number;
}

/** « [id] » ou « [id1, id2] » : format du panneau intégré de l'appli (src/jarvis/demande.ts). */
const CITE = /\s*\[([\w:.\-/]+(?:\s*[,;]\s*[\w:.\-/]+)*)\]/g;
/** Marque que le modèle doit écrire quand il répond de mémoire (règle de src/jarvis/demande.ts). */
const HORS = /\s*\(hors fiches, à vérifier\)/gi;
const DECOUPE = /(?<=[.!?…»])\s+(?=[A-ZÀ-ÖØ-Ý«0-9])/u;

/** Découpe la réponse en phrases et remplace « [id] » par des numéros de source. Pur, testable. */
export function analyserReponse(texte: string, faits: FaitJarvis[]): ReponseAnalysee {
  const parId = new Map(faits.filter((f) => f.id).map((f) => [f.id!, f]));
  const numero = new Map<string, number>();
  const inventes = new Set<string>();
  let sansSource = 0;
  const paragraphes = texte
    .trim()
    .split(/\n{2,}/)
    .map((par) =>
      par
        .replace(/\s*\n\s*/g, ' ')
        .split(DECOUPE)
        .filter((p) => p.trim())
        .map((p): Phrase => {
          const cites: number[] = [];
          const hors = HORS.test(p);
          HORS.lastIndex = 0;
          for (const id of [...p.matchAll(CITE)].flatMap((m) => m[1].split(/\s*[,;]\s*/))) {
            if (!parId.has(id)) {
              inventes.add(id);
              continue;
            }
            if (!numero.has(id)) numero.set(id, numero.size + 1);
            const n = numero.get(id)!;
            if (!cites.includes(n)) cites.push(n);
          }
          const propre = p.replace(CITE, '').replace(HORS, '').trim();
          // Une phrase courte (titre, transition) ou une question n'a pas à être sourcée.
          const sans = hors || (!cites.length && propre.split(/\s+/).length > 6 && !propre.endsWith('?'));
          if (sans) sansSource++;
          return { texte: propre, cites, sans };
        }),
    );
  const sources = [...numero.entries()].map(([id, n]) => ({ n, fait: parId.get(id)! })).sort((a, b) => a.n - b.n);
  return { paragraphes, sources, inventes: [...inventes], sansSource };
}

const voix = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
function voixFr(): SpeechSynthesisVoice | undefined {
  const v = voix?.getVoices() ?? [];
  return v.find((x) => x.lang === 'fr-FR' && x.localService) ?? v.find((x) => x.lang.startsWith('fr'));
}

export function JarvisReponse({ texte, faits, onLecture }: { texte: string; faits: FaitJarvis[]; onLecture?: (actif: boolean) => void }) {
  const r = useMemo(() => analyserReponse(texte, faits), [texte, faits]);
  const [actif, setActif] = useState<number | null>(null);
  const [lue, setLue] = useState<number | null>(null); // index de la phrase lue (à plat)
  const [tout, setTout] = useState(false);
  const liste = useRef<HTMLOListElement>(null);
  const aPlat = r.paragraphes.flat();
  const pas = Math.min(140, 1200 / Math.max(1, aPlat.length));

  useEffect(() => () => voix?.cancel(), []);
  const arreter = () => {
    voix?.cancel();
    setLue(null);
    onLecture?.(false);
  };
  const lire = () => {
    if (!voix) return;
    voix.cancel();
    const v = voixFr();
    onLecture?.(true);
    aPlat.forEach((p, i) => {
      const u = new SpeechSynthesisUtterance(p.texte);
      u.lang = 'fr-FR';
      if (v) u.voice = v;
      u.rate = 1.05;
      u.onstart = () => setLue(i);
      if (i === aPlat.length - 1) u.onend = u.onerror = () => (setLue(null), onLecture?.(false));
      voix.speak(u);
    });
  };
  const montrer = (n: number) => {
    setActif((a) => (a === n ? null : n));
    requestAnimationFrame(() => liste.current?.querySelector(`[data-n="${n}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  };

  let k = -1;
  return (
    <div className={`jr${tout ? ' tout' : ''}`} onClick={() => setTout(true)}>
      <div className="jr-texte">
        {r.paragraphes.map((par, i) => (
          <p key={i}>
            {par.map((ph) => {
              k++;
              const sans = ph.sans;
              return (
                <span
                  key={k}
                  className={`jr-ph${sans ? ' ns' : ''}${lue === k ? ' lue' : ''}`}
                  style={{ animationDelay: `${k * pas}ms` }}
                  title={sans ? 'Phrase sans source : à vérifier' : undefined}
                >
                  {ph.texte}
                  {ph.cites.map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`jr-cite${actif === n ? ' on' : ''} src-${r.sources[n - 1].fait.statut ?? 'secondaire'}`}
                      onClick={(e) => (e.stopPropagation(), montrer(n))}
                      aria-label={`Source ${n}`}
                    >
                      {n}
                    </button>
                  ))}{' '}
                </span>
              );
            })}
          </p>
        ))}
      </div>

      {(r.sansSource > 0 || r.inventes.length > 0) && (
        <p className="mono jr-alerte">
          {r.sansSource > 0 &&
            `${r.sansSource} phrase${r.sansSource > 1 ? 's' : ''} sans source, soulignée${r.sansSource > 1 ? 's' : ''} en pointillé : à vérifier.`}
          {r.inventes.length > 0 &&
            ` ${r.inventes.length} référence${r.inventes.length > 1 ? 's' : ''} inconnue${r.inventes.length > 1 ? 's' : ''} retirée${r.inventes.length > 1 ? 's' : ''}.`}
        </p>
      )}

      {r.sources.length > 0 && (
        <ol className="jr-sources" ref={liste}>
          {r.sources.map(({ n, fait }) => (
            <li key={n} data-n={n} className={actif === n ? 'on' : ''}>
              <button type="button" className="jr-src" onClick={(e) => (e.stopPropagation(), montrer(n))} aria-expanded={actif === n}>
                <span className={`jr-cite src-${fait.statut ?? 'secondaire'}`}>{n}</span>
                <span className="jr-src-t">{fait.source?.titre ?? 'Fait affiché à l’écran'}</span>
                <span className="mono faint jr-src-d">
                  {fait.source?.editeur ? `${fait.source.editeur}` : (fait.statut ?? '').toUpperCase()}
                  {fait.source?.date ? ` · ${fait.source.date}` : ''}
                </span>
              </button>
              {actif === n && (
                <div className="jr-src-x">
                  <p>« {fait.texte} »</p>
                  <span className="mono faint">STATUT : {(fait.statut ?? 'secondaire').toUpperCase()}</span>
                  {fait.source?.url && (
                    <a href={fait.source.url} target="_blank" rel="noreferrer" className="mono">
                      Ouvrir la source ↗
                    </a>
                  )}
                </div>
              )}
            </li>
          ))}
        </ol>
      )}

      {voix && (
        <div className="jr-lire">
          {lue === null ? (
            <button type="button" className="jd-r press" onClick={(e) => (e.stopPropagation(), lire())}>
              <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
                <path d="M2 6h3l4-3v10l-4-3H2z M11.5 5.5a3.5 3.5 0 0 1 0 5" fill="none" stroke="currentColor" strokeWidth="1.3" />
              </svg>
              Écouter
            </button>
          ) : (
            <button type="button" className="jd-r press on" onClick={(e) => (e.stopPropagation(), arreter())}>
              ■ Arrêter la lecture
            </button>
          )}
        </div>
      )}
    </div>
  );
}
