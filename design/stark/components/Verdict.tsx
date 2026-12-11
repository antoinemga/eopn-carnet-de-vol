import type { ReactNode } from 'react';
import { HoloPanel } from './HoloPanel';

export type Issue = 'juste' | 'proche' | 'faux';

interface Props {
  issue: Issue;
  /** La réponse attendue, en grand. */
  attendu: ReactNode;
  /** Écart ou rappel de la réponse donnée. */
  ecart?: ReactNode;
  /** Pourquoi, en une ou deux phrases. Jamais plus. */
  pourquoi: ReactNode;
  source?: ReactNode;
  actions?: ReactNode;
  playKey?: string | number;
}

const TITRE: Record<Issue, string> = { juste: 'Juste', proche: 'Proche', faux: 'À revoir' };

/**
 * Correction d'un item d'entraînement. Toujours dans le même ordre :
 * verdict, bonne réponse, écart, pourquoi, source, puis deux actions
 * (« Comprendre » ouvre la leçon Découverte liée ; « Suivant »).
 */
export function Verdict({ issue, attendu, ecart, pourquoi, source, actions, playKey }: Props) {
  const tone = issue === 'juste' ? 'ok' : issue === 'faux' ? 'bad' : 'accent';
  return (
    <HoloPanel kicker={TITRE[issue]} tone={tone} from="bottom" playKey={playKey} className="verdict">
      <div className="verdict-top">
        <div className="mono verdict-attendu">{attendu}</div>
        {ecart && <div className="verdict-ecart">{ecart}</div>}
      </div>
      <p className="verdict-why">{pourquoi}</p>
      {source && <div className="verdict-src">{source}</div>}
      {actions && <div className="verdict-actions">{actions}</div>}
    </HoloPanel>
  );
}
