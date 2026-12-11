import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './theme/global.css';
import '../design/stark/tokens.css';
import '../design/stark/stark.css';
import './theme/stark-app.css';
import { applyTheme } from './theme/tokens';
import { App } from './App';

applyTheme('nuit'); // thème par défaut le temps de lire les réglages

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Hors ligne : le service worker n'est enregistré que dans l'application elle-même, jamais dans un cadre d'aperçu.
if ('serviceWorker' in navigator && window.self === window.top && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
      /* sans service worker, l'application marche quand même en ligne */
    });
  });
}
