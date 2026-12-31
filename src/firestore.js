import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { ensureApp } from './firebase.js';

let cachedDb = null;

/**
 * Isolated in its own module so the Login screen bundle never imports Firestore.
 */
export function getDb() {
  if (!cachedDb) {
    cachedDb = initializeFirestore(ensureApp(), {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  }
  return cachedDb;
}
