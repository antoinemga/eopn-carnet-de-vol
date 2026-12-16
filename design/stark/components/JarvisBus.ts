// Un seul point d'entrée pour appeler JARVIS depuis n'importe quel écran (bouton « Pourquoi ? » d'une correction,
// jauge du tableau de préparation, sélection de texte) sans faire remonter des props à travers toute l'appli.

import type { FaitJarvis } from './JarvisDock';

export interface DemandeJarvis {
  question: string;
  /** Remplace le sujet de l'écran (ex. « Correction : BA 705 Tours »). */
  sujet?: string;
  /** Remplace les faits de l'écran : ceux de la correction, pas ceux de la page. */
  faits?: FaitJarvis[];
  /** Envoyer tout de suite (le geste est sans ambiguïté, comme « Pourquoi ? »). */
  envoyer?: boolean;
}

type Ecouteur = (d: DemandeJarvis) => void;
const ecouteurs = new Set<Ecouteur>();

export function demanderJarvis(d: DemandeJarvis): void {
  for (const e of ecouteurs) e(d);
}
export function ecouterDemandesJarvis(e: Ecouteur): () => void {
  ecouteurs.add(e);
  return () => void ecouteurs.delete(e);
}
