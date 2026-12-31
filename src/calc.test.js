import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCategoryDetail,
  calculateDashboardStats,
  calculateSemesterBars,
  calculateSemesterSummary,
  filterSemesterCourses,
  findClearedLaterSemester,
  getAvailableSemesters,
} from './calc.js';

// Small made-up sample dataset (not real student records)
const SAMPLE_CATEGORIES = [
  { id: 'core', code: 'CORE', name: 'Core Theory', required: 10 },
  { id: 'lab', code: 'LAB', name: 'Practical Labs', required: 4 },
  { id: 'open', code: 'OPEN', name: 'Open Electives', required: 6 },
];

const SAMPLE_COURSES = [
  { code: 'C101', title: 'Intro Course', credits: 4, semester: 1, category: 'CORE', status: 'completed' },
  { code: 'C102', title: 'Data Basics', credits: 4, semester: 2, category: 'CORE', status: 'completed' },
  { code: 'C103', title: 'Failed Attempt', credits: 3, semester: 2, category: 'CORE', status: 'not_cleared' },
  { code: 'L101', title: 'Lab One', credits: 4, semester: 1, category: 'LAB', status: 'completed' },
  { code: 'L201', title: 'Extra Lab', credits: 2, semester: 5, category: 'LAB', status: 'ongoing' },
  { code: 'C501', title: 'Current Theory', credits: 3, semester: 5, category: 'CORE', status: 'ongoing' },
  { code: 'O901', title: 'Future Option', credits: 3, semester: 6, category: 'OPEN', status: 'pending' },
];

test('switch OFF: counts completed only and ignores ongoing, not_cleared, pending', () => {
  const stats = calculateDashboardStats({
    courses: SAMPLE_COURSES,
    categories: SAMPLE_CATEGORIES,
    totalRequired: 20,
    includeOngoing: false,
  });

  assert.equal(stats.completedCredits, 12);
  assert.equal(stats.ongoingCredits, 5);
  assert.equal(stats.countedOngoingCredits, 0);
  assert.equal(stats.totalCounted, 12);
  assert.equal(stats.overallLeft, 8);
  assert.equal(stats.sumCategoryLeft, 8);
  assert.equal(stats.hasSurplusMismatch, false);

  // Sorted by most left first: Open Electives (6), Core Theory (2), Practical Labs (0)
  assert.deepEqual(
    stats.categories.map((c) => [c.name, c.earned, c.left]),
    [
      ['Open Electives', 0, 6],
      ['Core Theory', 8, 2],
      ['Practical Labs', 4, 0],
    ],
  );
});

test('switch ON: counts ongoing and does not carry extra category credits into others', () => {
  const stats = calculateDashboardStats({
    courses: SAMPLE_COURSES,
    categories: SAMPLE_CATEGORIES,
    totalRequired: 20,
    includeOngoing: true,
  });

  assert.equal(stats.completedCredits, 12);
  assert.equal(stats.countedOngoingCredits, 5);
  assert.equal(stats.totalCounted, 17);
  assert.equal(stats.overallLeft, 3);

  // Practical Labs has 6/4 -> 0 left and 2 extra credits; Core Theory has 11/10 -> 0 left and 1 extra credit.
  // Open Electives still needs all 6 credits (extras never reduce another category).
  assert.equal(stats.sumCategoryLeft, 6);
  assert.equal(stats.hasSurplusMismatch, true);
  assert.deepEqual(
    stats.extraCategories.map((c) => [c.name, c.extra]),
    [
      ['Core Theory', 1],
      ['Practical Labs', 2],
    ],
  );
});

test('semester bars: ignores not_cleared and flags ongoing semester', () => {
  const bars = calculateSemesterBars(SAMPLE_COURSES, 5);
  assert.equal(bars.length, 5);
  assert.equal(bars[0].credits, 8); // Sem 1: 4 + 4
  assert.equal(bars[1].credits, 4); // Sem 2: ignores not_cleared (3)
  assert.equal(bars[4].credits, 5); // Sem 5: 2 + 3 ongoing
  assert.equal(bars[4].isOngoing, true);
  assert.equal(bars[4].statusText, 'In progress');
});

test('findClearedLaterSemester detects retake completed in a later semester', () => {
  const courses = [
    { code: 'H101', title: 'Ethics', credits: 2, semester: 3, category: 'CORE', status: 'not_cleared' },
    { code: 'H101', title: 'Ethics', credits: 2, semester: 4, category: 'CORE', status: 'completed' },
  ];
  assert.equal(findClearedLaterSemester(courses[0], courses), 4);
  assert.equal(findClearedLaterSemester(courses[1], courses), null);
});

test('semester summary and in-memory filter count 0-credit courses and exclude not_cleared credits', () => {
  const courses = [
    { code: 'A101', title: 'Zero Credit Seminar', credits: 0, semester: 3, category: 'CORE', status: 'completed' },
    { code: 'A102', title: 'Ethics', credits: 2, semester: 3, category: 'CORE', status: 'not_cleared' },
    { code: 'A103', title: 'Algorithms', credits: 4, semester: 3, category: 'CORE', status: 'completed' },
    { code: 'A201', title: 'Deep Learning', credits: 4, semester: 5, category: 'CORE', status: 'ongoing' },
  ];

  const summary = calculateSemesterSummary(courses, 3, SAMPLE_CATEGORIES);
  assert.equal(summary.courseCount, 3);
  assert.equal(summary.completedCount, 2); // 0-credit seminar counts as done
  assert.equal(summary.credits, 4); // not_cleared (2) excluded

  const filtered = filterSemesterCourses(courses, {
    query: 'alg',
    category: 'CORE',
    semester: 3,
    searchAll: false,
    categories: SAMPLE_CATEGORIES,
  });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].code, 'A103');

  const allMatches = filterSemesterCourses(courses, {
    query: 'a',
    category: 'all',
    semester: 3,
    searchAll: true,
    categories: SAMPLE_CATEGORIES,
  });
  assert.equal(allMatches.length, 4);
});

test('buildCategoryDetail groups choose-one options and hides pending when done', () => {
  const cats = [
    { id: 'es', code: 'ES', name: 'Engineering Science', required: 6 },
    { id: 'pe', code: 'PE', name: 'Professional Electives', required: 3 },
  ];
  const courses = [
    { code: 'ES101', title: 'Basics', credits: 3, semester: 1, category: 'ES', status: 'completed' },
    { code: 'OPT1', title: 'Option A', credits: 3, semester: 6, category: 'ES', status: 'pending' },
    { code: 'OPT2', title: 'Option B', credits: 3, semester: 6, category: 'ES', status: 'pending' },
    { code: 'PE101', title: 'Elective 1', credits: 3, semester: 4, category: 'PE', status: 'completed' },
    { code: 'PE202', title: 'Extra Pending', credits: 3, semester: 6, category: 'PE', status: 'pending' },
  ];
  const rules = {
    ES: { blocks: [{ type: 'choose_one', label: 'Choose ONE', codes: ['OPT1', 'OPT2'] }] },
  };
  const stats = calculateDashboardStats({ courses, categories: cats, totalRequired: 9, includeOngoing: false });
  const esStat = stats.categories.find((c) => c.code === 'ES');
  const peStat = stats.categories.find((c) => c.code === 'PE');

  const esDetail = buildCategoryDetail(esStat, courses, cats, rules);
  assert.equal(esDetail.hidePending, false);
  assert.equal(esDetail.pendingBlocks.length, 1);
  assert.equal(esDetail.pendingBlocks[0].type, 'choose_one');
  assert.equal(esDetail.pendingBlocks[0].items.length, 2);

  const peDetail = buildCategoryDetail(peStat, courses, cats, rules);
  assert.equal(peDetail.hidePending, true);
  assert.equal(peDetail.pendingBlocks.length, 0);
});

test('getAvailableSemesters expands dynamically when Semesters 6-8 have courses', () => {
  assert.deepEqual(getAvailableSemesters([]), [1, 2, 3, 4, 5]);
  assert.deepEqual(
    getAvailableSemesters([{ code: 'X601', semester: 6, status: 'pending' }]),
    [1, 2, 3, 4, 5],
  );
  assert.deepEqual(
    getAvailableSemesters([{ code: 'X601', semester: 6, status: 'completed' }]),
    [1, 2, 3, 4, 5, 6],
  );
  assert.deepEqual(
    getAvailableSemesters([{ code: 'X801', semester: 8, status: 'ongoing' }]),
    [1, 2, 3, 4, 5, 6, 7, 8],
  );
});
