import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { getDb } from './firestore.js';

export const VALID_STATUSES = new Set(['completed', 'ongoing', 'not_cleared', 'pending']);
export const EDITABLE_STATUSES = new Set(['completed', 'ongoing', 'not_cleared']);

/**
 * Validate a course form entry against business rules (pure function).
 * Returns { valid: true, course } or { valid: false, error }.
 */
export function validateCourseInput(input, existingCourses = [], editingId = null) {
  const code = String(input?.code ?? '').trim();
  const title = String(input?.title ?? '').trim();
  const category = String(input?.category ?? '').trim();
  const termRaw = input?.term !== null && input?.term !== undefined ? String(input.term).trim() : '';
  const status = String(input?.status ?? '').trim().toLowerCase();

  const creditsNum = Number(input?.credits);
  const semNum = Number(input?.semester);

  if (!code) return { valid: false, error: 'Course code is required.' };
  if (!title) return { valid: false, error: 'Course title is required.' };
  if (!category) return { valid: false, error: 'Category is required.' };
  if (!Number.isInteger(semNum) || semNum < 1 || semNum > 8) {
    return { valid: false, error: 'Semester must be a whole number from 1 to 8.' };
  }
  if (!Number.isInteger(creditsNum) || creditsNum < 0 || creditsNum > 12) {
    return { valid: false, error: 'Credits must be a whole number from 0 to 12.' };
  }
  if (!VALID_STATUSES.has(status)) {
    return { valid: false, error: 'Status must be completed, ongoing, or not_cleared.' };
  }

  const normalizedCode = code.toLowerCase();
  const others = existingCourses.filter((c) => c.id !== editingId && c.status !== 'pending');

  // Same code cannot be completed twice
  if (status === 'completed') {
    const dupCompleted = others.find(
      (c) =>
        String(c.code || '').trim().toLowerCase() === normalizedCode &&
        c.status === 'completed',
    );
    if (dupCompleted) {
      return {
        valid: false,
        error: `${code} is already completed in Semester ${dupCompleted.semester}. A course cannot be completed twice.`,
      };
    }
  }

  // Same code cannot appear twice in the same semester
  const dupSameSem = others.find(
    (c) =>
      String(c.code || '').trim().toLowerCase() === normalizedCode &&
      Number(c.semester) === semNum,
  );
  if (dupSameSem) {
    return {
      valid: false,
      error: `${code} already exists in Semester ${semNum}.`,
    };
  }

  return {
    valid: true,
    course: {
      code,
      title,
      category,
      credits: creditsNum,
      semester: semNum,
      term: termRaw || null,
      status,
    },
  };
}

export function generateCourseId(code, semester) {
  const safe = sanitizeDocId(String(code || 'course').trim());
  const stamp = Date.now().toString(36);
  return `${safe}-s${semester}-${stamp}`;
}

/**
 * Create or update a single course document.
 * Resolves with { pendingSync: true } when offline so the UI can notify the user.
 */
export async function saveCourseDoc(uid, courseId, courseData) {
  const db = getDb();
  const ref = doc(db, 'users', uid, 'courses', courseId);
  const payload = {
    code: courseData.code,
    title: courseData.title,
    credits: Number(courseData.credits),
    semester: courseData.semester !== null && courseData.semester !== undefined ? Number(courseData.semester) : null,
    term: courseData.term ?? null,
    category: courseData.category,
    status: courseData.status,
    fromPending: Boolean(courseData.fromPending),
    updatedAt: serverTimestamp(),
  };

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    // Queue in Firestore persistent local cache without blocking UI forever
    setDoc(ref, payload).catch(() => {});
    return { pendingSync: true };
  }

  await setDoc(ref, payload);
  return { pendingSync: false };
}

/**
 * Delete a single course document.
 */
export async function deleteCourseDoc(uid, courseId) {
  const db = getDb();
  const ref = doc(db, 'users', uid, 'courses', courseId);

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    deleteDoc(ref).catch(() => {});
    return { pendingSync: true };
  }

  await deleteDoc(ref);
  return { pendingSync: false };
}

/**
 * Update statuses of multiple courses in one atomic batch (used by "Update results").
 */
export async function batchUpdateCourseStatuses(uid, updates) {
  const db = getDb();
  const batch = writeBatch(db);
  for (const item of updates) {
    const ref = doc(db, 'users', uid, 'courses', item.id);
    batch.update(ref, {
      status: item.status,
      updatedAt: serverTimestamp(),
    });
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    batch.commit().catch(() => {});
    return { pendingSync: true };
  }

  await batch.commit();
  return { pendingSync: false };
}

/**
 * Replace all user metadata and courses atomically from a validated backup JSON.
 */
export async function restoreBackupData(uid, validated, existingCourseIds = []) {
  const db = getDb();
  const batch = writeBatch(db);

  const userRef = doc(db, 'users', uid);
  batch.set(userRef, {
    ...validated.meta,
    courseCount: validated.courses.length,
    importedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const incomingIds = new Set(validated.courses.map((c) => c.id));
  for (const oldId of existingCourseIds) {
    if (!incomingIds.has(oldId)) {
      batch.delete(doc(db, 'users', uid, 'courses', oldId));
    }
  }

  for (const course of validated.courses) {
    const courseRef = doc(db, 'users', uid, 'courses', course.id);
    batch.set(courseRef, {
      code: course.code,
      title: course.title,
      credits: course.credits,
      semester: course.semester,
      term: course.term ?? null,
      category: course.category,
      status: course.status,
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();
}

/**
 * Validate and normalize an uploaded credits-data.json payload.
 * Never invents courses or credits — throws a clear error if required fields are missing.
 */
export function validateImportPayload(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('The JSON file must be an object.');
  }

  const categories = Array.isArray(raw.categories) ? raw.categories : null;
  const courses = Array.isArray(raw.courses) ? raw.courses : null;

  if (!categories || categories.length === 0) {
    throw new Error('Missing or empty "categories" array in credits-data.json.');
  }
  if (!courses || courses.length === 0) {
    throw new Error('Missing or empty "courses" array in credits-data.json.');
  }

  const totalRequired = Number(raw.totalRequired ?? 169);
  if (!Number.isFinite(totalRequired) || totalRequired <= 0) {
    throw new Error('"totalRequired" must be a positive number.');
  }

  const normalizedCategories = categories.map((cat, idx) => {
    const code = String(cat?.code ?? cat?.id ?? '').trim();
    const name = String(cat?.name ?? '').trim();
    const required = Number(cat?.required ?? cat?.requiredCredits);
    if (!name || !Number.isFinite(required) || required < 0) {
      throw new Error(`Category at index ${idx} must have a "name" and numeric "required" credits.`);
    }
    return {
      id: code || slugify(name),
      code: code || slugify(name).toUpperCase(),
      name,
      required,
    };
  });

  const normalizedCourses = courses.map((course, idx) => {
    const code = String(course?.code ?? course?.id ?? `course-${idx + 1}`).trim();
    const title = String(course?.title ?? course?.name ?? '').trim();
    const credits = Number(course?.credits);
    const semester = Number(course?.semester);
    const category = String(course?.category ?? '').trim();
    const status = String(course?.status ?? '').trim().toLowerCase();
    const term = course?.term ?? course?.subTerm ?? course?.group ?? null;

    if (!title) {
      throw new Error(`Course at index ${idx} (${code}) is missing a "title" (or "name").`);
    }
    if (!Number.isFinite(credits) || credits < 0) {
      throw new Error(`Course "${code}" has invalid "credits".`);
    }
    if (!category) {
      throw new Error(`Course "${code}" is missing a "category".`);
    }
    if (!VALID_STATUSES.has(status)) {
      throw new Error(
        `Course "${code}" has invalid status "${status}". Expected: completed, ongoing, not_cleared, or pending.`,
      );
    }

    const semNum = Number.isFinite(semester) ? semester : null;
    const uniqueKey = semNum !== null ? `${code}-s${semNum}-${idx}` : `${code}-${idx}`;

    return {
      id: sanitizeDocId(uniqueKey),
      code,
      title,
      credits,
      semester: semNum,
      term: term !== null && String(term).trim() !== '' ? String(term).trim() : null,
      category,
      status,
    };
  });

  return {
    meta: {
      degree: String(raw.degree ?? 'B.Tech AI & DS').trim(),
      regulation: String(raw.regulation ?? '2024').trim(),
      totalRequired,
      categories: normalizedCategories,
    },
    courses: normalizedCourses,
  };
}

/**
 * Load user profile metadata and courses from Firestore (uses persistent local cache).
 * Returns null if the user has not imported data yet.
 */
export async function loadUserData(uid) {
  const db = getDb();
  const userRef = doc(db, 'users', uid);
  const userSnap = await getDoc(userRef);

  if (!userSnap.exists()) {
    return null;
  }

  const coursesRef = collection(db, 'users', uid, 'courses');
  const coursesSnap = await getDocs(coursesRef);
  const courses = coursesSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  return {
    meta: userSnap.data(),
    courses,
  };
}

/**
 * Atomically write validated metadata and all courses to Firestore in a single batch.
 */
export async function importUserData(uid, validated) {
  const db = getDb();
  const batch = writeBatch(db);

  const userRef = doc(db, 'users', uid);
  batch.set(userRef, {
    ...validated.meta,
    courseCount: validated.courses.length,
    importedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  for (const course of validated.courses) {
    const courseRef = doc(db, 'users', uid, 'courses', course.id);
    batch.set(courseRef, {
      code: course.code,
      title: course.title,
      credits: course.credits,
      semester: course.semester,
      term: course.term ?? null,
      category: course.category,
      status: course.status,
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();
}

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function sanitizeDocId(text) {
  return text.replace(/[\/#?[\]]+/g, '-');
}
