import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/theme/global.css';
import '../../src/shell/shell.css';
import '../stark/tokens.css';
import '../stark/stark.css';
import './playground.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
