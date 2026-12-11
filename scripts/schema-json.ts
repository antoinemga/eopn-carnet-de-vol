// Exporte le schéma du contenu en JSON Schema (content/schema/*.schema.json), pour les fils qui n'exécutent pas le code.
import { mkdirSync, writeFileSync } from 'node:fs';
import { z } from 'zod';
import { Appareil, FichierExercices, FichierGlossaire, FichierSources, FichierUnites, Lecon } from '../src/content/schema.ts';

const out = new URL('../content/schema/', import.meta.url);
mkdirSync(out, { recursive: true });
const all = { appareil: Appareil, lecon: Lecon, exercices: FichierExercices, sources: FichierSources, glossaire: FichierGlossaire, unites: FichierUnites };
for (const [name, s] of Object.entries(all)) {
  const json = z.toJSONSchema(s, { io: 'input', unrepresentable: 'any' });
  writeFileSync(new URL(`${name}.schema.json`, out), JSON.stringify(json, null, 2) + '\n');
}
console.log('content/schema/ : ' + Object.keys(all).join(', '));
