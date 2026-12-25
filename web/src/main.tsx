import React from 'react';
import ReactDOM from 'react-dom/client';
import GameApp from './game/GameApp';

// A new address (a deep link, an old bookmark) starts clean.
let last = window.location.hash;
window.addEventListener('hashchange', () => {
  if (window.location.hash !== last) window.location.reload();
  last = window.location.hash;
});

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><GameApp /></React.StrictMode>);
