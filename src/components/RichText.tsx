import { Fragment, type ReactNode } from 'react';
import { REGISTRE } from '../content/registry';
import { reperer } from '../lib/grandeurs';
import { Grandeur } from './Grandeur';

// Texte enrichi du contenu : **gras**, *italique*, [[terme]] ou [[terme|texte]], retours à la ligne.
// Aucun HTML n'est interprété : tout passe par React, donc rien ne peut s'injecter.
const TOKEN = /(\*\*[^*]+\*\*|\*[^*]+\*|\[\[[a-z0-9-]+(?:\|[^\]]+)?\]\])/g;

/** Repère les valeurs en kt, NM, ft, km/h, km, m et leur ajoute conversion et convention (voir Grandeur). */
function grandeurs(text: string, on: boolean): ReactNode {
  if (!on) return text;
  const rep = reperer(text);
  if (!rep.length) return text;
  const out: ReactNode[] = [];
  let i = 0;
  rep.forEach((r, k) => {
    if (r.index > i) out.push(text.slice(i, r.index));
    out.push(
      <Grandeur key={k} v={r.valeur} u={r.unite}>
        {text.slice(r.index, r.index + r.longueur)}
      </Grandeur>,
    );
    i = r.index + r.longueur;
  });
  if (i < text.length) out.push(text.slice(i));
  return out;
}

function inline(line: string, onTerme?: (id: string) => void, mesures = true): ReactNode[] {
  return line.split(TOKEN).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <b key={i}>{grandeurs(part.slice(2, -2), mesures)}</b>;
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
    return <Fragment key={i}>{grandeurs(part, mesures)}</Fragment>;
  });
}

/** mesures = false dans un énoncé ou une consigne : la conversion pourrait donner la réponse. */
export function RichText({ text, onTerme, mesures = true }: { text: string; onTerme?: (id: string) => void; mesures?: boolean }) {
  const lines = text.split('\n');
  return (
    <>
      {lines.map((l, i) => (
        <Fragment key={i}>
          {i > 0 && <br />}
          {inline(l, onTerme, mesures)}
        </Fragment>
      ))}
    </>
  );
}

/** Texte brut (pour un attribut ou une comparaison) : retire le balisage. */
export const plain = (text: string) => text.replace(/\*\*|\*/g, '').replace(/\[\[([a-z0-9-]+)(?:\|([^\]]+))?\]\]/g, (_, id: string, l?: string) => l ?? REGISTRE.termes.get(id)?.terme ?? id);
