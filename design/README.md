# Système de design « Stark » (révision S-2)

Livré par le fil Design le 11/12/2026. Ce dossier ne touche ni `src/` ni la racine : le fil Plateforme intègre.

La DA V4 « plan d'ingénieur » reste la base, telle quelle. Stark ajoute :

- **une matière** : la lumière projetée (« holo ») ;
- **cinq gestes** : tracer, projeter, verrouiller, balayer, éclater ;
- **des retours** son et haptique, coupés par défaut ;
- **dix composants** (dont la séquence de pré-vol) et le verrouillage au survol (`.lock-hover`) ;
- **deux instruments vivants** dans la maquette (révision S-2) : un collimateur tête haute pilotable et une table de mission en 3D ;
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
   | `PreVol` | check-list de 4 à 6 lignes au lancement (≈ 1,6 s), une fois par session, sautée en mouvement réduit, interrompue par un toucher. **Les lignes doivent dire l'état réel** (révisions dues, contenu hors ligne, dernière synchro) | — |

   Verrouillage au survol : ajouter la classe `.lock-hover` à une carte cliquable ; quatre crochets se referment dessus à la souris ou au clavier, rien au doigt ni en chrono.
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

## Révision S-2 : Stark dans l'aviation (11/12/2026, soir)

Demande d'Antoine : plus de Stark, plus de dynamisme, et que ces interfaces vivent dans l'univers de l'aviation. Deux instruments, chacun avec un mode Découvrir et un mode S'entraîner.

**Collimateur tête haute (`playground/components/Hud.tsx`, écran Cockpit).** Canvas redessiné à chaque image, simulation hors de React (lue 8 fois par seconde pour les chiffres). Symbologie générique : échelle de tangage par 5°, repère avion, vecteur vitesse décalé de l'incidence, bandes de cap, vitesse et altitude, échelle d'inclinaison, Mach, G, α. Sol quadrillé en perspective qui défile selon cap et vitesse. Lois affichées en direct, toutes standard : taux de virage = 1 091 × tan(inclinaison) / V(kt) ; facteur de charge en palier = 1 / cos(inclinaison) ; vitesse verticale = 101,3 × V × sin(pente) ; Mach en atmosphère type. Modèle simplifié, étiqueté « calculé ».
- Piloter : souris (on pointe le nez), flèches (comme un manche, ↑ = piqué), manche tactile (`Stick.tsx`), manette ; pilote automatique de démonstration après 4 s.
- Découvrir : 9 symboles, chacun s'allume en laiton sur le HUD avec son explication.
- S'entraîner, « lecture flash » : HUD figé 3 s puis éteint (sol compris, l'horizon trahirait la réponse), une question tirée parmi cap, inclinaison, altitude, vitesse ; distracteurs pièges (cap réciproque, côté d'inclinaison inversé), position de la bonne réponse imprévisible ; confiance, verdict, débriefing de calibration.
- Piste pour l'appli : widget `hud` (lecture d'instruments, EOPN-010/011) et générateur « lecture flash ».

**Table de mission (`playground/screens/Mission.tsx`).** Carte Lambert-93 de `src/geo/carte-data.ts` posée en 3D (CSS `preserve-3d`), bases dressées en colonnes de lumière toujours tournées vers l'œil, glisser pour tourner la table. Calculs par `src/geo/nav.ts` (orthodromie, route vraie initiale).
- Planifier : deux bases, la route se trace avec un trait tous les 50 NM, un plot radar la parcourt en temps accéléré ; route vraie, retour, distance, temps de vol selon la vitesse, et la méthode de tête (vitesse ÷ 60 = NM par minute).
- S'entraîner : 6 estimations (route, distance, temps). Pour la route, la table passe à plat et on vise depuis une rose orientée sur le nord **vrai** : l'écart entre le haut de la carte Lambert et le nord vrai (convergence des méridiens, jusqu'à 4-5° en Corse) est calculé et expliqué dans la correction. Tolérances : 10°, 12 % (au moins 15 NM), 2 min.
- Le plot est un symbole radar (losange et vecteur), pas une silhouette d'avion : la règle « vrais avions, jamais de silhouette générique » reste entière.
- Piste pour l'appli : la planche 04 Carte peut reprendre la table telle quelle (mêmes données, même projection).

Tout ce qui bouge sert une lecture : défilement du sol = vitesse et cap, plot = temps de vol, colonnes = sélection. Pas de balayage radar permanent ni de pulsation.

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
