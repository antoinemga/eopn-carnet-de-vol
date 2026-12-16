// Labo du contenu : tout ce que les fils ont livré dans content/, jouable tel quel.
// Sert à relire une livraison avant de l'intégrer aux parcours ; caché de la navigation.

import { useEffect, useMemo, useRef, useState } from 'react';
import { ItemView } from '../components/ItemView';
import { LeconView } from '../components/LeconView';
import { REGISTRE } from '../content/registry';
import { BanquePicker } from '../engine/banque';
import { useCarnet } from '../engine/carnet';
import { dueRevisions } from '../engine/state';
import { localDay } from '../lib/day';
import { go, type Route } from '../lib/router';
import { Shell, SectionHead } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import './calcul.css';
import './labo.css';

export function Labo() {
  const [lecon, setLecon] = useState<string | null>(null);
  const [run, setRun] = useState<string[] | null>(null);
  const l = lecon ? REGISTRE.lecons.get(lecon) : undefined;
  if (l) return <LeconRun id={l.id} onExit={() => setLecon(null)} />;
  if (run) return <BanqueRun competences={run} onExit={() => setRun(null)} />;

  const comps = [...REGISTRE.competences.values()];
  const count = (c: string) => [...REGISTRE.items.values()].filter((i) => i.competence === c).length;
  const formats = new Map<string, number>();
  for (const i of REGISTRE.items.values()) formats.set(i.format, (formats.get(i.format) ?? 0) + 1);

  return (
    <Shell route="labo" hint="Contenu livré par les fils Hangar et Épreuves, jouable tel quel avant son intégration aux parcours.">
      <div className="page labo">
        <div className="labo-stats mono">
          <span>{REGISTRE.items.size} ITEMS</span>
          <span>{REGISTRE.lecons.size} LEÇONS</span>
          <span>{REGISTRE.appareils.size} FICHES</span>
          <span>{REGISTRE.unites.size} UNITÉS</span>
          <span>{REGISTRE.sources.size} SOURCES</span>
          <span>{REGISTRE.termes.size} TERMES</span>
        </div>
        {REGISTRE.items.size + REGISTRE.lecons.size === 0 && <p className="launch-p">Aucun contenu livré pour l’instant.</p>}

        {REGISTRE.lecons.size > 0 && (
          <>
            <SectionHead title="Leçons" caption="Mode Découvrir" />
            <div className="labo-grid">
              {[...REGISTRE.lecons.values()].map((x) => (
                <button key={x.id} type="button" className="labo-card panel lock-hover" onClick={() => setLecon(x.id)}>
                  <span className="mono accent">
                    {x.domaine.toUpperCase()} · {x.eopn.join(' · ')}
                  </span>
                  <span className="serif labo-t">{x.titre}</span>
                  <span className="mono muted">
                    {x.etapes.length} ÉTAPES · {x.dureeMin} MIN · NIVEAU {x.niveau}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}

        {comps.length > 0 && (
          <>
            <SectionHead title="Compétences" caption="Mode S’entraîner" right={[...formats].map(([f, n]) => `${f} ${n}`).join(' · ')} />
            <div className="labo-grid">
              <button type="button" className="labo-card panel lock-hover" onClick={() => setRun([...new Set([...REGISTRE.items.values()].map((i) => i.competence))])}>
                <span className="mono accent">TOUT</span>
                <span className="serif labo-t">Au plus faible</span>
                <span className="mono muted">{REGISTRE.items.size} ITEMS</span>
              </button>
              {comps.map((c) => (
                <button key={c.id} type="button" className="labo-card panel lock-hover" onClick={() => setRun([c.id])} disabled={!count(c.id)}>
                  <span className="mono accent">
                    {c.domaine.toUpperCase()} · {c.eopn.join(' · ')}
                  </span>
                  <span className="serif labo-t">{c.nom}</span>
                  <span className="mono muted">{count(c.id)} ITEMS</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </Shell>
  );
}

export function LeconRun({ id, route = 'labo', onExit }: { id: string; route?: Route; onExit: () => void }) {
  const { startSeance, closeSeance } = useCarnet();
  useEffect(() => {
    startSeance('libre');
    return () => {
      void closeSeance();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Shell route={route} focus>
      <LeconView lecon={REGISTRE.lecons.get(id)!} onExit={onExit} />
    </Shell>
  );
}

export function BanqueRun({ competences, budget = 10, route = 'labo', onExit, seulement }: { competences: string[]; budget?: number; route?: Route; onExit: () => void; seulement?: string[] }) {
  const { etats, record, startSeance, closeSeance } = useCarnet();
  const picker = useMemo(
    () =>
      new BanquePicker(
        etats.banque,
        seulement ? new Map([...REGISTRE.items].filter(([id]) => seulement.includes(id))) : REGISTRE.items,
        competences,
        seulement ? [] : dueRevisions(etats.banque, localDay()),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [total] = useState(() => Math.min(budget, picker.restants));
  const [cur, setCur] = useState(() => picker.next());
  const [n, setN] = useState(0);
  const started = useRef(false);

  useEffect(() => {
    if (!started.current) {
      started.current = true;
      startSeance('libre');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = async () => {
    const s = await closeSeance();
    if (s) go('debrief');
    else onExit();
  };

  const next = () => {
    const m = n + 1;
    setN(m);
    const nx = m >= total ? null : picker.next();
    if (!nx) void finish();
    else setCur(nx);
  };

  return (
    <Shell route={route} focus>
      <div className="vol labo-run">
        <div className="route">
          <button type="button" className="route-abort" aria-label="Terminer" onClick={finish}>
            <Icon d={ICON_PATHS.retour} size={16} />
            <span>Terminer</span>
          </button>
          <span className="mono accent wp-free">LIBRE · CONTENU</span>
          <span className="mono route-count">
            {Math.min(n + 1, total)}/{total}
          </span>
        </div>
        {cur && (
          <ItemView
            key={cur.item.id + n}
            item={cur.item}
            seed={cur.seed}
            head={`${(REGISTRE.competences.get(cur.item.competence)?.nom ?? cur.item.competence).toUpperCase()}${cur.review ? ' · REVANCHE' : ''}`}
            onAnswer={(a) => {
              record({
                module: 'banque',
                skill: cur.item.competence,
                itemKey: cur.item.id,
                eopn: cur.item.eopn,
                format: cur.item.format,
                echelon: cur.item.niveau,
                seed: cur.seed,
                reponse: a.reponse,
                resultat: a.ok ? 'juste' : 'faux',
                tempsMs: a.ms,
                revision: cur.review,
                ...(a.confiance ? { confiance: a.confiance } : {}),
                ...(a.piege ? { piege: a.piege } : {}),
                ...(a.ecart !== undefined ? { ecart: a.ecart } : {}),
                ...(a.auto ? { auto: a.auto } : {}),
              });
              picker.update(cur.item.competence, a.ok, cur.review);
            }}
            onNext={next}
            nextLabel={n + 1 >= total ? 'Terminer' : 'Suivant'}
          />
        )}
      </div>
    </Shell>
  );
}
