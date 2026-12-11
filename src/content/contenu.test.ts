import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { verifierContenu } from './verifier';

describe('contenu', () => {
  it("l'exemple de référence passe le vérificateur", () => {
    const r = verifierContenu(resolve(__dirname));
    // le dossier src/content contient l'exemple sous exemple/
    expect(r.erreurs).toEqual([]);
    expect(r.compte.item).toBe(4);
  });

  it('le vérificateur attrape les fautes courantes', () => {
    const r = verifierContenu(resolve(__dirname, '__fautes__'));
    const txt = r.erreurs.join('\n');
    expect(txt).toMatch(/exactement 1 bonne réponse/);
    expect(txt).toMatch(/source « inconnue »/);
    expect(txt).toMatch(/une valeur non nulle exige au moins une source/);
    expect(txt).toMatch(/base « ba999 » inconnue/);
  });

  it('content/ du dépôt est valide', () => {
    const r = verifierContenu(resolve(__dirname, '../../content'));
    if (r.avertissements.length) console.warn(`${r.avertissements.length} avertissement(s) :\n` + r.avertissements.join('\n'));
    console.info(`content/ : ${r.fichiers} fichier(s)`, r.compte);
    expect(r.erreurs).toEqual([]);
  });
});
