# Système de design « Stark » (révision S-1)

Livré par le fil Design le 11/12/2026. Ce dossier ne touche ni `src/` ni la racine : le fil Plateforme intègre.

La DA V4 « plan d'ingénieur » reste la base, telle quelle. Stark ajoute :

- **une matière** : la lumière projetée (« holo ») ;
- **cinq gestes** : tracer, projeter, verrouiller, balayer, éclater ;
- **des retours** son et haptique, coupés par défaut ;
- **neuf composants** ;
- **un catalogue de patrons** pour les 12 types d'étape et les 12 formats d'item du schéma `eopn-contenu/1`.

## Lancer la maquette

```
npx vite --config design/vite.config.ts          # développement
npx vite build --config design/vite.config.ts    # sortie dans design/dist/
npx tsc -p design/tsconfig.json --noEmit         # typage
```

La maquette importe en lecture seule `src/theme/global.css`, `src/theme/tokens.ts`, `src/shell/shell.css`, `src/shell/icons.tsx` et `src/geo/carte-data.ts`.

## Ce qu'il faut intégrer, par priorité

1. **`stark/tokens.css`**, après `src/theme/global.css`. Il ne contient que des variables :
   - la couche holo : `--holo`, `--holo-dim`, `--holo-faint`, `--holo-fill`, `--holo-fill-strong`, `--holo-edge`, `--holo-sweep`, `--holo-shadow` ;
   - les 5 durées : `--t-instant` (90 ms), `--t-quick`, `--t-base`, `--t-slow`, `--t-draw` ;
   - les courbes : `--ease`, `--ease-in-out`, `--ease-lock`, `--ease-spring` (`linear()` avec repli) ;
   - l'échelle typographique `--fs-*` et la cible tactile `--hit`.

   Le thème jour redéfinit la couche holo en encre bleue (pas de lumière), sur `:root[data-theme='jour']`, déjà posé par `applyTheme`.
2. **`stark/stark.css`** : les styles des composants. Il réutilise les animations `fadein`, `rise` et autres de `global.css`.
3. **`stark/components/`** : React et TS, sans dépendance autre que React. Point d'entrée : `index.ts`.

   | Composant | Rôle | Schéma |
   |---|---|---|
   | `HoloPanel` | panneau qui se déplie depuis l'objet touché (`from`), tons `holo`, `ok`, `bad`, `accent` | — |
   | `Verdict` | correction dans un ordre fixe : verdict, bonne réponse, écart, pourquoi, source, actions | `issue` juste / proche / faux. « Proche » est calculé (écart ≤ 2 × tolérance), jamais stocké |
   | `ConfidencePicker` | Sûr, Hésitant, Au hasard, déclaré avant la correction (sans raccourci chiffré, réservé aux QCM) | `Tentative.confiance` |
   | `SourceTag` | statut, sources et date | `officiel`, `constructeur`, `secondaire`, `incertain`, plus `calcule`. Reçoit des sources déjà résolues `{titre, editeur, url}` : la résolution des ids du registre reste côté Plateforme |
   | `Stepper` | fil d'une leçon, étapes cliquables une fois franchies, libellé compact sur iPhone | `Lecon.etapes` |
   | `RingGauge` | anneau gradué : mission, progression, score | — |
   | `HoloRange` | curseur gradué façon règle, valeur en Plex Mono au-dessus du pouce | format `nombre` (estimation) |
   | `Reticle` | verrouillage sur une cible, en % du conteneur | formats `carte`, `reperer` |
   | `CommandPalette` | ⌘K / Ctrl K : leçons, exercices, appareils, réglages. Filtre sans accents | — |
4. **`stark/feedback.ts`** : `signal(cue, chrono)`, avec les signaux `tick`, `lock`, `juste`, `faux`, `projeter` et `fin`.
   - Les sons sont synthétisés en Web Audio : aucun fichier.
   - Le réglage est stocké sous `eopn.stark.feedback`. À brancher dans `Reglages` si vous préférez IndexedDB.
   - En mode chrono, seuls `juste` et `faux` passent.
   - Haptique : la Vibration API sur Android. Sur iPhone, l'interrupteur natif `<input type="checkbox" switch>` (iOS 18 et plus) donne une impulsion. C'est une astuce non standard, seulement dans un geste de l'utilisateur, et à tester sur un vrai iPhone.
5. **`stark/motion.ts`** : `useReducedMotion`, `useParallax` (publie `--px` et `--py` ; souris seulement) et `useCountUp`.

Le dossier `playground/` est jetable. On y prend des idées de mise en page :

- l'altimètre éclaté en 3D (`components/Altimeter.tsx`), qui pourrait devenir le widget `alti-eclate` ;
- le bouton rotatif (`Knob.tsx`), pour le widget `alti-calage` ;
- les écrans de leçon et d'exercices.

## Règles (à garder dans le code)

- **R1 · Même objet, deux modes.** La bascule Découvrir / S'entraîner garde l'objet à l'écran.
- **R2 · Confiance avant correction.** Une erreur « sûr » passe en tête des révisions.
- **R3 · Verdict dans un ordre fixe**, au même endroit.
- **R4 · « Proche » est calculé**, jamais stocké : `juste` ≤ tolérance < `proche` ≤ 2 × tolérance < `faux`.
- **R5 · Le chrono fait taire le système.**
  - Ajouter la classe `.chrono` sur le conteneur pendant l'effort.
  - Les animations passent alors à 90 ms et le balayage disparaît.
  - Aucun son décoratif.
- **R6 · Aucun fait sans `SourceTag`.** Un fait `incertain` ne sert jamais de bonne réponse.
- **Interdits** : néon, lueur ou pulsation permanente (rejetés en V2), son ou vibration actifs par défaut, effet sans rôle pédagogique.
- **Accessibilité** : `prefers-reduced-motion` coupe les cinq gestes et la parallaxe ; cibles de 44 px ; focus visible au laiton.

## Patrons : du schéma au rendu

Le détail est dans la planche 03 de la maquette (`playground/data/patrons.ts`). En résumé :

| Étape (Découvrir) | Rendu Stark | Jouable |
|---|---|---|
| `predis` | choix en grand ; la révélation se déplie et nomme l'erreur | leçon, étape 1 |
| `widget` | objet réel manipulable et mission concrète ; verrouillage quand c'est réussi | étapes 2 et 3 |
| `check` | item noté : réponse, confiance, `Verdict` | étape 4 |
| `piege` | encadré laiton dans le panneau | étape 2 |
| `resume` | 3 à 5 règles, source, bilan, prochaines révisions | étape 5 |
| `texte`, `exemple`, `image`, `comparaison`, `chronologie`, `carte`, `cartes-memoire` | spécifiés dans la planche 03 | — |

| Format (S'entraîner) | Rendu Stark | Jouable |
|---|---|---|
| `carte` (placer) | croix à poser et corriger ; confiance, puis verrouiller ; réticule sur la vraie base, écart tracé en km, cercle de tolérance | Exercices, « Pose la base » |
| `association` | fils de lumière d'un nœud à l'autre ; correction en vert ou rouge, bon fil en pointillé | « Relie l'escadron » |
| `nombre` | curseur gradué ; correction tracée sur la règle (écart et zone de tolérance) | « Estime » |
| `qcm` | 2 × 2 grands choix ; le leurre choisi affiche son `pourquoi` | leçon, étape 4 |
| les 8 autres | spécifiés dans la planche 03 | — |

## Contenu de démonstration (sources réellement consultées le 11/12/2026)

- **Altimètre** : FAA, *Pilot's Handbook of Aeronautical Knowledge*, chap. 8 (3 aiguilles, fenêtre de Kollsman, capsules anéroïdes, prise statique).
  - Le calage est calculé avec la formule de l'atmosphère type OACI (`playground/lib/isa.ts`), ce qui donne environ 27 ft par hPa près du sol.
  - L'exemple « terrain à 600 ft, QNH 1021 » est fictif et présenté comme tel.
- **Rafale** : envergure 10,90 m, masse maximale au décollage 24,5 t (page « Specifications » de Dassault Aviation).
- **Escadrons ↔ bases** : *Synthèse AAE 2025*, données au 1er janvier 2025, traditions-air.fr. C'est une source secondaire ; le fil Épreuves doit la confirmer avant usage réel.
- **Bases et distances** : `src/geo/carte-data.ts` du fil Plateforme. Les distances sont calculées sur la carte Lambert-93.
