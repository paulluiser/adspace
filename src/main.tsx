import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/adspace.css';
import './styles/app.css';
import { App } from './App';
import { startContainerUnits } from './lib/cq';
import { detectCaps } from './lib/caps';

startContainerUnits();
// Weak or old devices skip costly effects.
if (detectCaps().lite) document.documentElement.classList.add('lite');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Service worker: lets players start and keep playing with no network.
// In development it's only registered by players, so the admin keeps normal hot reload.
const isPlayer = location.hash.startsWith('#/player');
if ('serviceWorker' in navigator && (import.meta.env.PROD || isPlayer)) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}
