// JARVIS, serveur relais gratuit (Cloudflare Workers, offre Free) vers l'API Gemini (palier gratuit).
// La clé Gemini reste dans Cloudflare (secret GEMINI_KEY) : elle n'est jamais dans l'appli ni dans le dépôt public.
// Une phrase de passe (secret CODE) empêche un inconnu d'utiliser ton quota gratuit.
// Secrets à créer dans Cloudflare : GEMINI_KEY, CODE. Variable facultative : MODELE (par défaut gemini-3.5-flash-lite).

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
    if (!env.GEMINI_KEY || !env.CODE) return reponse({ erreur: 'Secrets GEMINI_KEY ou CODE absents dans Cloudflare.' }, 500, cors);
    if (req.headers.get('X-Jarvis-Code') !== env.CODE) return reponse({ erreur: 'Phrase de passe incorrecte.' }, 401, cors);

    let corps;
    try {
      corps = await req.json();
    } catch {
      return reponse({ erreur: 'Requête illisible.' }, 400, cors);
    }
    const { systeme, question } = corps || {};
    if (typeof systeme !== 'string' || typeof question !== 'string' || !question.trim() || systeme.length > 16000 || question.length > 4000) {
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
