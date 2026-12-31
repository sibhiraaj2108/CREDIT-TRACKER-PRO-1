/**
 * Pure credit calculation functions (no DOM, no Firebase, no grades/GPA).
 */

export const DEFAULT_TOTAL_REQUIRED = 169;

/**
 * Determine whether a course status counts toward earned credits.
 */
export function doesCourseCount(course, includeOngoing = false) {
  if (!course || !course.status) return false;
  if (course.status === 'completed') return true;
  if (course.status === 'ongoing') return Boolean(includeOngoing);
  return false; // not_cleared and pending never count
}

/**
 * Match a course's category field against a category object (by id, code, or name).
 */
function matchesCategory(course, category) {
  const cVal = String(course.category || '').trim().toLowerCase();
  if (!cVal) return false;
  return (
    cVal === String(category.id || '').trim().toLowerCase() ||
    cVal === String(category.code || '').trim().toLowerCase() ||
    cVal === String(category.name || '').trim().toLowerCase()
  );
}

/**
 * Compute overall, per-category, and surplus summary.
 */
export function calculateDashboardStats({
  courses = [],
  categories = [],
  totalRequired = DEFAULT_TOTAL_REQUIRED,
  includeOngoing = false,
} = {}) {
  let completedCredits = 0;
  let ongoingCredits = 0;

  for (const course of courses) {
    const credits = Number(course.credits) || 0;
    if (course.status === 'completed') {
      completedCredits += credits;
    } else if (course.status === 'ongoing') {
      ongoingCredits += credits;
    }
  }

  const countedOngoingCredits = includeOngoing ? ongoingCredits : 0;
  const totalCounted = completedCredits + countedOngoingCredits;
  const overallLeft = Math.max(0, totalRequired - totalCounted);

  const categoryStats = categories.map((cat) => {
    const required = Number(cat.required) || 0;
    let earned = 0;
    let catCompleted = 0;
    let catOngoing = 0;

    for (const course of courses) {
      if (!matchesCategory(course, cat)) continue;
      const credits = Number(course.credits) || 0;
      if (course.status === 'completed') {
        catCompleted += credits;
      } else if (course.status === 'ongoing') {
        catOngoing += credits;
      }
      if (doesCourseCount(course, includeOngoing)) {
        earned += credits;
      }
    }

    const left = Math.max(0, required - earned);
    const extra = Math.max(0, earned - required);
    const ratio = required > 0 ? Math.min(1, earned / required) : earned > 0 ? 1 : 0;

    return {
      id: cat.id || cat.code || cat.name,
      code: cat.code || '',
      name: cat.name,
      required,
      earned,
      completed: catCompleted,
      ongoing: catOngoing,
      left,
      extra,
      isDone: left === 0,
      ratio,
    };
  });

  // Sort by most left first, then alphabetically by name
  categoryStats.sort((a, b) => {
    if (b.left !== a.left) return b.left - a.left;
    return a.name.localeCompare(b.name);
  });

  const sumCategoryLeft = categoryStats.reduce((sum, c) => sum + c.left, 0);
  const extraCategories = categoryStats.filter((c) => c.extra > 0);
  const hasSurplusMismatch = overallLeft !== sumCategoryLeft;

  return {
    totalRequired,
    includeOngoing: Boolean(includeOngoing),
    completedCredits,
    ongoingCredits,
    countedOngoingCredits,
    totalCounted,
    overallLeft,
    sumCategoryLeft,
    extraCategories,
    hasSurplusMismatch,
    categories: categoryStats,
  };
}

/**
 * Return the list of semester numbers to display in tabs and charts.
 * Always includes 1–5, plus any higher semester (6–8) that has at least one course.
 */
export function getAvailableSemesters(courses = [], baseMax = 5, hardMax = 8) {
  let highest = baseMax;
  for (const course of courses) {
    const sem = Number(course.semester);
    if (Number.isInteger(sem) && sem > highest && sem <= hardMax && course.status !== 'pending') {
      highest = sem;
    }
  }
  const list = [];
  for (let i = 1; i <= highest; i += 1) {
    list.push(i);
  }
  return list;
}

/**
 * Compute bar values for available semesters (1–5, plus 6–8 when they have courses).
 * Completed semesters count completed credits.
 * Any ongoing semester displays ongoing + completed credits and is flagged isOngoing = true.
 */
export function calculateSemesterBars(courses = [], maxSemester = null) {
  const sems = maxSemester ? Array.from({ length: maxSemester }, (_, i) => i + 1) : getAvailableSemesters(courses);
  const bySemester = new Map();
  for (const sem of sems) {
    bySemester.set(sem, { semester: sem, completed: 0, ongoing: 0 });
  }

  for (const course of courses) {
    const sem = Number(course.semester);
    if (!bySemester.has(sem)) continue;
    const credits = Number(course.credits) || 0;
    const bucket = bySemester.get(sem);
    if (course.status === 'completed') {
      bucket.completed += credits;
    } else if (course.status === 'ongoing') {
      bucket.ongoing += credits;
    }
  }

  const bars = Array.from(bySemester.values()).map((b) => {
    const isOngoing = b.ongoing > 0;
    const credits = b.completed + b.ongoing;
    return {
      semester: b.semester,
      label: `Semester ${b.semester}`,
      credits,
      completed: b.completed,
      ongoing: b.ongoing,
      isOngoing,
      statusText: isOngoing ? 'In progress' : 'Completed',
    };
  });

  const maxCredits = Math.max(1, ...bars.map((b) => b.credits));
  return bars.map((b) => ({
    ...b,
    ratio: b.credits / maxCredits,
  }));
}

/**
 * Normalize a course's term label (for Semester 5 split into Term 1 and Term 2).
 * Returns 1, 2, or null.
 */
export function getCourseTerm(course) {
  const raw = course?.term ?? course?.subTerm ?? course?.group ?? null;
  if (raw === null || raw === undefined) return null;
  const text = String(raw).trim().toLowerCase();
  if (text === '1' || text === 'term 1' || text === 't1') return 1;
  if (text === '2' || text === 'term 2' || text === 't2') return 2;
  return null;
}

/**
 * For every course code completed in a semester, record the semesters where it was completed.
 * Returns a helper lookup: getClearedInSemester(course) -> semester number or null.
 */
export function findClearedLaterSemester(course, allCourses = []) {
  if (!course || course.status !== 'not_cleared') return null;
  const targetCode = String(course.code || '').trim().toLowerCase();
  if (!targetCode) return null;
  const currentSem = Number(course.semester) || 0;

  let earliestLater = null;
  for (const other of allCourses) {
    if (other.status !== 'completed') continue;
    const otherCode = String(other.code || '').trim().toLowerCase();
    const otherSem = Number(other.semester) || 0;
    if (otherCode === targetCode && otherSem > currentSem) {
      if (earliestLater === null || otherSem < earliestLater) {
        earliestLater = otherSem;
      }
    }
  }
  return earliestLater;
}

/**
 * Build summary strip stats for a single semester.
 */
export function calculateSemesterSummary(courses = [], semester = 1, categories = []) {
  const semCourses = courses.filter((c) => Number(c.semester) === Number(semester));
  let completedCredits = 0;
  let ongoingCredits = 0;
  let completedCount = 0;
  const byCategory = new Map();

  for (const course of semCourses) {
    const credits = Number(course.credits) || 0;
    if (course.status === 'completed') {
      completedCredits += credits;
      completedCount += 1;
    } else if (course.status === 'ongoing') {
      ongoingCredits += credits;
    }

    if (course.status === 'completed' || course.status === 'ongoing') {
      const catDef = categories.find((cat) => matchesCategory(course, cat));
      const label = catDef?.code || catDef?.name || course.category || 'Other';
      byCategory.set(label, (byCategory.get(label) || 0) + credits);
    }
  }

  const isOngoing = ongoingCredits > 0;
  const credits = completedCredits + ongoingCredits;
  const categoryBreakdown = Array.from(byCategory.entries())
    .map(([label, value]) => ({ label, credits: value }))
    .sort((a, b) => b.credits - a.credits || a.label.localeCompare(b.label));

  return {
    semester: Number(semester),
    isOngoing,
    credits,
    completedCredits,
    ongoingCredits,
    courseCount: semCourses.length,
    completedCount,
    categoryBreakdown,
  };
}

/**
 * Resolve a course's display category label and short code.
 */
export function resolveCategoryInfo(course, categories = []) {
  const match = categories.find((cat) => matchesCategory(course, cat));
  if (match) {
    return {
      key: match.code || match.id || match.name,
      label: match.code || match.name,
      name: match.name,
    };
  }
  const fallback = String(course?.category || 'Other').trim();
  return { key: fallback, label: fallback, name: fallback };
}

/**
 * Filter courses in memory by search query, category key, and semester scope.
 */
export function filterSemesterCourses(
  courses = [],
  { query = '', category = 'all', semester = 5, searchAll = false, categories = [] } = {},
) {
  const q = String(query || '').trim().toLowerCase();
  const catFilter = String(category || 'all').trim().toLowerCase();

  return courses.filter((course) => {
    const sem = Number(course.semester);
    if (!searchAll && sem !== Number(semester)) return false;

    if (catFilter && catFilter !== 'all') {
      const info = resolveCategoryInfo(course, categories);
      const courseCat = String(course.category || '').trim().toLowerCase();
      if (
        info.key.toLowerCase() !== catFilter &&
        info.label.toLowerCase() !== catFilter &&
        info.name.toLowerCase() !== catFilter &&
        courseCat !== catFilter
      ) {
        return false;
      }
    }

    if (q) {
      const code = String(course.code || '').toLowerCase();
      const title = String(course.title || '').toLowerCase();
      if (!code.includes(q) && !title.includes(q)) return false;
    }

    return true;
  });
}

/**
 * Group a category's courses into Completed, In progress, and structured Still-to-take blocks.
 * When categoryStat.isDone is true, pending options are hidden.
 */
export function buildCategoryDetail(categoryStat, allCourses = [], categories = [], planRules = {}) {
  const catDef =
    categories.find(
      (c) =>
        String(c.code || '').toLowerCase() === String(categoryStat.code || '').toLowerCase() &&
        String(c.name || '').toLowerCase() === String(categoryStat.name || '').toLowerCase(),
    ) || categoryStat;

  const catCourses = allCourses.filter((course) => matchesCategory(course, catDef));

  const completed = catCourses
    .filter((c) => c.status === 'completed')
    .sort((a, b) => (Number(a.semester) || 99) - (Number(b.semester) || 99) || String(a.code).localeCompare(String(b.code)));

  const ongoing = catCourses
    .filter((c) => c.status === 'ongoing')
    .sort((a, b) => (Number(a.semester) || 99) - (Number(b.semester) || 99) || String(a.code).localeCompare(String(b.code)));

  const pendingPool = catCourses.filter((c) => c.status === 'pending');

  // If the category is already complete, hide pending options
  if (categoryStat.isDone) {
    return {
      completed,
      ongoing,
      pendingBlocks: [],
      pendingNote: null,
      hidePending: true,
    };
  }

  const ruleKey = String(categoryStat.code || categoryStat.id || '').toUpperCase();
  const rule = planRules[ruleKey] || null;
  const usedCodes = new Set();
  const byCode = new Map();
  for (const c of pendingPool) {
    const key = String(c.code || '').trim().toUpperCase();
    if (!byCode.has(key)) byCode.set(key, c);
  }

  const pendingBlocks = [];

  if (rule && Array.isArray(rule.blocks)) {
    for (const block of rule.blocks) {
      if (block.type === 'choose_path' && Array.isArray(block.paths)) {
        const paths = block.paths
          .map((p) => {
            const items = (p.codes || [])
              .map((code) => byCode.get(code.toUpperCase()))
              .filter(Boolean);
            for (const item of items) usedCodes.add(String(item.code || '').toUpperCase());
            const subtotal = items.reduce((s, x) => s + (Number(x.credits) || 0), 0);
            return { label: p.label, items, subtotal };
          })
          .filter((p) => p.items.length > 0);
        if (paths.length > 0) {
          pendingBlocks.push({
            type: 'choose_path',
            label: block.label || 'Choose ONE path',
            paths,
          });
        }
      } else {
        const items = (block.codes || [])
          .map((code) => byCode.get(code.toUpperCase()))
          .filter(Boolean);
        for (const item of items) usedCodes.add(String(item.code || '').toUpperCase());
        if (items.length > 0) {
          pendingBlocks.push({
            type: block.type,
            label: block.label,
            items,
          });
        }
      }
    }
  }

  // Any remaining pending courses in this category not listed in plan config
  const unlisted = pendingPool.filter((c) => !usedCodes.has(String(c.code || '').toUpperCase()));
  if (unlisted.length > 0) {
    pendingBlocks.push({
      type: 'other',
      label: pendingBlocks.length > 0 ? 'Other pending courses' : 'Available courses',
      items: unlisted,
    });
  }

  let pendingNote = null;
  if (pendingBlocks.length === 0 && categoryStat.left > 0) {
    if (rule?.emptyNoteTemplate) {
      pendingNote = rule.emptyNoteTemplate(categoryStat.left);
    } else if (rule?.fallbackNote) {
      pendingNote = rule.fallbackNote;
    } else if (categoryStat.ongoing > 0 && ongoing.length > 0 && ruleKey === 'PE') {
      pendingNote = `${categoryStat.ongoing} credit${categoryStat.ongoing === 1 ? '' : 's'} currently in progress.`;
    }
  }

  return {
    completed,
    ongoing,
    pendingBlocks,
    pendingNote,
    hidePending: false,
  };
}
