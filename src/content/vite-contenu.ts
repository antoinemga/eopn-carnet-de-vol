// Plugin Vite : le contenu de content/ est vérifié puis normalisé (valeurs par défaut du schéma) à la compilation.
// Un contenu invalide fait échouer la compilation : rien de faux ne peut partir en production.
// L'appli importe « virtual:contenu » ; zod reste côté compilation, hors du paquet envoyé au navigateur.

import { readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { schemaPour, verifierContenu, walk } from './verifier';

const ID = 'virtual:contenu';
const RID = '\0' + ID;

export function contenu(root = resolve(process.cwd(), 'content')): Plugin {
  let build = false;
  return {
    name: 'eopn-contenu',
    configResolved(c) {
      build = c.command === 'build';
    },
    resolveId(id) {
      return id === ID ? RID : null;
    },
    load(id) {
      if (id !== RID) return null;
      const r = verifierContenu(root);
      if (r.erreurs.length) {
        const msg = `Contenu invalide (${r.erreurs.length} erreur(s)) :\n` + r.erreurs.slice(0, 30).join('\n');
        if (build) this.error(msg);
        this.warn(msg);
      }
      const out: [string, unknown][] = [];
      for (const f of walk(root)) {
        this.addWatchFile(f);
        const rel = relative(root, f).split('\\').join('/');
        const schema = schemaPour(rel);
        if (!schema) continue;
        try {
          const p = schema.safeParse(JSON.parse(readFileSync(f, 'utf8')));
          if (p.success) out.push([rel, p.data]);
        } catch {
          /* déjà signalé par le vérificateur */
        }
      }
      return `export default ${JSON.stringify(out)};`;
    },
  };
}
