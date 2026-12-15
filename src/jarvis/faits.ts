// Mise en texte des faits sourcés du registre, pour le contexte de JARVIS.

import { REGISTRE } from '../content/registry';

/** « Éditeur, titre (publié le …, consulté le …) » pour chaque source citée, sans doublon. */
export function sourcesTexte(ids: Iterable<string>): string {
  const vus = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    if (vus.has(id)) continue;
    vus.add(id);
    const s = REGISTRE.sources.get(id);
    if (!s) continue;
    const date = s.publie ? `publié le ${s.publie}` : `consulté le ${s.consulte}`;
    out.push(`- ${s.editeur}, « ${s.titre} » (${date})${s.url ? ` ${s.url}` : ''}`);
  }
  return out.length ? `Sources :\n${out.join('\n')}` : '';
}
