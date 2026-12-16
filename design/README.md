# Système de design « Stark » (révision S-3)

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

## Révision S-3 : démarrage, transitions, Hangar, Escadrons (12/12/2026)

Demande d'Antoine : un démarrage bien plus impressionnant, une transition entre chaque menu, des images d'avions qui mettent en valeur les points importants, un menu Escadres et escadrons aussi central que le Hangar. La clarté reste prioritaire. Tout est jouable dans la maquette (planches 00, 02, 03).

### 1. Mise en route (`stark/components/PreVol.tsx`, rétrocompatible)

- Même API qu'en S-2 (`lignes`, `titre`), plus deux props facultatives : `carte` (`{ viewBox, path, points }`, la France et les bases de `src/geo/carte-data.ts`) et `force` (`'longue' | 'courte'`, pour le bouton « Rejouer »).
- Un seul instrument se construit : grille qui se révèle, cadre à équerres, 72 graduations, rose des caps qui se pose avec un léger dépassement, autotest de l'aiguille, un arc de jauge par ligne de check-list (état **réel**, comme `PreVolEtat.tsx`), balayage radar unique, carte de France et bases qui s'allument (version longue), relevés aux 4 coins dont la vraie date et l'heure. Puis « PRÊT » et ouverture en iris (masque radial, 550 ms).
- Version longue (3,5 s) au premier lancement du jour (`localStorage eopn.stark.prevol.jour`), courte (1,25 s) ensuite, aucune si `prefers-reduced-motion` ou déjà vue dans la session (`sessionStorage eopn.stark.prevol`). Toute touche ou tout appui saute directement à l'iris.
- Sur ordinateur (≥ 900 px), les lignes de check-list deviennent des légendes en orbite autour de l'instrument ; au téléphone, liste sous l'instrument et 2 coins seulement.
- Ne jamais la jouer avant un exercice chronométré : la lancer au démarrage de l'appli, pas à l'ouverture d'une épreuve.

### 2. Transitions entre menus (`stark/components/TransitionPlanche.tsx`)

- `<TransitionPlanche cle={route} rang={indexDuMenu}>` enveloppe le contenu principal. Le sens (avant ou arrière) vient de l'ordre des menus : la planche se dévoile par un balayage (`clip-path`, 420 ms) suivi d'un trait laiton, puis ses blocs montent en cascade (380 ms, décalages 40/80/120 ms). Total sous 600 ms, aucune saisie bloquée.
- `<DecodeTexte texte={titre} />` : le titre de bandeau se « décode » (caractères qui se fixent, 320 ms). Titres seulement, jamais une donnée, jamais une consigne. `aria-label` porte le texte final.
- Coupé par `prefers-reduced-motion` et pendant le chrono (`.chrono`).

### 3. Hangar : la planche technique (`playground/screens/Hangar.tsx`, démontré sur le Rafale B)

Constat sur l'appli : détourages approximatifs, angles de trois quarts ou flous, une photo de KC-130J qui montre un tuyau au sol. Réponse : l'avion n'est plus une photo détourée mais **un plan trois vues à l'échelle** (dessin sous licence libre, vectorisé), et les photos passent en photothèque.

- Vues profil / dessus / face (touches 1, 2, 3), passage d'une vue à l'autre par un balayage de scanner. Le trait est un masque (`mask-image`) teinté par la couleur holo : lisible de jour comme de nuit.
- Repères numérotés posés à la main sur chaque vue. Toucher un repère : la caméra s'approche (zoom 640 ms), la fiche s'ouvre à droite (explication, termes, source, photos liées), flèches pour enchaîner, Échap pour revenir. « L'essentiel » ne montre que les repères marqués `essentiel`. Puces de famille (motorisation, voilure, capteurs, ravitaillement, cabine, train).
- Cotes tirées de la fiche (longueur, envergure, hauteur), avec la pastille de statut. Contrôle d'échelle fait : 89,28 px/m, hauteur mesurée 5,25 m pour 5,3 m sur la fiche, envergure 10,91 m pour 10,90 m.
- Fiche express : 6 chiffres, une pastille de statut par chiffre ; un écart entre sources s'ouvre par le bouton « note » (pas de survol : inutilisable au doigt).
- S'entraîner : 6 pointages (« touche l'entrée d'air »…), tolérance 6 % de la largeur, confiance puis verdict, débriefing.
- Format de données convenu avec le fil Hangar (schéma Plateforme `04714a6`) : `vues[{ id, type, titre, image, detoure, reperes }]` et, par repère, `essentiel` et `cadre {x, y, l, h}`. Ajouts demandés : `echelle` (px/m) par planche, `famille` par repère (la maquette utilise aussi `train`). Planches : SVG nettoyé (`currentColor`, une vue par fichier, marge 4 %, sans texte) ou PNG 2 400 px noir sur transparent. Photos : 3:2, ≥ 2 400 px, vol ou détail, jamais détourées.
- Fichiers de démonstration : `playground/public/plans/rafale-b-{profil,dessus,face}.png` (d'après « Dassault Rafale 3-view line drawing », Kaboldy, Wikimedia Commons, CC BY-SA 3.0, crédit dans le cartouche) et deux photos US Air Force du domaine public (`playground/public/photos/`).
- Ordre de passage proposé au fil Hangar : chasse (Rafale C/B, 2000D, 2000-5F), puis transport et ravitaillement (A400M, A330 MRTT, C-130J/KC-130J, C-130H). Plans libres déjà repérés : KC-130J et C-130H (Jetijones, CC BY 3.0), C-130J (Marek Cel, CC0), A330-200 (Julien.scavini, CC BY-SA 3.0, sans perche ni nacelles MRTT), Mirage 2000C (Henrickson, GFDL / CC BY-SA), A400M (Six Plus by Libé, CC BY-SA 4.0).

### 4. Escadres et escadrons (`playground/screens/Escadrons.tsx`)

Données : `content/escadrons/unites.json` du fil Escadres (61 unités : escadres, escadrons, escadrilles, jalons, devises, état). Le design n'ajoute aucun fait.

- **Découvrir, carte des bases** (projeter, verrouiller). Chaque base porte le nombre de ses unités ; filtre par type ; toucher une base la verrouille (réticule, nom) et déroule ses unités. Bases hors métropole en puces (`src/geo/bases-outre.ts`). Bascule « unités en sommeil » (masquées par défaut, en pointillé, avec leur date de fin).
- **Découvrir, organigramme** (éclater). Les escadres en cartes, plus une case « Sans escadre · rattachées à leur base ». Toucher une escadre : le tronc descend, la barre s'ouvre, les escadrons tombent un par un (90 ms d'écart) ; toucher un escadron déroule ses escadrilles. Une escadrille `incertain` porte « à vérifier ».
- **Fiche « Lire le nom »**, construite sur les champs, jamais devinée depuis le texte : `EC¹ 2² /4³ La Fayette⁴`. Sigle développé seulement s'il est sourcé (EC, ECE, ET, ERVTS, EH, ED) ; GC et RC = désignation de tradition, exception ; autres sigles non développés. `/m` renvoie à l'escadre `parent` ; sans `parent`, la fiche dit que le numéro est d'origine et que l'unité est rattachée à sa base. Sans `numero` (CFAMI 5/312, ET 60), rien n'est décomposé. Puis base, appareils (lien `#hangar?appareil=`), mission, devise, escadrilles (toucher = héritage), jalons en frise, unités sœurs.
- **S'entraîner, « Qui suis-je ? »** (spec `esc-qui-suis-je` du fil Escadres) : jusqu'à 5 indices du plus rare au plus évident (escadrille et héritage, jalon ancien, jalon récent ou repère, base et appareils, numéro) ; un indice qui contient un mot du nom (racine comprise : « Cigogne » pour Cigognes) est écarté, pas masqué ; 4 choix dont 3 du même type ; points = indices restants + 1. La maquette garde une seule réponse ; l'appli suivra la règle de la spec (une erreur ouvre l'indice suivant, deux = perdu).
- **S'entraîner, « Où est-elle basée ? »** : carte sans nom, toucher la base (au doigt, la plus proche à moins de 80 km) ; correction par trait et distance en km.
- **S'entraîner, « Reconstitue l'escadre »** (spec `esc-organigramme`, mode reconstituer) : escadrons actifs numérotés en jetons, colonnes = escadres actives + « sans escadre » ; toucher un jeton puis une colonne (au doigt comme à la souris, pas de glisser obligatoire) ; confiance, puis chaque jeton mal rangé indique sa vraie escadre. Deux familles : chasse ; transport et ravitaillement. Au téléphone, la réserve de jetons reste collée en haut.
- Pas d'insigne en image (droits non vérifiés), pas de cocarde. En attente du fil Escadres : glossaire sourcé des autres sigles ; frise « qui a volé sur quoi » impossible tant que les appareils successifs ne sont pas structurés ; curseur du temps 2022 → aujourd'hui (spec `esc-frise`, vue Découverte) à faire quand Plateforme l'intègre.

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


## Révision S-4 (15-16/12/2026) : « passer un cap »
Plan du fil Plateforme : `/mnt/project-files/plateforme/sprint-cap/plan.md`. Une spec par morceau, dans l'ordre d'intégration :
1. `specs/S-4-1-preparation.md` : tableau de préparation (planche 09), calcul pur `stark/preparation.ts` + tests.
2. `specs/S-4-2-jarvis.md` : JARVIS 2 (dock non modal, états, réponse sourcée, dictée, lecture, « Pourquoi ? »).
3. `specs/S-4-3-epreuve-blanche.md` : épreuve blanche (planche 10), d'après la composition du fil 08.
4. `specs/S-4-4-epreuves-et-decouvrir.md` : planche Épreuves à sélecteur (11) et carte du contenu (12).
Aussi : planche 08 « Poste » (briefing par règles fixes, pupitre vivant), micro-interactions `.press`, `.tilt`, `Readout`, `Telemetrie`.
Tests du design : `npx vitest run --config <config qui inclut design/**/*.test.ts>` (10 tests).
