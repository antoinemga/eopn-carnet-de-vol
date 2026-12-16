import { demanderJarvis } from './JarvisBus';
import type { FaitJarvis } from './JarvisDock';
import { JarvisCore } from './JarvisCore';

/**
 * « Pourquoi ? » sous une correction : JARVIS reçoit la question, la réponse donnée, la bonne réponse et l'explication
 * de l'item (pas les faits de la page), et répond tout de suite. Jamais pendant un chrono (masqué dans .chrono),
 * en épreuve blanche seulement au débriefing.
 */
export function Pourquoi({ question, faits, sujet }: { question: string; faits: FaitJarvis[]; sujet: string }) {
  return (
    <button type="button" className="jv-pq press" onClick={() => demanderJarvis({ question, faits, sujet, envoyer: true })}>
      <JarvisCore etat="veille" size={22} />
      Pourquoi ?
    </button>
  );
}
