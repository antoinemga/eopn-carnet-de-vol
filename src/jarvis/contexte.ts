// Ce que l'écran affiché sait et que JARVIS doit recevoir : un sujet et les faits vérifiés montrés à l'écran.
// Chaque écran déclare son contexte avec useContexteJarvis ; le dernier déclaré l'emporte, et il disparaît avec l'écran.

import { useEffect, useSyncExternalStore } from 'react';

export interface ContexteJarvis {
  /** Ce qui est à l'écran, en quelques mots (« Fiche de l'altimètre ») */
  sujet: string;
  /** Les faits montrés, avec leurs sources, en texte simple */
  faits: string;
  /** Vrai pour une leçon : JARVIS reste disponible même en plein écran (jamais pendant un exercice noté) */
  pendantFocus?: boolean;
}

let courant: ContexteJarvis | null = null;
const abonnes = new Set<() => void>();
const publier = () => abonnes.forEach((f) => f());

export function useContexteJarvis(c: ContexteJarvis | null) {
  const cle = c ? `${c.sujet}\u0000${c.faits}\u0000${c.pendantFocus ? 1 : 0}` : '';
  useEffect(() => {
    if (!c) return;
    const moi = { ...c };
    courant = moi;
    publier();
    return () => {
      if (courant === moi) {
        courant = null;
        publier();
      }
    };
    // la clé résume le contenu : inutile de redéclarer à chaque rendu
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle]);
}

export function useJarvisContexte(): ContexteJarvis | null {
  return useSyncExternalStore(
    (f) => {
      abonnes.add(f);
      return () => abonnes.delete(f);
    },
    () => courant,
  );
}

/** Texte brut d'un contenu à balisage léger (gras, termes) : JARVIS reçoit du texte simple. */
export const brut = (t: string) => t.replace(/\*\*|\*/g, '').replace(/\[\[([a-z0-9-]+)\|([^\]]+)\]\]/g, '$2').replace(/\[\[([a-z0-9-]+)\]\]/g, '$1');

// ---------- Ouverture du panneau depuis n'importe où (bouton d'en-tête, « Pourquoi ? » d'une correction) ----------

export interface OuvertureJarvis {
  /** Question préremplie (vide : l'élève l'écrit) */
  question: string;
  /** Contexte propre à cette demande, prioritaire sur celui de l'écran (ex. l'item corrigé) */
  contexte?: ContexteJarvis;
  /** Envoyer tout de suite si le panneau intégré est branché */
  envoyer?: boolean;
}

let ouverture: OuvertureJarvis | null = null;
const abonnesO = new Set<() => void>();
/** L'ouverture en cours, lue hors React (raccourci ⌘J). */
export const ouverture_ = () => ouverture;
export function ouvrirJarvis(o: OuvertureJarvis | null) {
  ouverture = o;
  abonnesO.forEach((f) => f());
}
export function useOuvertureJarvis(): OuvertureJarvis | null {
  return useSyncExternalStore(
    (f) => {
      abonnesO.add(f);
      return () => abonnesO.delete(f);
    },
    () => ouverture,
  );
}
