import './styles/tokens.css';
import './styles/layout.css';
import './styles/dashboard.css';
import './styles/semesters.css';
import './styles/categories.css';
import './styles/modal.css';

import { signInWithGoogle, signOutUser, watchAuth } from './auth.js';
import { renderLoginView } from './views/login.js';

const THEME_KEY = 'ct_theme';
const appEl = document.getElementById('app');

function getTheme() {
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

function toggleTheme() {
  const next = getTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    // Ignore storage errors
  }
  return next;
}

watchAuth(async ({ user, error }) => {
  if (!user) {
    renderLoginView(appEl, {
      error,
      onSignIn: signInWithGoogle,
      onToggleTheme: toggleTheme,
      getTheme,
    });
    return;
  }

  // Lazy-load the signed-in shell, Firestore layer, and Dashboard only after login
  const { renderShellView } = await import('./views/shell.js');
  await renderShellView(appEl, {
    user,
    onSignOut: signOutUser,
    onToggleTheme: toggleTheme,
    getTheme,
  });
});

// Register service worker update notification ("New version available, refresh")
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  import('virtual:pwa-register')
    .then(({ registerSW }) => {
      const updateSW = registerSW({
        onNeedRefresh() {
          const region = document.createElement('div');
          region.className = 'toast-region';
          region.setAttribute('role', 'status');
          region.setAttribute('aria-live', 'polite');

          const toast = document.createElement('div');
          toast.className = 'toast';
          const msg = document.createElement('span');
          msg.className = 'toast-msg';
          msg.textContent = 'New version available';
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'toast-undo';
          btn.textContent = 'Refresh';
          btn.addEventListener('click', () => updateSW(true));
          toast.append(msg, btn);
          region.appendChild(toast);
          document.body.appendChild(region);
        },
      });
    })
    .catch(() => {
      // Ignore if PWA virtual module is unavailable
    });
}
