# S-4 · 4. Planche Épreuves à sélecteur et Accueil Découvrir (pour le fil 05)

## A. Épreuves, une à la fois (maquette : planche 11, `#epreuvessel`)
Remplace la page de 4 700 px à trois colonnes inégales.
- **Rail** en tête : les 17 épreuves en puces, groupées Présélection · CSSA · Culture (`PHASES`). Chaque puce : libellé court, **mini-jauge** (échelon, hachurée si mesure fragile), valeur ; « hors » en pointillés pour le sport et le groupe. iPhone : rail en une ligne qui défile, l'épreuve choisie centrée.
- **Fiche** de l'épreuve choisie : id + statut (OFFICIEL / SECONDAIRE) + phase ; nom ; **une ligne de format** (`FORMATS` dans `preparation.ts`, reprise du référentiel vérifié le 10/12/2026 ; ce qui n'est que rapporté le dit) ; la `LigneJauge` (morceau 1) ; puis deux colonnes **Découvrir** (leçons dont `eopn` contient l'id, point lu/entamé/neuf) et **S'entraîner** (exercices, tuiles « Lancer ») ; la carte **Épreuve blanche** si le JSON du fil 08 en propose une.
- Hors appli : une phrase, pas de jauge, aucun barème inventé.
- Paramètre d'URL conseillé : `#epreuves?e=EOPN-012` (les liens « ? » des jauges et du tableau y mènent).

## B. Accueil Découvrir = carte du contenu (maquette : planche 12, `#savoir`)
Remplace les 2 tuiles actuelles.
- Un **secteur** par domaine de leçons (instruments, calcul, raisonnement, psychotechnique, anglais, entretiens, culture AAE, leçons du Hangar) + **Hangar** (26 fiches) + **Escadres et escadrons** (unités actives). Comptes lus dans `content/` : rien n'est codé en dur (`design/playground/data/contenu.ts` avec `import.meta.glob`).
- **Un point par contenu** : plein = lu, demi = entamé, creux = jamais ouvert ; survol = titre (bande de légende, `aria-live`). Compteur « n/N » et filet de progression par secteur ; total « 43/115 découverts » en tête.
- Un secteur s'ouvre en **liste** sous la grille, avec **« Reprendre : … »** sur le premier entamé, sinon le premier jamais ouvert (ordre : niveau puis titre).
- Données : « lu » = leçon terminée (journal), « entamé » = ouverte non terminée, fiche d'appareil ou d'unité ouverte = lue. Dans la maquette l'état est un EXEMPLE (marqué).
- Mouvement : cartes décalées de 50 ms, points qui apparaissent un par un (14 ms) une seule fois ; rien en boucle ; `prefers-reduced-motion` : statique.

## Barre de navigation
13 planches ne tiennent plus en 1 440 px avec libellés : sous 1 600 px, seule la planche courante garde son libellé (même règle que main à 1 340 px). Vérifié : scrollWidth = 1 440 et 390, aucune erreur console.
