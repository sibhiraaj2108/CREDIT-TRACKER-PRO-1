import { buildCategoryDetail, calculateDashboardStats } from '../calc.js';
import { PLAN_RULES } from '../plan-config.js';
import { getIncludeOngoing, setIncludeOngoing } from '../prefs.js';

/**
 * Render the Categories & remaining courses page (Part 4).
 * Reuses the shared "Include Semester 5" setting and computes everything in memory.
 */
export function renderCategoriesView(
  container,
  { data, openCategoryCode = null, onSelectCategory, onPickPendingCourse },
) {
  const allCourses = data?.courses || [];
  const categories = data?.meta?.categories || [];
  const totalRequired = Number(data?.meta?.totalRequired) || 169;

  let includeOngoing = getIncludeOngoing();
  const expanded = new Set();
  if (openCategoryCode) {
    expanded.add(String(openCategoryCode).trim().toUpperCase());
  }

  container.innerHTML = '';
  const root = document.createElement('div');
  root.className = 'cats-page';

  // Top header row
  const topRow = document.createElement('div');
  topRow.className = 'cats-top';

  const titleWrap = document.createElement('div');
  const title = document.createElement('h1');
  title.className = 'cats-title';
  title.textContent = 'Categories';
  const summaryLine = document.createElement('p');
  summaryLine.className = 'cats-summary-line';
  titleWrap.append(title, summaryLine);

  const actions = document.createElement('div');
  actions.className = 'cats-actions';

  // Shared "Include Semester 5" switch
  const switchRow = document.createElement('div');
  switchRow.className = 'switch-row';
  const switchLabel = document.createElement('span');
  switchLabel.id = 'cats-sem5-switch-label';
  switchLabel.textContent = 'Include Semester 5';
  const switchBtn = document.createElement('button');
  switchBtn.type = 'button';
  switchBtn.className = 'switch-btn';
  switchBtn.setAttribute('role', 'switch');
  switchBtn.setAttribute('aria-checked', String(includeOngoing));
  switchBtn.setAttribute('aria-labelledby', 'cats-sem5-switch-label');
  const thumb = document.createElement('span');
  thumb.className = 'switch-thumb';
  thumb.setAttribute('aria-hidden', 'true');
  switchBtn.appendChild(thumb);
  switchRow.append(switchLabel, switchBtn);

  const expandAllBtn = document.createElement('button');
  expandAllBtn.type = 'button';
  expandAllBtn.className = 'btn btn-secondary btn-sm';
  expandAllBtn.textContent = 'Expand all';

  const collapseAllBtn = document.createElement('button');
  collapseAllBtn.type = 'button';
  collapseAllBtn.className = 'btn btn-secondary btn-sm';
  collapseAllBtn.textContent = 'Collapse all';

  const printBtn = document.createElement('button');
  printBtn.type = 'button';
  printBtn.className = 'btn btn-secondary btn-sm';
  printBtn.textContent = 'Print';
  printBtn.addEventListener('click', () => window.print());

  actions.append(switchRow, expandAllBtn, collapseAllBtn, printBtn);
  topRow.append(titleWrap, actions);

  const listWrap = document.createElement('div');
  listWrap.className = 'cat-acc-list';

  root.append(topRow, listWrap);
  container.appendChild(root);

  let currentStats = null;

  function render() {
    currentStats = calculateDashboardStats({
      courses: allCourses,
      categories,
      totalRequired,
      includeOngoing,
    });

    const doneCount = currentStats.categories.filter((c) => c.isDone).length;
    const totalCats = currentStats.categories.length;
    summaryLine.textContent = `${currentStats.overallLeft} credits left to earn · ${doneCount} of ${totalCats} categories done`;

    listWrap.innerHTML = '';

    for (const cat of currentStats.categories) {
      const codeKey = String(cat.code || cat.id || cat.name).trim().toUpperCase();
      const isOpen = expanded.has(codeKey);
      const panelId = `cat-panel-${codeKey.replace(/[^a-z0-9_-]+/gi, '-')}`;

      const card = document.createElement('article');
      card.className = 'glass-card cat-acc-card';

      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'cat-acc-trigger';
      trigger.setAttribute('aria-expanded', String(isOpen));
      trigger.setAttribute('aria-controls', panelId);

      const head = document.createElement('div');
      head.className = 'cat-acc-head';

      const nameWrap = document.createElement('div');
      nameWrap.className = 'cat-acc-title-wrap';
      const nameEl = document.createElement('h2');
      nameEl.className = 'cat-acc-name';
      nameEl.textContent = cat.name;
      nameWrap.appendChild(nameEl);
      if (cat.code) {
        const codeEl = document.createElement('span');
        codeEl.className = 'cat-acc-code';
        codeEl.textContent = cat.code;
        nameWrap.appendChild(codeEl);
      }

      const right = document.createElement('div');
      right.className = 'cat-acc-right';
      const badge = document.createElement('span');
      badge.className = `badge ${cat.isDone ? 'badge-done' : 'badge-left'}`;
      badge.textContent = cat.isDone ? 'Done' : `${cat.left} left`;
      const chevron = document.createElement('span');
      chevron.className = 'cat-acc-chevron';
      chevron.setAttribute('aria-hidden', 'true');
      chevron.textContent = '▾';
      right.append(badge, chevron);

      head.append(nameWrap, right);

      const meta = document.createElement('div');
      meta.className = 'cat-acc-meta';
      const ratioText = document.createElement('span');
      const strong = document.createElement('strong');
      strong.textContent = String(cat.earned);
      ratioText.append(strong, document.createTextNode(` / ${cat.required} credits`));
      meta.appendChild(ratioText);

      if (cat.extra > 0) {
        const extra = document.createElement('span');
        extra.className = 'cat-acc-extra';
        extra.textContent = `+${cat.extra} extra credit${cat.extra === 1 ? '' : 's'}`;
        meta.appendChild(extra);
      } else if (!includeOngoing && cat.ongoing > 0 && codeKey === 'PE') {
        const prog = document.createElement('span');
        prog.className = 'cat-acc-ongoing-note';
        prog.textContent = `${cat.ongoing} credit${cat.ongoing === 1 ? '' : 's'} in progress`;
        meta.appendChild(prog);
      }

      const track = document.createElement('div');
      track.className = 'bar-track';
      track.setAttribute('aria-hidden', 'true');
      const fill = document.createElement('div');
      fill.className = `bar-fill${cat.isDone ? ' bar-fill-done' : ''}`;
      fill.style.transform = `scaleX(${cat.ratio})`;
      track.appendChild(fill);

      trigger.append(head, meta, track);

      const panel = document.createElement('div');
      panel.className = 'cat-acc-panel';
      panel.id = panelId;
      panel.hidden = !isOpen;

      if (isOpen) {
        populatePanel(panel, cat, allCourses, categories, includeOngoing, onPickPendingCourse);
      }

      trigger.addEventListener('click', () => {
        const nowOpen = !expanded.has(codeKey);
        if (nowOpen) {
          expanded.add(codeKey);
          if (typeof onSelectCategory === 'function') {
            onSelectCategory(codeKey);
          }
          if (panel.childElementCount === 0) {
            populatePanel(panel, cat, allCourses, categories, includeOngoing, onPickPendingCourse);
          }
        } else {
          expanded.delete(codeKey);
          if (expanded.size === 0 && typeof onSelectCategory === 'function') {
            onSelectCategory(null);
          }
        }
        trigger.setAttribute('aria-expanded', String(nowOpen));
        panel.hidden = !nowOpen;
      });

      card.append(trigger, panel);
      listWrap.appendChild(card);
    }
  }

  switchBtn.addEventListener('click', () => {
    includeOngoing = setIncludeOngoing(!includeOngoing);
    switchBtn.setAttribute('aria-checked', String(includeOngoing));
    render();
  });

  expandAllBtn.addEventListener('click', () => {
    for (const cat of currentStats?.categories || []) {
      expanded.add(String(cat.code || cat.id || cat.name).trim().toUpperCase());
    }
    render();
  });

  collapseAllBtn.addEventListener('click', () => {
    expanded.clear();
    if (typeof onSelectCategory === 'function') {
      onSelectCategory(null);
    }
    render();
  });

  render();
}

function populatePanel(panel, cat, allCourses, categories, includeOngoing, onPickPendingCourse) {
  panel.innerHTML = '';
  const detail = buildCategoryDetail(cat, allCourses, categories, PLAN_RULES);
  const codeKey = String(cat.code || cat.id || '').toUpperCase();

  // 1. Completed
  const compSection = createSection('Completed');
  if (detail.completed.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'plan-note';
    empty.textContent = 'No completed courses in this category yet.';
    compSection.appendChild(empty);
  } else {
    compSection.appendChild(createCourseList(detail.completed, true));
  }
  panel.appendChild(compSection);

  // 2. In progress
  if (detail.ongoing.length > 0) {
    const ongTitle = includeOngoing ? 'In progress (counted)' : 'In progress (not counted yet)';
    const ongSection = createSection(ongTitle);
    ongSection.appendChild(createCourseList(detail.ongoing, true));
    panel.appendChild(ongSection);
  }

  // 3. Still to take (hidden when category is complete)
  if (!detail.hidePending) {
    const pendingSection = createSection('Still to take');

    if (codeKey === 'PE' && !includeOngoing && cat.ongoing > 0) {
      const note = document.createElement('p');
      note.className = 'plan-note';
      note.textContent = `${cat.ongoing} credit${cat.ongoing === 1 ? '' : 's'} still in progress in Semester 5.`;
      pendingSection.appendChild(note);
    }

    if (detail.pendingBlocks.length > 0) {
      for (const block of detail.pendingBlocks) {
        if (block.type === 'choose_one') {
          const box = document.createElement('div');
          box.className = 'choice-box';
          const label = document.createElement('div');
          label.className = 'choice-box-label';
          label.textContent = block.label || 'Choose ONE';
          box.append(label, createCourseList(block.items, false, onPickPendingCourse));
          pendingSection.appendChild(box);
        } else if (block.type === 'choose_path') {
          const box = document.createElement('div');
          box.className = 'choice-box';
          const label = document.createElement('div');
          label.className = 'choice-box-label';
          label.textContent = block.label || 'Choose ONE path';
          box.appendChild(label);

          block.paths.forEach((path, idx) => {
            if (idx > 0) {
              const orEl = document.createElement('div');
              orEl.className = 'path-divider';
              orEl.textContent = 'or';
              box.appendChild(orEl);
            }
            const pGroup = document.createElement('div');
            pGroup.className = 'path-group';
            const pLabel = document.createElement('div');
            pLabel.className = 'path-label';
            pLabel.textContent = `${path.label} · ${path.subtotal} credits`;
            pGroup.append(pLabel, createCourseList(path.items, false, onPickPendingCourse));
            box.appendChild(pGroup);
          });
          pendingSection.appendChild(box);
        } else if (block.type === 'optional') {
          const box = document.createElement('div');
          box.className = 'choice-box choice-box-optional';
          const label = document.createElement('div');
          label.className = 'choice-box-label';
          label.textContent = block.label || 'Optional (check with department)';
          box.append(label, createCourseList(block.items, false, onPickPendingCourse));
          pendingSection.appendChild(box);
        } else {
          if (block.label) {
            const sub = document.createElement('div');
            sub.className = 'path-label';
            sub.textContent = block.label;
            pendingSection.appendChild(sub);
          }
          pendingSection.appendChild(createCourseList(block.items, false, onPickPendingCourse));
        }
      }
    }

    if (detail.pendingNote) {
      const note = document.createElement('p');
      note.className = 'plan-note';
      note.textContent = detail.pendingNote;
      pendingSection.appendChild(note);
    } else if (detail.pendingBlocks.length === 0 && cat.left > 0) {
      const note = document.createElement('p');
      note.className = 'plan-note';
      note.textContent = `${cat.left} credit${cat.left === 1 ? '' : 's'} remaining. Check with your department.`;
      pendingSection.appendChild(note);
    }

    panel.appendChild(pendingSection);
  }
}

function createSection(heading) {
  const sec = document.createElement('section');
  sec.className = 'cat-section';
  const h3 = document.createElement('h3');
  h3.className = 'cat-section-title';
  h3.textContent = heading;
  sec.appendChild(h3);
  return sec;
}

function createCourseList(courses, showSemester, onPickPendingCourse = null) {
  const ul = document.createElement('ul');
  ul.className = 'mini-course-list';

  for (const c of courses) {
    const li = document.createElement('li');
    li.className = 'mini-course-row';

    const main = document.createElement('div');
    main.className = 'mini-course-main';
    const code = document.createElement('span');
    code.className = 'course-code';
    code.textContent = c.code;
    const title = document.createElement('span');
    title.className = 'mini-course-title';
    title.textContent = c.title;
    main.append(code, title);

    const right = document.createElement('div');
    right.style.display = 'flex';
    right.style.alignItems = 'center';
    right.style.gap = '0.5rem';

    const meta = document.createElement('span');
    meta.className = 'mini-course-meta';
    const credits = Number(c.credits) || 0;
    const credText = credits === 1 ? '1 credit' : `${credits} credits`;
    meta.textContent = showSemester && c.semester ? `Sem ${c.semester} · ${credText}` : credText;
    right.appendChild(meta);

    if (typeof onPickPendingCourse === 'function') {
      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'mini-action-btn';
      addBtn.textContent = 'Add';
      addBtn.setAttribute('aria-label', `Add ${c.code} ${c.title}`);
      addBtn.addEventListener('click', () => onPickPendingCourse(c));
      right.appendChild(addBtn);
    }

    li.append(main, right);
    ul.appendChild(li);
  }
  return ul;
}
