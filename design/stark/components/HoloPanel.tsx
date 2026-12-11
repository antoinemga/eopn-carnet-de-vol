import type { ReactNode } from 'react';

interface Props {
  /** Légende en capitales au-dessus du titre (catégorie). */
  kicker?: string;
  title?: ReactNode;
  children: ReactNode;
  /** D'où le panneau se déplie : il « sort » de l'objet qui l'a appelé. */
  from?: 'top' | 'left' | 'right' | 'bottom';
  /** Rejoue l'animation à chaque changement de clé. */
  playKey?: string | number;
  className?: string;
  tone?: 'holo' | 'ok' | 'bad' | 'accent';
}

/**
 * PROJETER. Panneau de lumière posé au-dessus du plan : fond quasi transparent,
 * filet holo, repères de coin, une ligne de balayage qui passe une fois.
 * Contient du texte à lire : le fond reste assez dense pour un contraste AA.
 */
export function HoloPanel({ kicker, title, children, from = 'top', playKey, className = '', tone = 'holo' }: Props) {
  return (
    <section key={playKey} className={`holo holo-from-${from} holo-${tone} ${className}`}>
      <span className="holo-sweep" aria-hidden="true" />
      {(kicker || title) && (
        <header className="holo-head">
          {kicker && <span className="cap holo-kicker">{kicker}</span>}
          {title && <h3 className="serif holo-title">{title}</h3>}
        </header>
      )}
      <div className="holo-body">{children}</div>
    </section>
  );
}
