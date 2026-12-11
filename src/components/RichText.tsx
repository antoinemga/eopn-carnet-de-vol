import { Fragment, type ReactNode } from 'react';
import { REGISTRE } from '../content/registry';

// Texte enrichi du contenu : **gras**, *italique*, [[terme]] ou [[terme|texte]], retours à la ligne.
// Aucun HTML n'est interprété : tout passe par React, donc rien ne peut s'injecter.
const TOKEN = /(\*\*[^*]+\*\*|\*[^*]+\*|\[\[[a-z0-9-]+(?:\|[^\]]+)?\]\])/g;

function inline(line: string, onTerme?: (id: string) => void): ReactNode[] {
  return line.split(TOKEN).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <b key={i}>{part.slice(2, -2)}</b>;
    if (part.startsWith('[[')) {
      const [id, label] = part.slice(2, -2).split('|');
      const t = REGISTRE.termes.get(id);
      const text = label ?? t?.terme ?? id;
      if (!t) return <span key={i}>{text}</span>;
      return (
        <button key={i} type="button" className="terme" title={t.definition.replace(/\*|\[\[|\]\]/g, '')} onClick={() => onTerme?.(id)}>
          {text}
        </button>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) return <i key={i}>{part.slice(1, -1)}</i>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

export function RichText({ text, onTerme }: { text: string; onTerme?: (id: string) => void }) {
  const lines = text.split('\n');
  return (
    <>
      {lines.map((l, i) => (
        <Fragment key={i}>
          {i > 0 && <br />}
          {inline(l, onTerme)}
        </Fragment>
      ))}
    </>
  );
}

/** Texte brut (pour un attribut ou une comparaison) : retire le balisage. */
export const plain = (text: string) => text.replace(/\*\*|\*/g, '').replace(/\[\[([a-z0-9-]+)(?:\|([^\]]+))?\]\]/g, (_, id: string, l?: string) => l ?? REGISTRE.termes.get(id)?.terme ?? id);
