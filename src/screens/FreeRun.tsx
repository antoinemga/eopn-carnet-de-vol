// Entraînement libre : une seule étape, choisie par Antoine, enregistrée comme une séance « libre ».

import { useEffect, useMemo, useRef, useState } from 'react';
import { useCarnet } from '../engine/carnet';
import type { LegKind, LegPlan } from '../engine/mission';
import { dueRevisions } from '../engine/state';
import type { MathSkill } from '../gen/maths';
import type { InstSkill } from '../gen/instruments';
import { localDay } from '../lib/day';
import { go, type Route } from '../lib/router';
import { Shell } from '../shell/Shell';
import { Icon, ICON_PATHS } from '../shell/icons';
import { CalcSprint, Cadrans, CarteLeg, Problemes } from './Vol';
import type { CarteSkill } from '../gen/carte';
import './vol.css';

interface Props {
  kind: LegKind;
  skills: string[];
  budget: number;
  route: Route;
  onExit: () => void;
}

const NAMES: Record<LegKind, { wp: string; name: string; eopn: string[] }> = {
  calcul: { wp: 'LIBRE · CALCUL', name: 'Sprint de calcul', eopn: ['EOPN-001'] },
  cadrans: { wp: 'LIBRE · COCKPIT', name: 'Lecture rapide', eopn: ['EOPN-010', 'EOPN-011'] },
  carte: { wp: 'LIBRE · CARTE', name: 'Navigation', eopn: ['EOPN-012', 'EOPN-019'] },
  problemes: { wp: 'LIBRE · PROBLÈMES', name: 'Problèmes de vol', eopn: ['EOPN-012'] },
  aptitude: { wp: 'LIBRE · APTITUDES', name: 'Aptitudes', eopn: [] }, // jamais lancé en vol libre : les aptitudes ont leurs propres écrans
};

export function FreeRun({ kind, skills, budget, route, onExit }: Props) {
  const { etats, startSeance, closeSeance, seance } = useCarnet();
  const [done, setDone] = useState(false);
  const started = useRef(false);

  // Les révisions dues des compétences choisies passent en premier : on ne perd jamais une échéance.
  const leg: LegPlan = useMemo(() => {
    const etat = kind === 'cadrans' ? etats.instruments : kind === 'carte' ? etats.carte : etats.maths;
    const n = NAMES[kind];
    return {
      kind,
      wp: n.wp,
      name: n.name,
      what: '',
      pillar: '',
      eopn: n.eopn,
      minutes: 0,
      budget,
      reviews: dueRevisions(etat, localDay()).filter((r) => skills.includes(r.skill)),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!started.current) {
      started.current = true;
      startSeance('libre');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = async () => {
    setDone(true);
    const s = await closeSeance();
    if (s) go('debrief');
    else onExit();
  };

  return (
    <Shell route={route} focus>
      <div className="vol chrono">
        <div className="route">
          <button type="button" className="route-abort" aria-label="Terminer" onClick={finish}>
            <Icon d={ICON_PATHS.retour} size={16} />
            <span>Terminer</span>
          </button>
          <span className="mono accent wp-free">{leg.wp}</span>
          <span className="mono route-count">{seance ? `${seance.tentatives.length} RÉPONSES` : ''}</span>
        </div>
        {!done && kind === 'calcul' && <CalcSprint leg={leg} onDone={finish} skills={skills as MathSkill[]} />}
        {!done && kind === 'cadrans' && <Cadrans leg={leg} onDone={finish} skills={skills as InstSkill[]} />}
        {!done && kind === 'carte' && <CarteLeg leg={leg} onDone={finish} skills={skills as CarteSkill[]} />}
        {!done && kind === 'problemes' && <Problemes leg={leg} onDone={finish} skills={skills as MathSkill[]} />}
      </div>
    </Shell>
  );
}
