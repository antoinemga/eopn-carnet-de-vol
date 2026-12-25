# EOPN · Carnet de vol

Appli web (PWA) d'entraînement personnel aux sélections EOPN de l'armée de l'Air et de l'Espace. Dépôt **public** ; chaque commit sur `main` est **mis en ligne automatiquement** (Cloudflare Pages). Réponds et écris en français : code, contenu, commits, PR.

## Règles non négociables

1. **Jamais de commit ni de push direct sur `main`, jamais de fusion par un agent.** Une branche, une pull request, et c'est le propriétaire du dépôt qui fusionne.
2. **Aucun fait sans source ouverte et datée.** La mémoire du modèle n'est pas une source. Valeur inconnue : `null`, jamais une estimation. Un fait `incertain` ne sert jamais de bonne réponse.
3. **La clarté prime sur l'effet.** « Fini ou absent » : on retire une fonction, jamais la finition.
4. **La progression de l'utilisateur est intouchable** : journal en ajout seul, export et import sans écrasement (voir `README.md`). Aucune migration sans accord explicite.
5. **Rien de privé dans le dépôt** : ni adresse du Worker, ni phrase de passe, ni clé, ni information personnelle.
6. **Rien de payant** sans accord : pas d'API facturée, pas de service à abonnement.
7. Dis ce qui a échoué ou n'a pas été vérifié. Ne désactive jamais un test pour passer au vert.

## Commandes

| Commande | Rôle |
|---|---|
| `npm run contenu` | valide `content/` : schéma, références croisées, règles de fiabilité |
| `npm test` | tous les tests (moteur, générateurs, contenu) |
| `npx tsc -b` | types (`tsc -p .` ne vérifie rien : le tsconfig racine est vide) |
| `npm run parcours` | ouvre chaque planche, fiche, leçon et exercice sur ordinateur et iPhone ; exige `npm run build` avant ; `-- --rapide`, `-- --filtre hangar`, `-- --captures <dossier>` |
| `npm run verifier` | tout ce qui précède, dans l'ordre ; à passer avant chaque PR |

GitHub Actions relance ces contrôles sur chaque PR (`.github/workflows/controles.yml`).

## Où vit quoi

- `content/` : faits, leçons, exercices, unités, sources. Format et règles : `content/README.md`. Schéma : `src/content/schema.ts`.
- `src/gen/` : générateurs d'exercices rejouables par graine, chacun avec son test. `src/engine/` : journal, progression, synchronisation.
- `src/screens/`, `src/components/`, `src/shell/` : interface. `src/jarvis/` : assistant.
- `design/` : système « Stark », composants, maquette, specs. Guide : `design/README.md`.

## Pièges connus

- **Pas de Prettier** : aucune config, il reformate tout le dépôt.
- CSS global : préfixe tes classes (`pil-`, `ob-`, `va-`…). Grilles en `minmax(0, 1fr)`, sinon l'iPhone déborde.
- Un fichier de contenu supprimé ou renommé peut casser `design/` : `npm run types:design`.
- Un id publié ne change jamais : la progression s'y rattache.

## Agents (`.claude/agents/`)

Délègue à ces sous-agents quand la tâche correspond ; c'est voulu et autorisé.

| Agent | Quand | Écrit dans |
|---|---|---|
| `verificateur-faits` | établir ou contrôler un fait, auditer une fiche ou un lot de questions | rien, il rend un rapport |
| `generateur-exercices` | créer ou corriger exercices et leçons à partir de faits vérifiés | `content/` |
| `designer-stark` | concevoir ou revoir un écran, une interaction, une transition | `design/` |
| `integrateur` | coder dans l'appli, brancher contenu et design | `src/`, `scripts/`, config |
| `testeur` | chercher ce qui casse ou gêne, avant une PR ou en audit | rien, il rend un rapport |

**Ordre de travail** : faits (`verificateur-faits`) → contenu ou design → `integrateur` → `testeur` → corrections → PR. Saute les étapes inutiles.

**Sobriété** : le quota de l'abonnement est partagé avec l'entraînement. Une petite correction se fait sans sous-agent. Pas plus de deux agents à la fois, une mission précise chacun, jamais deux agents qui écrivent dans le même dossier.

**Amélioration continue** : quand on demande d'améliorer l'appli sans préciser, lance `testeur` en audit, retiens les **trois** défauts qui gênent le plus l'entraînement, corrige-les, et liste le reste dans la PR.

## Pull request

Petite, un seul sujet. La description dit : ce qui change pour l'utilisateur, les faits ajoutés ou modifiés avec leurs sources, le résultat de `npm run verifier`, ce qui reste à vérifier.
