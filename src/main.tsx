import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './theme/global.css';
import { applyTheme } from './theme/tokens';
import { App } from './App';

applyTheme('nuit'); // thème par défaut le temps de lire les réglages

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
