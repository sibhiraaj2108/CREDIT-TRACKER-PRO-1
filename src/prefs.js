/**
 * Shared preference for "Include Semester 5" used by both Dashboard and Categories.
 */
const STORAGE_KEY = 'ct_include_sem5';

export function getIncludeOngoing() {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setIncludeOngoing(value) {
  try {
    localStorage.setItem(STORAGE_KEY, String(Boolean(value)));
  } catch {
    // Ignore storage errors
  }
  return Boolean(value);
}
