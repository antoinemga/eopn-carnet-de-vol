# EOPN · Carnet de vol (sprint 1)

Application web installable (PWA) d'entraînement personnel aux sélections EOPN. Document non officiel.

## Lancer
- `npm install` puis `npm run dev` (développement) ou `npm run build` (dossier `dist/`, à servir tel quel).
- `npx vitest run` : tests du moteur, des générateurs et du stockage.

## Principes (ne pas casser)
- Journal en ajout seul : une séance = un document, figé à la clôture (`src/engine/types.ts`, schéma v1).
- L'état par module est un instantané recalculable avec filigrane (`src/engine/state.ts`), jamais une source de vérité.
- Révisions en jours locaux réels (fin de journée à 4 h) ; une revanche immédiate n'allonge pas l'intervalle.
- Stockage derrière une interface (`src/engine/db.ts`) : IndexedDB, repli en mémoire si refusé ; synchronisation au sprint 3.
- Export JSON pivot, import par fusion sans écrasement.
- Items générés et rejouables par leur graine ; aucun chiffre inventé présenté comme officiel.
- Règle « fini ou absent » : on retire une fonction, jamais la finition.

## Crédits
Photo de couverture : Rafale C 113-GU, Ank Kumar, CC BY-SA 4.0, Wikimedia Commons (retouche colorimétrique, même licence).
Polices : Bodoni Moda, Jost, IBM Plex Mono (SIL OFL).
