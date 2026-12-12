// Escadrilles de tradition (spec esc-insignes du fil 09), version sans image : les insignes ne sont pas livrés
// (droits non vérifiés). Chaque escadrille est un plot sur la plaque de son escadron ; le toucher ouvre son héritage.
// Jamais de silhouette d'avion inventée.

import { useState } from 'react';
import { SourceTag } from '../../../design/stark/components';
import { signal } from '../../../design/stark/feedback';
import { nomBase } from '../../gen/escadrons';
import { Pastille, nomAv, sourcesDe, uniteDe } from './fiche';

export function Insignes({ unites }: { unites: string[] }) {
  const liste = unites.map(uniteDe).filter((u) => u && u.escadrilles?.length);
  const [ouvert, setOuvert] = useState<string | null>(null);
  return (
    <div className="ob-ins">
      {liste.map((u) => (
        <section key={u!.id} className="ob-plaque">
          <div className="ob-plaque-h">
            <span className="serif ob-plaque-t">{u!.designation}</span>
            <span className="mono faint">
              {nomBase(u!.base).toUpperCase()}
              {u!.appareils.length ? ` · ${u!.appareils.map(nomAv).join(' · ').toUpperCase()}` : ''}
            </span>
          </div>
          <div className="ob-plots">
            {u!.escadrilles!.map((e) => {
              const cle = `${u!.id}:${e.id}`;
              return (
                <button
                  key={e.id}
                  type="button"
                  className={`ob-plot lock-hover${ouvert === cle ? ' on' : ''}${e.statut === 'incertain' ? ' averif' : ''}`}
                  aria-expanded={ouvert === cle}
                  onClick={() => (setOuvert((x) => (x === cle ? null : cle)), signal('lock'))}
                >
                  <span className="ob-plot-r" aria-hidden="true" />
                  <span className="mono">{e.nom}</span>
                </button>
              );
            })}
          </div>
          {u!.escadrilles!.map((e) =>
            ouvert === `${u!.id}:${e.id}` ? (
              <div key={e.id} className="ob-plot-c">
                <span className="mono accent">ESCADRILLE {e.nom}</span>
                <p>{e.heritage ?? 'Héritage pas encore renseigné.'}</p>
                <p className="mono faint">
                  PORTÉE PAR {u!.designation.toUpperCase()} <Pastille statut={e.statut} />
                </p>
                <SourceTag statut={e.statut} sources={sourcesDe(e.sources)} />
              </div>
            ) : null,
          )}
        </section>
      ))}
      <p className="mono faint ob-ins-note">INSIGNES EN IMAGE : PAS ENCORE, LEURS DROITS DE REPRODUCTION NE SONT PAS VÉRIFIÉS.</p>
    </div>
  );
}
