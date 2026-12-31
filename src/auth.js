import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { getFirebaseAuth, isFirebaseConfigured } from './firebase.js';

const ALLOWED_EMAIL = (import.meta.env.VITE_ALLOWED_EMAIL || '').trim().toLowerCase();

export { isFirebaseConfigured };

export function isAllowedUser(user) {
  if (!user || !user.email || !ALLOWED_EMAIL) return false;
  return user.emailVerified && user.email.trim().toLowerCase() === ALLOWED_EMAIL;
}

/**
 * Listen for auth state changes and immediately sign out unauthorized accounts.
 */
export function watchAuth(onResult) {
  if (!isFirebaseConfigured()) {
    onResult({ user: null, error: 'Firebase is not configured yet. Copy .env.example to .env.local and fill in your values.' });
    return () => {};
  }

  const auth = getFirebaseAuth();
  return onAuthStateChanged(auth, async (user) => {
    if (!user) {
      onResult({ user: null, error: null });
      return;
    }

    if (!isAllowedUser(user)) {
      const rejectedEmail = user.email || 'this account';
      await signOut(auth);
      onResult({
        user: null,
        error: `Access denied for ${rejectedEmail}. This private tracker only allows the owner's verified Google account.`,
      });
      return;
    }

    onResult({ user, error: null });
  });
}

export async function signInWithGoogle() {
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase is not configured. Please create .env.local from .env.example first.');
  }

  const auth = getFirebaseAuth();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  const result = await signInWithPopup(auth, provider);
  if (!isAllowedUser(result.user)) {
    const rejectedEmail = result.user?.email || 'this account';
    await signOut(auth);
    throw new Error(
      `Access denied for ${rejectedEmail}. This private tracker only allows the owner's verified Google account.`,
    );
  }
  return result.user;
}

export async function signOutUser() {
  if (!isFirebaseConfigured()) return;
  await signOut(getFirebaseAuth());
}

export function getFirstName(user) {
  const raw = user?.displayName?.trim();
  if (!raw) return 'there';
  return raw.split(/\s+/)[0];
}
