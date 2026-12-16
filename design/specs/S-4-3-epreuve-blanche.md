# S-4 · 3. Épreuve blanche (pour le fil 05)

Maquette : planche **10 · Blanche** (`#blanche`). Démo courte jouable (2 tests, 2 × 75 s, items générés, justes par construction).
Composition, barèmes et règles : **fil 08**, `/mnt/project-files/epreuves/epreuves-blanches.json` (copié dans `design/playground/data/`). Ne rien réinventer : tout ce qui n'est pas publié s'affiche « PROPOSITION ».

## Trois temps, trois intensités
| Temps | Ce qu'on voit | Mouvement |
|---|---|---|
| **Briefing** | 4 cartes (Anglais 002 · TAMI-C 001 · CSSA 010-014 · Culture 020/019) avec durée ; composition de l'épreuve choisie (partie, items, durée) marquée PROPOSITION ; ligne « Officiel (vérifié le 10/12/2026) » ; règles en une phrase | normal |
| **Épreuve** | une barre : test n/N, item n/N, **temps restant du test** (seul chiffre qui bouge) + jauge fine ; énoncé centré ; 4 choix (touches 1-4) | **aucun** : `.bl-epreuve *` coupe animations et transitions ; aucune couleur de verdict ; le temps passe au laiton sous 15 s, sans clignoter |
| **Débriefing** | score % par test (pas de note globale, jamais /20), brut, temps moyen contre cible (= durée/items), débit, écart avec la dernière blanche du même type ; réponses fausses en < 5 s ; top 3 des pièges ; items ratés (énoncé, ta réponse barrée, bonne réponse, explication, « Pourquoi ? ») | entrée des cartes décalée 110 ms, barres qui se remplissent, compteurs |

## Règles d'interaction (celles du fil 08, rendues visibles)
- Correction **à la fin seulement** ; pas de retour arrière ; confiance non demandée pendant l'épreuve.
- Consigne entre deux tests : 30 s max, compte à rebours, « Commencer le test » la saute ; le chrono du test part au clic.
- Temps écoulé : items restants = « non traités », passage automatique au test suivant.
- Abandon en deux temps (« Abandonner » → « Confirmer l'abandon »), **pas de dialogue du navigateur**.
- **Mode épreuve** : `body[data-epreuve]` masque JARVIS (bouton, dock, sélection) et la télémétrie. Dans l'appli, passer aussi le Shell en `focus` (barre d'onglets et navigation masquées sur iPhone) et ignorer ⌘J.
- Échelon figé pendant l'épreuve ; tirage stratifié, sans répétition, sans item « incertain » (règles du JSON).

## Journal
Une `Tentative` par item (contexte `blanc` à ajouter à `Contexte`, ou `mission` + champ `blanc: idEpreuve`), réponse, `tempsMs`, `piege` du leurre choisi, `resultat`. Plus un résumé d'épreuve (score par test, débit, temps moyen) pour la comparaison « dernière fois ». Items ratés → révision espacée J+1 (déjà le comportement du moteur).
Le **tableau de préparation** lit ces tentatives comme les autres : une blanche fait monter la mesure à « solide ».

## Fichiers
`design/playground/screens/Blanche.tsx` (machine d'états `briefing → consigne(t) → item(t,i) → debrief`, chrono par test avec `performance.now()`, mesure du temps **avant** de relancer le compteur), bloc `.bl-` de `stark.css`. Le générateur d'items de la démo n'est pas à reprendre : l'appli tire dans ses banques et générateurs selon la composition.
