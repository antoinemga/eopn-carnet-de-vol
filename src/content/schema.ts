// Schéma du contenu de la plateforme, version 1 (« eopn-contenu/1 »).
// Source de vérité unique pour les fils qui produisent du contenu (Hangar, Leçons et exercices) et pour l'appli.
// Règle d'or : aucun chiffre, aucun fait sans source ; une valeur inconnue vaut null, jamais une estimation.
// Toute évolution incompatible incrémente CONTENU_VERSION et passe par le fil qui code.

import { z } from 'zod';

export const CONTENU_VERSION = 'eopn-contenu/1';

// ---------- Briques communes ----------

/** Identifiant stable : minuscules, chiffres et tirets, jamais réutilisé pour autre chose. */
export const Id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'id en kebab-case ASCII (ex. mirage-2000d)');
/** Date du calendrier, AAAA-MM-JJ. */
export const Jour = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date AAAA-MM-JJ');
/** Épreuve du référentiel officiel des sélections (EOPN-001 à EOPN-020). */
export const Eopn = z.string().regex(/^EOPN-0(0[1-9]|1\d|20)$/, 'EOPN-001 à EOPN-020');
/** Niveau de difficulté, aligné sur les échelons du moteur. */
export const Niveau = z.number().int().min(1).max(5);

/**
 * Texte enrichi, volontairement minimal : **gras**, *italique*, retour à la ligne,
 * [[terme]] ou [[terme|texte affiché]] pour un lien vers le glossaire.
 * Pas de HTML, pas de lien externe dans le texte : les liens passent par les sources.
 */
export const Texte = z.string().min(1);

/** Fiabilité d'une information. « incertain » s'affiche avec un avertissement et ne sert jamais de bonne réponse. */
export const Statut = z.enum(['officiel', 'constructeur', 'secondaire', 'incertain']);

export const Domaine = z.enum([
  'maths', // calcul mental, problèmes (EOPN-001, 012)
  'raisonnement', // suites, logique, raisonnement verbal et spatial
  'psychotechnique', // attention, mémoire, multitâche, double tâche (CSSA)
  'anglais',
  'instruments', // lecture des cadrans, attitude
  'navigation', // carte, cap, distance, temps, carburant
  'aeronautique', // mécanique du vol, météo, réglementation, principes
  'culture-aae', // histoire, organisation, missions, unités, bases
  'hangar', // appareils de l'AAE
  'oral', // entretien, motivation, jury
  'physique', // épreuves sportives
]);

// ---------- Sources, images, glossaire ----------

export const Source = z.object({
  id: Id,
  titre: z.string().min(1),
  editeur: z.string().min(1), // ex. « Ministère des Armées, Sirpa Air »
  url: z.url().nullable(), // null pour un document papier
  type: z.enum(['primaire', 'secondaire']), // primaire : État, constructeur ; secondaire : presse, encyclopédie, préparateur
  publie: Jour.nullable(), // date de publication si connue
  consulte: Jour, // date de consultation par le fil
  note: z.string().optional(), // ex. « page 2 », « onglet Tests », « archive web »
});

/** Référence à une ou plusieurs sources du registre. */
export const Refs = z.array(Id).min(1);

export const Image = z.object({
  fichier: z.string().regex(/^assets\/[a-z0-9-/]+\.(webp|jpg|png|svg)$/, 'chemin sous content/<fil>/assets/'),
  alt: z.string().min(1), // description pour lecteur d'écran
  legende: z.string().optional(),
  auteur: z.string().min(1),
  licence: z.string().min(1), // ex. « CC BY-SA 4.0 », « Domaine public (US Air Force) »
  url: z.url(), // page Commons ou DVIDS de l'image
  largeur: z.number().int().positive(),
  hauteur: z.number().int().positive(),
});

export const Terme = z.object({
  id: Id,
  terme: z.string().min(1),
  definition: Texte, // une ou deux phrases simples
  utile: Texte.optional(), // pourquoi c'est utile de le savoir (vol, sélection)
  image: Image.optional(),
  sources: Refs,
});

// ---------- Valeur sourcée ----------

export const Unite = z.enum([
  'm', 'km', 'NM', 'ft', 'kg', 't', 'kN', 'daN', 'L', 'kt', 'km/h', 'Mach', 'ft/min', 'min', 'h', '%', '°', 'personnes', 'unités', 'ans', 'kW', 'shp', 'm³',
]);

export const Valeur = z
  .object({
    valeur: z.union([z.number(), z.string().min(1)]).nullable(), // null = inconnu, jamais inventé
    unite: Unite.optional(),
    precision: z.enum(['exacte', 'environ', 'plus-de', 'moins-de', 'jusqua']).default('exacte'),
    statut: Statut,
    sources: z.array(Id), // vide seulement si valeur = null
    date: Jour.optional(), // date de validité (ex. effectif au 31/12/2025)
    note: z.string().optional(),
  })
  .refine((v) => v.valeur === null || v.sources.length > 0, { message: 'une valeur non nulle exige au moins une source' });

// ---------- Bases et unités ----------

/** Unité navigante (escadron, escadre…). Les bases reprennent les id de l'appli (ba118…). */
export const Unite_ = z.object({
  id: Id, // ex. ec-1-4-gascogne
  designation: z.string().min(1), // ex. « EC 1/4 Gascogne »
  type: z.enum(['chasse', 'transport', 'ravitaillement', 'helicoptere', 'drone', 'renseignement', 'formation', 'autre']),
  base: z.string().regex(/^ba\d{3}$|^[a-z0-9-]+$/), // id d'une base de content/bases ou de l'appli
  appareils: z.array(Id), // id de fiches du Hangar
  missions: z.array(Texte),
  depuis: Valeur.optional(),
  traditions: Texte.optional(),
  // Ajouts du 12/12 pour le menu Escadres et escadrons (facultatifs, compatibles avec eopn-contenu/1)
  etat: z.enum(['actif', 'en-sommeil', 'dissous']).optional(), // absent = actif ; seules les unités actives vont sur la carte
  fin: Jour.optional(), // date de mise en sommeil ou de dissolution
  rang: z.enum(['escadre', 'escadron', 'groupement', 'autre']).optional(), // place dans l'organisation
  parent: Id.optional(), // id de l'escadre ou du commandement de rattachement (présent dans unites.json)
  numero: z.string().regex(/^\d+\/\d+$/).optional(), // ex. « 1/4 » : escadron 1 de la 4e escadre
  nomTradition: z.string().min(1).optional(), // ex. « Gascogne »
  escadrilles: z
    .array(z.object({ id: Id, nom: z.string().min(1), heritage: Texte.optional(), statut: Statut, sources: Refs }))
    .optional(), // escadrilles et leurs traditions (ex. SPA 124)
  jalons: z
    .array(z.object({ date: z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/, 'AAAA, AAAA-MM ou AAAA-MM-JJ'), texte: Texte, statut: Statut, sources: Refs }))
    .optional(), // création, dissolution, déménagement, changement d'appareil, opérations
  devise: z.object({ texte: z.string().min(1), statut: Statut, sources: Refs }).optional(),
  insigne: Image.optional(), // licence libre vérifiée ; jamais de signe officiel de l'État
  photos: z.array(Image).optional(),
  reperes: z.array(z.string().min(1)).max(5).optional(), // moyens mnémotechniques ou faits clés, une ligne chacun
  statut: Statut,
  sources: Refs,
  verifie: Jour,
});

// ---------- Hangar ----------

export const Repere = z.object({
  id: Id,
  nom: z.string().min(1),
  x: z.number().min(0).max(1), // position relative sur l'image de profil
  y: z.number().min(0).max(1),
  court: z.string().min(1), // une ligne
  explication: Texte,
  termes: z.array(Id).default([]),
  sources: Refs,
  essentiel: z.boolean().optional(), // 4 à 6 par vue, montrés d'abord ; les autres à la demande
  cadre: z
    .object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), l: z.number().gt(0).max(1), h: z.number().gt(0).max(1) })
    .refine((c) => c.x + c.l <= 1.0001 && c.y + c.h <= 1.0001, { message: 'le cadre doit rester dans l’image' })
    .optional(), // zone relative de l'image sur laquelle la vue zoome quand on touche le repère
  famille: z.enum(['motorisation', 'voilure', 'capteurs', 'emports', 'ravitaillement', 'cabine']).optional(), // filtres
});

/** Une vue d'appareil (ajout du 12/12). La première est le profil ; photo et reperes de la fiche restent le profil de référence. */
export const Vue = z.object({
  id: Id,
  type: z.enum(['profil', 'dessus', 'avant', 'trois-quarts', 'vol', 'detail']),
  titre: z.string().min(1),
  image: Image,
  detoure: z.boolean(), // false : photo plein cadre (vol, gros plan) ; true : planche en trait sur fond transparent
  echelle: z.number().positive().optional(), // pixels par mètre dans la largeur native (cotes, contrôle avec les specs)
  repere: Id.optional(), // gros plan lié à un repère de la vue profil (ex. les souris)
  reperes: z.array(Repere).default([]),
});

export const Appareil = z.object({
  contenu: z.literal(CONTENU_VERSION),
  id: Id, // ex. rafale-c, mirage-2000d, h225m-caracal
  nom: z.string().min(1),
  nomCourt: z.string().min(1),
  famille: z.enum(['combat', 'transport', 'ravitaillement', 'renseignement', 'helicoptere', 'drone', 'formation', 'liaison']),
  constructeur: z.string().min(1),
  pays: z.string().min(1),
  enService: z.boolean(), // false pour un appareil retiré (Hangar des anciens)
  service: z.object({
    depuis: Valeur,
    retrait: Valeur.optional(),
    effectif: Valeur,
    unites: z.array(Id), // id d'unités (content/unites)
    remarques: Texte.optional(),
  }),
  resume: Texte, // 2 ou 3 phrases simples
  roles: z.array(z.string().min(1)).min(1),
  /** Clés de specs communes à toute la flotte, pour comparer et générer des exercices ; d'autres clés restent permises. */
  specs: z.record(z.string(), Valeur.and(z.object({ libelle: z.string().min(1) }))),
  sections: z.array(
    z.object({
      titre: z.string().min(1),
      blocs: z.array(z.object({ texte: Texte, termes: z.array(Id).default([]), sources: Refs })).min(1),
    }),
  ),
  differences: z
    .array(z.object({ avec: Id, sujet: z.string().min(1), ici: Texte, laBas: Texte, pourquoi: Texte, sources: Refs }))
    .default([]),
  reperes: z.array(Repere).default([]),
  anecdotes: z.array(z.object({ texte: Texte, sources: Refs })).default([]),
  /** Ajout du 15/12 : faits d'entretien, une phrase récitable en 10 s chacun. */
  entretien: z
    .array(
      z.object({
        texte: Texte,
        type: z.enum(['role', 'unites', 'chiffre', 'actualite', 'histoire']),
        statut: Statut,
        sources: Refs,
        date: Jour.optional(),
      }),
    )
    .default([]),
  photo: Image,
  photos: z.array(Image).default([]),
  vues: z.array(Vue).optional(), // ajout du 12/12 : plusieurs angles, la première est le profil
  verifie: z.object({ date: Jour, par: z.string().min(1), pointsOuverts: z.array(z.string()).default([]) }),
});

/** Clés de specs recommandées (mêmes unités pour toute la flotte). */
export const SPECS_COMMUNES: Record<string, { libelle: string; unite: z.infer<typeof Unite> }> = {
  envergure: { libelle: 'Envergure', unite: 'm' },
  longueur: { libelle: 'Longueur', unite: 'm' },
  hauteur: { libelle: 'Hauteur', unite: 'm' },
  masseVide: { libelle: 'Masse à vide', unite: 'kg' },
  masseMax: { libelle: 'Masse maximale au décollage', unite: 'kg' },
  vitesseMax: { libelle: 'Vitesse maximale', unite: 'km/h' },
  machMax: { libelle: 'Vitesse maximale', unite: 'Mach' },
  plafond: { libelle: 'Plafond', unite: 'ft' },
  distanceFranchissable: { libelle: 'Distance franchissable', unite: 'km' },
  rayonAction: { libelle: "Rayon d'action", unite: 'km' },
  pousseeUnitaire: { libelle: 'Poussée par moteur', unite: 'kN' },
  moteurs: { libelle: 'Nombre de moteurs', unite: 'unités' },
  equipage: { libelle: 'Équipage', unite: 'personnes' },
  charge: { libelle: 'Charge utile', unite: 'kg' },
};

// ---------- Leçons (mode Découvrir) ----------

const EtapeBase = { id: Id.optional(), sources: z.array(Id).default([]) };

/** Une leçon est une suite d'étapes typées, jouées une à une. */
export const Etape = z.discriminatedUnion('type', [
  z.object({ type: z.literal('texte'), texte: Texte, ...EtapeBase }),
  /** Question posée AVANT l'explication : on s'engage, la réponse n'est pas notée. */
  z.object({
    type: z.literal('predis'),
    question: Texte,
    choix: z.array(z.string().min(1)).min(2).max(5).optional(), // sans choix : réponse libre en une ligne
    revelation: Texte, // ce qui se passe vraiment, affiché ensuite
    ...EtapeBase,
  }),
  /** Exemple résolu pas à pas : chaque étape se dévoile au toucher. */
  z.object({
    type: z.literal('exemple'),
    enonce: Texte,
    etapes: z.array(z.object({ texte: Texte, resultat: z.string().optional() })).min(1),
    ...EtapeBase,
  }),
  /** Composant interactif de l'appli piloté par des paramètres (horizon, cockpit, carte, hangar, futur composant). */
  z.object({ type: z.literal('widget'), widget: z.string().min(1), params: z.record(z.string(), z.unknown()).default({}), consigne: Texte, ...EtapeBase }),
  /** Image annotée : repères à toucher. */
  z.object({ type: z.literal('image'), image: Image, reperes: z.array(Repere).default([]), ...EtapeBase }),
  z.object({
    type: z.literal('comparaison'),
    titre: z.string().min(1),
    colonnes: z.array(z.string().min(1)).min(2),
    lignes: z.array(z.object({ libelle: z.string().min(1), cellules: z.array(z.string()) })).min(1),
    ...EtapeBase,
  }),
  z.object({
    type: z.literal('chronologie'),
    evenements: z.array(z.object({ date: z.string().min(4), titre: z.string().min(1), texte: Texte.optional(), sources: Refs })).min(2),
    ...EtapeBase,
  }),
  /** Carte de France de l'appli, bases ou route mises en avant (id de bases de l'appli : ba118…). */
  z.object({ type: z.literal('carte'), bases: z.array(z.string()).default([]), route: z.tuple([z.string(), z.string()]).optional(), legende: Texte, ...EtapeBase }),
  /** Item de banque joué dans la leçon, noté. */
  z.object({ type: z.literal('check'), item: Id, ...EtapeBase }),
  z.object({ type: z.literal('piege'), texte: Texte, ...EtapeBase }),
  z.object({ type: z.literal('cartes-memoire'), cartes: z.array(z.object({ recto: Texte, verso: Texte })).min(2), ...EtapeBase }),
  z.object({ type: z.literal('resume'), points: z.array(Texte).min(1).max(5), ...EtapeBase }),
]);

const Verifie = z.object({ date: Jour, par: z.string().min(1), pointsOuverts: z.array(z.string()).default([]) });

export const Lecon = z.object({
  contenu: z.literal(CONTENU_VERSION),
  id: Id,
  titre: z.string().min(1),
  domaine: Domaine,
  eopn: z.array(Eopn).min(1),
  niveau: Niveau,
  dureeMin: z.number().int().min(1).max(30),
  objectifs: z.array(z.string().min(1)).min(1).max(4), // « À la fin, tu sais… »
  prerequis: z.array(Id).default([]), // autres leçons
  etapes: z.array(Etape).min(1),
  competences: z.array(Id).default([]), // à pratiquer ensuite en S'entraîner
  verifie: Verifie,
});

// ---------- Exercices (mode S'entraîner) ----------

/** Compétence : unité de progression (échelon, révision espacée). Chaque item en sert une seule. */
export const Competence = z.object({
  id: Id, // ex. hangar-chiffres, suites-numeriques
  nom: z.string().min(1),
  domaine: Domaine,
  eopn: z.array(Eopn).min(1),
  description: Texte,
});

const Media = z.object({
  image: Image.optional(),
  /** Zone à afficher (recadrage relatif), pour un détail zoomé */
  recadrage: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), l: z.number().gt(0).max(1), h: z.number().gt(0).max(1) }).optional(),
  silhouette: z.boolean().optional(), // affiche l'image en ombre pleine
  appareil: Id.optional(), // fiche du Hangar liée
  carte: z.object({ bases: z.array(z.string()).default([]), route: z.tuple([z.string(), z.string()]).optional() }).optional(),
});

const Choix = z.object({
  texte: z.string().min(1),
  juste: z.boolean(),
  /** Pourquoi ce choix est juste ou faux : affiché au débriefing. Attendu pour chaque leurre. */
  pourquoi: Texte.optional(),
  /** Étiquette d'erreur enregistrée si ce leurre est choisi (ex. faux-ami, inversion-aiguilles) */
  piege: Id.optional(),
});

const ItemBase = {
  id: Id,
  competence: Id, // unité de progression : échelon et révision espacée
  eopn: z.array(Eopn).min(1),
  niveau: Niveau,
  enonce: Texte,
  media: z.array(Media).max(2).default([]), // 2 pour une différence côte à côte
  explication: Texte, // méthode ou raison, affichée après la réponse
  attention: Texte.optional(), // le piège classique, en une phrase
  pieges: z.array(Id).default([]), // étiquettes d'erreurs récurrentes que l'item teste
  tempsCible: z.number().int().min(3).max(600), // secondes conseillées
  sources: z.array(Id).default([]), // obligatoire dès qu'un fait est en jeu
  verifie: z.object({ date: Jour, statut: Statut }).optional(), // obligatoire si sources non vide ; « incertain » refusé
  termes: z.array(Id).default([]),
};

const SousQuestion = z.discriminatedUnion('format', [
  z.object({ format: z.literal('qcm'), enonce: Texte, choix: z.array(Choix).min(3).max(5), explication: Texte }),
  z.object({ format: z.literal('vrai-faux'), enonce: Texte, reponse: z.boolean(), explication: Texte }),
]);

export const Item = z.discriminatedUnion('format', [
  /** Une seule bonne réponse parmi 3 à 5 (intrus, mission, identification, différence) */
  z.object({ format: z.literal('qcm'), choix: z.array(Choix).min(3).max(5), ...ItemBase }),
  /** Plusieurs bonnes réponses */
  z.object({ format: z.literal('multi'), choix: z.array(Choix).min(3).max(6), ...ItemBase }),
  z.object({ format: z.literal('vrai-faux'), reponse: z.boolean(), justification: Texte, ...ItemBase }),
  /** Saisie d'un nombre, tolérance absolue dans l'unité donnée */
  z.object({ format: z.literal('nombre'), reponse: z.number(), unite: z.string().optional(), tolerance: z.number().min(0).default(0), ...ItemBase }),
  /** Texte à trous : {{1}}, {{2}}… dans texte ; réponses acceptées par trou (casse et accents ignorés), choix facultatifs */
  z.object({
    format: z.literal('trous'),
    texte: Texte,
    trous: z.array(z.object({ acceptees: z.array(z.string().min(1)).min(1), choix: z.array(z.string().min(1)).optional(), piege: Id.optional() })).min(1),
    ...ItemBase,
  }),
  /** Toucher le segment fautif d'une phrase ou d'un calcul */
  z.object({ format: z.literal('erreur'), segments: z.array(z.string().min(1)).min(3), fautif: z.number().int().min(0), correction: z.string().min(1), ...ItemBase }),
  /** Toucher un repère sur l'image du premier media (rayon relatif à la largeur) */
  z.object({
    format: z.literal('reperer'),
    cible: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), rayon: z.number().gt(0).max(0.5) }),
    repere: Id.optional(),
    ...ItemBase,
  }),
  /** Relier deux colonnes (escadron ↔ base, terme ↔ définition) */
  z.object({ format: z.literal('association'), paires: z.array(z.tuple([z.string().min(1), z.string().min(1)])).min(3).max(6), ...ItemBase }),
  /** Remettre dans l'ordre donné ici (chronologie, grades, procédure) */
  z.object({ format: z.literal('ordre'), ordre: z.array(z.string().min(1)).min(3).max(7), ...ItemBase }),
  /** Placer une base sur la carte (placer) ou la nommer quand elle est signalée (retrouver) */
  z.object({ format: z.literal('carte'), mode: z.enum(['placer', 'retrouver']), base: z.string().min(1), toleranceKm: z.number().positive().default(60), ...ItemBase }),
  /** Un texte, puis 2 à 6 questions dessus (anglais, structuration) */
  z.object({ format: z.literal('lecture'), texte: Texte, questions: z.array(SousQuestion).min(2).max(6), ...ItemBase }),
  /** Question de jury : préparation, prise de parole, puis auto-évaluation sur une grille (pas de réponse modèle) */
  z.object({
    format: z.literal('oral'),
    preparationS: z.number().int().min(0).max(600),
    paroleS: z.number().int().min(15).max(900),
    criteres: z.array(z.string().min(1)).min(2).max(8),
    attendus: z.array(Texte).min(1), // éléments qu'un jury attend, à cocher après coup
    ...ItemBase,
  }),
]);

/** Un fichier d'exercices : une liste d'items, regroupés comme le fil le souhaite. */
export const FichierExercices = z.object({
  contenu: z.literal(CONTENU_VERSION),
  competences: z.array(Competence).default([]),
  items: z.array(Item).min(1),
});

export const FichierSources = z.object({ contenu: z.literal(CONTENU_VERSION), sources: z.array(Source).min(1) });
export const FichierGlossaire = z.object({ contenu: z.literal(CONTENU_VERSION), termes: z.array(Terme).min(1) });
export const FichierUnites = z.object({ contenu: z.literal(CONTENU_VERSION), unites: z.array(Unite_).min(1) });

export type TSource = z.infer<typeof Source>;
export type TImage = z.infer<typeof Image>;
export type TTerme = z.infer<typeof Terme>;
export type TValeur = z.infer<typeof Valeur>;
export type TUnite = z.infer<typeof Unite_>;
export type TAppareil = z.infer<typeof Appareil>;
export type TVue = z.infer<typeof Vue>;
export type TRepere = z.infer<typeof Repere>;
export type TEtape = z.infer<typeof Etape>;
export type TLecon = z.infer<typeof Lecon>;
export type TCompetence = z.infer<typeof Competence>;
export type TItem = z.infer<typeof Item>;
