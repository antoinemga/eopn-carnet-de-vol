// Corpus vérifié de JARVIS : tous les faits sourcés de l'appli (Hangar, unités, glossaire, leçons), découpés en fiches courtes.
// Pour chaque question, on retient les fiches les plus proches (mots en commun, pondérés par leur rareté) et on les envoie
// au modèle avec l'ordre de citer leurs sources. Rien ne part sur le réseau ici : tout est calculé dans l'appli.

import { REGISTRE } from '../content/registry';
import type { TSource } from '../content/schema';
import { brut } from './contexte';
import { FICHES as FICHES_CADRANS } from '../instruments/fiches';

export interface Fiche {
  /** Où le fait se trouve dans l'appli (« Hangar · Rafale C ») */
  lieu: string;
  texte: string;
  sources: string[];
  statut?: string;
}

const VIDES = new Set(
  'les des une un le la de du et en est que qui quoi pour par sur dans avec son ses sa au aux ce cet cette ces il elle ils elles on ne pas plus moins tres bien fait faire peut peux comment pourquoi quel quelle quels quelles quand ou donc mais car entre sont etre avoir ont a y se sans tout tous toute toutes leur leurs mon ma mes ton ta tes moi toi nous vous je tu explique expliquer dis dire veut veux sais savoir cest quest'.split(
    ' ',
  ),
);

/** Mots utiles d'un texte : minuscules, sans accents, sans mots vides, pluriels simples ramenés au singulier. */
export function mots(t: string): string[] {
  return t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((m) => m.length >= 2 && !VIDES.has(m))
    .map((m) => (m.length > 4 && /[sx]$/.test(m) ? m.slice(0, -1) : m));
}

/** Sources propres à l'appli (hors registre du contenu) : les fiches des cadrans du Cockpit. */
const SOURCES_APPLI: Record<string, TSource> = {
  'faa-phak-8': {
    id: 'faa-phak-8',
    titre: 'Pilot’s Handbook of Aeronautical Knowledge, chap. 8 « Flight Instruments »',
    editeur: 'FAA',
    url: 'https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/phak',
    type: 'secondaire',
    publie: null,
    consulte: '2026-12-15',
  },
};
const NOMS_CADRANS: Record<string, string> = {
  asi: 'Anémomètre',
  ai: 'Horizon artificiel',
  alt: 'Altimètre',
  tc: 'Indicateur de virage et bille',
  hdg: 'Conservateur de cap',
  vsi: 'Variomètre',
};

function fmtValeur(v: { valeur: number | string | null; unite?: string; precision?: string; date?: string }): string {
  if (v.valeur === null) return 'inconnu';
  const n = typeof v.valeur === 'number' ? v.valeur.toLocaleString('fr-FR') : v.valeur;
  const p = v.precision === 'environ' ? 'environ ' : v.precision === 'plus-de' ? 'plus de ' : v.precision === 'moins-de' ? 'moins de ' : v.precision === 'jusqua' ? 'jusqu’à ' : '';
  return `${p}${n}${v.unite ? ` ${v.unite}` : ''}${v.date ? ` (au ${v.date})` : ''}`;
}

function construire(): Fiche[] {
  const f: Fiche[] = [];
  const add = (lieu: string, texte: string, sources: string[] | undefined, statut?: string) => {
    const t = brut(texte).replace(/\s+/g, ' ').trim();
    if (/: inconnu\b|depuis inconnu|retrait inconnu/.test(t)) return; // une valeur inconnue n'est pas un fait
    if (t && sources && sources.length) f.push({ lieu, texte: t, sources: [...new Set(sources)], statut });
  };
  for (const [k, fc] of Object.entries(FICHES_CADRANS)) {
    const nom = NOMS_CADRANS[k] ?? k;
    add(`Cockpit · ${nom}`, `${nom} : ${fc.role}`, ['faa-phak-8'], 'secondaire');
    for (const sec of fc.sections) add(`Cockpit · ${nom} · ${sec.titre}`, sec.texte, ['faa-phak-8'], 'secondaire');
  }
  for (const a of REGISTRE.appareils.values()) {
    const lieu = `Hangar · ${a.nom}`;
    const s = a.service;
    add(lieu, `${a.nom} ${a.enService ? 'en service depuis' : 'entré en service en'} ${fmtValeur(s.depuis)}.`, s.depuis.sources, s.depuis.statut);
    if (a.enService) add(lieu, `${a.nom} : ${fmtValeur(s.effectif)} en service à l’armée de l’Air et de l’Espace.`, s.effectif.sources, s.effectif.statut);
    else add(lieu, `${a.nom} : ${fmtValeur(s.effectif)} reçus par l’armée de l’Air au total ; plus en service${s.retrait ? ` (retrait ${fmtValeur(s.retrait)})` : ''}.`, s.effectif.sources, s.effectif.statut);
    if (s.retrait) add(lieu, `${a.nom} : retrait ${fmtValeur(s.retrait)}.`, s.retrait.sources, s.retrait.statut);
    for (const sp of Object.values(a.specs)) add(lieu, `${a.nom}, ${sp.libelle.toLowerCase()} : ${fmtValeur(sp)}${sp.note ? ` (${sp.note})` : ''}.`, sp.sources, sp.statut);
    for (const sec of a.sections) for (const b of sec.blocs) add(`${lieu} · ${sec.titre}`, b.texte, b.sources);
    for (const d of a.differences) add(`${lieu} · différence`, `${d.sujet} : ${a.nomCourt}, ${d.ici} Autre version : ${d.laBas} Pourquoi : ${d.pourquoi}`, d.sources);
    for (const an of a.anecdotes) add(lieu, an.texte, an.sources);
    for (const en of a.entretien ?? []) add(`${lieu} · entretien`, `${en.texte}${en.date ? ` (au ${en.date})` : ''}`, en.sources, en.statut);
  }
  for (const u of REGISTRE.unites.values()) {
    const lieu = `Escadrons · ${u.designation}`;
    const app = u.appareils.map((id) => REGISTRE.appareils.get(id)?.nomCourt ?? id).join(', ');
    add(
      lieu,
      `${u.designation}${u.nomTradition ? ` (${u.nomTradition})` : ''} : unité de type ${u.type}, basée à ${u.base.toUpperCase()}${app ? `, sur ${app}` : ''}${u.etat && u.etat !== 'actif' ? `, ${u.etat}${u.fin ? ` depuis le ${u.fin}` : ''}` : ''}. Missions : ${u.missions.map(brut).join(' ; ')}.`,
      u.sources,
      u.statut,
    );
    if (u.traditions) add(lieu, u.traditions, u.sources, u.statut);
    for (const j of u.jalons ?? []) add(lieu, `${j.date} : ${j.texte}`, j.sources, j.statut);
    for (const e of u.escadrilles ?? []) add(lieu, `Escadrille ${e.nom}${e.heritage ? ` : ${e.heritage}` : ''}`, e.sources, e.statut);
    if (u.devise) add(lieu, `Devise : « ${u.devise.texte} »`, u.devise.sources, u.devise.statut);
  }
  for (const t of REGISTRE.termes.values()) add(`Glossaire · ${t.terme}`, `${t.terme} : ${t.definition}${t.utile ? ` ${t.utile}` : ''}`, t.sources);
  for (const l of REGISTRE.lecons.values()) {
    const lieu = `Leçon · ${l.titre}`;
    for (const e of l.etapes) {
      const s = e.sources;
      switch (e.type) {
        case 'texte':
        case 'piege':
          add(lieu, e.texte, s);
          break;
        case 'predis':
          add(lieu, `${e.question} ${e.revelation}`, s);
          break;
        case 'exemple':
          add(lieu, `${e.enonce} ${e.etapes.map((x) => `${x.texte}${x.resultat ? ` = ${x.resultat}` : ''}`).join(' ')}`, s);
          break;
        case 'resume':
          add(lieu, e.points.join(' '), s);
          break;
        case 'chronologie':
          for (const ev of e.evenements) add(lieu, `${ev.date} : ${ev.titre}${ev.texte ? `. ${ev.texte}` : ''}`, ev.sources);
          break;
        case 'cartes-memoire':
          add(lieu, e.cartes.map((c) => `${c.recto} → ${c.verso}`).join(' ; '), s);
          break;
        case 'comparaison':
          add(lieu, `${e.titre}. ${e.lignes.map((li) => `${li.libelle} : ${li.cellules.join(' / ')}`).join(' ; ')}`, s);
          break;
        default:
          break;
      }
    }
  }
  return f;
}

interface Index {
  fiches: Fiche[];
  sacs: Map<string, number>[];
  idf: Map<string, number>;
}
let INDEX: Index | null = null;
function index(): Index {
  if (INDEX) return INDEX;
  const fiches = construire();
  const sacs = fiches.map((fi) => {
    const m = new Map<string, number>();
    for (const w of mots(`${fi.lieu} ${fi.texte}`)) m.set(w, (m.get(w) ?? 0) + 1);
    return m;
  });
  const df = new Map<string, number>();
  for (const s of sacs) for (const w of s.keys()) df.set(w, (df.get(w) ?? 0) + 1);
  const N = fiches.length;
  const idf = new Map<string, number>();
  for (const [w, n] of df) idf.set(w, Math.log(1 + N / n));
  INDEX = { fiches, sacs, idf };
  return INDEX;
}

export const nombreFiches = () => index().fiches.length;

/**
 * Les fiches les plus proches de la question. Le sujet de l'écran compte aussi, moins fort :
 * « et son plafond ? » sur la fiche du Rafale doit trouver le plafond du Rafale.
 */
export function chercher(question: string, sujet = '', n = 12): Fiche[] {
  const { fiches, sacs, idf } = index();
  const q = new Map<string, number>();
  for (const w of mots(question)) q.set(w, (q.get(w) ?? 0) + 1);
  for (const w of mots(sujet)) q.set(w, (q.get(w) ?? 0) + 0.5);
  if (!q.size) return [];
  const scores: [number, number][] = [];
  sacs.forEach((s, i) => {
    let sc = 0;
    let communs = 0;
    for (const [w, poids] of q) {
      const tf = s.get(w);
      if (tf) {
        sc += poids * (idf.get(w) ?? 0) * (1 + Math.log(tf));
        if (poids >= 1) communs++;
      }
    }
    // une fiche longue n'est pas plus pertinente pour autant
    if (sc > 0) scores.push([sc * (communs > 1 ? 1.25 : 1) / Math.sqrt(1 + s.size / 40), i]);
  });
  scores.sort((a, b) => b[0] - a[0]);
  return scores.slice(0, n).map(([, i]) => fiches[i]);
}

export const source = (id: string): TSource | undefined => REGISTRE.sources.get(id) ?? SOURCES_APPLI[id];

/** Les fiches et leurs sources, prêtes pour l'instruction du modèle. */
export function blocCorpus(fiches: Fiche[]): string {
  if (!fiches.length) return '';
  const ids = [...new Set(fiches.flatMap((f) => f.sources))];
  return [
    'FICHES VÉRIFIÉES DE L’APPLI (les plus proches de la question) :',
    ...fiches.map((f) => `- [${f.sources.join(', ')}] ${f.texte.length > 600 ? `${f.texte.slice(0, 600)}…` : f.texte}${f.statut ? ` (statut : ${f.statut})` : ''} — ${f.lieu}`),
    '',
    'SOURCES (id = référence) :',
    ...ids.map((id) => {
      const s = source(id);
      return s ? `- ${id} = ${s.editeur}, « ${s.titre} »${s.publie ? `, publié le ${s.publie}` : ''}` : `- ${id}`;
    }),
  ].join('\n');
}

/** Coupe une réponse en morceaux de texte et en citations [id, id] reconnues. */
export function decouperCitations(t: string): ({ texte: string } | { ids: string[] })[] {
  const out: ({ texte: string } | { ids: string[] })[] = [];
  const re = /\[([a-z0-9][a-z0-9-]*(?:\s*[,;]\s*[a-z0-9][a-z0-9-]*)*)\]/g;
  let i = 0;
  for (const m of t.matchAll(re)) {
    const ids = m[1].split(/\s*[,;]\s*/).filter((id) => !!source(id));
    if (!ids.length) continue;
    if (m.index! > i) out.push({ texte: t.slice(i, m.index) });
    out.push({ ids });
    i = m.index! + m[0].length;
  }
  if (i < t.length) out.push({ texte: t.slice(i) });
  return out;
}
