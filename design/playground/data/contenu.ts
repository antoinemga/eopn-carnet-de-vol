// Tout le contenu à découvrir, lu dans content/ (le même que l'appli) : leçons, appareils du Hangar, unités.
// L'état « lu » est un EXEMPLE déterministe (dans l'appli : journal des leçons terminées, fiches ouvertes).

interface LeconBrute {
  id: string;
  titre: string;
  domaine: string;
  eopn?: string[];
  niveau?: number;
  dureeMin?: number;
}
const LECONS_BRUTES = import.meta.glob<LeconBrute>('../../../content/**/lecons/*.json', { eager: true, import: 'default' });
const APPAREILS_BRUTS = import.meta.glob<{ id: string; nomCourt: string; famille: string }>('../../../content/hangar/appareils/*.json', {
  eager: true,
  import: 'default',
});
import unitesBrutes from '../../../content/escadrons/unites.json';

export type Lu = 'lu' | 'entame' | 'neuf';
export interface Noeud {
  id: string;
  titre: string;
  lu: Lu;
  eopn: string[];
  niveau?: number;
  minutes?: number;
}
export interface Secteur {
  id: string;
  titre: string;
  sous: string;
  route: string; // planche de l'appli où ça se découvre
  noeuds: Noeud[];
}

/** Hachage stable : le même contenu a toujours le même état d'exemple. */
const h = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const luExemple = (id: string, part: number): Lu => {
  const x = (h(id) % 100) / 100;
  return x < part ? 'lu' : x < part + 0.12 ? 'entame' : 'neuf';
};

const DOMAINES: Record<string, { titre: string; sous: string; route: string; part: number }> = {
  instruments: { titre: 'Instruments', sous: 'cadrans, circuit visuel', route: 'cockpit', part: 0.6 },
  maths: { titre: 'Calcul du pilote', sous: 'unités, calcul de tête', route: 'calcul', part: 0.5 },
  raisonnement: { titre: 'Raisonnement', sous: 'suites, espace, analogies', route: 'epreuves', part: 0.35 },
  psychotechnique: { titre: 'Psychotechnique', sous: 'barrage, codage, priorités', route: 'epreuves', part: 0.3 },
  anglais: { titre: 'Anglais', sous: 'rythme du test, grammaire', route: 'epreuves', part: 0.2 },
  oral: { titre: 'Entretiens', sous: 'jury, psychologue, groupe', route: 'epreuves', part: 0.1 },
  'culture-aae': { titre: 'Culture AAE', sous: 'escadres, traditions, actualité', route: 'escadrons', part: 0.4 },
  hangar: { titre: 'Leçons du Hangar', sous: 'familles d’appareils', route: 'hangar', part: 0.45 },
};

const lecons = Object.values(LECONS_BRUTES);

export const SECTEURS: Secteur[] = [
  ...Object.entries(DOMAINES).map(([dom, d]) => ({
    id: dom,
    titre: d.titre,
    sous: d.sous,
    route: d.route,
    noeuds: lecons
      .filter((l) => l.domaine === dom)
      .sort((a, b) => (a.niveau ?? 0) - (b.niveau ?? 0) || a.titre.localeCompare(b.titre))
      .map((l) => ({ id: l.id, titre: l.titre, lu: luExemple(l.id, d.part), eopn: l.eopn ?? [], niveau: l.niveau, minutes: l.dureeMin })),
  })),
  {
    id: 'appareils',
    titre: 'Hangar',
    sous: 'fiches d’appareils en service',
    route: 'hangar',
    noeuds: Object.values(APPAREILS_BRUTS)
      .sort((a, b) => a.famille.localeCompare(b.famille) || a.nomCourt.localeCompare(b.nomCourt))
      .map((a) => ({ id: a.id, titre: a.nomCourt, lu: luExemple(a.id, 0.5), eopn: ['EOPN-020'] })),
  },
  {
    id: 'unites',
    titre: 'Escadres et escadrons',
    sous: 'unités actives, fiches',
    route: 'escadrons',
    noeuds: (unitesBrutes as unknown as { unites: { id: string; designation: string; etat?: string }[] }).unites
      .filter((u) => !u.etat)
      .map((u) => ({ id: u.id, titre: u.designation, lu: luExemple(u.id, 0.3), eopn: ['EOPN-020'] })),
  },
].filter((s) => s.noeuds.length > 0);

/** Les leçons qui servent une épreuve (champ eopn des leçons). */
export const leconsDe = (eopn: string) => lecons.filter((l) => l.eopn?.includes(eopn)).map((l) => ({ ...l, lu: luExemple(l.id, 0.4) }));
