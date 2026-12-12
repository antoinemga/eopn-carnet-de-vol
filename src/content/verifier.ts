// Vérificateur du contenu : forme (schéma), cohérence (références croisées) et règles de fiabilité.
// Lancé par « npm run contenu » (via vitest), utilisable sur n'importe quelle branche.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { z } from 'zod';
import { BASES } from '../geo/carte-data';
import { BASES_OUTRE } from '../geo/bases-outre';
import { SKILLS } from '../gen/maths';
import { INST_SKILLS } from '../gen/instruments';
import { CARTE_SKILLS } from '../gen/carte';
import { SUITE_SKILLS } from '../gen/suites';
import { Appareil, FichierExercices, FichierGlossaire, FichierSources, FichierUnites, Lecon, type TAppareil, type TItem, type TLecon } from './schema';

export interface Rapport {
  fichiers: number;
  erreurs: string[];
  avertissements: string[];
  compte: Record<string, number>;
}

/** Quel schéma pour quel fichier : la place du fichier dans content/<fil>/ décide. */
export function schemaPour(rel: string): z.ZodType | null {
  const parts = rel.split('/');
  const name = parts[parts.length - 1];
  if (parts.length === 2 && name === 'sources.json') return FichierSources;
  if (parts.length === 2 && name === 'glossaire.json') return FichierGlossaire;
  if (parts.length === 2 && name === 'unites.json') return FichierUnites;
  if (parts.length === 3 && parts[1] === 'appareils') return Appareil;
  if (parts.length === 3 && parts[1] === 'lecons') return Lecon;
  if (parts.length === 3 && parts[1] === 'exercices') return FichierExercices;
  return null;
}

export function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const n of readdirSync(dir)) {
    if (n.startsWith('.')) continue;
    const p = join(dir, n);
    if (statSync(p).isDirectory()) {
      if (n !== 'assets' && n !== 'schema' && !n.startsWith('__')) walk(p, out);
    } else if (n.endsWith('.json')) out.push(p);
  }
  return out;
}

export function verifierContenu(racine: string): Rapport {
  const erreurs: string[] = [];
  const avert: string[] = [];
  const compte: Record<string, number> = {};
  const ids = { source: new Map<string, string>(), terme: new Map<string, string>(), unite: new Map<string, string>(), appareil: new Map<string, string>(), lecon: new Map<string, string>(), item: new Map<string, string>(), competence: new Map<string, string>() };
  const appareils: [string, TAppareil][] = [];
  const lecons: [string, TLecon][] = [];
  const items: [string, TItem][] = [];
  const unitesRefs: [string, string[]][] = [];
  const refsSources: [string, string[]][] = [];
  const refsTermes: [string, string[]][] = [];
  const images: [string, string, string][] = []; // fichier json, fil, chemin d'asset

  const add = (kind: keyof typeof ids, id: string, where: string) => {
    const prev = ids[kind].get(id);
    if (kind === 'competence' && prev === 'appli') {
      ids[kind].set(id, where); // le contenu peut déclarer une compétence d'un générateur : même id, même progression
      return;
    }
    if (prev) erreurs.push(`${where} : id ${kind} « ${id} » déjà utilisé dans ${prev}`);
    else ids[kind].set(id, where);
    compte[kind] = (compte[kind] ?? 0) + 1;
  };

  // Compétences déjà codées dans l'appli (générateurs)
  for (const k of [...Object.keys(SKILLS), ...Object.keys(INST_SKILLS), ...Object.keys(CARTE_SKILLS), ...Object.keys(SUITE_SKILLS)]) ids.competence.set(k, 'appli');
  const bases = new Set(BASES.map((b) => b.id));

  const files = walk(racine);
  for (const f of files) {
    const rel = relative(racine, f).split('\\').join('/');
    const fil = rel.split('/')[0];
    const schema = schemaPour(rel);
    if (!schema) {
      avert.push(`${rel} : emplacement inconnu, fichier ignoré (voir content/README.md)`);
      continue;
    }
    let data: unknown;
    try {
      data = JSON.parse(readFileSync(f, 'utf8'));
    } catch (e) {
      erreurs.push(`${rel} : JSON illisible (${(e as Error).message})`);
      continue;
    }
    const r = schema.safeParse(data);
    if (!r.success) {
      for (const i of r.error.issues.slice(0, 12)) erreurs.push(`${rel} : ${i.path.join('.') || '(racine)'} : ${i.message}`);
      continue;
    }
    const d = r.data as Record<string, unknown>;
    const imgs = (o: unknown) => collect(o, 'fichier').forEach((p) => typeof p === 'string' && images.push([rel, fil, p]));
    if (!rel.endsWith('/sources.json')) refsSources.push([rel, collect(d, 'sources').flat().filter((x): x is string => typeof x === 'string')]);
    refsTermes.push([rel, collect(d, 'termes').flat().filter((t): t is string => typeof t === 'string')]);
    imgs(d);

    if (rel.endsWith('/sources.json')) (d.sources as { id: string }[]).forEach((s) => add('source', s.id, rel));
    else if (rel.endsWith('/glossaire.json')) (d.termes as { id: string }[]).forEach((t) => add('terme', t.id, rel));
    else if (rel.endsWith('/unites.json'))
      (d.unites as { id: string; base: string; appareils: string[]; parent?: string }[]).forEach((u) => {
        add('unite', u.id, rel);
        if (u.parent) unitesRefs.push([`${rel} (parent de ${u.id})`, [u.parent]]);
        if (!bases.has(u.base) && !BASES_OUTRE.some((b) => b.id === u.base)) avert.push(`${rel} : unité ${u.id} : base « ${u.base} » absente de la carte de l'appli (outre-mer ou étranger : à ajouter côté code)`);
      });
    else if (rel.includes('/appareils/')) {
      const a = d as unknown as TAppareil;
      add('appareil', a.id, rel);
      if (!rel.endsWith(`/${a.id}.json`)) erreurs.push(`${rel} : le nom du fichier doit être ${a.id}.json`);
      appareils.push([rel, a]);
      unitesRefs.push([rel, a.service.unites]);
    } else if (rel.includes('/lecons/')) {
      const l = d as unknown as TLecon;
      add('lecon', l.id, rel);
      lecons.push([rel, l]);
    } else if (rel.includes('/exercices/')) {
      const fe = d as unknown as { competences: { id: string }[]; items: TItem[] };
      fe.competences.forEach((c) => add('competence', c.id, rel));
      fe.items.forEach((it) => {
        add('item', it.id, rel);
        items.push([rel, it]);
      });
    }
  }

  // Références croisées
  for (const [rel, refs] of refsSources) for (const s of new Set(refs)) if (!ids.source.has(s)) erreurs.push(`${rel} : source « ${s} » absente des registres sources.json`);
  for (const [rel, refs] of refsTermes) for (const t of new Set(refs)) if (!ids.terme.has(t)) erreurs.push(`${rel} : terme « ${t} » absent des glossaires`);
  for (const [rel, refs] of unitesRefs) for (const u of refs) if (!ids.unite.has(u)) avert.push(`${rel} : unité « ${u} » pas encore dans unites.json`);
  for (const [rel, fil, p] of images) if (!existsSync(join(racine, fil, p))) erreurs.push(`${rel} : image ${fil}/${p} introuvable`);

  for (const [rel, a] of appareils) {
    for (const d of a.differences) if (!ids.appareil.has(d.avec)) avert.push(`${rel} : différence avec « ${d.avec} », fiche pas encore livrée`);
    if (a.vues?.length) {
      if (a.vues[0].type !== 'profil') erreurs.push(`${rel} : la première vue doit être le profil`);
      const vu = new Set<string>();
      for (const v of a.vues) {
        if (vu.has(v.id)) erreurs.push(`${rel} : vue « ${v.id} » en double`);
        vu.add(v.id);
        const ess = v.reperes.filter((r) => r.essentiel).length;
        if (v.reperes.length > 6 && (ess < 4 || ess > 6)) avert.push(`${rel} : vue ${v.id} : ${v.reperes.length} repères dont ${ess} essentiels (4 à 6 attendus)`);
        if (v.repere && !a.vues[0].reperes.some((r) => r.id === v.repere) && !a.reperes.some((r) => r.id === v.repere)) erreurs.push(`${rel} : vue ${v.id} : repère « ${v.repere} » absent de la vue profil`);
        if (v.echelle && (v.type === 'profil' || v.type === 'dessus')) {
          const k = v.type === 'profil' ? 'longueur' : 'envergure';
          const ref = a.specs[k]?.valeur;
          if (typeof ref === 'number') {
            const mesure = v.image.largeur / v.echelle; // la planche est cadrée au plus près de l'appareil
            const ecart = Math.abs(mesure - ref) / ref;
            if (ecart > 0.03) avert.push(`${rel} : vue ${v.id} : largeur ÷ échelle = ${mesure.toFixed(2)} m contre ${k} ${ref} m (écart ${(ecart * 100).toFixed(1)} %), à vérifier si l'image est cadrée au plus près`);
          }
        }
        if (v.image.largeur < 1600) avert.push(`${rel} : vue ${v.id} : image de ${v.image.largeur} px, floue en 2x sur grand écran (2 400 px conseillés)`);
      }
    }
    for (const [k, v] of Object.entries(a.specs)) if (v.statut === 'incertain') avert.push(`${rel} : spec ${k} incertaine, affichée avec avertissement et exclue des exercices`);
  }

  for (const [rel, l] of lecons) {
    for (const p of l.prerequis) if (!ids.lecon.has(p)) erreurs.push(`${rel} : prérequis « ${p} » inconnu`);
    for (const c of l.competences) if (!ids.competence.has(c)) erreurs.push(`${rel} : compétence « ${c} » inconnue`);
    l.etapes.forEach((e, i) => {
      if (e.type === 'check' && !ids.item.has(e.item)) erreurs.push(`${rel} : étape ${i + 1} : item « ${e.item} » inconnu`);
      if (e.type === 'carte') for (const b of [...e.bases, ...(e.route ?? [])]) if (!bases.has(b)) erreurs.push(`${rel} : étape ${i + 1} : base « ${b} » inconnue`);
    });
  }

  for (const [rel, it] of items) {
    const w = `${rel} : item ${it.id}`;
    if (!ids.competence.has(it.competence)) erreurs.push(`${w} : compétence « ${it.competence} » inconnue (la déclarer dans « competences »)`);
    if (it.sources.length && !it.verifie) erreurs.push(`${w} : « verifie » obligatoire quand l'item cite des sources`);
    if (it.verifie?.statut === 'incertain') erreurs.push(`${w} : un fait incertain ne peut pas servir de bonne réponse`);
    if (it.format === 'qcm' || it.format === 'multi') {
      const justes = it.choix.filter((c) => c.juste).length;
      if (it.format === 'qcm' && justes !== 1) erreurs.push(`${w} : un QCM a exactement 1 bonne réponse (ici ${justes})`);
      if (it.format === 'multi' && justes < 1) erreurs.push(`${w} : au moins 1 bonne réponse`);
      const textes = it.choix.map((c) => c.texte.trim().toLowerCase());
      if (new Set(textes).size !== textes.length) erreurs.push(`${w} : deux choix identiques`);
      if (it.choix.some((c) => !c.juste && !c.pourquoi)) avert.push(`${w} : leurre sans « pourquoi »`);
    }
    if (it.format === 'trous') {
      const n = new Set([...it.texte.matchAll(/\{\{(\d+)\}\}/g)].map((m) => +m[1]));
      if (n.size !== it.trous.length || [...n].some((k) => k < 1 || k > it.trous.length)) erreurs.push(`${w} : {{1}}…{{${it.trous.length}}} attendus dans le texte`);
      it.trous.forEach((t, i) => t.choix && !t.choix.some((c) => t.acceptees.includes(c)) && erreurs.push(`${w} : trou ${i + 1} : la bonne réponse manque dans les choix`));
    }
    if (it.format === 'erreur' && it.fautif >= it.segments.length) erreurs.push(`${w} : « fautif » hors des segments`);
    if (it.format === 'carte' && !bases.has(it.base)) erreurs.push(`${w} : base « ${it.base} » inconnue`);
    if (it.format === 'reperer' && !it.media[0]?.image) erreurs.push(`${w} : « reperer » demande une image dans media[0]`);
    if (it.format === 'lecture')
      it.questions.forEach((q, i) => q.format === 'qcm' && q.choix.filter((c) => c.juste).length !== 1 && erreurs.push(`${w} : question ${i + 1} : exactement 1 bonne réponse`));
    for (const m of it.media) if (m.appareil && !ids.appareil.has(m.appareil)) avert.push(`${w} : appareil « ${m.appareil} » pas encore livré`);
  }

  return { fichiers: files.length, erreurs, avertissements: avert, compte };
}

/** Récupère toutes les valeurs d'une clé, à toute profondeur. */
function collect(o: unknown, key: string, out: unknown[] = []): unknown[] {
  if (Array.isArray(o)) o.forEach((x) => collect(x, key, out));
  else if (o && typeof o === 'object')
    for (const [k, v] of Object.entries(o)) {
      if (k === key) out.push(v);
      collect(v, key, out);
    }
  return out;
}
