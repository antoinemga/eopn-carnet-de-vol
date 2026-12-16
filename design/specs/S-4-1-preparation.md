# S-4 · 1. Tableau de préparation (pour le fil 05)

Maquette : planche **09 · Préparation** (`#preparation`). Remplace les tableaux « Niveau par compétence » remplis de tirets.
Version Carnet (page moteurs des épreuves) + version compacte (une ligne par épreuve, en tête de planche).

## Fichiers à reprendre tels quels
| Fichier design/ | Destination conseillée | Rôle |
|---|---|---|
| `stark/preparation.ts` | `src/engine/preparation.ts` | Calcul pur : référentiel, règles, `preparation()`, `aFaireAujourdhui()`, `EPREUVES_DE_PLANCHE` |
| `stark/preparation.test.ts` | `src/engine/preparation.test.ts` | 7 tests (vide, calibrage, hors appli, fragile/solide, tendance, priorité, 3 actions) |
| `stark/components/Preparation.tsx` | `src/components/Preparation.tsx` | `JaugeTape`, `LigneJauge`, `Tendance`, `Delta` |
| bloc « S-4 · Tableau de préparation » de `stark/stark.css` | `src/components/preparation.css` | préfixe `prep-` (libre dans src/ ; `pr-` est pris par Poursuite) |
| `playground/screens/Preparation.tsx` | `src/screens/Carnet.tsx` (section) | assemblage Carnet + détail |

Le composant `Readout` (compteur qui monte, `stark/components/Readout.tsx`) est utilisé par les jauges.

## Branchement
```ts
const journal = await toutesLesTentatives();           // toutes séances, tous modules
const dues = MODULES.flatMap((m) => dueRevisions(etats[m], today));
const jauges = preparation(journal, dues, today, {
  nomDe: (m, s) => nomDeCompetence(m, s),               // libellé déjà affiché dans les SkillChips
  echelonDe: (m, s) => etats[m].skills[s]?.echelon,     // plus juste que la moyenne des tentatives
  calibrage: { 'EOPN-009': ['banque:palonnier'], 'EOPN-013': ['banque:multitache'], 'EOPN-014': ['banque:salle-operations'], … },
});
const jour = aFaireAujourdhui(jauges);                   // 3 actions au plus
```
Mémoïser sur le filigrane des séances : le calcul est en O(tentatives × 17), sans souci jusqu'à 100 000 tentatives.

## Règles (toutes nommées dans preparation.ts, à citer telles quelles dans l'interface)
- **Échelon d'épreuve** : moyenne des échelons de ses compétences, pondérée par min(n, 20). Une décimale.
- **Cible 4** : convention de l'appli, écrite sous le titre. Aucun seuil officiel n'est publié ; ne jamais l'appeler « note » ni « niveau requis ».
- **Mesure** : solide si ≥ 30 réponses sur ≥ 3 jours dans les 14 derniers ; sinon fragile (remplissage hachuré) ; aucune = jamais pratiquée.
- **Tendance** : chevron creux = échelon calculé avec le journal arrêté il y a 14 jours ; courbe = échelon moyen par jour, **coupée** les jours sans séance (on ne relie pas ce qui n'a pas été mesuré).
- **Points faibles** : compétences vues ≥ 5 fois, < 70 % sur leurs 20 dernières réponses, 2 au plus. **Piège** : même leurre (`piege`) ≥ 3 fois en 30 jours.
- **Une action par épreuve**, ordre fixe : révisions dues → point faible → entretien (≥ 5 j sans pratique) → calibrer (jamais mesurée). « À faire aujourd'hui » = les 3 plus urgentes, une épreuve n'apparaît qu'une fois. Touches 1 à 3.
- **Hors appli** (Luc Léger, tractions, Killy, épreuve de groupe) : jauge en pointillés, pas de chiffre. EOPN-003 et 007 (seuils) sont des repères affichés sur 002 et 006, marqués secondaires. EOPN-008 (personnalité) n'a pas de jauge.

## À corriger dans les étiquettes `eopn` de src/ (sinon les jauges mentent)
La jauge additionne tout ce qui porte l'id. Deux rattachements gonflent une épreuve qui n'a rien à voir :
- `src/gen/carte.ts` l. 19-20 : `loc` et `ident` portent **EOPN-019** (entretien de motivation). Placer une base n'entraîne pas cet entretien : garder EOPN-020 seul.
- `src/screens/FreeRun.tsx` l. 28 (« Navigation ») et `src/engine/mission.ts` l. 118 : EOPN-012 · **019**, même remarque (012 seul).
Règle à poser : une étiquette = une épreuve que l'exercice entraîne vraiment, pas un sujet dont on pourrait parler.

## Version compacte (tête de planche)
`<LigneJauge>` pour chaque id de `EPREUVES_DE_PLANCHE[route]` (Calcul 012·001, Cockpit 011·010·015, Carte 012·020, Hangar et Escadrons 020·017, Épreuves 001·002·013). Place : sous la bande, avant les cartes S'entraîner. La table par compétence devient un `<details>` « Détail par compétence » fermé, masqué tant qu'il n'y a aucune mesure.
Bouton « ? » : ouvre JARVIS avec la question « Explique mon niveau en {épreuve}… » et les faits de la jauge (échelon, mesure, points faibles) en contexte.

## Accueil
Le briefing de l'Accueil (planche 08 Poste) doit lire **la même** liste `aFaireAujourdhui` : une seule vérité sur « que faire aujourd'hui ».

## Mouvement, accessibilité, mobile
- Entrée : remplissage qui monte (640 ms, décalé de 32 ms par jauge), chevron qui apparaît après, courbe tracée en 900 ms ; compteur des valeurs. Rien en boucle. `prefers-reduced-motion` : tout statique.
- Clavier : une seule tabulation pour la rangée de jauges, flèches ← → pour passer de l'une à l'autre ; chaque jauge a un `aria-label` complet (« Arithmétique, EOPN-012, échelon 2,7 sur 5, mesure solide »).
- ≤ 1 100 px : détail sous les jauges, ramené à l'écran au choix d'une jauge. ≤ 820 px : jauges de 52 px, 6 par rangée ; lignes compactes sur 3 rangées. Vérifié : scrollWidth = 390.
