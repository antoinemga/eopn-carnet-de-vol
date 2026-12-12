// Séquence de pré-vol du design « Stark », branchée sur l'état réel du carnet : chaque ligne lit une donnée de l'appli.

import { useMemo } from 'react';
import { PreVol, type LignePreVol } from '../../design/stark/components';
import { REGISTRE } from '../content/registry';
import { useCarnet } from '../engine/carnet';
import { stockageEnMemoire } from '../engine/db';
import { dueRevisions } from '../engine/state';
import { MODULES } from '../engine/types';
import { localDay } from '../lib/day';
import { BASES, CARTE, FRANCE_PATH } from '../geo/carte-data';

const CARTE_PREVOL = { viewBox: `0 0 ${CARTE.w} ${CARTE.h}`, path: FRANCE_PATH, points: BASES.map((b) => ({ x: b.x, y: b.y })) };

export function lignesPreVol(p: {
  dues: number;
  memoire: boolean;
  persisted: boolean | null;
  dernierExport: number | null;
  swActif: boolean;
  items: number;
  maintenant: number;
}): LignePreVol[] {
  const age = p.dernierExport === null ? null : Math.floor((p.maintenant - p.dernierExport) / 86_400_000);
  return [
    { label: 'RÉVISIONS DU JOUR', etat: p.dues > 0 ? `${p.dues} DUE${p.dues > 1 ? 'S' : ''}` : 'À JOUR', attention: p.dues > 0 },
    { label: 'CARNET', etat: p.memoire ? 'EN MÉMOIRE SEULEMENT' : p.persisted ? 'PROTÉGÉ SUR L’APPAREIL' : 'SUR L’APPAREIL', attention: p.memoire },
    { label: 'SAUVEGARDE', etat: age === null ? 'AUCUNE' : age === 0 ? 'AUJOURD’HUI' : `IL Y A ${age} J`, attention: age === null || age > 7 },
    { label: 'HORS LIGNE', etat: p.swActif ? 'PRÊT' : 'NON INSTALLÉ', attention: !p.swActif },
    { label: 'BANQUE', etat: `${p.items} ITEMS + SÉRIES GÉNÉRÉES` },
  ];
}

export function PreVolEtat() {
  const { etats, reglages, persisted } = useCarnet();
  const lignes = useMemo(
    () =>
      lignesPreVol({
        dues: MODULES.reduce((n, m) => n + dueRevisions(etats[m], localDay()).length, 0),
        memoire: stockageEnMemoire(),
        persisted,
        dernierExport: reglages.dernierExport,
        swActif: typeof navigator !== 'undefined' && !!navigator.serviceWorker?.controller,
        items: REGISTRE.items.size,
        maintenant: Date.now(),
      }),
    // calculé une fois au lancement : la séquence ne joue qu'une fois par session
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  return <PreVol lignes={lignes} carte={CARTE_PREVOL} />;
}
