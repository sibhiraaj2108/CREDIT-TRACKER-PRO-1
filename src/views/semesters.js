import {
  calculateSemesterSummary,
  filterSemesterCourses,
  findClearedLaterSemester,
  getAvailableSemesters,
  getCourseTerm,
  resolveCategoryInfo,
} from '../calc.js';

/**
 * Render the Semesters view (Part 3 + Part 5 dynamic tabs, edit, update results).
 * All filtering and tab switching happen strictly in memory (zero Firestore reads).
 */
export function renderSemestersView(
  container,
  { data, selectedSemester = 5, onSelectSemester, onEditCourse, onUpdateResults },
) {
  const allCourses = data?.courses || [];
  const categories = data?.meta?.categories || [];
  const SEMESTERS = getAvailableSemesters(allCourses);

  let activeSem = SEMESTERS.includes(Number(selectedSemester)) ? Number(selectedSemester) : 5;
  let query = '';
  let activeCategory = 'all';
  let searchAll = false;

  // Build unique category filter chips from defined categories + course fallbacks
  const chipMap = new Map();
  for (const cat of categories) {
    const key = cat.code || cat.id || cat.name;
    if (key) chipMap.set(key.toLowerCase(), { key, label: cat.code || cat.name, title: cat.name });
  }
  for (const course of allCourses) {
    const info = resolveCategoryInfo(course, categories);
    if (info.key && !chipMap.has(info.key.toLowerCase())) {
      chipMap.set(info.key.toLowerCase(), { key: info.key, label: info.label, title: info.name });
    }
  }
  const categoryChips = Array.from(chipMap.values());

  container.innerHTML = '';
  const root = document.createElement('div');
  root.className = 'sem-page';

  // Header
  const header = document.createElement('div');
  header.className = 'sem-header';
  const title = document.createElement('h1');
  title.className = 'sem-page-title';
  title.textContent = 'Semesters';
  const sub = document.createElement('p');
  sub.className = 'sem-page-sub';
  sub.textContent = `Browse courses, credit counts, and status for Semesters 1–${SEMESTERS[SEMESTERS.length - 1]}.`;
  header.append(title, sub);

  // Semester tabs with arrow-key support
  const tabList = document.createElement('div');
  tabList.className = 'sem-tabs';
  tabList.setAttribute('role', 'tablist');
  tabList.setAttribute('aria-label', 'Select semester');

  const tabButtons = SEMESTERS.map((sem) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sem-tab';
    btn.id = `sem-tab-${sem}`;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(sem === activeSem));
    btn.setAttribute('tabindex', sem === activeSem ? '0' : '-1');
    btn.textContent = `Semester ${sem}`;

    const hasOngoing = allCourses.some(
      (c) => Number(c.semester) === sem && c.status === 'ongoing',
    );
    if (hasOngoing) {
      const dot = document.createElement('span');
      dot.className = 'sem-tab-dot';
      dot.setAttribute('aria-hidden', 'true');
      btn.appendChild(dot);
    }

    btn.addEventListener('click', () => switchSemester(sem, false));
    btn.addEventListener('keydown', (e) => handleTabKeydown(e, sem));
    tabList.appendChild(btn);
    return { sem, btn };
  });

  // Summary strip
  const summaryCard = document.createElement('section');
  summaryCard.className = 'glass-card sem-summary';
  summaryCard.setAttribute('aria-label', 'Semester summary');

  // Filters toolbar
  const filtersCard = document.createElement('section');
  filtersCard.className = 'glass-card sem-filters';
  filtersCard.setAttribute('aria-label', 'Filter courses');

  const searchRow = document.createElement('div');
  searchRow.className = 'search-row';

  const searchWrap = document.createElement('div');
  searchWrap.className = 'search-input-wrap';
  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.className = 'search-input';
  searchInput.placeholder = 'Search by course code or title…';
  searchInput.setAttribute('aria-label', 'Search by course code or title');
  searchWrap.appendChild(searchInput);

  const searchAllLabel = document.createElement('label');
  searchAllLabel.className = 'search-all-label';
  const searchAllBox = document.createElement('input');
  searchAllBox.type = 'checkbox';
  const searchAllText = document.createElement('span');
  searchAllText.textContent = 'Search all semesters';
  searchAllLabel.append(searchAllBox, searchAllText);

  searchRow.append(searchWrap, searchAllLabel);

  const chipRow = document.createElement('div');
  chipRow.className = 'chip-row';
  chipRow.setAttribute('role', 'group');
  chipRow.setAttribute('aria-label', 'Filter by category');

  const chipButtons = [];
  const allChip = createChip('All', 'all', true);
  chipRow.appendChild(allChip.btn);
  chipButtons.push(allChip);

  for (const cat of categoryChips) {
    const chip = createChip(cat.label, cat.key, false, cat.title);
    chipRow.appendChild(chip.btn);
    chipButtons.push(chip);
  }

  filtersCard.append(searchRow, chipRow);

  // Content outlet (groups of courses or empty state)
  const listOutlet = document.createElement('div');
  listOutlet.style.display = 'flex';
  listOutlet.style.flexDirection = 'column';
  listOutlet.style.gap = 'var(--space-4)';

  root.append(header, tabList, summaryCard, filtersCard, listOutlet);
  container.appendChild(root);

  function createChip(label, value, active, tooltip = '') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'filter-chip';
    btn.textContent = label;
    btn.setAttribute('aria-pressed', String(active));
    if (tooltip) btn.title = tooltip;
    btn.addEventListener('click', () => {
      activeCategory = value;
      for (const item of chipButtons) {
        item.btn.setAttribute('aria-pressed', String(item.value === activeCategory));
      }
      renderList();
    });
    return { value, btn };
  }

  function handleTabKeydown(event, currentSem) {
    const idx = SEMESTERS.indexOf(currentSem);
    let nextIdx = -1;
    if (event.key === 'ArrowRight') nextIdx = (idx + 1) % SEMESTERS.length;
    else if (event.key === 'ArrowLeft') nextIdx = (idx - 1 + SEMESTERS.length) % SEMESTERS.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = SEMESTERS.length - 1;

    if (nextIdx >= 0) {
      event.preventDefault();
      switchSemester(SEMESTERS[nextIdx], true);
    }
  }

  function switchSemester(sem, moveFocus) {
    activeSem = sem;
    for (const item of tabButtons) {
      const selected = item.sem === activeSem;
      item.btn.setAttribute('aria-selected', String(selected));
      item.btn.setAttribute('tabindex', selected ? '0' : '-1');
      if (selected && moveFocus) {
        item.btn.focus();
      }
    }
    if (typeof onSelectSemester === 'function') {
      onSelectSemester(sem);
    }
    renderSummary();
    renderList();
  }

  function renderSummary() {
    const summary = calculateSemesterSummary(allCourses, activeSem, categories);
    summaryCard.innerHTML = '';

    const stats = document.createElement('div');
    stats.className = 'sem-summary-stats';

    const creditsLabel = summary.isOngoing ? 'Credits in progress' : 'Credits earned';
    stats.append(
      createSummaryStat(creditsLabel, String(summary.credits)),
      createSummaryStat('Courses', String(summary.courseCount)),
      createSummaryStat(
        summary.isOngoing ? 'Status' : 'Completed courses',
        summary.isOngoing ? 'In progress' : String(summary.completedCount),
      ),
    );
    summaryCard.appendChild(stats);

    if (summary.categoryBreakdown.length > 0) {
      const breakdown = document.createElement('div');
      breakdown.className = 'sem-cat-breakdown';
      for (const item of summary.categoryBreakdown) {
        const pill = document.createElement('span');
        pill.className = 'cat-pill';
        const labelSpan = document.createElement('span');
        labelSpan.textContent = item.label;
        const valSpan = document.createElement('span');
        valSpan.className = 'cat-pill-val';
        valSpan.textContent = String(item.credits);
        pill.append(labelSpan, valSpan);
        breakdown.appendChild(pill);
      }
      summaryCard.appendChild(breakdown);
    }

    const ongoingInSem = allCourses.filter(
      (c) => Number(c.semester) === activeSem && c.status === 'ongoing',
    );
    if (ongoingInSem.length > 0 && typeof onUpdateResults === 'function') {
      const resRow = document.createElement('div');
      resRow.style.paddingTop = '0.25rem';
      const resBtn = document.createElement('button');
      resBtn.type = 'button';
      resBtn.className = 'btn btn-primary btn-sm';
      resBtn.textContent = `Update Semester ${activeSem} results`;
      resBtn.addEventListener('click', () => onUpdateResults(activeSem, ongoingInSem));
      resRow.appendChild(resBtn);
      summaryCard.appendChild(resRow);
    }
  }

  function renderList() {
    const matches = filterSemesterCourses(allCourses, {
      query,
      category: activeCategory,
      semester: activeSem,
      searchAll,
      categories,
    });

    listOutlet.innerHTML = '';

    if (matches.length === 0) {
      const empty = document.createElement('section');
      empty.className = 'glass-card empty-state';
      const h3 = document.createElement('h3');
      h3.textContent = 'No matching courses';
      const p = document.createElement('p');
      p.textContent = searchAll
        ? 'No courses matched your search across Semesters 1–5.'
        : `No courses matched your filters in Semester ${activeSem}.`;
      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'btn btn-secondary';
      clearBtn.textContent = 'Clear filters';
      clearBtn.addEventListener('click', () => {
        query = '';
        activeCategory = 'all';
        searchAll = false;
        searchInput.value = '';
        searchAllBox.checked = false;
        for (const item of chipButtons) {
          item.btn.setAttribute('aria-pressed', String(item.value === 'all'));
        }
        renderList();
      });
      empty.append(h3, p, clearBtn);
      listOutlet.appendChild(empty);
      return;
    }

    if (searchAll) {
      // Group matches by semester
      const grouped = new Map();
      for (const c of matches) {
        const sem = Number(c.semester) || 0;
        if (!grouped.has(sem)) grouped.set(sem, []);
        grouped.get(sem).push(c);
      }
      const sortedSems = Array.from(grouped.keys()).sort((a, b) => a - b);
      for (const sem of sortedSems) {
        const label = sem > 0 ? `Semester ${sem}` : 'Unassigned';
        listOutlet.appendChild(
          createCourseGroup(label, grouped.get(sem), categories, allCourses, onEditCourse),
        );
      }
      return;
    }

    // Semester 5 split into Term 1 and Term 2 (with own subtotals)
    if (activeSem === 5) {
      const term1 = matches.filter((c) => getCourseTerm(c) === 1);
      const term2 = matches.filter((c) => getCourseTerm(c) === 2);
      const other = matches.filter((c) => getCourseTerm(c) === null);

      if (term1.length > 0 || term2.length > 0) {
        if (term1.length > 0) {
          listOutlet.appendChild(createCourseGroup('Term 1', term1, categories, allCourses, onEditCourse));
        }
        if (term2.length > 0) {
          listOutlet.appendChild(createCourseGroup('Term 2', term2, categories, allCourses, onEditCourse));
        }
        if (other.length > 0) {
          listOutlet.appendChild(createCourseGroup('Other courses', other, categories, allCourses, onEditCourse));
        }
        return;
      }
    }

    listOutlet.appendChild(
      createCourseGroup(`Semester ${activeSem}`, matches, categories, allCourses, onEditCourse),
    );
  }

  // Event listeners (in-memory only, zero Firestore reads)
  searchInput.addEventListener('input', () => {
    query = searchInput.value;
    renderList();
  });

  searchAllBox.addEventListener('change', () => {
    searchAll = searchAllBox.checked;
    renderList();
  });

  // Initial render
  renderSummary();
  renderList();
}

function createSummaryStat(labelText, valueText) {
  const wrap = document.createElement('div');
  wrap.className = 'sem-stat';
  const label = document.createElement('span');
  label.className = 'sem-stat-label';
  label.textContent = labelText;
  const val = document.createElement('span');
  val.className = 'sem-stat-value';
  val.textContent = valueText;
  wrap.append(label, val);
  return wrap;
}

function createCourseGroup(groupTitle, courses, categories, allCourses, onEditCourse) {
  const section = document.createElement('section');
  section.className = 'glass-card course-group';

  const countedCredits = courses.reduce((sum, c) => {
    if (c.status === 'completed' || c.status === 'ongoing') {
      return sum + (Number(c.credits) || 0);
    }
    return sum;
  }, 0);
  const hasOngoing = courses.some((c) => c.status === 'ongoing');

  const head = document.createElement('div');
  head.className = 'group-head';
  const h2 = document.createElement('h2');
  h2.className = 'group-title';
  h2.textContent = groupTitle;
  const sub = document.createElement('span');
  sub.className = 'group-sub';
  sub.textContent = `${courses.length} course${courses.length === 1 ? '' : 's'} · ${countedCredits} credits${hasOngoing ? ' in progress' : ''}`;
  head.append(h2, sub);
  section.appendChild(head);

  // Mobile stacked cards
  const cardsWrap = document.createElement('div');
  cardsWrap.className = 'course-cards';

  for (const course of courses) {
    const cat = resolveCategoryInfo(course, categories);
    const clearedIn = findClearedLaterSemester(course, allCourses);
    const credits = Number(course.credits) || 0;
    const creditLabel = formatCredits(credits);

    const card = document.createElement('article');
    card.className = 'course-card-item';

    const top = document.createElement('div');
    top.className = 'cc-top';
    const code = document.createElement('span');
    code.className = 'course-code';
    code.textContent = course.code;
    const cred = document.createElement('span');
    cred.className = `credit-text${credits === 0 ? ' credit-text-zero' : ''}`;
    cred.textContent = creditLabel;
    top.append(code, cred);

    const title = document.createElement('h3');
    title.className = 'course-title';
    title.textContent = course.title;

    const meta = document.createElement('div');
    meta.className = 'cc-meta';
    const left = document.createElement('div');
    left.className = 'cc-left';
    const chip = document.createElement('span');
    chip.className = 'cat-chip';
    chip.textContent = cat.label;
    chip.title = cat.name;
    left.append(chip, createStatusElement(course.status, clearedIn));

    meta.appendChild(left);
    if (typeof onEditCourse === 'function') {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'mini-action-btn';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => onEditCourse(course));
      meta.appendChild(editBtn);
    }

    card.append(top, title, meta);
    cardsWrap.appendChild(card);
  }
  section.appendChild(cardsWrap);

  // Desktop table
  const tableWrap = document.createElement('div');
  tableWrap.className = 'course-table-wrap';
  const table = document.createElement('table');
  table.className = 'course-table';
  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  for (const colLabel of ['Code', 'Course Title', 'Category', 'Credits', 'Status', '']) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = colLabel;
    headRow.appendChild(th);
  }
  thead.appendChild(headRow);
  table.appendChild(thead);
  const tbody = document.createElement('tbody');

  for (const course of courses) {
    const cat = resolveCategoryInfo(course, categories);
    const clearedIn = findClearedLaterSemester(course, allCourses);
    const credits = Number(course.credits) || 0;

    const tr = document.createElement('tr');

    const tdCode = document.createElement('td');
    const codeSpan = document.createElement('span');
    codeSpan.className = 'course-code';
    codeSpan.textContent = course.code;
    tdCode.appendChild(codeSpan);

    const tdTitle = document.createElement('td');
    tdTitle.textContent = course.title;

    const tdCat = document.createElement('td');
    const chip = document.createElement('span');
    chip.className = 'cat-chip';
    chip.textContent = cat.label;
    chip.title = cat.name;
    tdCat.appendChild(chip);

    const tdCred = document.createElement('td');
    tdCred.className = `col-credits${credits === 0 ? ' credit-text-zero' : ''}`;
    tdCred.textContent = formatCredits(credits);

    const tdStatus = document.createElement('td');
    tdStatus.appendChild(createStatusElement(course.status, clearedIn));

    const tdAction = document.createElement('td');
    tdAction.style.textAlign = 'right';
    if (typeof onEditCourse === 'function') {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'mini-action-btn';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => onEditCourse(course));
      tdAction.appendChild(editBtn);
    }

    tr.append(tdCode, tdTitle, tdCat, tdCred, tdStatus, tdAction);
    tbody.appendChild(tr);
  }

  table.appendChild(tbody);
  tableWrap.appendChild(table);
  section.appendChild(tableWrap);

  return section;
}

function createStatusElement(status, clearedInSemester) {
  const stack = document.createElement('div');
  stack.className = 'status-stack';

  const badge = document.createElement('span');
  if (status === 'completed') {
    badge.className = 'status-badge status-completed';
    badge.textContent = 'Completed';
  } else if (status === 'ongoing') {
    badge.className = 'status-badge status-ongoing';
    badge.textContent = 'In progress';
  } else if (status === 'not_cleared') {
    badge.className = 'status-badge status-not-cleared';
    badge.textContent = 'Not cleared';
  } else {
    badge.className = 'status-badge status-pending';
    badge.textContent = 'Pending';
  }
  stack.appendChild(badge);

  if (status === 'not_cleared' && clearedInSemester) {
    const note = document.createElement('span');
    note.className = 'cleared-note';
    note.textContent = `Cleared in Semester ${clearedInSemester}`;
    stack.appendChild(note);
  }

  return stack;
}

function formatCredits(credits) {
  if (credits === 0) return '0 credits';
  if (credits === 1) return '1 credit';
  return `${credits} credits`;
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
