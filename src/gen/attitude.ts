// Générateur « attitude inverse » (spec du fil Épreuves, instruments-extensions.md §2, EOPN-010).
// On voit l'avion de l'extérieur ; un seul des quatre tableaux de bord correspond à cet état de vol.
// Leurres : inclinaison inversée (le piège classique de l'horizon artificiel), assiette inversée, cap faux.
// Format inspiré du test « instrument comprehension » ; contenu exact du test EOPN non publié : approximation d'entraînement.

import { makeRng } from '../lib/rng';
import { pad3, type FlightState } from './instruments';

export const ATTITUDE_SKILL = 'attitude-inverse';
export const ATTITUDE_SKILLS: Record<string, { name: string; eopn: string[] }> = {
  [ATTITUDE_SKILL]: { name: 'Attitude inverse', eopn: ['EOPN-010'] },
};

export type AttPiege =
  | 'attitude-inclinaison-inversee'
  | 'attitude-inclinaison-valeur'
  | 'attitude-assiette'
  | 'attitude-vario'
  | 'attitude-cap';

export interface AttChoix {
  st: FlightState;
  juste: boolean;
  piege?: AttPiege;
}

export interface AttItem {
  key: string;
  echelon: number;
  seed: number;
  st: FlightState; // état de vol vrai, montré de l'extérieur
  vue: 'plan' | 'troisquarts'; // vues orthogonales (échelons 1 à 4) ou vue 3/4 arrière (échelon 5)
  azimut: number; // échelon 5 : direction de visée de la caméra, légèrement décalée de l'axe de l'avion
  vues: ('arriere' | 'profil' | 'dessus')[]; // vues montrées en mode plan
  cadrans: ('ai' | 'hdg' | 'alt' | 'vsi')[];
  choix: AttChoix[];
  limitS: number;
  explication: string;
}

export const LIMITE_S = [12, 15, 18, 20, 20];
const BANKS = [10, 20, 30, 45];
const PITCHS = [5, 10, 15];
const SPD = 300;

/** État de vol complet et cohérent : la vitesse verticale suit l'assiette. */
function etat(bank: number, pitch: number, hdg: number, alt: number): FlightState {
  const vs = Math.round((SPD * 101.27 * Math.sin((pitch * Math.PI) / 180)) / 100) * 100;
  return { alt, spd: SPD, hdg: ((hdg % 360) + 360) % 360, vs, bank, pitch };
}

export const sens = (b: number) => (b > 0 ? 'à droite' : b < 0 ? 'à gauche' : 'ailes à plat');
export const nez = (p: number) => (p > 0 ? 'nez haut' : p < 0 ? 'nez bas' : 'à plat');

export function makeAttItem(echelon: number, seed: number): AttItem {
  const e = Math.max(1, Math.min(5, Math.round(echelon)));
  const r = makeRng(seed ^ 0x5a17_1e0d);
  const sb = r.pick([-1, 1]);
  const bank = sb * r.pick(BANKS);
  const pitch = e >= 2 ? r.pick([-1, 1]) * r.pick(PITCHS) : 0;
  const hdg = r.int(0, 35) * 10; // échelons 1-2 : même cap sur les quatre tableaux, sans enjeu
  const alt = r.int(40, 180) * 100;
  const vrai = etat(bank, pitch, hdg, alt);

  const leurres: AttChoix[] = [];
  const inv = (st: FlightState, piege: AttPiege): AttChoix => ({ st, juste: false, piege });
  leurres.push(inv(etat(-bank, pitch, hdg, alt), 'attitude-inclinaison-inversee'));
  if (e === 1) {
    // même côté, valeur très différente ; puis côté et valeur faux
    const autre = sb * r.pick(BANKS.filter((b) => Math.abs(b - Math.abs(bank)) >= 20));
    leurres.push(inv(etat(autre, 0, hdg, alt), 'attitude-inclinaison-valeur'));
    leurres.push(inv(etat(-autre, 0, hdg, alt), 'attitude-inclinaison-inversee'));
  } else {
    if (e >= 4 && r.chance(0.5)) {
      // horizon juste, mais le variomètre contredit l'assiette : le recoupement trahit le tableau
      const s = etat(bank, pitch, hdg, alt);
      leurres.push(inv({ ...s, vs: -s.vs }, 'attitude-vario'));
    } else leurres.push(inv(etat(bank, -pitch, hdg, alt), 'attitude-assiette'));
    if (e === 2) {
      const autre = sb * r.pick(BANKS.filter((b) => Math.abs(b - Math.abs(bank)) >= 20));
      leurres.push(inv(etat(autre, pitch, hdg, alt), 'attitude-inclinaison-valeur'));
    } else leurres.push(inv(etat(bank, pitch, hdg + r.pick([90, 180, 270]), alt), 'attitude-cap'));
  }

  const choix = r.shuffle([{ st: vrai, juste: true } as AttChoix, ...leurres]);

  const cadrans: AttItem['cadrans'] = e >= 3 ? ['ai', 'hdg', 'alt', 'vsi'] : ['ai', 'hdg'];
  const vues: AttItem['vues'] = e === 1 ? ['arriere'] : e === 2 ? ['arriere', 'profil'] : ['arriere', 'profil', 'dessus'];

  const v5 = e === 5;
  const lignes = [
    `${v5 ? 'L’' : 'Vu de l’arrière, l’'}aile ${bank > 0 ? 'droite' : 'gauche'} est basse : virage ${sens(bank)}, ${Math.abs(bank)}° d’inclinaison. Sur l’horizon artificiel, la maquette reste fixe et c’est l’horizon qui penche, dans l’autre sens : sa ligne descend vers la ${bank > 0 ? 'gauche' : 'droite'}.`,
  ];
  if (e >= 2)
    lignes.push(
      `${v5 ? `Le nez est ${pitch > 0 ? 'haut' : 'bas'}` : `De profil, ${nez(pitch)}`} de ${Math.abs(pitch)}° : sur l’horizon artificiel, la maquette est ${pitch > 0 ? 'au-dessus de la ligne d’horizon, sur le ciel' : 'au-dessous de la ligne d’horizon, sur la terre'}.`,
    );
  if (e >= 3) lignes.push(`${v5 ? 'L’ombre au sol pointe sur la rose' : 'Vu de dessus, le nez pointe'} au ${pad3(hdg)} : c’est la valeur sous l’index du conservateur de cap.`);
  if (e >= 3)
    lignes.push(
      `Le variomètre confirme l’assiette : ${pitch > 0 ? 'nez haut, il indique une montée' : 'nez bas, il indique une descente'} (${vrai.vs > 0 ? '+' : '−'}${Math.abs(vrai.vs).toLocaleString('fr-FR')} ft/min à ${SPD} kt).`,
    );
  return {
    key: `attitude:${e}:${seed}`,
    echelon: e,
    seed,
    st: vrai,
    vue: e === 5 ? 'troisquarts' : 'plan',
    // caméra du côté de l'aile basse : on voit le dessus de l'aile, l'attitude reste lisible
    azimut: hdg - Math.sign(bank) * r.int(24, 36),
    vues,
    cadrans,
    choix,
    limitS: LIMITE_S[e - 1],
    explication: lignes.join(' '),
  };
}

/** Le tableau montré correspond-il à l'état de vol vrai, sur ce que l'échelon fait lire ? */
export function coherent(it: AttItem, st: FlightState): boolean {
  const v = it.st;
  if (st.bank !== v.bank) return false;
  if (it.echelon >= 2 && st.pitch !== v.pitch) return false;
  if (it.echelon >= 3 && st.hdg !== v.hdg) return false;
  if (it.cadrans.includes('vsi') && Math.sign(st.vs) !== Math.sign(v.vs)) return false;
  return true;
}

export const RATE: Record<AttPiege, string> = {
  'attitude-inclinaison-inversee': 'Inclinaison inversée : sur ce tableau, l’horizon penche du mauvais côté.',
  'attitude-inclinaison-valeur': 'Bon côté, mauvaise valeur : compte les graduations du haut (10, 20, 30, 45, 60).',
  'attitude-assiette': 'Assiette inversée : la maquette est du mauvais côté de l’horizon.',
  'attitude-vario': 'L’horizon est juste, mais le variomètre dit le contraire de l’assiette : ce tableau ne tient pas.',
  'attitude-cap': 'Cap faux : l’horizon est juste, mais le nez ne pointe pas là.',
};
