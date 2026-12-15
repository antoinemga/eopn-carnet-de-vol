// JARVIS, serveur relais gratuit (Cloudflare Workers, offre Free) vers l'API Gemini (palier gratuit).
// La clé Gemini reste dans Cloudflare (secret GEMINI_KEY) : elle n'est jamais dans l'appli ni dans le dépôt public.
// Une phrase de passe (secret CODE) empêche un inconnu d'utiliser ton quota gratuit.
// Secrets à créer dans Cloudflare : GEMINI_KEY, CODE. Variable facultative : MODELE (par défaut gemini-3.5-flash-lite).
// Synchronisation du carnet (facultative) : un espace Workers KV lié sous le nom CARNET. Chemin /carnet.
// Les séances sont fusionnées par id (jamais écrasées) : PC et iPhone convergent vers le même carnet.

const MODELE_DEFAUT = 'gemini-3.5-flash-lite';

function reponse(corps, statut, cors) {
  return new Response(JSON.stringify(corps), { status: statut, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' } });
}

export default {
  async fetch(req, env) {
    const cors = {
      'Access-Control-Allow-Origin': req.headers.get('Origin') || '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Jarvis-Code',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST') {
      const pret = Boolean(env.GEMINI_KEY && env.CODE);
      return new Response(pret ? 'JARVIS en ligne' : 'JARVIS installé, mais il manque le secret GEMINI_KEY ou CODE', {
        headers: { ...cors, 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
    if (!env.CODE) return reponse({ erreur: 'Secret CODE absent dans Cloudflare.' }, 500, cors);
    if (req.headers.get('X-Jarvis-Code') !== env.CODE) return reponse({ erreur: 'Phrase de passe incorrecte.' }, 401, cors);
    if (new URL(req.url).pathname === '/carnet') return synchroniser(req, env, cors);
    if (!env.GEMINI_KEY) return reponse({ erreur: 'Secret GEMINI_KEY absent dans Cloudflare.' }, 500, cors);

    let corps;
    try {
      corps = await req.json();
    } catch {
      return reponse({ erreur: 'Requête illisible.' }, 400, cors);
    }
    const { systeme, question } = corps || {};
    if (typeof systeme !== 'string' || typeof question !== 'string' || !question.trim() || systeme.length > 24000 || question.length > 4000) {
      return reponse({ erreur: 'Question vide ou trop longue.' }, 400, cors);
    }

    const modele = env.MODELE || MODELE_DEFAUT;
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modele)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systeme }] },
        contents: [{ role: 'user', parts: [{ text: question }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 1500 },
      }),
    });
    let d = {};
    try {
      d = await r.json();
    } catch {
      /* réponse vide */
    }
    if (!r.ok) {
      const quota = r.status === 429;
      return reponse({ erreur: quota ? 'Quota gratuit du jour atteint : réessaie demain ou demande à Claude.' : d.error?.message || `Gemini a répondu ${r.status}.` }, quota ? 429 : 502, cors);
    }
    const texte = (d.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
    return reponse({ texte: texte || 'Pas de réponse.', modele }, 200, cors);
  },
};

/** Fusionne les séances reçues avec celles du serveur et renvoie celles que l'appareil n'a pas encore vues. */
async function synchroniser(req, env, cors) {
  if (!env.CARNET) return reponse({ erreur: 'Synchronisation non installée : il manque l’espace KV « CARNET » dans Cloudflare.' }, 501, cors);
  let corps;
  try {
    corps = await req.json();
  } catch {
    return reponse({ erreur: 'Requête illisible.' }, 400, cors);
  }
  const depuis = Number(corps?.depuis) || 0;
  const recues = Array.isArray(corps?.seances) ? corps.seances : [];
  const stock = (await env.CARNET.get('carnet', 'json')) || { seances: {} };
  const maintenant = Date.now();
  const envoyees = new Set();
  let ajout = 0;
  for (const s of recues) {
    if (!s || typeof s.id !== 'string' || !Array.isArray(s.tentatives) || s.fin == null) continue;
    envoyees.add(s.id);
    const deja = stock.seances[s.id];
    // une séance close ne change plus ; on garde la plus complète si deux copies existent
    if (!deja || (deja.s.tentatives?.length ?? 0) < s.tentatives.length) {
      stock.seances[s.id] = { s, r: maintenant };
      ajout++;
    }
  }
  if (ajout) await env.CARNET.put('carnet', JSON.stringify(stock));
  const pourToi = Object.values(stock.seances)
    .filter((x) => x.r > depuis && !envoyees.has(x.s.id))
    .map((x) => x.s);
  return reponse({ curseur: maintenant, seances: pourToi, total: Object.keys(stock.seances).length, ajoutees: ajout }, 200, cors);
}
