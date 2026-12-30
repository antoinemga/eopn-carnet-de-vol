// Parcours réel de l'appli construite, dans un vrai navigateur, sur ordinateur et sur iPhone.
// Ouvre chaque planche, chaque fiche du Hangar, chaque leçon et chaque exercice par son lien profond, et échoue si :
//   une erreur JavaScript ou console apparaît, un fichier de l'appli ne se charge pas,
//   l'écran reste vide, un lien profond retombe sur sa planche au lieu d'ouvrir ce qu'il promet,
//   ou la page déborde en largeur (défaut classique sur iPhone).
// Vérifie aussi qu'un exercice quitté par le bouton Retour est bien compté (sauf avec --filtre).
//
//   npm run build && npm run parcours             tout l'appli
//   npm run parcours -- --rapide                  les planches seulement
//   npm run parcours -- --filtre hangar           seulement les liens qui contiennent « hangar »
//   npm run parcours -- --captures /tmp/captures  enregistre une image de chaque écran visité

import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { createServer, preview } from 'vite';

const racine = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const option = (nom) => {
  const i = args.indexOf(nom);
  if (i < 0) return null;
  const v = args[i + 1];
  if (!v || v.startsWith('--')) {
    console.error(`${nom} attend une valeur.`);
    process.exit(2);
  }
  return v;
};
const rapide = args.includes('--rapide');
const filtre = option('--filtre');
const captures = option('--captures');

const ECRANS = [
  { nom: 'ordinateur', viewport: { width: 1440, height: 900 } },
  { nom: 'iphone', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
];
const PLANCHES = ['accueil', 'calcul', 'cockpit', 'carte', 'hangar', 'escadrons', 'epreuves', 'carnet', 'blanche', 'labo', 'vol', 'debrief'];
const PAGES_PAR_ECRAN = 3;

if (!existsSync(join(racine, 'dist/index.html'))) {
  console.error("dist/ est absent : lance d'abord « npm run build ».");
  process.exit(2);
}

/** Les liens viennent du contenu et du catalogue de l'appli : un ajout est testé sans toucher à ce script. */
async function liens() {
  const planches = PLANCHES.map((lien) => ({ lien }));
  if (rapide) return planches;
  const json = (...p) => JSON.parse(readFileSync(join(racine, 'content', ...p), 'utf8'));
  const fichiers = (...p) => (existsSync(join(racine, 'content', ...p)) ? readdirSync(join(racine, 'content', ...p)).filter((f) => f.endsWith('.json')) : []);
  const appareils = fichiers('hangar', 'appareils').map((f) => {
    const { id, nom } = json('hangar', 'appareils', f);
    return { lien: `hangar?appareil=${id}`, titre: nom };
  });
  const lecons = readdirSync(join(racine, 'content')).flatMap((fil) =>
    fichiers(fil, 'lecons').map((f) => {
      const { id, titre } = json(fil, 'lecons', f);
      return { lien: `${fil === 'hangar' || fil === 'escadrons' ? fil : 'epreuves'}?lecon=${id}`, titre };
    }),
  );
  const outil = await createServer({ root: racine, server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error' });
  const { EXERCICES } = await outil.ssrLoadModule('/src/engine/exercices.ts');
  await outil.close();
  return [...planches, ...appareils, ...lecons, ...EXERCICES.map((x) => ({ lien: `${x.route}?train=${x.train}` }))];
}

const cibles = (await liens()).filter((c) => !filtre || c.lien.includes(filtre));
if (cibles.length === 0) {
  console.error(`Aucun lien ne contient « ${filtre} ».`);
  process.exit(2);
}
if (captures) mkdirSync(captures, { recursive: true });

const serveur = await preview({ root: racine, preview: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
const base = `http://127.0.0.1:${serveur.httpServer.address().port}/`;
const navigateur = await chromium.launch();
const defauts = [];

const uni = (t) => t.replace(/\s+/g, ' ').trim().toLowerCase();
const texteDe = (page) => page.evaluate(() => document.querySelector('#root').innerText);

async function visiter(ecran, file, planches) {
  const contexte = await navigateur.newContext({ ...ecran, nom: undefined, reducedMotion: 'reduce', serviceWorkers: 'block', locale: 'fr-FR' });
  const page = await contexte.newPage();
  let lien = '';
  const noter = (quoi) => defauts.push(`[${ecran.nom}] #${lien} : ${quoi}`);
  page.on('pageerror', (e) => noter(`erreur JavaScript : ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && noter(`console : ${m.text()}`));
  page.on('requestfailed', (r) => r.url().startsWith(base) && r.failure()?.errorText !== 'net::ERR_ABORTED' && noter(`fichier non chargé : ${r.url()}`));
  page.on('response', (r) => r.url().startsWith(base) && r.status() >= 400 && noter(`${r.status()} : ${r.url()}`));

  for (let cible = file.shift(); cible; cible = file.shift()) {
    lien = cible.lien;
    // Une page neuve par lien : les erreurs d'un écran ne débordent pas sur le suivant.
    await page.goto('about:blank');
    await page.goto(`${base}#${lien}`);
    const pret = await page
      .waitForFunction(() => !document.querySelector('.boot') && (document.querySelector('#root')?.innerText.trim().length ?? 0) > 40, null, { timeout: 10_000 })
      .catch(() => null);
    if (!pret) {
      noter('écran vide après 10 s');
      continue;
    }
    await page.waitForTimeout(250);
    const [planche, parametre] = lien.split('?');
    if (cible.titre) {
      const titres = await page.locator('h1, h2').allInnerTexts();
      if (!titres.some((t) => uni(t).includes(uni(cible.titre)))) noter(`le titre « ${cible.titre} » n'apparaît pas`);
    } else if (parametre) {
      if (!planches.has(planche)) {
        const temoin = await contexte.newPage();
        await temoin.goto(`${base}#${planche}`);
        await temoin.waitForFunction(() => !document.querySelector('.boot') && (document.querySelector('#root')?.innerText.trim().length ?? 0) > 40);
        await temoin.waitForTimeout(250);
        planches.set(planche, uni(await texteDe(temoin)));
        await temoin.close();
      }
      if (uni(await texteDe(page)) === planches.get(planche)) noter(`le lien n'ouvre rien : on reste sur la planche ${planche}`);
    }
    const [large, fenetre] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    if (large > ecran.viewport.width || fenetre > ecran.viewport.width) noter(`déborde en largeur : ${Math.max(large, fenetre)} px pour ${ecran.viewport.width}`);
    if (captures) await page.screenshot({ path: join(captures, `${ecran.nom}-${lien.replace(/[^a-z0-9]+/gi, '-')}.png`), fullPage: true });
  }
  await contexte.close();
}

/** Une réponse donnée puis le bouton Retour : la séance est close, et la mission suivante part de zéro. */
async function quitterParRetour() {
  const contexte = await navigateur.newContext({ viewport: ECRANS[0].viewport, reducedMotion: 'reduce', serviceWorkers: 'block', locale: 'fr-FR' });
  const page = await contexte.newPage();
  const noter = (quoi) => defauts.push(`[exercice quitté par Retour] ${quoi}`);
  page.on('pageerror', (e) => noter(`erreur JavaScript : ${e.message}`));
  const seances = () =>
    page.evaluate(
      () =>
        new Promise((ok, ko) => {
          const o = indexedDB.open('eopn-carnet');
          o.onerror = () => ko(o.error);
          o.onsuccess = () => {
            const r = o.result.transaction('seances').objectStore('seances').getAll();
            r.onerror = () => ko(r.error);
            r.onsuccess = () => (o.result.close(), ok(r.result));
          };
        }),
    );
  try {
    await page.goto(`${base}#accueil`);
    await page.locator('.nav').waitFor();
    await page.evaluate(() => (location.hash = 'calcul?train=mul'));
    await page.locator('.calc-prompt').waitFor();
    await page.keyboard.type('1');
    await page.keyboard.press('Enter');
    await page.getByText('1 RÉPONSES').waitFor();
    await page.goBack();
    await page.locator('.nav').waitFor();
    await page.waitForTimeout(300);
    const apres = await seances();
    if (apres.length !== 1 || apres[0].tentatives.length !== 1) noter(`1 séance de 1 réponse attendue, lu : ${apres.map((s) => s.tentatives.length).join(', ') || 'rien'}`);
    else if (apres[0].fin === null) noter('la séance reste ouverte : ses réponses ne comptent pas dans la progression');
    await page.evaluate(() => (location.hash = 'vol'));
    const compteur = await page.locator('.route-count').innerText();
    if (!compteur.startsWith('0 ')) noter(`la mission suivante reprend l'ancienne séance : ${compteur}`);
  } catch (e) {
    noter(e.message.split('\n')[0]);
  }
  await contexte.close();
}

await Promise.all(
  ECRANS.flatMap((ecran) => {
    const file = [...cibles];
    const planches = new Map(); // texte de chaque planche seule, témoin des liens profonds
    return Array.from({ length: PAGES_PAR_ECRAN }, () => visiter(ecran, file, planches));
  }),
);
if (!filtre) await quitterParRetour();
await navigateur.close();
await serveur.close();

if (defauts.length) {
  console.error(`${defauts.length} défaut(s) :\n${[...new Set(defauts)].join('\n')}`);
  process.exit(1);
}
console.log(`Parcours réussi : ${cibles.length} écrans × ${ECRANS.length} tailles, aucun défaut.`);
