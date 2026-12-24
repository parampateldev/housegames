import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ToastProvider } from '@ui/index';
import { App } from './App';
import { watchForUpdates } from './lib/update';

// Restore the real path GitHub Pages' 404.html handed off (see public/404.html).
const params = new URLSearchParams(location.search);
const redirect = params.get('redirect');
if (redirect) {
  history.replaceState(null, '', '/housegames/' + redirect);
}

// After a deploy the old hashed files are gone, so a page opened before it can
// fail to load a game. Reload once to pick up the new build instead of breaking.
window.addEventListener('vite:preloadError', (e) => {
  const last = Number(sessionStorage.getItem('hg-reloaded') ?? 0);
  if (Date.now() - last < 30_000) return;
  e.preventDefault();
  sessionStorage.setItem('hg-reloaded', String(Date.now()));
  location.reload();
});

watchForUpdates();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename="/housegames">
      <ToastProvider>
        <App />
      </ToastProvider>
    </BrowserRouter>
  </StrictMode>,
);
