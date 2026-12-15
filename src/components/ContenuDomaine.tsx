// Leçons et banques d'un domaine du contenu, pour les planches qui ont leur propre moteur (Cockpit, Calcul) :
// le fil Épreuves livre par exemple les leçons de cadrans (domaine « instruments ») et d'unités (domaine « maths »).

import { useState } from 'react';
import { REGISTRE } from '../content/registry';
import type { TLecon } from '../content/schema';
import { SectionHead } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import { SkillChips } from './Skills';
import '../screens/labo.css';

type Dom = TLecon['domaine'];

export const leconsDomaine = (d: Dom[]) => [...REGISTRE.lecons.values()].filter((l) => d.includes(l.domaine) && !l.id.startsWith('lecon-esc-')).sort((a, b) => a.niveau - b.niveau);
const nbItems = (c: string) => [...REGISTRE.items.values()].filter((i) => i.competence === c).length;
export const competencesDomaine = (d: Dom[]) => [...REGISTRE.competences.values()].filter((c) => d.includes(c.domaine) && nbItems(c.id) > 0);

export function LeconsDomaine({ domaines, titre, caption, onLecon }: { domaines: Dom[]; titre: string; caption: string; onLecon: (id: string) => void }) {
  const lecons = leconsDomaine(domaines);
  if (!lecons.length) return null;
  return (
    <>
      <SectionHead title={titre} caption={caption} right={`${lecons.length} LEÇONS`} />
      <div className="labo-grid">
        {lecons.map((l) => (
          <button key={l.id} type="button" className="labo-card panel lock-hover" onClick={() => onLecon(l.id)}>
            <span className="mono accent">
              NIVEAU {l.niveau} · {l.dureeMin} MIN · {l.etapes.length} ÉTAPES
            </span>
            <span className="serif labo-t">{l.titre}</span>
            <span className="mono muted">{l.objectifs[0]}</span>
          </button>
        ))}
      </div>
    </>
  );
}

/** Panneau de lancement d'une banque d'items, dans la grille .launch-grid de la planche. */
export function BanqueDomaine({ domaines, eyebrow, titre, texte, onRun, className = '' }: { domaines: Dom[]; eyebrow: string; titre: string; texte: string; onRun: (c: string[]) => void; className?: string }) {
  const [skill, setSkill] = useState<string | null>(null);
  const opts = competencesDomaine(domaines).map((c) => ({ id: c.id, name: c.nom }));
  if (!opts.length) return null;
  const total = skill ? nbItems(skill) : opts.reduce((s, o) => s + nbItems(o.id), 0);
  return (
    <section className={`launch panel ${className}`}>
      <span className="mono accent launch-eopn">{eyebrow}</span>
      <h2 className="serif launch-h">{titre}</h2>
      <p className="launch-p">{texte}</p>
      <SkillChips options={opts} value={skill} onChange={setSkill} />
      <div className="launch-row">
        <button type="button" className="btn" onClick={() => onRun(skill ? [skill] : opts.map((o) => o.id))}>
          Lancer
          <Icon d={ICON_PATHS.fleche} size={20} width={2} />
        </button>
        <span className="mono muted">{total} QUESTIONS</span>
      </div>
    </section>
  );
}
