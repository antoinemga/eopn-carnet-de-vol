// Unités (escadrons, escadres) livrées par le fil Épreuves (content/epreuves/unites.json), rangées par base.

import { REGISTRE } from '../content/registry';
import type { TUnite } from '../content/schema';
import { SourceLine } from './ItemView';
import { RichText } from './RichText';
import './unites.css';

export const TYPE_UNITE: Record<TUnite['type'], string> = {
  chasse: 'Chasse',
  transport: 'Transport',
  ravitaillement: 'Ravitaillement',
  helicoptere: 'Hélicoptères',
  drone: 'Drones',
  renseignement: 'Renseignement',
  formation: 'Formation',
  autre: 'Autre',
};

export const unitesDe = (base: string): TUnite[] =>
  [...REGISTRE.unites.values()].filter((u) => u.base === base && (u.etat ?? 'actif') === 'actif').sort((a, b) => a.designation.localeCompare(b.designation, 'fr'));

/** Appareils cités par les unités mais pas encore décrits dans le Hangar : désignation d'usage. */
const NOMS: Record<string, string> = {
  'a400m-atlas': 'A400M Atlas',
  'c-130h': 'C-130H',
  'c-130j-30': 'C-130J-30',
  'kc-130j': 'KC-130J',
  'cn-235': 'CN-235',
  'a330-mrtt-phenix': 'A330 MRTT Phénix',
};
export const nomAppareil = (id: string) => REGISTRE.appareils.get(id)?.nomCourt ?? NOMS[id] ?? id.toUpperCase();

export function UnitesListe({ base, detail = true }: { base: string; detail?: boolean }) {
  const list = unitesDe(base);
  if (!list.length) return null;
  return (
    <ul className="unites">
      {list.map((u) => (
        <li key={u.id} className="unite">
          <div className="unite-l1">
            <span className="unite-nom">{u.designation}</span>
            <span className="mono unite-type">{TYPE_UNITE[u.type].toUpperCase()}</span>
          </div>
          {u.appareils.length > 0 && <span className="mono accent unite-app">{u.appareils.map(nomAppareil).join(' · ')}</span>}
          {detail && u.missions[0] && (
            <p className="unite-mis">
              <RichText text={u.missions[0]} />
            </p>
          )}
          {detail && <SourceLine ids={u.sources} statut={u.statut} date={u.verifie} />}
        </li>
      ))}
    </ul>
  );
}
