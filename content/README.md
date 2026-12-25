# Contenu de la plateforme : format commun (eopn-contenu/1)

Ce dossier reçoit les données de l'appli. Depuis le 25/12/2026, les agents de `.claude/agents/` remplacent les fils cités plus bas : `generateur-exercices` écrit ici, `verificateur-faits` contrôle les faits, `integrateur` (ex-fil Plateforme) est le seul à modifier `src/`. Chaque dossier garde son domaine, et toute livraison passe par une pull request (voir `CLAUDE.md`).

- **Schéma, source de vérité :** `src/content/schema.ts` (zod). Une copie en JSON Schema est dans `content/schema/` (régénérée par `npm run contenu:schema`).
- **Exemple complet et valide :** `src/content/exemple/`. Il couvre une fiche, une leçon, quatre formats d'item, le glossaire, les sources et les unités. Copie-le comme point de départ.
- **Vérifier avant de livrer :** `npm install`, puis `npm run contenu`. Le dernier test valide tout `content/`. Il doit passer sans erreur. Les avertissements sont permis, par exemple une référence vers un fichier que l'autre fil n'a pas encore livré.

## Qui écrit où

Chaque fil n'écrit que dans son dossier. Il n'y a jamais de conflit entre branches.

| Fil | Dossier | Branche de livraison |
|---|---|---|
| Hangar | `content/hangar/` | `claude/project-thread-xe2alp` |
| Épreuves (leçons, exercices) | `content/epreuves/` | `claude/project-thread-4r7572` |
| Escadres et escadrons (unités, leçons, exercices) | `content/escadrons/` | branche du fil 09, à signaler au fil Plateforme |
| Design | aucun fichier de contenu ; maquette et jetons livrés à part | à convenir |

Pars de `main` à jour. Ne modifie ni `src/` ni la racine. Le fil Plateforme relit, lance `npm run contenu` puis fusionne.

## Arborescence d'un dossier de fil

```
content/<fil>/
  sources.json          registre des sources du fil
  glossaire.json        termes du fil
  unites.json           (Escadrons seulement) escadres, escadrons et unités ; champs du 12/12 : rang, parent, numero,
                        nomTradition, escadrilles, jalons, devise, insigne, photos, reperes (tous facultatifs)
  appareils/<id>.json   (Hangar) une fiche par appareil, le nom du fichier = id
  lecons/<id>.json      leçons du mode Découvrir
  exercices/<nom>.json  banques d'items du mode S'entraîner, avec leurs compétences
  assets/...            images (webp, jpg, png, svg), en minuscules sans espace
```

Les registres forment **un seul espace d'id** pour tout `content/`. Une source, un terme ou une unité déclarés par un fil sont citables par l'autre. Avant de créer un id, vérifie qu'il n'existe pas déjà chez l'autre fil. Un doublon d'id est une erreur.

## Règles de fiabilité (vérifiées par le script)

1. **Aucun chiffre sans source.** Une `Valeur` non nulle doit avoir au moins une source. Si la valeur est inconnue, écris `"valeur": null`, jamais une estimation.
2. **Statut de chaque information :** `officiel` (État), `constructeur`, `secondaire` (presse, encyclopédie, préparateur) ou `incertain`. Ce qui est `incertain` s'affiche avec un avertissement et **ne sert jamais de bonne réponse** dans un exercice.
3. **Un item qui cite une source** porte `verifie: { date, statut }`.
4. **Un QCM a exactement une bonne réponse.** Chaque leurre a un `pourquoi` : c'est ce qui fait apprendre au débriefing. Ajoute `piege` si le leurre correspond à une erreur classique.
5. **Images :** licence libre vérifiée image par image (Commons, DVIDS domaine public), avec auteur, licence et URL. Les photos defense.gouv et ECPAD sont exclues. Aucun signe officiel : pas de cocarde, de logo AAE ni de Marianne.
6. Les dates s'écrivent AAAA-MM-JJ, les nombres avec un point décimal (`12.5`). L'appli affiche au format français.

## Texte

Le texte se limite à `**gras**`, `*italique*` et aux retours à la ligne. `[[id-terme]]` ou `[[id-terme|texte affiché]]` crée un lien vers le glossaire. Le HTML et les liens externes sont interdits dans le texte : les liens passent par les sources.

## Leçons (Découvrir)

Une leçon est une suite d'`etapes` typées, jouées une à une :

- `texte`
- `predis` : question posée avant l'explication, non notée, suivie d'une `revelation`.
- `exemple` : calcul résolu, étapes révélées au toucher.
- `widget` : composant interactif de l'appli avec ses paramètres. Pour un widget qui n'existe pas encore, décris-le dans `params` et signale-le au fil Plateforme.
- `image` : image annotée avec des repères.
- `comparaison`
- `chronologie`
- `carte` : bases de l'appli (ids `ba105`, `ba118`, `ba705`…, liste dans `src/geo/carte-data.ts`).
- `check` : un item de banque joué et noté.
- `piege`
- `cartes-memoire`
- `resume`

## Exercices (S'entraîner)

Chaque item sert **une compétence**. C'est l'unité de progression : échelon de 1 à 5 et révision espacée en jours.

- Déclare tes compétences dans le champ `competences` du fichier.
- Les compétences déjà codées dans l'appli sont réutilisables telles quelles : maths, instruments et carte (`loc`, `ident`, `dist`, `cap`, `temps`).

Formats rendus par le moteur :

| Format | Usage |
|---|---|
| `qcm` | une bonne réponse sur 3 à 5 : intrus, mission, identification, différence avec 2 médias |
| `multi` | plusieurs bonnes réponses |
| `vrai-faux` | avec `justification` |
| `nombre` | saisie, avec `tolerance` |
| `trous` | `{{1}}`, `{{2}}`… dans `texte` ; choix facultatifs par trou |
| `erreur` | toucher le segment fautif d'une phrase ou d'un calcul |
| `reperer` | toucher un point sur l'image du premier média |
| `association` | 3 à 6 paires |
| `ordre` | 3 à 7 éléments, dans le bon ordre |
| `carte` | `placer` ou `retrouver` une base |
| `lecture` | un texte suivi de 2 à 6 questions |
| `oral` | préparation, prise de parole, puis auto-évaluation sur `criteres` et `attendus` ; pas de réponse modèle |

`media` accepte jusqu'à 2 entrées. Chacune peut combiner une image, un recadrage, le mode silhouette, une fiche `appareil` liée et une `carte`.

## Générateurs (items procéduraux)

Les items tirés au hasard et rejouables par graine relèvent du code : suites, matrices, rotation mentale, codage, barrage, multitâche, palonnier. Le fil qui en a besoin écrit une **spécification** dans `/mnt/project-files/<fil>/generateurs/<nom>.md`, et le fil Plateforme la code. Une spécification contient :

- la règle de production ;
- les paramètres par échelon de 1 à 5 ;
- les leurres et leur logique ;
- le temps cible ;
- l'explication à afficher ;
- 3 exemples résolus.

## Ce que l'appli enregistre

Le journal enregistre chaque réponse, sans modification ultérieure. Avec ce format, il gagne :

- le format de l'item ;
- la confiance déclarée, de 1 à 3, facultative ;
- l'étiquette `piege` du leurre choisi, pour repérer les erreurs récurrentes ;
- pour l'oral, les critères cochés au lieu d'un résultat juste ou faux.

Ces ajouts sont pris en charge par le fil Plateforme. Ils ne changent rien au format du contenu.
