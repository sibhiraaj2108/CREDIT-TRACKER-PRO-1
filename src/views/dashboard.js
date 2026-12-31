import { calculateDashboardStats, calculateSemesterBars } from '../calc.js';
import { getIncludeOngoing, setIncludeOngoing } from '../prefs.js';

const RING_RADIUS = 88;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function renderDashboardSkeleton(container) {
  container.innerHTML = `
    <div class="dash" aria-busy="true" aria-label="Loading dashboard">
      <div class="skeleton" style="height: 36px; width: 220px;"></div>
      <div class="skeleton skel-hero"></div>
      <div class="cat-grid">
        <div class="skeleton skel-cat"></div>
        <div class="skeleton skel-cat"></div>
        <div class="skeleton skel-cat"></div>
        <div class="skeleton skel-cat"></div>
      </div>
      <div class="skeleton skel-sem"></div>
    </div>
  `;
}

/**
 * Render the Part 2 Dashboard view.
 * Toggling "Include Semester 5" updates only the changing DOM values (ring, stats, category cards, note).
 */
export function renderDashboardView(container, { firstName, data }) {
  const courses = data?.courses || [];
  const categories = data?.meta?.categories || [];
  const totalRequired = Number(data?.meta?.totalRequired) || 169;

  let includeOngoing = getIncludeOngoing();
  const initialStats = calculateDashboardStats({
    courses,
    categories,
    totalRequired,
    includeOngoing,
  });
  const semesterBars = calculateSemesterBars(courses);

  container.innerHTML = '';
  const root = document.createElement('div');
  root.className = 'dash';

  // Top greeting + toggle row
  const topRow = document.createElement('div');
  topRow.className = 'dash-top';

  const greetWrap = document.createElement('div');
  const greeting = document.createElement('h1');
  greeting.className = 'greeting';
  greeting.textContent = 'Your Degree Progress';
  const greetSub = document.createElement('p');
  greetSub.className = 'greeting-sub';
  greetSub.textContent = `Hi, ${firstName} · ${data?.meta?.degree || 'B.Tech AI & DS'} · Reg ${data?.meta?.regulation || '2024'}`;
  greetWrap.append(greeting, greetSub);

  const switchRow = document.createElement('div');
  switchRow.className = 'switch-row';
  const switchLabel = document.createElement('span');
  switchLabel.id = 'sem5-switch-label';
  switchLabel.textContent = 'Include Semester 5';

  const switchBtn = document.createElement('button');
  switchBtn.type = 'button';
  switchBtn.className = 'switch-btn';
  switchBtn.setAttribute('role', 'switch');
  switchBtn.setAttribute('aria-checked', String(includeOngoing));
  switchBtn.setAttribute('aria-labelledby', 'sem5-switch-label');
  const thumb = document.createElement('span');
  thumb.className = 'switch-thumb';
  thumb.setAttribute('aria-hidden', 'true');
  switchBtn.appendChild(thumb);
  switchRow.append(switchLabel, switchBtn);

  topRow.append(greetWrap, switchRow);

  // Hero card with animated SVG progress ring
  const hero = document.createElement('section');
  hero.className = 'glass-card hero-card';
  hero.setAttribute('aria-label', 'Overall credit progress');

  const ringWrap = document.createElement('div');
  ringWrap.className = 'ring-wrap';
  ringWrap.innerHTML = `
    <svg class="ring-svg" viewBox="0 0 210 210" aria-hidden="true">
      <defs>
        <linearGradient id="ringGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#f5ba8b" />
          <stop offset="38%" stop-color="#ad7ab1" />
          <stop offset="72%" stop-color="#8353c7" />
          <stop offset="100%" stop-color="#320492" />
        </linearGradient>
        <pattern id="ongoingStripes" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="10" height="10" fill="rgba(245, 186, 139, 0.22)" />
          <line x1="0" y1="0" x2="0" y2="10" stroke="#f5ba8b" stroke-width="5" />
        </pattern>
      </defs>
      <circle class="ring-track" cx="105" cy="105" r="${RING_RADIUS}" />
      <circle
        class="ring-arc ring-arc-ongoing"
        cx="105"
        cy="105"
        r="${RING_RADIUS}"
        stroke-dasharray="${RING_CIRCUMFERENCE}"
        stroke-dashoffset="${RING_CIRCUMFERENCE}"
      />
      <circle
        class="ring-arc ring-arc-completed"
        cx="105"
        cy="105"
        r="${RING_RADIUS}"
        stroke-dasharray="${RING_CIRCUMFERENCE}"
        stroke-dashoffset="${RING_CIRCUMFERENCE}"
      />
    </svg>
    <div class="ring-center">
      <div class="ring-total" id="ring-total-val">0</div>
      <div class="ring-cap">of ${totalRequired} credits</div>
    </div>
  `;

  const completedArc = ringWrap.querySelector('.ring-arc-completed');
  const ongoingArc = ringWrap.querySelector('.ring-arc-ongoing');
  const ringTotalVal = ringWrap.querySelector('#ring-total-val');

  const statsWrap = document.createElement('div');
  statsWrap.className = 'hero-stats';
  const statCompleted = createStatTile('Completed', 'dot-completed', initialStats.completedCredits);
  const statOngoing = createStatTile('In progress', 'dot-ongoing', initialStats.ongoingCredits);
  const statLeft = createStatTile('Left to earn', 'dot-left', initialStats.overallLeft);
  statsWrap.append(statCompleted.el, statOngoing.el, statLeft.el);

  hero.append(ringWrap, statsWrap);

  // Surplus note (only visible when overallLeft !== sumCategoryLeft)
  const surplusNote = document.createElement('p');
  surplusNote.className = 'surplus-note';
  surplusNote.setAttribute('role', 'note');
  surplusNote.hidden = true;

  // Categories section
  const catSection = document.createElement('section');
  catSection.setAttribute('aria-labelledby', 'cat-heading');

  const catHead = document.createElement('div');
  catHead.className = 'section-head';
  const catTitle = document.createElement('h2');
  catTitle.id = 'cat-heading';
  catTitle.className = 'section-title';
  catTitle.textContent = 'Categories';
  const catMeta = document.createElement('span');
  catMeta.className = 'section-meta';
  catMeta.textContent = `${initialStats.sumCategoryLeft} left across categories`;
  catHead.append(catTitle, catMeta);

  const catGrid = document.createElement('div');
  catGrid.className = 'cat-grid';
  catGrid.style.marginTop = '0.75rem';
  catSection.append(catHead, catGrid);

  // Semester bar chart section
  const semSection = document.createElement('section');
  semSection.className = 'glass-card sem-card';
  semSection.setAttribute('aria-labelledby', 'sem-heading');

  const semHead = document.createElement('div');
  semHead.className = 'section-head';
  const semTitle = document.createElement('h2');
  semTitle.id = 'sem-heading';
  semTitle.className = 'section-title';
  semTitle.textContent = 'Credits by semester';
  const semMeta = document.createElement('span');
  semMeta.className = 'section-meta';
  const maxSem = semesterBars.length ? semesterBars[semesterBars.length - 1].semester : 5;
  semMeta.textContent = `Semesters 1–${maxSem}`;
  semHead.append(semTitle, semMeta);

  const semChart = document.createElement('div');
  semChart.className = 'sem-chart';
  semChart.setAttribute('role', 'list');

  const semFillRefs = [];
  for (const bar of semesterBars) {
    const row = document.createElement('a');
    row.className = 'sem-row sem-row-link';
    row.href = `#/semesters/${bar.semester}`;
    row.setAttribute('role', 'listitem');
    row.setAttribute('aria-label', `${bar.label}: ${bar.credits} credits (${bar.statusText}). View courses`);

    const label = document.createElement('div');
    label.className = 'sem-label';
    label.textContent = bar.label;
    if (bar.isOngoing) {
      const sub = document.createElement('span');
      sub.className = 'sem-sub';
      sub.textContent = 'In progress';
      label.appendChild(sub);
    }

    const track = document.createElement('div');
    track.className = 'sem-track';
    const fill = document.createElement('div');
    fill.className = `sem-fill${bar.isOngoing ? ' sem-fill-ongoing' : ''}`;
    track.appendChild(fill);
    semFillRefs.push({ fill, ratio: bar.ratio });

    const val = document.createElement('div');
    val.className = 'sem-val';
    val.textContent = String(bar.credits);

    row.append(label, track, val);
    semChart.appendChild(row);
  }

  semSection.append(semHead, semChart);
  root.append(topRow, hero, surplusNote, catSection, semSection);
  container.appendChild(root);

  // Reusable partial DOM updater for switch toggle
  function applyStats(stats, animateBars = true) {
    const completedFrac = Math.min(1, stats.completedCredits / stats.totalRequired);
    const totalFrac = Math.min(1, stats.totalCounted / stats.totalRequired);

    const completedOffset = RING_CIRCUMFERENCE * (1 - completedFrac);
    const ongoingOffset = RING_CIRCUMFERENCE * (1 - totalFrac);

    completedArc.style.strokeDashoffset = String(completedOffset);
    ongoingArc.style.strokeDashoffset = String(ongoingOffset);
    ongoingArc.style.opacity = stats.includeOngoing && stats.ongoingCredits > 0 ? '1' : '0';

    ringTotalVal.textContent = String(stats.totalCounted);
    statCompleted.valueEl.textContent = String(stats.completedCredits);
    statOngoing.valueEl.textContent = String(stats.ongoingCredits);
    statLeft.valueEl.textContent = String(stats.overallLeft);

    catMeta.textContent = `${stats.sumCategoryLeft} left across categories`;

    if (stats.hasSurplusMismatch && stats.extraCategories.length > 0) {
      const names = stats.extraCategories
        .map((c) => `${c.name} (+${c.extra})`)
        .join(', ');
      surplusNote.textContent =
        `Note: Overall left (${stats.overallLeft}) differs from the category sum (${stats.sumCategoryLeft}) because extra credits do not carry over: ${names}.`;
      surplusNote.hidden = false;
    } else {
      surplusNote.hidden = true;
    }

    // Re-render category cards cleanly sorted by most left first
    catGrid.innerHTML = '';
    const fillEls = [];
    for (const cat of stats.categories) {
      const card = document.createElement('a');
      const codeKey = encodeURIComponent(cat.code || cat.id || cat.name);
      card.className = 'glass-card cat-card cat-card-link';
      card.href = `#/categories/${codeKey}`;

      const top = document.createElement('div');
      top.className = 'cat-top';
      const name = document.createElement('h3');
      name.className = 'cat-name';
      name.textContent = cat.name;

      const badge = document.createElement('span');
      badge.className = `badge ${cat.isDone ? 'badge-done' : 'badge-left'}`;
      badge.textContent = cat.isDone ? 'Done' : `${cat.left} left`;
      top.append(name, badge);

      const numbers = document.createElement('div');
      numbers.className = 'cat-numbers';
      const earnedSpan = document.createElement('span');
      earnedSpan.textContent = String(cat.earned);
      const reqSpan = document.createElement('span');
      reqSpan.className = 'cat-req';
      reqSpan.textContent = `/ ${cat.required}`;
      numbers.append(earnedSpan, reqSpan);

      const track = document.createElement('div');
      track.className = 'bar-track';
      track.setAttribute('aria-hidden', 'true');
      const fill = document.createElement('div');
      fill.className = `bar-fill${cat.isDone ? ' bar-fill-done' : ''}`;
      if (!animateBars) {
        fill.style.transform = `scaleX(${cat.ratio})`;
      }
      track.appendChild(fill);
      fillEls.push({ fill, ratio: cat.ratio });

      card.append(top, numbers, track);
      catGrid.appendChild(card);
    }

    if (animateBars) {
      requestAnimationFrame(() => {
        for (const item of fillEls) {
          item.fill.style.transform = `scaleX(${item.ratio})`;
        }
      });
    }
  }

  // Trigger initial mount animation once
  requestAnimationFrame(() => {
    applyStats(initialStats, true);
    for (const bar of semFillRefs) {
      bar.fill.style.transform = `scaleX(${bar.ratio})`;
    }
  });

  // Switch toggle handler (keyboard accessible because it's a native <button role="switch">)
  switchBtn.addEventListener('click', () => {
    includeOngoing = setIncludeOngoing(!includeOngoing);
    switchBtn.setAttribute('aria-checked', String(includeOngoing));

    const nextStats = calculateDashboardStats({
      courses,
      categories,
      totalRequired,
      includeOngoing,
    });
    applyStats(nextStats, true);
  });
}

function createStatTile(labelText, dotClass, initialValue) {
  const el = document.createElement('div');
  el.className = 'stat-tile';

  const label = document.createElement('span');
  label.className = 'stat-label';
  const dot = document.createElement('span');
  dot.className = `dot ${dotClass}`;
  dot.setAttribute('aria-hidden', 'true');
  const txt = document.createElement('span');
  txt.textContent = labelText;
  label.append(dot, txt);

  const valueEl = document.createElement('span');
  valueEl.className = 'stat-value';
  valueEl.textContent = String(initialValue);

  el.append(label, valueEl);
  return { el, valueEl };
}
