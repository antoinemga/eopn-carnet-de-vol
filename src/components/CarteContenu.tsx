// Accueil Découvrir : la carte de tout ce qui se découvre (révision S-4 · 4 B du fil Design), sur l'état RÉEL.
// Un point par leçon, fiche d'appareil ou unité : plein = lu, demi = entamé, creux = jamais ouvert.
// « Lu » : leçon menée au bout ; fiche d'appareil ou d'unité regardée 8 s (engine/decouverte.ts, ce navigateur).

import { useMemo, useState } from 'react';
import { Readout } from '../../design/stark/components';
import { signal } from '../../design/stark/feedback';
import { REGISTRE } from '../content/registry';
import type { TLecon } from '../content/schema';
import { etatDe, useDecouverte, type Lu } from '../engine/decouverte';
import { go, type Route } from '../lib/router';

interface Noeud {
  cle: string;
  titre: string;
  lu: Lu;
  meta: string;
  ouvrir: () => void;
}
interface Secteur {
  id: string;
  titre: string;
  sous: string;
  noeuds: Noeud[];
}

const DOMAINES: { id: string; titre: string; sous: string; filtre: (l: TLecon) => boolean; route: Route }[] = [
  { id: 'instruments', titre: 'Instruments', sous: 'cadrans, circuit visuel', filtre: (l) => l.domaine === 'instruments', route: 'cockpit' },
  { id: 'maths', titre: 'Calcul du pilote', sous: 'unités, calcul de tête, problèmes', filtre: (l) => l.domaine === 'maths', route: 'calcul' },
  { id: 'raisonnement', titre: 'Raisonnement', sous: 'suites, espace, analogies', filtre: (l) => l.domaine === 'raisonnement', route: 'epreuves' },
  { id: 'psychotechnique', titre: 'Psychotechnique', sous: 'barrage, codage, priorités', filtre: (l) => l.domaine === 'psychotechnique', route: 'epreuves' },
  { id: 'anglais', titre: 'Anglais', sous: 'rythme du test, grammaire', filtre: (l) => l.domaine === 'anglais', route: 'epreuves' },
  { id: 'oral', titre: 'Entretiens', sous: 'jury, psychologue, groupe', filtre: (l) => l.domaine === 'oral', route: 'epreuves' },
  { id: 'aeronautique', titre: 'Comment ça vole', sous: 'forces, portance, facteur de charge', filtre: (l) => l.domaine === 'aeronautique', route: 'hangar' },
  { id: 'hangar', titre: 'Leçons du Hangar', sous: 'familles d’appareils', filtre: (l) => l.domaine === 'hangar', route: 'hangar' },
  { id: 'escadres', titre: 'Leçons des escadres', sous: 'chasse, transport, traditions, parcours', filtre: (l) => l.id.startsWith('lecon-esc-'), route: 'escadrons' },
  { id: 'culture', titre: 'Culture AAE', sous: 'bases et institution', filtre: (l) => l.domaine === 'culture-aae' && !l.id.startsWith('lecon-esc-'), route: 'epreuves' },
];

function secteurs(lus: ReturnType<typeof useDecouverte>): Secteur[] {
  const lecons = [...REGISTRE.lecons.values()].sort((a, b) => a.niveau - b.niveau || a.titre.localeCompare(b.titre, 'fr'));
  const out: Secteur[] = DOMAINES.map((d) => ({
    id: d.id,
    titre: d.titre,
    sous: d.sous,
    noeuds: lecons.filter(d.filtre).map((l) => ({
      cle: `lecon:${l.id}`,
      titre: l.titre,
      lu: etatDe(lus, `lecon:${l.id}`),
      meta: [`niv. ${l.niveau}`, `${l.dureeMin} min`, l.eopn.slice(0, 2).map((e) => e.slice(5)).join(' · ')].join(' · '),
      ouvrir: () => go(d.route, { lecon: l.id }),
    })),
  }));
  const FAMILLES = ['combat', 'transport', 'ravitaillement', 'helicoptere', 'renseignement', 'drone', 'liaison', 'formation'];
  const appareils = [...REGISTRE.appareils.values()]
    .filter((a) => a.enService)
    .sort((a, b) => FAMILLES.indexOf(a.famille) - FAMILLES.indexOf(b.famille) || a.nomCourt.localeCompare(b.nomCourt, 'fr'));
  out.push({
    id: 'appareils',
    titre: 'Hangar',
    sous: 'fiches d’appareils en service',
    noeuds: appareils.map((a) => ({
      cle: `appareil:${a.id}`,
      titre: a.nomCourt,
      lu: etatDe(lus, `appareil:${a.id}`),
      meta: a.famille,
      ouvrir: () => go('hangar', { appareil: a.id }),
    })),
  });
  const vieux = [...REGISTRE.appareils.values()].filter((a) => !a.enService).sort((a, b) => a.nomCourt.localeCompare(b.nomCourt, 'fr'));
  out.push({
    id: 'anciens',
    titre: 'Hangar des anciens',
    sous: 'appareils retirés du service',
    noeuds: vieux.map((a) => ({
      cle: `appareil:${a.id}`,
      titre: a.nomCourt,
      lu: etatDe(lus, `appareil:${a.id}`),
      meta: `retiré en ${String(a.service.retrait?.valeur ?? '?')}`,
      ouvrir: () => go('hangar', { appareil: a.id }),
    })),
  });
  const unites = [...REGISTRE.unites.values()].filter((u) => !u.etat || u.etat === 'actif').sort((a, b) => a.designation.localeCompare(b.designation, 'fr', { numeric: true }));
  out.push({
    id: 'unites',
    titre: 'Escadres et escadrons',
    sous: 'unités actives, fiches',
    noeuds: unites.map((u) => ({
      cle: `unite:${u.id}`,
      titre: u.designation,
      lu: etatDe(lus, `unite:${u.id}`),
      meta: u.type,
      ouvrir: () => go('escadrons', { unite: u.id }),
    })),
  });
  return out.filter((s) => s.noeuds.length > 0);
}

export function CarteContenu() {
  const lus = useDecouverte();
  const secs = useMemo(() => secteurs(lus), [lus]);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [survol, setSurvol] = useState<{ s: string; n: Noeud } | null>(null);
  const tous = secs.flatMap((s) => s.noeuds);
  const nLus = tous.filter((n) => n.lu === 'lu').length;
  const sec = secs.find((s) => s.id === ouvert) ?? null;
  return (
    <div className="sv sv-app">
      <header className="sv-tete">
        <div>
          <span className="cap accent">Découvrir · carte du contenu</span>
          <h2 className="serif sv-h">Tout ce qui se découvre, et ce que tu as déjà vu.</h2>
        </div>
        <div className="sv-total">
          <span className="mono sv-total-v">
            <Readout valeur={nLus} format={(v) => String(Math.round(v))} />
            <span className="faint">/{tous.length}</span>
          </span>
          <span className="cap faint">découverts</span>
        </div>
      </header>

      <div className="sv-legende mono faint">
        <span>
          <i className="sv-pt lu" /> lu
        </span>
        <span>
          <i className="sv-pt entame" /> entamé
        </span>
        <span>
          <i className="sv-pt neuf" /> jamais ouvert
        </span>
        <span className="sv-survol" aria-live="polite">
          {survol ? `${secs.find((s) => s.id === survol.s)?.titre} · ${survol.n.titre}` : 'Survole un point pour lire son titre ; touche un secteur pour l’ouvrir'}
        </span>
      </div>

      <div className="sv-grille">
        {secs.map((s, i) => {
          const n = s.noeuds.filter((x) => x.lu === 'lu').length;
          return (
            <button
              key={s.id}
              type="button"
              className={`sv-sec press${ouvert === s.id ? ' on' : ''}`}
              style={{ ['--i' as string]: i }}
              onClick={() => {
                setOuvert(ouvert === s.id ? null : s.id);
                signal('tick');
                if (ouvert !== s.id) requestAnimationFrame(() => document.querySelector('.sv-liste')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
              }}
              aria-expanded={ouvert === s.id}
            >
              <span className="sv-sec-t">
                <span className="sv-sec-n">{s.titre}</span>
                <span className="mono sv-sec-c">
                  {n}/{s.noeuds.length}
                </span>
              </span>
              <span className="sv-sec-s faint">{s.sous}</span>
              <span className="sv-pts" onMouseLeave={() => setSurvol(null)}>
                {s.noeuds.map((x, k) => (
                  <i key={x.cle} className={`sv-pt ${x.lu}`} style={{ ['--k' as string]: Math.min(k, 40) }} onMouseEnter={() => setSurvol({ s: s.id, n: x })} />
                ))}
              </span>
              <span className="sv-sec-b" aria-hidden="true">
                <span style={{ width: `${(n / s.noeuds.length) * 100}%` }} />
              </span>
            </button>
          );
        })}
      </div>

      {sec && <Liste s={sec} />}
    </div>
  );
}

function Liste({ s }: { s: Secteur }) {
  const suivant = s.noeuds.find((n) => n.lu === 'entame') ?? s.noeuds.find((n) => n.lu === 'neuf');
  return (
    <section className="sv-liste" aria-label={s.titre}>
      <div className="sv-liste-t">
        <span className="cap">{s.titre}</span>
        {suivant && (
          <button type="button" className="btn small press" onClick={suivant.ouvrir}>
            {suivant.lu === 'entame' ? 'Reprendre' : 'Commencer'} : {suivant.titre.length > 42 ? `${suivant.titre.slice(0, 40)}…` : suivant.titre}
          </button>
        )}
      </div>
      <ol>
        {s.noeuds.map((n) => (
          <li key={n.cle} className={n.lu}>
            <i className={`sv-pt ${n.lu}`} />
            <button type="button" className="es-lecon-b" onClick={n.ouvrir}>
              {n.titre}
            </button>
            <span className="mono faint">{n.meta}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
