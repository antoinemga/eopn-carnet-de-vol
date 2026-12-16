# S-4 · 2. JARVIS 2 (pour le fil 05)

Maquette : bouton JARVIS en tête (⌘J) sur toutes les planches ; réponse sourcée sur **02 · Hangar** ; « Pourquoi ? » sur **05 · S'entraîner** (pose la base loin de la cible, verrouille, puis « Pourquoi ? »).
Point de départ : le panneau de main (`src/jarvis/Jarvis.tsx`, 2429f88) a déjà le fond (Worker, corpus, citations `[id]`, dictée, voix). JARVIS 2 change **la forme et la présence**, pas le branchement.

## Fichiers
| design/stark/components | Rôle |
|---|---|
| `JarvisDock.tsx` | Panneau **non modal** ancré à droite (feuille du bas ≤ 820 px) : remplace `.jv-fond` + `.jv` |
| `JarvisCore.tsx` | L'instrument d'état (8 états, voir plus bas), aussi dans le bouton d'en-tête `.jv-b2` |
| `JarvisReponse.tsx` | `analyserReponse()` (pur, 3 tests) + rendu phrase par phrase, pastilles numérotées, liste de sources dépliable, lecture surlignée |
| `JarvisBus.ts` | `demanderJarvis({ question, sujet?, faits?, envoyer? })` : n'importe quel écran ouvre JARVIS sans faire remonter de props |
| `Pourquoi.tsx` | Bouton « Pourquoi ? » sous une correction |
| `JarvisSelection.tsx` | Texte sélectionné (3 à 240 car.) → puce « Demander à JARVIS » |
| CSS | blocs `.jc*`, `.jd*`, `.jr*`, `.jv-pq`, `.jsel` de `stark.css` (préfixes libres dans src/) |

## 1. Panneau ancré, pas une modale
L'écran reste lisible et cliquable à côté : on lit la fiche **et** la réponse. Échap ou ⌘J ferment. Aucun historique : fermer efface.
Après l'envoi, « Ce que je vois » se replie en une ligne de pastilles (« Revoir les faits »), les raccourcis se cachent, la réponse vient à l'écran (`scrollIntoView`).

## 2. États (un seul instrument, pas de mascotte)
| État du dock | Correspond dans main à | Libellé | Mouvement |
|---|---|---|---|
| `veille` | `repos` | EN VEILLE | immobile |
| `ecoute` | frappe dans la zone | À L'ÉCOUTE | anneau intérieur s'allume à chaque frappe (260 ms) |
| `dictee` | `ecoute` (micro) | DICTÉE · JE T'ÉCOUTE | ondes du bouton micro à chaque résultat partiel |
| `analyse` | `attente` | RÉFLEXION | anneau extérieur tourne, **seul état en boucle**, s'arrête à la réponse |
| `reponse` | `ok` | RÉPONSE | verrouillage une fois (420 ms) |
| `lecture` | voix en cours | LECTURE À VOIX HAUTE | anneau médian défile pendant la lecture |
| `erreur` | `erreur` | INJOIGNABLE | rouge, immobile |
| `horsligne` | pas de réglages | VIA CLAUDE | segments pointillés |

**Réflexion en deux étapes réelles** (jamais de fausse progression) : « ✓ Corpus vérifié : n fiches transmises avec leur source » (déjà calculé : `nFiches`), puis « › Rédaction, chaque phrase rattachée à un fait » + barres de balayage.

## 3. Réponse sourcée
- `analyserReponse(texte, faits)` découpe en phrases et lit `[id]` **et** `[id1, id2]` (format de `REGLES_INTEGRE`).
- Pastilles **numérotées** (1, 2…) à la fin de la phrase, couleur du statut (officiel vert, constructeur acier, secondaire laiton, incertain rouge pointillé) : on lit le texte d'un trait. Elles remplacent les liens au nom d'éditeur insérés dans la phrase.
- Phrase sans source (> 6 mots, pas une question) ou marquée « (hors fiches, à vérifier) » : **soulignée en pointillé**, et compte sous la réponse (« 2 phrases sans source : à vérifier »). Id inconnu : retiré et compté.
- Liste des sources numérotée sous la réponse ; une pastille ou une ligne déplie : citation du fait, statut, « Ouvrir la source ↗ ».
- **Branchement** : un `FaitJarvis` par source citable → `{ id: source.id, texte: fiche.texte, statut: fiche.statut, source: { titre, editeur, date: publie, url } }`, à partir des fiches renvoyées par `construireSysteme` + des faits de l'écran.
- Apparition phrase par phrase (≤ 1,2 s en tout, flou → net) ; un clic montre tout ; `prefers-reduced-motion` : immédiat.

## 4. Dictée et voix
- Micro dans le coin de la zone de saisie ; le texte arrive dans la zone, **rien ne part sans Entrée** (corriger une dictée ratée). Infobulle honnête : « le son est traité par Google (Chrome) ou Apple (Safari) ». Erreurs en clair : micro refusé, rien entendu.
- « Écouter » sous chaque réponse : une phrase par énoncé de synthèse, **la phrase lue est surlignée** ; « Arrêter la lecture ». Garder la préférence « lire automatiquement » de main, coupée par défaut. Citations et marques retirées du texte lu.

## 5. « Pourquoi ? » sous une correction
- Sous chaque correction fausse ou proche, à côté de « Suivant » : `<Pourquoi sujet question faits />`.
- Faits envoyés = ceux **de l'item**, pas de la page : consigne, réponse donnée, bonne réponse, écart, explication de la banque, piège (`Tentative.piege`), avec leur source. `envoyer: true` : la réponse part tout de suite (geste sans ambiguïté).
- Jamais pendant un chrono (`.chrono .jv-pq { display: none }`) ; en épreuve blanche, seulement au débriefing, sur chaque ligne fausse.
- Même bus pour le « ? » des jauges de préparation et pour la sélection de texte.

## Accessibilité, mobile
`role="complementary"`, état annoncé (`aria-live`), boutons étiquetés ; Échap ferme ; focus dans la zone à l'ouverture. Mobile : feuille du bas au-dessus de la barre d'onglets, 78 vh max, fond opaque (corrigé : le fond translucide laissait passer la page). Vérifié : scrollWidth = 390, aucune erreur console.
