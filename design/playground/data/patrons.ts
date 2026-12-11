// Catalogue des patrons : chaque type d'étape et chaque format du schéma eopn-contenu/1,
// avec son rendu Stark et la raison pédagogique. « jouable » = démontré dans la maquette.

export interface Patron {
  code: string;
  rendu: string;
  pourquoi: string;
  ref?: string;
  jouable?: string;
}

export const ETAPES: Patron[] = [
  { code: 'texte', rendu: '80 mots au plus par écran. Les termes du glossaire sont soulignés : un toucher projette leur définition depuis le mot.', pourquoi: 'Découper en segments courts allège la charge de lecture.', ref: 'Mayer, segmentation' },
  { code: 'predis', rendu: 'Question posée avant l’explication, choix en grand. La révélation se déplie sous ta réponse et nomme ton erreur.', pourquoi: 'Se tromper avant d’apprendre améliore la mémorisation de la correction.', ref: 'Kornell, Hays et Bjork, 2009', jouable: 'Leçon, étape 1' },
  { code: 'exemple', rendu: 'Calcul résolu dont chaque ligne se trace au toucher. Au fil des exemples, les dernières lignes restent vides : c’est toi qui les écris.', pourquoi: 'Exemple résolu, puis estompé : on passe de l’observation à la production.', ref: 'Renkl et Atkinson, 2003' },
  { code: 'widget', rendu: 'L’objet réel à manipuler (éclaté 3D, bouton rotatif, curseur), avec une mission concrète. Réussir déclenche un verrouillage.', pourquoi: 'Agir sur la cause et voir l’effet construit un modèle mental, là où une définition s’oublie.', jouable: 'Leçon, étapes 2 et 3' },
  { code: 'image', rendu: 'Photo détourée du Hangar V4 : repères à toucher, bulle reliée par un filet, visite guidée qui zoome d’un repère à l’autre.', pourquoi: 'Le mot posé sur la pièce exacte : signalisation et double codage.', ref: 'Mayer ; Paivio' },
  { code: 'comparaison', rendu: 'Deux objets côte à côte, mêmes axes. Les différences s’allument une à une, le reste s’estompe. Ex. : souris mobiles du 2000-5F contre fixes du 2000D.', pourquoi: 'Comparer des cas proches fait voir ce qui compte vraiment.', ref: 'Schwartz et Bransford, 1998' },
  { code: 'chronologie', rendu: 'Frise à l’échelle réelle du temps qu’on fait défiler ; chaque événement se projette au passage du curseur.', pourquoi: 'Les écarts de durée deviennent visibles : on retient l’ordre et la distance.' },
  { code: 'carte', rendu: 'La carte Lambert-93 de l’appli en lumière : bases qui s’allument, route tracée avec cap et distance.', pourquoi: 'Ancrer chaque base et chaque escadron dans l’espace.' },
  { code: 'check', rendu: 'Un item de banque joué dans la leçon : réponse, confiance, puis verdict.', pourquoi: 'Se tester fixe mieux que relire.', ref: 'Roediger et Karpicke, 2006', jouable: 'Leçon, étape 4' },
  { code: 'piege', rendu: 'Encadré « Piège » au laiton : l’erreur classique montrée en situation, puis corrigée.', pourquoi: 'Nommer l’erreur fréquente évite de la refaire le jour du test.', jouable: 'Leçon, étape 2' },
  { code: 'cartes-memoire', rendu: 'Carte qui se retourne en 3D. Tu dis « je savais » ou « je ne savais pas », et ta réponse alimente la révision.', pourquoi: 'Récupération active et auto-évaluation honnête.' },
  { code: 'resume', rendu: 'Trois à cinq règles numérotées, avec la source. Bilan des rappels et dates des prochaines révisions.', pourquoi: 'Consolider, puis espacer les rappels dans le temps.', ref: 'Cepeda et al., 2006', jouable: 'Leçon, étape 5' },
];

export const FORMATS: Patron[] = [
  { code: 'qcm', rendu: 'Choix en grand, réponse en un toucher, puis confiance. Le leurre choisi affiche son « pourquoi » et son étiquette de piège.', pourquoi: 'Chaque leurre est une erreur classique : la correction vise ton erreur, pas une généralité.', jouable: 'Leçon, étape 4' },
  { code: 'multi', rendu: 'Cases qui se verrouillent une à une, puis Valider. Correction case par case.', pourquoi: 'Évite le « tout ou rien » : on voit précisément ce qui manquait.' },
  { code: 'vrai-faux', rendu: 'Deux grands boutons. La justification s’affiche toujours, même quand c’est juste.', pourquoi: 'Une bonne réponse au hasard ne doit pas passer pour une connaissance.' },
  { code: 'nombre', rendu: 'Pavé de saisie pour le calcul, curseur gradué pour l’estimation. La correction trace l’écart sur la règle, avec la zone de tolérance.', pourquoi: 'Voir l’écart, pas seulement « faux », calibre l’ordre de grandeur.', jouable: 'Exercices, Estime' },
  { code: 'trous', rendu: 'Texte à cases, chiffres en Plex Mono ; les choix s’affichent en puces sous le trou actif.', pourquoi: 'Rappel ciblé d’un terme ou d’un chiffre dans son contexte.' },
  { code: 'erreur', rendu: 'Phrase ou calcul découpé en segments. Toucher le segment fautif le barre au laiton, puis la correction se projette.', pourquoi: 'Repérer l’erreur, c’est ce qu’on attend d’un pilote qui vérifie.' },
  { code: 'reperer', rendu: 'Toucher un point de l’image. Un réticule verrouille la vraie cible, le rayon de tolérance s’affiche.', pourquoi: 'Même geste que la carte : une seule grammaire à apprendre.' },
  { code: 'association', rendu: 'Deux colonnes et des fils de lumière tirés d’un nœud à l’autre. À la correction, fils verts ou rouges, et bon fil en pointillé.', pourquoi: 'On relie des faits entre eux, comme à l’entretien (escadron, base, avion, mission).', jouable: 'Exercices, Relie' },
  { code: 'ordre', rendu: 'Cartes glissées sur un rail gradué. À la correction, chaque carte glisse à sa vraie place.', pourquoi: 'Procédures et chronologies : l’ordre est le savoir.' },
  { code: 'carte', rendu: 'Placer : poser une croix, la corriger, verrouiller. Réticule sur la vraie base et distance tracée en km.', pourquoi: 'L’écart en kilomètres dit si tu es loin ou presque juste.', jouable: 'Exercices, Pose la base' },
  { code: 'lecture', rendu: 'Texte à gauche, questions à droite. Le passage qui justifie la réponse s’allume à la correction.', pourquoi: 'Apprendre à justifier par le texte : format de l’anglais au test.' },
  { code: 'oral', rendu: 'Préparation chronométrée, prise de parole, puis auto-évaluation sur critères. Pas de réponse modèle à recopier.', pourquoi: 'L’entretien se prépare en parlant, pas en lisant.' },
];

export const REGLES: { titre: string; texte: string }[] = [
  { titre: 'Même objet, deux modes', texte: 'La bascule Découvrir / S’entraîner garde l’objet à l’écran (le même altimètre, le même avion) : on passe de comprendre à prouver sans changer de contexte.' },
  { titre: 'Confiance avant correction', texte: 'Sûr, hésitant ou au hasard, en un toucher. Une erreur « sûr » est corrigée en priorité : ce sont les erreurs les mieux retenues une fois corrigées (Butterfield et Metcalfe, 2001).' },
  { titre: 'Verdict dans un ordre fixe', texte: 'Verdict, bonne réponse, écart, pourquoi en deux phrases, source, puis deux actions au plus. Toujours au même endroit.' },
  { titre: '« Proche » est calculé', texte: 'Le moteur stocke juste ou faux, plus l’écart. Proche = écart entre une et deux fois la tolérance, calculé à l’affichage.' },
  { titre: 'Le chrono fait taire le système', texte: 'Pendant l’effort chronométré : 90 ms au plus, pas de balayage, pas de son décoratif. Seuls « juste » et « faux » sonnent, si le son est activé.' },
  { titre: 'Aucun fait sans statut', texte: 'Officiel, constructeur, secondaire, incertain ou calculé, avec la source et la date. Un fait incertain ne sert jamais de bonne réponse.' },
];
