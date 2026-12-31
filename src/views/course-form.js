import { validateCourseInput, validateImportPayload } from '../data.js';

/**
 * Shared accessible modal shell (side panel on desktop, bottom sheet on phones).
 * Traps focus, closes on Escape, and optionally warns about unsaved changes.
 */
function createSheet({ title, isDirty = () => false, onClose }) {
  const prevFocused = document.activeElement;

  const backdrop = document.createElement('div');
  backdrop.className = 'sheet-backdrop';

  const panel = document.createElement('div');
  panel.className = 'sheet-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  const titleId = `sheet-title-${Date.now().toString(36)}`;
  panel.setAttribute('aria-labelledby', titleId);

  const header = document.createElement('div');
  header.className = 'sheet-header';
  const h2 = document.createElement('h2');
  h2.id = titleId;
  h2.className = 'sheet-title';
  h2.textContent = title;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn-icon';
  closeBtn.setAttribute('aria-label', 'Close panel');
  closeBtn.textContent = '✕';

  header.append(h2, closeBtn);

  const body = document.createElement('div');
  body.className = 'sheet-body';

  const footer = document.createElement('div');
  footer.className = 'sheet-footer';

  panel.append(header, body, footer);
  backdrop.appendChild(panel);
  document.body.appendChild(backdrop);

  function close(force = false) {
    if (!force && isDirty()) {
      const ok = window.confirm('You have unsaved changes. Discard them and close?');
      if (!ok) return;
    }
    document.removeEventListener('keydown', handleKeydown);
    backdrop.remove();
    if (prevFocused && typeof prevFocused.focus === 'function') {
      prevFocused.focus();
    }
    if (typeof onClose === 'function') onClose();
  }

  function handleKeydown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      close(false);
      return;
    }
    if (e.key === 'Tab') {
      const focusable = panel.querySelectorAll(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  closeBtn.addEventListener('click', () => close(false));
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close(false);
  });
  document.addEventListener('keydown', handleKeydown);

  return { panel, body, footer, close };
}

/**
 * Open the Add / Edit Course side panel (bottom sheet on phones).
 */
export function openCourseSheet({
  mode = 'add', // 'add' | 'edit'
  initial = {},
  categories = [],
  existingCourses = [],
  fromPendingCourse = null,
  onSave,
  onDelete,
}) {
  let dirty = false;
  const markDirty = () => { dirty = true; };

  const sheetTitle =
    mode === 'edit' ? 'Edit course' : fromPendingCourse ? 'Add from Still to take' : 'Add course';
  const { body, footer, close } = createSheet({
    title: sheetTitle,
    isDirty: () => dirty,
  });

  const errorBox = document.createElement('div');
  errorBox.className = 'banner banner-error';
  errorBox.setAttribute('role', 'alert');
  errorBox.hidden = true;

  const form = document.createElement('form');
  form.className = 'form-grid';
  form.noValidate = true;

  const codeInput = createTextField('Course code *', 'cf-code', initial.code || '', 'e.g. CS3408');
  const titleInput = createTextField('Course title *', 'cf-title', initial.title || '', 'Course title');

  const catField = document.createElement('div');
  catField.className = 'field';
  const catLabel = document.createElement('label');
  catLabel.htmlFor = 'cf-category';
  catLabel.textContent = 'Category *';
  const catSelect = document.createElement('select');
  catSelect.id = 'cf-category';
  for (const cat of categories) {
    const opt = document.createElement('option');
    opt.value = cat.code || cat.id || cat.name;
    opt.textContent = cat.code ? `${cat.code} — ${cat.name}` : cat.name;
    if (
      String(initial.category || '').toLowerCase() === String(opt.value).toLowerCase() ||
      String(initial.category || '').toLowerCase() === String(cat.name || '').toLowerCase()
    ) {
      opt.selected = true;
    }
    catSelect.appendChild(opt);
  }
  catField.append(catLabel, catSelect);

  const row2 = document.createElement('div');
  row2.className = 'form-row-2';

  const credField = document.createElement('div');
  credField.className = 'field';
  const credLabel = document.createElement('label');
  credLabel.htmlFor = 'cf-credits';
  credLabel.textContent = 'Credits (0–12) *';
  const credInput = document.createElement('input');
  credInput.id = 'cf-credits';
  credInput.type = 'number';
  credInput.min = '0';
  credInput.max = '12';
  credInput.step = '1';
  credInput.value = initial.credits !== undefined && initial.credits !== null ? String(initial.credits) : '3';
  credField.append(credLabel, credInput);

  const semField = document.createElement('div');
  semField.className = 'field';
  const semLabel = document.createElement('label');
  semLabel.htmlFor = 'cf-semester';
  semLabel.textContent = 'Semester (1–8) *';
  const semSelect = document.createElement('select');
  semSelect.id = 'cf-semester';
  for (let s = 1; s <= 8; s += 1) {
    const opt = document.createElement('option');
    opt.value = String(s);
    opt.textContent = `Semester ${s}`;
    if (Number(initial.semester || 5) === s) opt.selected = true;
    semSelect.appendChild(opt);
  }
  semField.append(semLabel, semSelect);
  row2.append(credField, semField);

  const row3 = document.createElement('div');
  row3.className = 'form-row-2';

  const termField = document.createElement('div');
  termField.className = 'field';
  const termLabel = document.createElement('label');
  termLabel.htmlFor = 'cf-term';
  termLabel.textContent = 'Term (optional)';
  const termSelect = document.createElement('select');
  termSelect.id = 'cf-term';
  for (const [val, text] of [['', 'None'], ['Term 1', 'Term 1'], ['Term 2', 'Term 2']]) {
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = text;
    if (String(initial.term || '') === val) opt.selected = true;
    termSelect.appendChild(opt);
  }
  termField.append(termLabel, termSelect);

  const statusField = document.createElement('div');
  statusField.className = 'field';
  const statusLabel = document.createElement('label');
  statusLabel.htmlFor = 'cf-status';
  statusLabel.textContent = 'Status *';
  const statusSelect = document.createElement('select');
  statusSelect.id = 'cf-status';
  for (const [val, text] of [
    ['completed', 'Completed'],
    ['ongoing', 'In progress'],
    ['not_cleared', 'Not cleared'],
  ]) {
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = text;
    if (String(initial.status || 'completed') === val) opt.selected = true;
    statusSelect.appendChild(opt);
  }
  statusField.append(statusLabel, statusSelect);
  row3.append(termField, statusField);

  form.append(errorBox, codeInput.field, titleInput.field, catField, row2, row3);
  body.appendChild(form);

  for (const el of [codeInput.input, titleInput.input, catSelect, credInput, semSelect, termSelect, statusSelect]) {
    el.addEventListener('input', markDirty);
    el.addEventListener('change', markDirty);
  }

  // Footer buttons
  if (mode === 'edit' && typeof onDelete === 'function') {
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-danger';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', async () => {
      const ok = window.confirm(`Delete "${initial.code} — ${initial.title}"? You can undo for 8 seconds.`);
      if (!ok) return;
      delBtn.disabled = true;
      saveBtn.disabled = true;
      try {
        await onDelete(initial);
        dirty = false;
        close(true);
      } catch (err) {
        errorBox.textContent = err?.message || 'Could not delete course.';
        errorBox.hidden = false;
        delBtn.disabled = false;
        saveBtn.disabled = false;
      }
    });
    footer.appendChild(delBtn);
  }

  const right = document.createElement('div');
  right.className = 'sheet-footer-right';
  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn btn-secondary';
  cancelBtn.textContent = 'Cancel';
  cancelBtn.addEventListener('click', () => close(false));

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'btn btn-primary';
  saveBtn.textContent = mode === 'edit' ? 'Save changes' : 'Add course';

  async function submit() {
    errorBox.hidden = true;
    const raw = {
      code: codeInput.input.value,
      title: titleInput.input.value,
      category: catSelect.value,
      credits: credInput.value,
      semester: semSelect.value,
      term: termSelect.value || null,
      status: statusSelect.value,
    };

    const editingId = mode === 'edit' ? initial.id : null;
    const check = validateCourseInput(raw, existingCourses, editingId);
    if (!check.valid) {
      errorBox.textContent = check.error;
      errorBox.hidden = false;
      return;
    }

    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving…';
    try {
      await onSave(check.course, { editingId, fromPendingCourse });
      dirty = false;
      close(true);
    } catch (err) {
      errorBox.textContent = err?.message || 'Could not save course.';
      errorBox.hidden = false;
      saveBtn.disabled = false;
      saveBtn.textContent = mode === 'edit' ? 'Save changes' : 'Add course';
    }
  }

  saveBtn.addEventListener('click', submit);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    submit();
  });

  right.append(cancelBtn, saveBtn);
  footer.appendChild(right);
  codeInput.input.focus();
}

/**
 * Open the "Update results" batch sheet for ongoing courses in a semester.
 */
export function openUpdateResultsSheet({ semester, ongoingCourses, onSaveBatch }) {
  let dirty = false;
  const { body, footer, close } = createSheet({
    title: `Update Semester ${semester} results`,
    isDirty: () => dirty,
  });

  const info = document.createElement('p');
  info.className = 'field-hint';
  info.style.margin = '0';
  info.textContent = 'Mark each in-progress course as Cleared or Not cleared, then save all in one batch.';
  body.appendChild(info);

  const errorBox = document.createElement('div');
  errorBox.className = 'banner banner-error';
  errorBox.setAttribute('role', 'alert');
  errorBox.hidden = true;
  body.appendChild(errorBox);

  const selections = new Map();
  for (const course of ongoingCourses) {
    selections.set(course.id, 'completed');

    const row = document.createElement('div');
    row.className = 'result-row';

    const top = document.createElement('div');
    top.className = 'result-info';
    const code = document.createElement('span');
    code.className = 'course-code';
    code.textContent = `${course.code} · ${course.credits} credits`;
    const title = document.createElement('span');
    title.style.fontWeight = '600';
    title.textContent = course.title;
    top.append(code, title);

    const toggle = document.createElement('div');
    toggle.className = 'result-toggle';
    const clearedBtn = document.createElement('button');
    clearedBtn.type = 'button';
    clearedBtn.className = 'result-choice is-cleared';
    clearedBtn.textContent = 'Cleared';
    clearedBtn.setAttribute('aria-pressed', 'true');

    const notClearedBtn = document.createElement('button');
    notClearedBtn.type = 'button';
    notClearedBtn.className = 'result-choice is-not-cleared';
    notClearedBtn.textContent = 'Not cleared';
    notClearedBtn.setAttribute('aria-pressed', 'false');

    clearedBtn.addEventListener('click', () => {
      dirty = true;
      selections.set(course.id, 'completed');
      clearedBtn.setAttribute('aria-pressed', 'true');
      notClearedBtn.setAttribute('aria-pressed', 'false');
    });
    notClearedBtn.addEventListener('click', () => {
      dirty = true;
      selections.set(course.id, 'not_cleared');
      notClearedBtn.setAttribute('aria-pressed', 'true');
      clearedBtn.setAttribute('aria-pressed', 'false');
    });

    toggle.append(clearedBtn, notClearedBtn);
    row.append(top, toggle);
    body.appendChild(row);
  }

  const right = document.createElement('div');
  right.className = 'sheet-footer-right';
  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn btn-secondary';
  cancelBtn.textContent = 'Cancel';
  cancelBtn.addEventListener('click', () => close(false));

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'btn btn-primary';
  saveBtn.textContent = 'Save all results';
  saveBtn.addEventListener('click', async () => {
    errorBox.hidden = true;
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving…';
    try {
      const updates = Array.from(selections.entries()).map(([id, status]) => ({ id, status }));
      await onSaveBatch(updates);
      dirty = false;
      close(true);
    } catch (err) {
      errorBox.textContent = err?.message || 'Could not update results.';
      errorBox.hidden = false;
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save all results';
    }
  });

  right.append(cancelBtn, saveBtn);
  footer.appendChild(right);
}

/**
 * Open the Backup & Restore sheet (export JSON, or preview + confirm restore).
 */
export function openBackupSheet({ data, onRestore }) {
  let pendingValidated = null;
  const { body, footer, close } = createSheet({
    title: 'Backup & Restore',
  });

  const exportDesc = document.createElement('p');
  exportDesc.className = 'field-hint';
  exportDesc.style.margin = '0';
  exportDesc.textContent = 'Download a full JSON copy of your categories and courses before making big changes.';

  const exportBtn = document.createElement('button');
  exportBtn.type = 'button';
  exportBtn.className = 'btn btn-secondary';
  exportBtn.textContent = 'Export backup (JSON)';
  exportBtn.addEventListener('click', () => {
    const payload = {
      degree: data?.meta?.degree || 'B.Tech AI & DS',
      regulation: data?.meta?.regulation || '2024',
      totalRequired: data?.meta?.totalRequired || 169,
      categories: data?.meta?.categories || [],
      courses: (data?.courses || []).map((c) => ({
        id: c.id,
        code: c.code,
        title: c.title,
        credits: c.credits,
        semester: c.semester,
        term: c.term ?? null,
        category: c.category,
        status: c.status,
      })),
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `credits-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  const divider = document.createElement('hr');
  divider.style.border = 'none';
  divider.style.borderTop = '1px solid var(--border)';
  divider.style.width = '100%';

  const restoreLabel = document.createElement('p');
  restoreLabel.className = 'field-hint';
  restoreLabel.style.margin = '0';
  restoreLabel.textContent = 'Restore from a previously exported JSON backup. You will see a preview before anything is overwritten.';

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = 'application/json,.json';
  fileInput.className = 'sr-only';

  const pickBtn = document.createElement('button');
  pickBtn.type = 'button';
  pickBtn.className = 'btn btn-secondary';
  pickBtn.textContent = 'Choose backup JSON';
  pickBtn.addEventListener('click', () => fileInput.click());

  const errorBox = document.createElement('div');
  errorBox.className = 'banner banner-error';
  errorBox.setAttribute('role', 'alert');
  errorBox.hidden = true;

  const previewBox = document.createElement('div');
  previewBox.className = 'backup-preview';
  previewBox.hidden = true;

  const confirmBtn = document.createElement('button');
  confirmBtn.type = 'button';
  confirmBtn.className = 'btn btn-primary';
  confirmBtn.textContent = 'Confirm restore';
  confirmBtn.disabled = true;

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    errorBox.hidden = true;
    previewBox.hidden = true;
    confirmBtn.disabled = true;
    pendingValidated = null;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const validated = validateImportPayload(parsed);
      pendingValidated = validated;

      const compCount = validated.courses.filter((c) => c.status === 'completed').length;
      const ongCount = validated.courses.filter((c) => c.status === 'ongoing').length;
      const ncCount = validated.courses.filter((c) => c.status === 'not_cleared').length;
      const pendCount = validated.courses.filter((c) => c.status === 'pending').length;

      previewBox.textContent = '';
      const p1 = document.createElement('strong');
      p1.textContent = `Preview: ${file.name}`;
      const p2 = document.createElement('span');
      p2.textContent = `${validated.meta.categories.length} categories · ${validated.courses.length} total course rows`;
      const p3 = document.createElement('span');
      p3.textContent = `${compCount} completed · ${ongCount} in progress · ${ncCount} not cleared · ${pendCount} pending`;
      previewBox.append(p1, p2, p3);
      previewBox.hidden = false;
      confirmBtn.disabled = false;
    } catch (err) {
      errorBox.textContent = err?.message || 'Invalid backup JSON file.';
      errorBox.hidden = false;
    }
  });

  confirmBtn.addEventListener('click', async () => {
    if (!pendingValidated) return;
    const ok = window.confirm('Replace all current courses and categories with this backup?');
    if (!ok) return;
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Restoring…';
    try {
      await onRestore(pendingValidated);
      close(true);
    } catch (err) {
      errorBox.textContent = err?.message || 'Could not restore backup.';
      errorBox.hidden = false;
      confirmBtn.disabled = false;
      confirmBtn.textContent = 'Confirm restore';
    }
  });

  body.append(exportDesc, exportBtn, divider, restoreLabel, fileInput, pickBtn, errorBox, previewBox);

  const right = document.createElement('div');
  right.className = 'sheet-footer-right';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn btn-secondary';
  closeBtn.textContent = 'Close';
  closeBtn.addEventListener('click', () => close(true));
  right.append(closeBtn, confirmBtn);
  footer.appendChild(right);
}

function createTextField(labelText, id, value, placeholder) {
  const field = document.createElement('div');
  field.className = 'field';
  const label = document.createElement('label');
  label.htmlFor = id;
  label.textContent = labelText;
  const input = document.createElement('input');
  input.id = id;
  input.type = 'text';
  input.value = value;
  input.placeholder = placeholder;
  field.append(label, input);
  return { field, input };
}
