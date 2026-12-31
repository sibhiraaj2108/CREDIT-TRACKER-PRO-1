import { getFirstName } from '../auth.js';
import {
  batchUpdateCourseStatuses,
  deleteCourseDoc,
  generateCourseId,
  importUserData,
  loadUserData,
  restoreBackupData,
  saveCourseDoc,
  validateImportPayload,
} from '../data.js';
import { openBackupSheet, openCourseSheet, openUpdateResultsSheet } from './course-form.js';
import { renderDashboardSkeleton, renderDashboardView } from './dashboard.js';

/**
 * Signed-in application shell: header, nav placeholders, and main view outlet.
 */
export async function renderShellView(container, { user, onSignOut, onToggleTheme, getTheme }) {
  container.innerHTML = '';

  const shell = document.createElement('div');
  shell.className = 'shell';

  // Header
  const header = document.createElement('header');
  header.className = 'shell-header';

  const headerInner = document.createElement('div');
  headerInner.className = 'shell-header-inner';

  const brand = document.createElement('div');
  brand.className = 'brand';
  const mark = document.createElement('span');
  mark.className = 'brand-mark';
  mark.setAttribute('aria-hidden', 'true');
  mark.textContent = 'CT';
  const brandName = document.createElement('span');
  brandName.textContent = 'Credit Tracker';
  brand.append(mark, brandName);

  const actions = document.createElement('div');
  actions.className = 'header-actions';

  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'btn btn-primary header-cta';
  const addPlus = document.createElement('span');
  addPlus.setAttribute('aria-hidden', 'true');
  addPlus.textContent = '+';
  const addLbl = document.createElement('span');
  addLbl.className = 'header-cta-label';
  addLbl.textContent = 'Add course';
  addBtn.append(addPlus, addLbl);
  addBtn.setAttribute('aria-label', 'Add course');
  addBtn.hidden = true;

  const backupBtn = document.createElement('button');
  backupBtn.type = 'button';
  backupBtn.className = 'btn btn-secondary header-cta';
  backupBtn.textContent = 'Backup';
  backupBtn.hidden = true;

  const themeBtn = document.createElement('button');
  themeBtn.type = 'button';
  themeBtn.className = 'btn-icon';
  themeBtn.setAttribute('aria-label', 'Toggle color theme');
  themeBtn.textContent = getTheme() === 'dark' ? '☀️' : '🌙';
  themeBtn.addEventListener('click', () => {
    const next = onToggleTheme();
    themeBtn.textContent = next === 'dark' ? '☀️' : '🌙';
  });

  const avatarEl = createAvatar(user);

  const signOutBtn = document.createElement('button');
  signOutBtn.type = 'button';
  signOutBtn.className = 'btn btn-secondary';
  const soIcon = document.createElement('span');
  soIcon.setAttribute('aria-hidden', 'true');
  soIcon.textContent = '↪';
  const soLbl = document.createElement('span');
  soLbl.className = 'signout-label';
  soLbl.textContent = 'Sign out';
  signOutBtn.append(soIcon, soLbl);
  signOutBtn.addEventListener('click', () => {
    signOutBtn.disabled = true;
    onSignOut();
  });

  actions.append(addBtn, backupBtn, themeBtn, avatarEl, signOutBtn);
  headerInner.append(brand, actions);

  // Navigation bar
  const nav = document.createElement('nav');
  nav.className = 'shell-nav';
  nav.setAttribute('aria-label', 'Primary navigation');

  const dashTab = createNavTab('Dashboard', { active: true });
  const semTab = createNavTab('Semesters', { active: false });
  const catTab = createNavTab('Categories', { active: false });
  nav.append(dashTab, semTab, catTab);

  header.append(headerInner, nav);

  // Main content
  const skipLink = document.createElement('a');
  skipLink.href = '#main-content';
  skipLink.className = 'skip-link';
  skipLink.textContent = 'Skip to main content';

  const main = document.createElement('main');
  main.id = 'main-content';
  main.className = 'shell-main';

  const offlineBanner = document.createElement('div');
  offlineBanner.className = 'offline-banner';
  offlineBanner.setAttribute('role', 'status');
  offlineBanner.textContent = "You're offline — showing cached data. Changes will sync when reconnected.";
  offlineBanner.hidden = typeof navigator === 'undefined' ? true : navigator.onLine;

  const updateOfflineState = () => {
    offlineBanner.hidden = typeof navigator === 'undefined' ? true : navigator.onLine;
  };
  window.addEventListener('online', updateOfflineState);
  window.addEventListener('offline', updateOfflineState);

  const viewContainer = document.createElement('div');
  renderDashboardSkeleton(viewContainer);
  main.append(offlineBanner, viewContainer);

  const toastRegion = document.createElement('div');
  toastRegion.className = 'toast-region';
  toastRegion.setAttribute('role', 'status');
  toastRegion.setAttribute('aria-live', 'polite');

  shell.append(skipLink, header, main, toastRegion);
  container.appendChild(shell);

  let cachedData = null;
  let suppressNextHash = false;
  let undoTimer = null;

  function showToast(message, { undoLabel = null, onUndo = null, durationMs = 4500 } = {}) {
    if (undoTimer) {
      clearTimeout(undoTimer);
      undoTimer = null;
    }
    toastRegion.textContent = '';

    const toast = document.createElement('div');
    toast.className = 'toast';
    const msg = document.createElement('span');
    msg.className = 'toast-msg';
    msg.textContent = message;
    toast.appendChild(msg);

    if (undoLabel && typeof onUndo === 'function') {
      const undoBtn = document.createElement('button');
      undoBtn.type = 'button';
      undoBtn.className = 'toast-undo';
      undoBtn.textContent = undoLabel;
      undoBtn.addEventListener('click', async () => {
        if (undoTimer) clearTimeout(undoTimer);
        toast.remove();
        await onUndo();
      });
      toast.appendChild(undoBtn);
    }

    toastRegion.appendChild(toast);
    undoTimer = setTimeout(() => {
      toast.remove();
      undoTimer = null;
    }, durationMs);
  }

  async function handleSaveCourse(courseFields, { editingId, fromPendingCourse }) {
    const id = editingId || generateCourseId(courseFields.code, courseFields.semester);
    const savedCourse = {
      id,
      ...courseFields,
      fromPending: Boolean(fromPendingCourse || cachedData.courses.find((c) => c.id === id)?.fromPending),
    };

    const { pendingSync } = await saveCourseDoc(user.uid, id, savedCourse);

    if (editingId) {
      cachedData.courses = cachedData.courses.map((c) => (c.id === editingId ? savedCourse : c));
    } else {
      cachedData.courses = [...cachedData.courses, savedCourse];
    }

    // If picked from "Still to take", remove the pending option record so it leaves that list
    if (fromPendingCourse && fromPendingCourse.id) {
      await deleteCourseDoc(user.uid, fromPendingCourse.id);
      cachedData.courses = cachedData.courses.filter((c) => c.id !== fromPendingCourse.id);
    }

    await renderCurrentRoute();
    showToast(
      pendingSync
        ? `${savedCourse.code} saved on this device, will sync.`
        : editingId
          ? `Updated ${savedCourse.code}.`
          : `Added ${savedCourse.code}.`,
    );
  }

  async function handleDeleteCourse(course) {
    const snapshot = { ...course };
    const { pendingSync } = await deleteCourseDoc(user.uid, course.id);
    cachedData.courses = cachedData.courses.filter((c) => c.id !== course.id);

    // If it came from the options list and no other record of this code exists, restore a pending entry
    let restoredPending = null;
    const otherExists = cachedData.courses.some(
      (c) => String(c.code || '').toLowerCase() === String(course.code || '').toLowerCase(),
    );
    if (course.fromPending && !otherExists) {
      restoredPending = {
        id: `${course.code}-pending`,
        code: course.code,
        title: course.title,
        credits: course.credits,
        semester: null,
        term: null,
        category: course.category,
        status: 'pending',
        fromPending: false,
      };
      await saveCourseDoc(user.uid, restoredPending.id, restoredPending);
      cachedData.courses = [...cachedData.courses, restoredPending];
    }

    await renderCurrentRoute();
    showToast(
      pendingSync
        ? `Deleted ${course.code} on this device, will sync.`
        : `Deleted ${course.code}.`,
      {
        undoLabel: 'Undo',
        durationMs: 8000,
        onUndo: async () => {
          if (restoredPending) {
            await deleteCourseDoc(user.uid, restoredPending.id);
            cachedData.courses = cachedData.courses.filter((c) => c.id !== restoredPending.id);
          }
          await saveCourseDoc(user.uid, snapshot.id, snapshot);
          cachedData.courses = [...cachedData.courses, snapshot];
          await renderCurrentRoute();
          showToast(`Restored ${snapshot.code}.`);
        },
      },
    );
  }

  function openAddModal(prefill = {}, fromPendingCourse = null) {
    if (!cachedData) return;
    openCourseSheet({
      mode: 'add',
      initial: prefill,
      categories: cachedData.meta.categories || [],
      existingCourses: cachedData.courses || [],
      fromPendingCourse,
      onSave: handleSaveCourse,
    });
  }

  function openEditModal(course) {
    if (!cachedData) return;
    openCourseSheet({
      mode: 'edit',
      initial: course,
      categories: cachedData.meta.categories || [],
      existingCourses: cachedData.courses || [],
      onSave: handleSaveCourse,
      onDelete: handleDeleteCourse,
    });
  }

  addBtn.addEventListener('click', () => openAddModal());
  backupBtn.addEventListener('click', () => {
    if (!cachedData) return;
    openBackupSheet({
      data: cachedData,
      onRestore: async (validated) => {
        const oldIds = cachedData.courses.map((c) => c.id);
        await restoreBackupData(user.uid, validated, oldIds);
        cachedData = await loadUserData(user.uid);
        await renderCurrentRoute();
        showToast('Backup restored successfully.');
      },
    });
  });

  function parseRoute() {
    const hash = window.location.hash || '#/dashboard';
    const semMatch = hash.match(/^#\/semesters(?:\/([1-8]))?\/?$/i);
    if (semMatch) {
      return { view: 'semesters', semester: semMatch[1] ? Number(semMatch[1]) : 5, category: null };
    }
    const catMatch = hash.match(/^#\/categories(?:\/([^/]+))?\/?$/i);
    if (catMatch) {
      return {
        view: 'categories',
        semester: 5,
        category: catMatch[1] ? decodeURIComponent(catMatch[1]) : null,
      };
    }
    return { view: 'dashboard', semester: 5, category: null };
  }

  function setNavActive(view) {
    dashTab.removeAttribute('aria-current');
    semTab.removeAttribute('aria-current');
    catTab.removeAttribute('aria-current');

    if (view === 'semesters') {
      semTab.setAttribute('aria-current', 'page');
    } else if (view === 'categories') {
      catTab.setAttribute('aria-current', 'page');
    } else {
      dashTab.setAttribute('aria-current', 'page');
    }
  }

  async function renderCurrentRoute() {
    if (!cachedData) return;
    addBtn.hidden = false;
    backupBtn.hidden = false;
    const route = parseRoute();
    setNavActive(route.view);

    if (route.view === 'semesters') {
      const { renderSemestersView } = await import('./semesters.js');
      renderSemestersView(viewContainer, {
        data: cachedData,
        selectedSemester: route.semester,
        onSelectSemester: (sem) => {
          const target = `#/semesters/${sem}`;
          if (window.location.hash !== target) {
            suppressNextHash = true;
            window.location.hash = target;
          }
        },
        onEditCourse: openEditModal,
        onUpdateResults: (semester, ongoingCourses) => {
          openUpdateResultsSheet({
            semester,
            ongoingCourses,
            onSaveBatch: async (updates) => {
              const { pendingSync } = await batchUpdateCourseStatuses(user.uid, updates);
              const map = new Map(updates.map((u) => [u.id, u.status]));
              cachedData.courses = cachedData.courses.map((c) =>
                map.has(c.id) ? { ...c, status: map.get(c.id) } : c,
              );
              await renderCurrentRoute();
              showToast(
                pendingSync
                  ? `Semester ${semester} results saved on this device, will sync.`
                  : `Updated ${updates.length} Semester ${semester} results.`,
              );
            },
          });
        },
      });
      return;
    }

    if (route.view === 'categories') {
      const { renderCategoriesView } = await import('./categories.js');
      renderCategoriesView(viewContainer, {
        data: cachedData,
        openCategoryCode: route.category,
        onSelectCategory: (code) => {
          const target = code ? `#/categories/${encodeURIComponent(code)}` : '#/categories';
          if (window.location.hash !== target) {
            suppressNextHash = true;
            window.location.hash = target;
          }
        },
        onPickPendingCourse: (pendingCourse) => {
          openAddModal(
            {
              code: pendingCourse.code,
              title: pendingCourse.title,
              category: pendingCourse.category,
              credits: pendingCourse.credits,
              semester: 6,
              status: 'completed',
            },
            pendingCourse,
          );
        },
      });
      return;
    }

    renderDashboardView(viewContainer, {
      firstName: getFirstName(user),
      data: cachedData,
    });
  }

  dashTab.addEventListener('click', () => {
    window.location.hash = '#/dashboard';
  });

  semTab.addEventListener('click', () => {
    if (!window.location.hash.startsWith('#/semesters/')) {
      window.location.hash = '#/semesters/5';
    }
  });

  catTab.addEventListener('click', () => {
    if (!window.location.hash.startsWith('#/categories')) {
      window.location.hash = '#/categories';
    }
  });

  const handleHashChange = () => {
    if (suppressNextHash) {
      suppressNextHash = false;
      return;
    }
    renderCurrentRoute();
  };
  window.addEventListener('hashchange', handleHashChange);

  // Clean up window listeners if signed out
  signOutBtn.addEventListener('click', () => {
    window.removeEventListener('hashchange', handleHashChange);
    window.removeEventListener('online', updateOfflineState);
    window.removeEventListener('offline', updateOfflineState);
  });

  try {
    const data = await loadUserData(user.uid);
    if (!data || data.courses.length === 0) {
      renderImportCard(viewContainer, {
        uid: user.uid,
        onImported: async () => {
          renderDashboardSkeleton(viewContainer);
          cachedData = await loadUserData(user.uid);
          await renderCurrentRoute();
        },
      });
      return;
    }

    cachedData = data;
    await renderCurrentRoute();
  } catch (err) {
    viewContainer.textContent = '';
    const box = document.createElement('div');
    box.className = 'banner banner-error';
    box.setAttribute('role', 'alert');
    box.textContent = `Could not load your credit data: ${err?.message || 'Unknown error'}`;
    viewContainer.appendChild(box);
  }
}

function createAvatar(user) {
  if (user.photoURL) {
    const img = document.createElement('img');
    img.className = 'avatar';
    img.src = user.photoURL;
    img.alt = `${getFirstName(user)}'s profile photo`;
    img.referrerPolicy = 'no-referrer';
    return img;
  }
  const fallback = document.createElement('div');
  fallback.className = 'avatar';
  fallback.setAttribute('aria-label', getFirstName(user));
  fallback.textContent = getFirstName(user).charAt(0).toUpperCase();
  return fallback;
}

function createNavTab(label, { active = false, disabled = false } = {}) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'nav-tab';
  btn.textContent = label;
  if (active) {
    btn.setAttribute('aria-current', 'page');
  }
  if (disabled) {
    btn.disabled = true;
    btn.title = 'Coming in a later part';
  }
  return btn;
}

function renderImportCard(container, { uid, onImported }) {
  container.innerHTML = '';

  const card = document.createElement('section');
  card.className = 'glass-card import-card';
  card.setAttribute('aria-labelledby', 'import-title');

  const title = document.createElement('h2');
  title.id = 'import-title';
  title.textContent = 'Import my data';

  const desc = document.createElement('p');
  desc.innerHTML =
    'Your private database is empty. Select your local <code>credits-data.json</code> file to validate and upload it once to Firestore. The file is never bundled into this app.';

  const statusBox = document.createElement('div');
  statusBox.className = 'banner banner-error';
  statusBox.setAttribute('role', 'alert');
  statusBox.hidden = true;

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = 'application/json,.json';
  fileInput.className = 'sr-only';
  fileInput.id = 'import-file-input';

  const importBtn = document.createElement('button');
  importBtn.type = 'button';
  importBtn.className = 'btn btn-primary';
  importBtn.textContent = 'Choose credits-data.json';
  importBtn.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;

    statusBox.hidden = true;
    importBtn.disabled = true;
    importBtn.innerHTML = '<span class="spinner" aria-hidden="true"></span><span>Validating &amp; importing…</span>';

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const validated = validateImportPayload(parsed);
      await importUserData(uid, validated);
      await onImported();
    } catch (err) {
      statusBox.textContent = err?.message || 'Could not import that JSON file.';
      statusBox.hidden = false;
      importBtn.disabled = false;
      importBtn.textContent = 'Choose credits-data.json';
      fileInput.value = '';
    }
  });

  card.append(title, desc, statusBox, fileInput, importBtn);
  container.appendChild(card);
}
