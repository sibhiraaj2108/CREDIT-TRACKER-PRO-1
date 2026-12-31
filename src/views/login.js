/**
 * Public Login screen — split VR-style neon hero layout with 3D abstract art.
 */
export function renderLoginView(container, { error, onSignIn, onToggleTheme, getTheme }) {
  container.textContent = '';

  const page = document.createElement('main');
  page.className = 'login-page';

  const gridBg = document.createElement('div');
  gridBg.className = 'perspective-grid';
  gridBg.setAttribute('aria-hidden', 'true');

  const shell = document.createElement('div');
  shell.className = 'login-shell';

  // Left side: headline, subtitle, Google pill CTA
  const card = document.createElement('section');
  card.className = 'glass-card login-card';
  card.setAttribute('aria-labelledby', 'login-title');

  const topBar = document.createElement('div');
  topBar.className = 'login-top-bar';

  const brand = document.createElement('div');
  brand.className = 'login-brand';
  const mark = document.createElement('span');
  mark.className = 'brand-mark';
  mark.setAttribute('aria-hidden', 'true');
  mark.textContent = 'CT';
  const brandTxt = document.createElement('span');
  brandTxt.textContent = 'Credit Tracker';
  brand.append(mark, brandTxt);

  const themeBtn = document.createElement('button');
  themeBtn.type = 'button';
  themeBtn.className = 'btn-icon';
  themeBtn.setAttribute('aria-label', 'Toggle color theme');
  themeBtn.textContent = getTheme() === 'dark' ? '☀️' : '🌙';
  themeBtn.addEventListener('click', () => {
    const next = onToggleTheme();
    themeBtn.textContent = next === 'dark' ? '☀️' : '🌙';
  });
  topBar.append(brand, themeBtn);

  const title = document.createElement('h1');
  title.id = 'login-title';
  title.className = 'login-title';
  const line1 = document.createElement('span');
  line1.textContent = 'Track every ';
  const line2 = document.createElement('span');
  line2.className = 'gradient-text';
  line2.textContent = 'credit';
  title.append(line1, line2);

  const subtitle = document.createElement('p');
  subtitle.className = 'login-subtitle';
  subtitle.textContent = 'Private B.Tech AI & DS (Regulation 2024) tracker for all 169 credits.';

  const actions = document.createElement('div');
  actions.className = 'login-actions';

  const errorBox = document.createElement('div');
  errorBox.className = 'banner banner-error';
  errorBox.setAttribute('role', 'alert');
  errorBox.hidden = !error;
  errorBox.textContent = error || '';

  const googleBtn = document.createElement('button');
  googleBtn.type = 'button';
  googleBtn.className = 'btn btn-primary google-btn';
  googleBtn.textContent = 'Continue with Google';

  googleBtn.addEventListener('click', async () => {
    errorBox.hidden = true;
    googleBtn.disabled = true;
    googleBtn.textContent = '';
    const spinner = document.createElement('span');
    spinner.className = 'spinner';
    spinner.setAttribute('aria-hidden', 'true');
    const lbl = document.createElement('span');
    lbl.textContent = 'Signing in…';
    googleBtn.append(spinner, lbl);

    try {
      await onSignIn();
    } catch (err) {
      errorBox.textContent = formatAuthError(err);
      errorBox.hidden = false;
      googleBtn.disabled = false;
      googleBtn.textContent = 'Continue with Google';
    }
  });

  actions.append(errorBox, googleBtn);
  card.append(topBar, title, subtitle, actions);

  // Right side: layered Liquid Glass circles
  const artWrap = document.createElement('div');
  artWrap.className = 'glass-orbs';
  artWrap.setAttribute('aria-hidden', 'true');
  const outer = document.createElement('div');
  outer.className = 'glass-orb orb-outer';
  const mid = document.createElement('div');
  mid.className = 'glass-orb orb-mid';
  const inner = document.createElement('div');
  inner.className = 'glass-orb orb-inner';
  artWrap.append(outer, mid, inner);

  shell.append(card, artWrap);
  page.appendChild(shell);
  container.appendChild(page);
}

function formatAuthError(err) {
  const code = err?.code || '';
  if (code === 'auth/popup-closed-by-user') {
    return 'Sign-in was cancelled. Click the button again when you are ready.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Your browser blocked the sign-in popup. Please allow popups for this site.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while signing in. Check your internet connection and try again.';
  }
  return err?.message || 'Unable to sign in right now. Please try again.';
}
