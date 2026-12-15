// Fiches approfondies des six instruments de base : ce qu'il mesure, comment il marche, comment le lire, pièges, pannes,
// plus une lecture en direct de l'état simulé. Source principale : FAA, Pilot's Handbook of Aeronautical Knowledge,
// chapitre 8 « Flight Instruments » (manuel public de l'aviation civile américaine : statut secondaire pour l'AAE).
// Les arcs de l'anémomètre sont ceux du cadran simulé (avion léger fictif) : ce ne sont pas les vitesses d'un appareil réel.

import type { FlightState } from '../gen/instruments';
import { turnRate } from '../gen/instruments';

export interface Section {
  titre: string;
  texte: string;
}

export interface FicheInstrument {
  /** Une phrase : ce que l'instrument te dit */
  role: string;
  sections: Section[];
  /** Lecture en mots de l'état courant */
  direct: (s: FlightState) => string;
}

const nf = (n: number, d = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: d });
const cap3 = (h: number) => String(((Math.round(h) % 360) + 360) % 360).padStart(3, '0');
const CARDINAUX = ['le nord', 'le nord-est', 'l’est', 'le sud-est', 'le sud', 'le sud-ouest', 'l’ouest', 'le nord-ouest'];

export const SOURCE_FICHES =
  'FAA, Pilot’s Handbook of Aeronautical Knowledge, chap. 8 « Flight Instruments » (secondaire). Conversions et ordres de grandeur : calculés en atmosphère standard.';

export const FICHES: Record<string, FicheInstrument> = {
  asi: {
    role: 'Ta vitesse par rapport à l’air, celle qui fait voler l’aile.',
    sections: [
      {
        titre: 'Comment il marche',
        texte:
          'Le tube de Pitot, tourné vers l’avant, reçoit la pression totale (l’air qui s’écrase dessus). Les prises statiques, sur le flanc, mesurent la pression de l’air immobile. L’anémomètre affiche la **différence** des deux : la pression dynamique, qui croît avec le carré de la vitesse.',
      },
      {
        titre: 'Le lire',
        texte:
          'Aiguille sur le chiffre, en nœuds : 1 kt = 1 NM par heure = 1,852 km/h. Sur ce cadran : arc blanc de 50 à 100 kt (volets sortis permis ; son bas = décrochage volets sortis), arc vert de 60 à 160 kt (utilisation normale ; son bas = décrochage en lisse), arc jaune de 160 à 200 kt (air calme seulement), trait rouge à 200 kt (vitesse à ne jamais dépasser, VNE).',
      },
      {
        titre: 'Pièges',
        texte:
          'C’est une vitesse **indiquée**, pas une vitesse sol : un vent régulier ne la change pas, l’altitude si. Plus haut, l’air est moins dense : à vitesse indiquée égale, l’avion va plus vite par rapport à l’air (vitesse vraie) et au sol.',
      },
      {
        titre: 'Pannes',
        texte:
          'Pitot bouché, trou de purge libre : l’aiguille tombe à zéro. Pitot et purge bouchés : l’anémomètre devient un altimètre, il monte quand l’avion monte. Statique bouchée : en montée, il affiche moins que la vitesse réelle.',
      },
    ],
    direct: (s) => {
      const v = Math.round(s.spd);
      const zone = v >= 200 ? 'au-delà du trait rouge : danger' : v > 160 ? 'dans l’arc jaune : air calme seulement' : v >= 60 ? 'dans l’arc vert : utilisation normale' : v >= 50 ? 'sous le décrochage en lisse : volets sortis indispensables' : 'sous l’arc blanc : décrochage';
      return `${v} kt, soit ${nf(v * 1.852)} km/h, ${zone}.`;
    },
  },
  ai: {
    role: 'L’attitude de l’avion : où pointe le nez, de combien il penche.',
    sections: [
      {
        titre: 'Comment il marche',
        texte:
          'Un gyroscope à axe vertical garde sa direction dans l’espace (rigidité gyroscopique) pendant que l’avion bouge autour de lui. La sphère liée au gyroscope représente l’horizon ; la maquette orange est fixée à l’avion.',
      },
      {
        titre: 'Le lire',
        texte:
          'Assiette : la position de la maquette au-dessus (nez haut) ou au-dessous (nez bas) de la ligne d’horizon, en degrés sur l’échelle centrale. Inclinaison : l’index en haut face aux graduations 10, 20, 30, 45 et 60°. Lis toujours dans cet ordre : inclinaison, puis assiette.',
      },
      {
        titre: 'Pièges',
        texte:
          'C’est l’horizon qui bouge, pas la maquette : en virage à droite, la ligne d’horizon penche vers la gauche. Et l’assiette n’est pas la pente : nez à + 3° peut correspondre à un palier en vol lent.',
      },
      {
        titre: 'Pourquoi il est au centre',
        texte:
          'C’est l’instrument maître du circuit visuel : le regard part de l’horizon, va vers un autre cadran, et revient à l’horizon. On règle l’attitude, puis on vérifie l’effet sur l’altimètre, l’anémomètre et le conservateur de cap.',
      },
    ],
    direct: (s) => {
      const b = Math.round(s.bank);
      const p = Math.round(s.pitch);
      const inc = b === 0 ? 'ailes à plat' : `incliné de ${Math.abs(b)}° à ${b > 0 ? 'droite (horizon penché à gauche)' : 'gauche (horizon penché à droite)'}`;
      const ass = p === 0 ? 'nez sur l’horizon' : `nez ${Math.abs(p)}° ${p > 0 ? 'au-dessus' : 'au-dessous'} de l’horizon`;
      return `${inc[0].toUpperCase()}${inc.slice(1)}, ${ass}.`;
    },
  },
  alt: {
    role: 'Ton altitude, déduite de la pression de l’air autour de l’avion.',
    sections: [
      {
        titre: 'Comment il marche',
        texte:
          'Des capsules anéroïdes (vidées d’air) se gonflent quand la pression baisse, donc quand on monte. Près du sol, 1 hPa de moins vaut environ 27 ft (8,3 m) de plus ; on arrondit souvent à 30 ft. La règle américaine dit la même chose : 1 pouce de mercure ≈ 1 000 ft.',
      },
      {
        titre: 'Le lire',
        texte:
          'La petite aiguille large donne les milliers de pieds, la grande les centaines, la fine à triangle les dizaines de milliers. Lis la petite d’abord : petite entre 4 et 5, grande sur 5, l’avion est à 4 500 ft. Pieds → mètres de tête : × 3 puis ÷ 10 (4 500 ft ≈ 1 350 m ; exact 1 372 m).',
      },
      {
        titre: 'Le calage',
        texte:
          'La fenêtre affiche la pression de référence, en hPa. Calé au QNH (pression ramenée au niveau de la mer), il donne l’altitude au-dessus de la mer. Calé au QFE (pression du terrain), il affiche 0 posé et donne la hauteur au-dessus du terrain. Calé à 1013 hPa (atmosphère standard), il donne le niveau de vol : FL100 = 10 000 ft.',
      },
      {
        titre: 'Pièges et pannes',
        texte:
          'Voler d’une haute pression vers une basse sans recaler : l’altimètre affiche trop, l’avion est plus bas qu’il ne le croit (les Américains disent « from high to low, look out below »). Prise statique bouchée : l’altimètre se fige à l’altitude du blocage.',
      },
    ],
    direct: (s) => {
      const a = Math.max(0, Math.round(s.alt / 10) * 10);
      const dm = Math.floor(a / 10_000);
      const m = Math.floor((a % 10_000) / 1000);
      const c = Math.floor((a % 1000) / 100);
      const petite = c ? `entre ${m} et ${m + 1}` : `sur ${m}`;
      return `Fine à triangle sur ${dm}, petite ${petite}, grande sur ${c} : ${nf(a)} ft, soit ${nf(a * 0.3048)} m.`;
    },
  },
  tc: {
    role: 'À quelle vitesse tu tournes, et si le virage est propre.',
    sections: [
      {
        titre: 'Comment il marche',
        texte:
          'Un gyroscope incliné mesure la vitesse de rotation de l’avion (en virage et en roulis). Dessous, la bille dans un tube courbe est un simple niveau : elle montre où tire la résultante du poids et de la force centrifuge.',
      },
      {
        titre: 'Le lire',
        texte:
          'Maquette sur le repère L ou R : virage au taux standard, 3° par seconde, soit un tour complet en 2 minutes. L’inclinaison qu’il faut pour ce taux croît avec la vitesse : en ordre de grandeur, vitesse en kt ÷ 10 + 7 (à 150 kt, environ 22°).',
      },
      {
        titre: 'La bille',
        texte:
          'Bille au centre : vol symétrique. Bille décalée : l’avion dérape ou glisse. « Le pied chasse la bille » : on appuie sur le palonnier du côté où la bille est partie.',
      },
      {
        titre: 'Piège',
        texte: 'La maquette ne donne pas l’inclinaison : c’est un taux de virage. Une maquette sur L à 300 kt demande bien plus d’inclinaison qu’à 100 kt.',
      },
    ],
    direct: (s) => {
      const r = turnRate(s.bank, s.spd);
      if (Math.abs(r) < 0.3) return 'Pas de virage : maquette à plat.';
      const tour = 360 / Math.abs(r);
      return `${nf(Math.abs(r), 1)}° par seconde vers la ${r > 0 ? 'droite' : 'gauche'} : un tour complet en ${tour >= 90 ? `${nf(tour / 60, 1)} min` : `${nf(tour)} s`} (taux standard : 3°/s, 2 min).`;
    },
  },
  hdg: {
    role: 'Vers où pointe le nez de l’avion.',
    sections: [
      {
        titre: 'Comment il marche',
        texte:
          'Un gyroscope à axe horizontal garde sa direction ; la rose des caps tourne autour de lui. Il ne cherche pas le nord tout seul : on le cale sur le compas magnétique, plus difficile à lire en virage et en accélération.',
      },
      {
        titre: 'Le lire',
        texte:
          'Le cap est sous l’index du haut. Les chiffres sont en dizaines de degrés : 3 = 030°, 21 = 210°. Repères : N = 000°, E = 090°, S = 180°, W = 270°. Le cap inverse s’obtient à ± 180° : 070° ↔ 250°.',
      },
      {
        titre: 'Piège',
        texte:
          'Il dérive avec le temps (précession due aux frottements, et rotation de la Terre jusqu’à 15° par heure) : on le vérifie environ toutes les 15 minutes contre le compas, en vol stabilisé.',
      },
    ],
    direct: (s) => {
      const h = ((Math.round(s.hdg) % 360) + 360) % 360;
      return `Cap ${cap3(h)}°, vers ${CARDINAUX[Math.round(h / 45) % 8]} ; le cap inverse est ${cap3(h + 180)}°.`;
    },
  },
  vsi: {
    role: 'À quelle vitesse tu montes ou tu descends.',
    sections: [
      {
        titre: 'Comment il marche',
        texte:
          'Une capsule reçoit la pression statique directement, son boîtier la reçoit par un orifice calibré, donc en retard. L’écart entre les deux mesure la vitesse à laquelle la pression change, c’est-à-dire la vitesse verticale.',
      },
      {
        titre: 'Le lire',
        texte:
          'En centaines de pieds par minute : aiguille sur 5 au-dessus du 0, on monte à 500 ft/min. De tête : ft/min ÷ 200 ≈ m/s (500 ft/min ≈ 2,5 m/s).',
      },
      {
        titre: 'Piège',
        texte:
          'Il donne tout de suite la tendance, mais il lui faut 6 à 9 secondes pour afficher le taux stabilisé. En palier, on tient l’assiette sur l’horizon au lieu de courir après l’aiguille. Prise statique bouchée : il reste bloqué à 0.',
      },
    ],
    direct: (s) => {
      const v = Math.round(s.vs / 10) * 10;
      if (Math.abs(v) < 50) return 'Aiguille sur 0 : palier.';
      return `${v > 0 ? 'Montée' : 'Descente'} à ${nf(Math.abs(v))} ft/min, soit ${nf(Math.abs(v) / 196.85, 1)} m/s : ${nf(Math.abs(v) / 100, 0)} graduations ${v > 0 ? 'au-dessus' : 'au-dessous'} du 0.`;
    },
  },
};
