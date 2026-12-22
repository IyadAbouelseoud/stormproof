// Two programs share this page and never load together: the game, and the old seven screens at #classic
// (kept until release). Going from one to the other reloads, so neither's styles reach the other.
import React from 'react';
import ReactDOM from 'react-dom/client';
import { parseRoute } from './game/core/route';

const isClassic = (): boolean => parseRoute(window.location.hash).kind === 'classic';
const classic = isClassic();
let last = window.location.hash;
window.addEventListener('hashchange', () => {
  // Inside #classic its own router handles the address. Everything else starts clean.
  if (!(classic && isClassic()) && window.location.hash !== last) window.location.reload();
  last = window.location.hash;
});

const root = ReactDOM.createRoot(document.getElementById('root')!);
void (classic ? import('./classic') : import('./game/GameApp')).then(({ default: App }) => {
  root.render(<React.StrictMode><App /></React.StrictMode>);
});
