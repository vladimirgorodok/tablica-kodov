import {
  APP_VERSION,
  DEFAULT_SETTINGS,
  FLAGS,
  buildText,
  digitsOf,
  exportJSON,
  filterRows,
  formatCode,
  formatDateRu,
  formatPlace,
  isValidCode,
  makeId,
  parseCodesText,
  parseCodesWithLlm,
  askAssistant,
  applyPreview,
  LLM_PROVIDERS,
  parseImport,
  placeSuggestions,
  sanitizeRow,
  sanitizeSettings,
  summarize,
  todayISO,
  uniqueDates,
  wordCount,
  THEMES,
} from './core.js';
import { SAMPLE_ROWS } from './data.js';

const STORAGE_KEY = 'codeTable.v1';
const MAX_CODES = 4;

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const bridge = window.CodeTableBridge || null;

const state = {
  data: loadState(),
  filters: { query: '', flags: [], date: '' },
  editingId: null,
  filterDefaults: false,
};

let filteredRows = [];
let generateRows = [];
const generateSelection = new Set();
let lastGeneratedText = '';
let confirmAction = null;
let previewConfig = null;
let assistantBusy = false;
let toastTimer = 0;
let saveTimer = 0;
let modalReturnFocus = null;

const el = {
  tableScreen: $('#tableScreen'),
  settingsScreen: $('#settingsScreen'),
  bottombar: $('#bottombar'),
  tableBody: $('#tableBody'),
  tableScroll: $('#tableScroll'),
  emptyState: $('#emptyState'),
  emptyTitle: $('#emptyTitle'),
  emptyHint: $('#emptyHint'),
  summary: $('#summary'),
  filterCount: $('#filterCount'),
  filterDot: $('#filterDot'),
  searchInput: $('#searchInput'),
  searchClear: $('#searchClear'),
  dateFilter: $('#dateFilter'),
  flagFilters: $('#flagFilters'),
  generateBtn: $('#generateBtn'),
  assistantBtn: $('#assistantBtn'),
  assistantModal: $('#assistantModal'),
  assistantForm: $('#assistantForm'),
  assistantInput: $('#assistantInput'),
  assistantLog: $('#assistantLog'),
  assistantEmpty: $('#assistantEmpty'),
  assistantError: $('#assistantError'),
  previewModal: $('#previewModal'),
  previewEyebrow: $('#previewEyebrow'),
  previewTitle: $('#previewTitle'),
  previewHint: $('#previewHint'),
  previewAddWrap: $('#previewAddWrap'),
  previewAddTitle: $('#previewAddTitle'),
  previewAddList: $('#previewAddList'),
  previewRemoveWrap: $('#previewRemoveWrap'),
  previewRemoveList: $('#previewRemoveList'),
  previewError: $('#previewError'),
  previewBack: $('#previewBack'),
  previewApply: $('#previewApply'),
  settingsBtn: $('#settingsBtn'),
  settingsBack: $('#settingsBack'),
  rowModal: $('#rowModal'),
  rowForm: $('#rowForm'),
  rowModalTitle: $('#rowModalTitle'),
  rowName: $('#rowName'),
  rowDate: $('#rowDate'),
  rowFlags: $('#rowFlags'),
  codeFields: $('#codeFields'),
  addCodeBtn: $('#addCodeBtn'),
  rowError: $('#rowError'),
  generateModal: $('#generateModal'),
  generateForm: $('#generateForm'),
  genIof: $('#genIof'),
  genDr: $('#genDr'),
  genPlace: $('#genPlace'),
  placeCombo: $('#placeCombo'),
  placeList: $('#placeList'),
  placeToggle: $('#placeToggle'),
  selectList: $('#selectList'),
  selectMeta: $('#selectMeta'),
  generateError: $('#generateError'),
  resultModal: $('#resultModal'),
  resultText: $('#resultText'),
  resultMeta: $('#resultMeta'),
  copyBtn: $('#copyBtn'),
  confirmModal: $('#confirmModal'),
  confirmTitle: $('#confirmTitle'),
  confirmText: $('#confirmText'),
  confirmOk: $('#confirmOk'),
  confirmIcon: $('#confirmIcon'),
  toast: $('#toast'),
  splash: $('#splash'),
  exportBtn: $('#exportBtn'),
  importBtn: $('#importBtn'),
  importFile: $('#importFile'),
  textImportBtn: $('#textImportBtn'),
  textImportForm: $('#textImportForm'),
  textImportDate: $('#textImportDate'),
  textImportText: $('#textImportText'),
  textImportHint: $('#textImportHint'),
  textImportError: $('#textImportError'),
  defaultIof: $('#defaultIof'),
  defaultDr: $('#defaultDr'),
  defaultsHint: $('#defaultsHint'),
  placesList: $('#placesList'),
  newPlaceInput: $('#newPlaceInput'),
  addPlaceBtn: $('#addPlaceBtn'),
  themeGrid: $('#themeGrid'),
  importMode: $('#importMode'),
  textImportMode: $('#textImportMode'),
  llmFields: $('#llmFields'),
  llmProvider: $('#llmProvider'),
  llmBaseUrl: $('#llmBaseUrl'),
  llmModel: $('#llmModel'),
  llmModelList: $('#llmModelList'),
  llmApiKey: $('#llmApiKey'),
  llmSaveBtn: $('#llmSaveBtn'),
  llmKeyHint: $('#llmKeyHint'),
  llmHint: $('#llmHint'),
  aiSettingsDetails: $('#aiSettingsDetails'),
  aiSettingsSummary: $('#aiSettingsSummary'),
  resetBtn: $('#resetBtn'),
  dataStats: $('#dataStats'),
  appVersion: $('#appVersion'),
};

/* ============================ Состояние ============================ */

function defaultState() {
  return {
    version: APP_VERSION,
    rows: SAMPLE_ROWS.map((row) => sanitizeRow({ ...row, id: makeId(), codes: [...row.codes] })),
    settings: sanitizeSettings(DEFAULT_SETTINGS),
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.rows)) {
        return {
          version: APP_VERSION,
          rows: parsed.rows.map(sanitizeRow).filter(Boolean),
          settings: sanitizeSettings(parsed.settings),
        };
      }
    }
  } catch (_) {
    // повреждённое хранилище заменяем образцом
  }
  return defaultState();
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.data));
  } catch (_) {
    toast('Не удалось сохранить данные на устройстве');
  }
}

function persistSoon() {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(persist, 180);
}

function hasActiveFilters() {
  return Boolean(state.filters.query || state.filters.flags.length || state.filters.date);
}

/* ============================ Утилиты UI ============================ */

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

function icon(name, cls = '') {
  return `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

function plural(n, one, few, many) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

function toast(message) {
  el.toast.textContent = message;
  el.toast.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.toast.classList.remove('show'), 2300);
}

function setError(node, message) {
  if (!message) {
    node.hidden = true;
    node.textContent = '';
    return;
  }
  node.hidden = false;
  node.textContent = message;
}

function openModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modalReturnFocus = document.activeElement;
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  const focusTarget = modal.querySelector('input:not([type="hidden"]), button.btn-primary, button');
  // Фокус ставим сразу: отложенный focus мог перехватить ввод, если пользователь
  // успевал коснуться поля в первые ~100 мс после открытия листа.
  if (focusTarget) focusTarget.focus({ preventScroll: true });
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
  if (modalReturnFocus && typeof modalReturnFocus.focus === 'function') {
    try { modalReturnFocus.focus({ preventScroll: true }); } catch (_) { /* noop */ }
  }
}

function anyModalOpen() {
  return $$('.modal.open').length > 0;
}

function closeTopModal() {
  const open = $$('.modal.open');
  if (!open.length) return false;
  closeModal(open[open.length - 1].id);
  return true;
}

function askConfirm({ title, text, okText = 'Удалить', danger = true, iconName = 'trash', onOk }) {
  el.confirmTitle.textContent = title;
  el.confirmText.textContent = text;
  el.confirmOk.textContent = okText;
  el.confirmOk.className = danger ? 'btn btn-danger' : 'btn btn-primary';
  el.confirmIcon.innerHTML = icon(iconName);
  el.confirmIcon.style.color = danger ? 'var(--danger)' : 'var(--gold)';
  el.confirmIcon.style.background = danger ? 'var(--rose-soft)' : 'var(--gold-soft)';
  confirmAction = onOk;
  openModal('confirmModal');
}

/* ============================ Фильтры ============================ */

function renderFlagFilters() {
  el.flagFilters.innerHTML = FLAGS.map((flag) => `
    <button class="flag-chip" type="button" data-flag="${flag.key}" aria-pressed="${state.filters.flags.includes(flag.key)}" aria-label="${flag.hint}" title="${flag.hint}">
      <span class="chip-box">${icon('check')}</span>
      <span>${flag.label}</span>
    </button>
  `).join('');
}

function renderDateFilter() {
  const dates = uniqueDates(state.data.rows);
  if (state.filters.date && !dates.includes(state.filters.date)) state.filters.date = '';
  el.dateFilter.innerHTML = `<option value="">Даты</option>${dates.map((date) => `
    <option value="${date}">${formatDateRu(date)}</option>
  `).join('')}`;
  el.dateFilter.value = state.filters.date;
}

function renderSummary() {
  const stats = summarize(state.data.rows);
  if (hasActiveFilters()) {
    el.summary.innerHTML = `Показано <b>${filteredRows.length}</b> из ${stats.count} · ${stats.codes} ${plural(stats.codes, 'код', 'кода', 'кодов')}`;
  } else {
    el.summary.innerHTML = `<b>${stats.count}</b> ${plural(stats.count, 'запись', 'записи', 'записей')} · ${stats.dates} ${plural(stats.dates, 'дата', 'даты', 'дат')} · ${stats.codes} ${plural(stats.codes, 'код', 'кода', 'кодов')}`;
  }
  el.filterCount.textContent = `${filteredRows.length} ${plural(filteredRows.length, 'запись', 'записи', 'записей')}`;
  el.filterDot.style.opacity = hasActiveFilters() ? '1' : '0.35';
}

function applyFilters() {
  filteredRows = filterRows(state.data.rows, state.filters);
  renderSummary();
  renderTable();
  el.generateBtn.disabled = filteredRows.length === 0;
  el.searchClear.hidden = !state.filters.query;
}

/* ============================ Таблица ============================ */

function renderTable() {
  const scrollTop = el.tableScroll.scrollTop;
  el.tableBody.innerHTML = filteredRows.map((row) => {
    const codes = row.codes && row.codes.length
      ? row.codes.map((code) => `<div class="code-line">${esc(formatCode(code))}</div>`).join('')
      : '<div class="code-line empty">—</div>';
    const flags = FLAGS.map((flag) => `
      <td class="flag-cell">
        <button class="flag-toggle" type="button" data-action="flag" data-flag="${flag.key}" aria-pressed="${Boolean(row[flag.key])}" aria-label="${flag.label}: ${row[flag.key] ? 'отмечено' : 'не отмечено'}" title="${flag.label}"></button>
      </td>
    `).join('');
    return `
      <tr data-id="${esc(row.id)}" tabindex="0" aria-label="${esc(row.name)}. Нажмите, чтобы изменить">
        <td><div class="name-cell">${esc(row.name)}</div></td>
        <td class="code-cell">${codes}</td>
        ${flags}
        <td class="date-cell">${row.date ? formatDateRu(row.date) : '—'}</td>
        <td class="action-cell">
          <button class="delete-btn" type="button" data-action="delete" aria-label="Удалить ${esc(row.name)}" title="Удалить">${icon('trash')}</button>
        </td>
      </tr>
    `;
  }).join('');

  const isEmpty = filteredRows.length === 0;
  el.emptyState.hidden = !isEmpty;
  if (isEmpty) {
    const noRows = state.data.rows.length === 0;
    el.emptyTitle.textContent = noRows ? 'Пока нет кодов' : 'Ничего не найдено';
    el.emptyHint.textContent = noRows ? 'Добавьте первую запись — и она появится здесь' : 'Измените запрос или сбросьте фильтры';
  }
  el.tableScroll.scrollTop = scrollTop;
}

function findRow(id) {
  return state.data.rows.find((row) => row.id === id) || null;
}

function toggleFlag(id, flag) {
  const row = findRow(id);
  if (!row) return;
  row[flag] = !row[flag];
  persist();
  applyFilters();
}

function deleteRow(id) {
  const row = findRow(id);
  if (!row) return;
  askConfirm({
    title: 'Удалить запись?',
    text: `«${row.name}» и её коды будут удалены. Действие нельзя отменить.`,
    okText: 'Удалить',
    onOk: () => {
      state.data.rows = state.data.rows.filter((item) => item.id !== id);
      persist();
      renderDateFilter();
      applyFilters();
      renderDataStats();
      toast('Запись удалена');
    },
  });
}

/* ============================ Редактирование ============================ */

function createCodeField(value = '') {
  const wrap = document.createElement('div');
  wrap.className = 'code-field';
  const input = document.createElement('input');
  input.type = 'text';
  input.inputMode = 'numeric';
  input.autocomplete = 'off';
  input.maxLength = 11;
  input.placeholder = '123 456 789';
  input.value = formatCode(value);
  input.setAttribute('aria-label', 'Код из девяти цифр');
  input.addEventListener('input', () => {
    const formatted = formatCode(input.value);
    if (input.value !== formatted) input.value = formatted;
  });
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'code-remove';
  remove.setAttribute('aria-label', 'Убрать код');
  remove.innerHTML = icon('close');
  remove.addEventListener('click', () => {
    if ($$('.code-field', el.codeFields).length <= 1) {
      input.value = '';
      input.focus();
      return;
    }
    wrap.remove();
    updateCodeButtons();
  });
  wrap.append(input, remove);
  return wrap;
}

function updateCodeButtons() {
  const count = $$('.code-field', el.codeFields).length;
  el.addCodeBtn.hidden = count >= MAX_CODES;
  $$('.code-field', el.codeFields).forEach((field, index) => {
    const remove = $('.code-remove', field);
    remove.hidden = index === 0 && count === 1;
  });
}

function setCodeFields(values) {
  el.codeFields.innerHTML = '';
  const list = values && values.length ? values : [''];
  list.slice(0, MAX_CODES).forEach((value) => el.codeFields.append(createCodeField(value)));
  updateCodeButtons();
}

function renderFlagPills(row) {
  el.rowFlags.innerHTML = FLAGS.map((flag) => `
    <button class="flag-pill" type="button" data-flag="${flag.key}" aria-pressed="${Boolean(row[flag.key])}">
      <span class="pill-check">${icon('check')}</span>
      <span>${flag.label}</span>
    </button>
  `).join('');
}

function openRowEditor(row = null) {
  state.editingId = row ? row.id : null;
  el.rowModalTitle.textContent = row ? 'Редактирование' : 'Новая запись';
  el.rowName.value = row ? row.name : '';
  el.rowDate.value = row && row.date ? row.date : todayISO();
  setCodeFields(row ? row.codes : []);
  renderFlagPills(row || { funnel: false, guide: false, monad: false });
  setError(el.rowError, '');
  openModal('rowModal');
}

function submitRow(event) {
  event.preventDefault();
  const name = el.rowName.value.trim().replace(/\s+/g, ' ');
  const date = el.rowDate.value;
  const codeInputs = $$('.code-field input', el.codeFields);
  const codes = [];
  for (const input of codeInputs) {
    const raw = input.value.trim();
    if (!raw) continue;
    if (digitsOf(raw).length !== 9) {
      setError(el.rowError, 'В каждом коде должно быть ровно 9 цифр. Например: 123 456 789.');
      input.focus();
      return;
    }
    codes.push(formatCode(raw));
  }
  if (!name) {
    setError(el.rowError, 'Укажите наименование кода.');
    el.rowName.focus();
    return;
  }
  if (!codes.length) {
    setError(el.rowError, 'Добавьте хотя бы один код из девяти цифр.');
    const first = $('.code-field input', el.codeFields);
    if (first) first.focus();
    return;
  }
  if (!date) {
    setError(el.rowError, 'Укажите дату занятия.');
    el.rowDate.focus();
    return;
  }

  const flags = {};
  $$('.flag-pill[data-flag]', el.rowFlags).forEach((pill) => {
    flags[pill.dataset.flag] = pill.getAttribute('aria-pressed') === 'true';
  });

  if (state.editingId) {
    const row = findRow(state.editingId);
    if (row) Object.assign(row, { name, codes, date, ...flags });
    toast('Запись обновлена');
  } else {
    state.data.rows.push({ id: makeId(), name, codes, date, ...flags });
    toast('Запись добавлена');
  }
  persist();
  closeModal('rowModal');
  renderDateFilter();
  applyFilters();
  renderDataStats();
}

/* ============================ Формирование ============================ */

function selectedRows() {
  return generateRows.filter((row) => generateSelection.has(row.id));
}

function renderSelection() {
  const selected = selectedRows();
  el.selectMeta.textContent = generateRows.length
    ? `Выбрано ${selected.length} из ${generateRows.length}`
    : 'Нет записей для выбора';
  el.generateForm.querySelector('button[type="submit"]').disabled = selected.length === 0;

  if (!generateRows.length) {
    el.selectList.innerHTML = '<p class="combo-empty">Под текущие фильтры не попала ни одна запись.</p>';
    return;
  }
  el.selectList.innerHTML = generateRows.map((row) => {
    const pressed = generateSelection.has(row.id);
    const codes = (row.codes || []).map(formatCode).join(' · ');
    return `
      <button class="select-item" type="button" data-id="${esc(row.id)}" aria-pressed="${pressed}">
        <span class="select-check">${icon('check')}</span>
        <span class="select-main">
          <span class="select-name">${esc(row.name)}</span>
          <span class="select-codes">${esc(codes || 'без кода')}</span>
        </span>
      </button>
    `;
  }).join('');
}

function openGenerate() {
  filteredRows = filterRows(state.data.rows, state.filters);
  if (!filteredRows.length) {
    toast('В отфильтрованной таблице нет записей');
    return;
  }
  generateRows = filteredRows;
  generateSelection.clear();
  generateRows.forEach((row) => generateSelection.add(row.id));
  el.genIof.value = state.data.settings.iof;
  el.genDr.value = state.data.settings.dr;
  el.genPlace.value = state.data.settings.places[0] || '';
  setError(el.generateError, '');
  closePlaceList();
  renderSelection();
  openModal('generateModal');
  window.setTimeout(() => el.genIof.select(), 120);
}

function normalizePlaceValue(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ');
}

function rememberPlace(value) {
  const place = normalizePlaceValue(value);
  if (!place) return;
  const places = state.data.settings.places;
  if (!places.some((item) => item.toLocaleLowerCase('ru') === place.toLocaleLowerCase('ru'))) {
    places.unshift(place);
  }
}

function submitGenerate(event) {
  event.preventDefault();
  const rows = selectedRows();
  const iof = el.genIof.value.trim();
  const dr = el.genDr.value.trim();
  const place = normalizePlaceValue(el.genPlace.value);

  if (!iof) {
    setError(el.generateError, 'Укажите ИОФ.');
    el.genIof.focus();
    return;
  }
  if (!dr) {
    setError(el.generateError, 'Укажите ДР.');
    el.genDr.focus();
    return;
  }
  if (!place) {
    setError(el.generateError, 'Укажите место или выберите его из списка.');
    el.genPlace.focus();
    return;
  }
  if (!rows.length) {
    setError(el.generateError, 'Отметьте хотя бы один код.');
    return;
  }

  state.data.settings.iof = iof;
  state.data.settings.dr = dr;
  rememberPlace(place);
  persist();

  lastGeneratedText = buildText(rows, { iof, dr, place });
  el.resultText.textContent = lastGeneratedText;
  const lineCount = lastGeneratedText.replace(/\n$/, '').split('\n').length;
  el.resultMeta.textContent = `${rows.length} ${plural(rows.length, 'запись', 'записи', 'записей')} · ${lineCount} ${plural(lineCount, 'строка', 'строки', 'строк')}`;
  resetCopyButton();
  closeModal('generateModal');
  renderDataStats();
  openModal('resultModal');
  window.setTimeout(() => el.resultText.focus({ preventScroll: true }), 150);
}

/* ============================ Комбобокс места ============================ */

function closePlaceList() {
  el.placeList.hidden = true;
  el.placeCombo.classList.remove('open');
  el.genPlace.setAttribute('aria-expanded', 'false');
}

function choosePlace(value) {
  el.genPlace.value = normalizePlaceValue(value);
  closePlaceList();
  el.genPlace.focus();
}

function renderPlaceList() {
  const query = normalizePlaceValue(el.genPlace.value);
  const suggestions = placeSuggestions(state.data.settings.places, query);
  const exact = state.data.settings.places.some(
    (place) => place.toLocaleLowerCase('ru') === query.toLocaleLowerCase('ru'),
  );
  const items = [];
  if (query && !exact) {
    items.push(`
      <button class="combo-option" type="button" data-value="${esc(query)}" data-new="1">
        ${icon('plus')}<span><span class="combo-option-new">Добавить</span> «${esc(query)}»</span>
      </button>
    `);
  }
  for (const place of suggestions) {
    items.push(`<button class="combo-option" type="button" data-value="${esc(place)}">${icon('check')}<span>${esc(place)}</span></button>`);
  }
  el.placeList.innerHTML = items.length ? items.join('') : '<p class="combo-empty">Начните вводить новое место</p>';
  el.placeList.hidden = false;
  el.placeCombo.classList.add('open');
  el.genPlace.setAttribute('aria-expanded', 'true');
}

/* ============================ Результат и копирование ============================ */

function resetCopyButton() {
  el.copyBtn.innerHTML = `${icon('copy')}<span>Скопировать</span>`;
  el.copyBtn.disabled = false;
}

function legacyCopy(text) {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.left = '-9999px';
  area.style.top = '0';
  document.body.append(area);
  area.select();
  area.setSelectionRange(0, text.length);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
  area.remove();
  return ok;
}

async function copyResult() {
  const text = lastGeneratedText;
  if (!text) return;
  let ok = false;
  if (bridge && typeof bridge.copyText === 'function') {
    try {
      bridge.copyText(text);
      ok = true;
    } catch (_) {
      ok = false;
    }
  }
  if (!ok && navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch (_) {
      ok = false;
    }
  }
  if (!ok) ok = legacyCopy(text);
  if (ok) {
    el.copyBtn.innerHTML = `${icon('check')}<span>Скопировано</span>`;
    toast(`Скопировано: ${lastGeneratedText.replace(/\n$/, '').split('\n').length} строк`);
    window.setTimeout(resetCopyButton, 2200);
  } else {
    toast('Не удалось скопировать. Выделите текст вручную.');
    el.resultText.focus();
  }
}

/* ============================ Настройки ============================ */

function showSettings() {
  el.tableScreen.hidden = true;
  el.settingsScreen.hidden = false;
  el.bottombar.hidden = true;
  renderSettings();
}

function showTable() {
  el.settingsScreen.hidden = true;
  el.tableScreen.hidden = false;
  el.bottombar.hidden = false;
  el.settingsBtn.focus({ preventScroll: true });
}

function renderSettings() {
  applyTheme(state.data.settings.theme);
  renderThemeOptions();
  renderImportSettings();
  renderImportMode();
  el.defaultIof.value = state.data.settings.iof;
  el.defaultDr.value = state.data.settings.dr;
  el.appVersion.textContent = APP_VERSION;
  renderPlaces();
  renderDataStats();
}

/** Применяет тему: атрибут на <html>, системная схема и цвет строки браузера. */
function applyTheme(theme) {
  const known = THEMES.find((item) => item.key === theme) || THEMES[0];
  document.documentElement.dataset.theme = known.key;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', known.meta);
  const scheme = document.querySelector('meta[name="color-scheme"]');
  if (scheme) scheme.setAttribute('content', known.scheme);
}

function renderThemeOptions() {
  if (!el.themeGrid) return;
  const current = state.data.settings.theme;
  el.themeGrid.innerHTML = THEMES.map((theme) => `
    <button class="theme-option" type="button" role="radio" aria-checked="${theme.key === current}" data-theme="${theme.key}">
      <span class="theme-swatch" data-swatch="${theme.key}" aria-hidden="true"><i></i><i></i><i></i></span>
      <span class="theme-copy">
        <span class="theme-name">${theme.label}</span>
        <span class="theme-hint">${theme.hint}</span>
      </span>
    </button>
  `).join('');
}

function chooseTheme(theme) {
  if (!THEMES.some((item) => item.key === theme)) return;
  if (state.data.settings.theme === theme) return;
  state.data.settings.theme = theme;
  persist();
  applyTheme(theme);
  renderThemeOptions();
  toast('Тема изменена');
}

function renderDataStats() {
  if (!el.dataStats) return;
  const stats = summarize(state.data.rows);
  el.dataStats.innerHTML = `
    <span class="stat-chip"><b>${stats.count}</b> ${plural(stats.count, 'запись', 'записи', 'записей')}</span>
    <span class="stat-chip"><b>${stats.codes}</b> ${plural(stats.codes, 'код', 'кода', 'кодов')}</span>
    <span class="stat-chip"><b>${stats.dates}</b> ${plural(stats.dates, 'дата', 'даты', 'дат')}</span>
  `;
}

function renderPlaces() {
  const places = state.data.settings.places;
  el.placesList.innerHTML = places.map((place, index) => `
    <div class="place-row">
      <input type="text" value="${esc(place)}" data-index="${index}" aria-label="Место ${index + 1}" />
      <button class="place-remove" type="button" data-index="${index}" aria-label="Удалить место">${icon('trash')}</button>
    </div>
  `).join('') || '<p class="hint">Список пуст. Добавьте первое место ниже.</p>';
}

function addPlace() {
  const value = normalizePlaceValue(el.newPlaceInput.value);
  if (!value) {
    el.newPlaceInput.focus();
    return;
  }
  if (state.data.settings.places.some((place) => place.toLocaleLowerCase('ru') === value.toLocaleLowerCase('ru'))) {
    toast('Такое место уже есть в списке');
    el.newPlaceInput.select();
    return;
  }
  state.data.settings.places.push(value);
  el.newPlaceInput.value = '';
  persist();
  renderPlaces();
  toast('Место добавлено');
}

function exportData() {
  const json = exportJSON(state.data);
  const date = todayISO();
  const filename = `tablica-kodov-${date}.json`;
  if (bridge && typeof bridge.exportFile === 'function') {
    try {
      bridge.exportFile(filename, json);
      return;
    } catch (_) {
      // переходим к браузерному способу
    }
  }
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast('Файл экспорта сохранён');
}

function handleImportText(text) {
  if (!text || !text.trim()) {
    toast('Файл пуст');
    return;
  }
  let parsed;
  try {
    parsed = parseImport(text);
  } catch (error) {
    toast(error.message || 'Не удалось прочитать файл');
    return;
  }
  askConfirm({
    title: 'Импортировать данные?',
    text: `В файле ${parsed.rows.length} ${plural(parsed.rows.length, 'запись', 'записи', 'записей')}. Текущие записи и настройки будут заменены.`,
    okText: 'Импортировать',
    danger: false,
    iconName: 'upload',
    onOk: () => {
      state.data.rows = parsed.rows;
      if (parsed.settings) state.data.settings = parsed.settings;
      persist();
      renderDateFilter();
      applyFilters();
      renderSettings();
      toast(`Импортировано: ${parsed.rows.length} ${plural(parsed.rows.length, 'запись', 'записи', 'записей')}`);
    },
  });
}

function pickImportFile() {
  if (bridge && typeof bridge.importFile === 'function') {
    try {
      bridge.importFile();
      return;
    } catch (_) {
      // переходим к браузерному способу
    }
  }
  el.importFile.value = '';
  el.importFile.click();
}

/* ---------- Распознавание кодов: режим и настройки ИИ ---------- */

const TEXT_IMPORT_HINT = 'Строки вида «Название: 123 456 789». Двойной код собирается по текущим ИОФ и ДР. Перед сохранением откроется предпросмотр.';

function importMode() {
  return state.data.settings.importMode === 'ai' ? 'ai' : 'local';
}

function renderImportMode() {
  const mode = importMode();
  for (const group of [el.importMode, el.textImportMode]) {
    if (!group) continue;
    $$('.mode-option', group).forEach((btn) => {
      btn.setAttribute('aria-checked', String(btn.dataset.mode === mode));
    });
  }
  if (el.llmFields) el.llmFields.hidden = mode !== 'ai';
  updateAiSummary();
}

function updateAiSummary() {
  if (!el.aiSettingsSummary) return;
  const llm = state.data.settings.llm;
  if (importMode() === 'ai') {
    const keyText = llm.apiKey ? ' · ключ сохранён' : ' · ключ не указан';
    el.aiSettingsSummary.textContent = `Режим: ИИ · ${llm.model || 'модель не указана'}${keyText}`;
  } else {
    el.aiSettingsSummary.textContent = 'Режим: встроенный разборщик · работает без интернета';
  }
}

function chooseImportMode(mode) {
  if (mode !== 'ai' && mode !== 'local') return;
  if (state.data.settings.importMode === mode) return;
  state.data.settings.importMode = mode;
  persist();
  renderImportMode();
  updateLlmHint();
  updateTextImportHint();
  if (mode === 'ai' && !state.data.settings.llm.apiKey && state.data.settings.llm.provider !== 'custom') {
    toast('Укажите ключ API в настройках');
  }
}

function renderImportSettings() {
  const llm = state.data.settings.llm;
  if (!el.llmProvider) return;
  el.llmProvider.innerHTML = LLM_PROVIDERS.map((item) => `<option value="${item.key}">${item.label}</option>`).join('');
  el.llmProvider.value = llm.provider;
  el.llmBaseUrl.value = llm.baseUrl;
  el.llmModel.value = llm.model;
  el.llmApiKey.value = llm.apiKey;
  if (el.llmKeyHint) el.llmKeyHint.hidden = true;
  renderModelList(llm.provider);
  updateLlmHint();
  updateAiSummary();
}

function renderModelList(provider) {
  const item = LLM_PROVIDERS.find((entry) => entry.key === provider);
  el.llmModelList.innerHTML = (item ? item.models : []).map((model) => `<option value="${model}"></option>`).join('');
}

function chooseLlmProvider(provider) {
  const item = LLM_PROVIDERS.find((entry) => entry.key === provider) || LLM_PROVIDERS[0];
  const llm = state.data.settings.llm;
  llm.provider = item.key;
  if (item.key !== 'custom') {
    llm.baseUrl = item.baseUrl;
    if (item.models.length && !item.models.includes(llm.model)) llm.model = item.model;
  }
  persist();
  renderImportSettings();
}

function scheduleLlmSave() {
  const llm = state.data.settings.llm;
  llm.provider = el.llmProvider.value;
  llm.baseUrl = el.llmBaseUrl.value.trim();
  llm.model = el.llmModel.value.trim();
  llm.apiKey = el.llmApiKey.value.trim();
  persistSoon();
  updateAiSummary();
}

/** Явное сохранение ключа: сразу пишем в localStorage, не дожидаясь debounce. */
function saveLlmKey() {
  window.clearTimeout(saveTimer);
  scheduleLlmSave();
  persist();
  if (el.llmKeyHint) {
    el.llmKeyHint.hidden = false;
    el.llmKeyHint.textContent = state.data.settings.llm.apiKey
      ? 'Ключ сохранён на этом устройстве.'
      : 'Ключ пуст — запросы к ИИ идут без авторизации.';
  }
  updateLlmHint();
  updateAiSummary();
  toast(state.data.settings.llm.apiKey ? 'Ключ ИИ сохранён' : 'Пустой ключ сохранён');
}

function updateLlmHint() {
  if (!el.llmHint) return;
  const llm = state.data.settings.llm;
  if (importMode() === 'local') {
    el.llmHint.textContent = 'Встроенный разборщик работает без интернета. Переключите на «ИИ», чтобы подключить провайдера.';
    return;
  }
  const model = llm.model || 'модель не указана';
  el.llmHint.textContent = `Ключ хранится только на этом устройстве. Текст из «Добавить коды из текста» уходит выбранной модели (${model}) на указанный адрес API.`;
}

function textImportOptions() {
  return {
    date: el.textImportDate.value,
    iof: state.data.settings.iof,
    dr: state.data.settings.dr,
    llm: state.data.settings.llm,
  };
}

function openTextImport() {
  el.textImportDate.value = todayISO();
  el.textImportText.value = '';
  el.textImportHint.textContent = TEXT_IMPORT_HINT;
  setError(el.textImportError, '');
  renderImportMode();
  updateTextImportHint();
  openModal('textImportModal');
  window.setTimeout(() => el.textImportText.focus({ preventScroll: true }), 30);
}

function updateTextImportHint() {
  const text = el.textImportText.value;
  const base = importMode() === 'ai' ? 'ИИ разберёт текст при нажатии «Разобрать», затем откроется предпросмотр.' : '';
  if (!text.trim()) {
    el.textImportHint.textContent = base || TEXT_IMPORT_HINT;
    return;
  }
  if (importMode() === 'ai') {
    const model = state.data.settings.llm.model || 'модель не указана';
    el.textImportHint.textContent = `${base} Модель: ${model}.`;
    return;
  }
  const parsed = parseCodesText(text, textImportOptions());
  const count = parsed.rows.length;
  if (!count) {
    el.textImportHint.textContent = 'Записи не найдены. Проверьте, что в строках есть коды по 9 цифр.';
    return;
  }
  const codes = parsed.rows.reduce((total, row) => total + row.codes.length, 0);
  const warningText = parsed.warnings.length ? ` · пропущено строк: ${parsed.warnings.length}` : '';
  el.textImportHint.textContent = `Найдено: ${count} ${plural(count, 'запись', 'записи', 'записей')}, ${codes} ${plural(codes, 'код', 'кода', 'кодов')}${warningText}.`;
}

/* ---------- Предпросмотр: редактирование и сопоставление ---------- */

function parsePreviewCodes(value) {
  const tokens = String(value ?? '').split(/[\n,;]+/).map((part) => part.trim()).filter(Boolean);
  const codes = [];
  const bad = [];
  for (const token of tokens) {
    const formatted = formatCode(token);
    if (isValidCode(formatted)) codes.push(formatted);
    else bad.push(token);
  }
  return { codes: [...new Set(codes)], bad };
}

function suggestPreviewTarget(item, rows) {
  const name = String(item.name || '').toLocaleLowerCase('ru');
  const codes = new Set((item.codes || []).map(formatCode).filter(isValidCode));
  if (!name || !codes.size) return 'new';
  const exact = rows.find((row) => (
    String(row.name).toLocaleLowerCase('ru') === name
    && (row.date || '') === (item.date || '')
    && (row.codes || []).length === codes.size
    && (row.codes || []).every((code) => codes.has(code))
  ));
  if (exact) return 'skip';
  const match = rows.find((row) => (
    String(row.name).toLocaleLowerCase('ru') === name
    || (row.codes || []).some((code) => codes.has(code))
  ));
  return match ? match.id : 'new';
}

function previewTargetOptions(item, rows) {
  const suggested = item.target || 'new';
  const ordered = [...rows].sort((a, b) => Number(b.id === suggested) - Number(a.id === suggested));
  const options = [
    `<option value="new"${suggested === 'new' ? ' selected' : ''}>Новая запись</option>`,
    `<option value="skip"${suggested === 'skip' ? ' selected' : ''}>Пропустить</option>`,
  ];
  for (const row of ordered) {
    const codes = (row.codes || []).join(' ');
    const date = row.date ? ` · ${formatDateRu(row.date)}` : '';
    options.push(`<option value="${esc(row.id)}"${row.id === suggested ? ' selected' : ''}>Дополнить: ${esc(row.name)} · ${esc(codes)}${esc(date)}</option>`);
  }
  return options.join('');
}

function renderPreviewAddItem(item, index, rows) {
  const flags = FLAGS.map((flag) => `
    <label class="preview-flag">
      <input type="checkbox" data-field="${flag.key}"${item[flag.key] ? ' checked' : ''} />
      <span>${flag.label}</span>
    </label>
  `).join('');
  return `
    <article class="preview-item" data-index="${index}">
      <div class="preview-item-head">
        <span class="preview-num">${index + 1}</span>
        <span class="preview-item-title">${esc(item.name || 'Без названия')}</span>
      </div>
      <label class="field">
        <span class="field-label">Наименование</span>
        <input type="text" data-field="name" value="${esc(item.name || '')}" autocomplete="off" />
      </label>
      <label class="field">
        <span class="field-label">Коды <em>через запятую, по 9 цифр</em></span>
        <input type="text" data-field="codes" value="${esc((item.codes || []).join(', '))}" autocomplete="off" />
      </label>
      <div class="preview-grid">
        <label class="field">
          <span class="field-label">Дата</span>
          <input type="date" data-field="date" value="${esc(item.date || '')}" />
        </label>
        <label class="field">
          <span class="field-label">Сопоставление</span>
          <select data-field="target">${previewTargetOptions(item, rows)}</select>
        </label>
      </div>
      <div class="preview-flags">${flags}</div>
    </article>
  `;
}

function openPreview(config) {
  previewConfig = config;
  const rows = state.data.rows;
  const items = config.items || [];
  const removeRows = config.removeRows || [];
  el.previewEyebrow.textContent = config.eyebrow || 'Предпросмотр';
  el.previewTitle.textContent = config.title || 'Проверьте записи';
  el.previewHint.textContent = config.hint || '';
  el.previewAddTitle.textContent = config.addTitle || 'Записи';
  el.previewAddWrap.hidden = !items.length;
  el.previewAddList.innerHTML = items.map((item, index) => renderPreviewAddItem(item, index, rows)).join('');
  el.previewRemoveWrap.hidden = !removeRows.length;
  el.previewRemoveList.innerHTML = removeRows.map((row) => `
    <label class="preview-remove">
      <input type="checkbox" data-remove-id="${esc(row.id)}" checked />
      <span class="preview-remove-copy">
        <b>${esc(row.name)}</b>
        <small>${esc((row.codes || []).join(' · ') || 'без кода')}${row.date ? ` · ${esc(formatDateRu(row.date))}` : ''}</small>
      </span>
    </label>
  `).join('');
  setError(el.previewError, '');
  el.previewBack.textContent = config.onBack ? 'Назад' : 'Отмена';
  const applyLabel = $('span', el.previewApply) || el.previewApply;
  applyLabel.textContent = config.applyLabel || 'Сохранить';
  openModal('previewModal');
}

function readPreview() {
  const items = [];
  for (const node of $$('.preview-item', el.previewAddList)) {
    const target = $('[data-field="target"]', node).value;
    if (target === 'skip') {
      items.push({ target: 'skip' });
      continue;
    }
    const nameInput = $('[data-field="name"]', node);
    const name = nameInput.value.trim().replace(/\s+/g, ' ');
    if (!name) {
      setError(el.previewError, 'Укажите наименование записи.');
      nameInput.focus();
      return null;
    }
    const codesInput = $('[data-field="codes"]', node);
    const { codes, bad } = parsePreviewCodes(codesInput.value);
    if (bad.length) {
      setError(el.previewError, `Код «${bad[0]}» должен содержать ровно 9 цифр.`);
      codesInput.focus();
      return null;
    }
    if (!codes.length) {
      setError(el.previewError, 'Укажите хотя бы один код из девяти цифр.');
      codesInput.focus();
      return null;
    }
    const dateInput = $('[data-field="date"]', node);
    const date = dateInput.value;
    if (!date) {
      setError(el.previewError, 'Укажите дату занятия.');
      dateInput.focus();
      return null;
    }
    if (target !== 'new' && !state.data.rows.some((row) => row.id === target)) {
      setError(el.previewError, 'Сопоставленная запись не найдена.');
      return null;
    }
    const item = { target, name, codes, date };
    for (const flag of FLAGS) {
      const box = $(`[data-field="${flag.key}"]`, node);
      item[flag.key] = Boolean(box && box.checked);
    }
    items.push(item);
  }
  const removeIds = $$('[data-remove-id]', el.previewRemoveList)
    .filter((box) => box.checked)
    .map((box) => box.dataset.removeId);
  return { items, removeIds };
}

function submitPreviewApply() {
  if (!previewConfig) return;
  const parsed = readPreview();
  if (!parsed) return;
  try {
    previewConfig.onApply(parsed);
  } catch (error) {
    setError(el.previewError, error.message || 'Не удалось применить изменения.');
  }
}

function showImportPreview(rows) {
  const items = rows.map((row) => ({ ...row, target: suggestPreviewTarget(row, state.data.rows) }));
  openPreview({
    eyebrow: 'Новые коды',
    title: 'Предпросмотр записей',
    hint: 'Проверьте названия, коды и даты. Запись можно исправить или сопоставить с существующей — тогда коды добавятся к ней.',
    addTitle: 'Найденные записи',
    items,
    applyLabel: 'Сохранить',
    onBack: () => {
      closeModal('previewModal');
      openModal('textImportModal');
    },
    onApply: ({ items: parsedItems, removeIds }) => {
      const result = applyPreview(state.data.rows, parsedItems, removeIds);
      state.data.rows = result.rows;
      persist();
      closeModal('previewModal');
      closeModal('textImportModal');
      renderDateFilter();
      applyFilters();
      renderDataStats();
      const skipped = parsedItems.filter((item) => item.target === 'skip').length;
      const skippedText = skipped ? `, пропущено ${skipped}` : '';
      toast(`Сохранено: новых ${result.added}, дополнено ${result.updated}${skippedText}`);
    },
  });
}

/* ---------- ИИ-помощник ---------- */

function appendAssistantMessage(role, text) {
  if (el.assistantEmpty) el.assistantEmpty.hidden = true;
  const msg = document.createElement('div');
  msg.className = `assistant-msg assistant-msg-${role}`;
  const who = document.createElement('span');
  who.className = 'assistant-who';
  who.textContent = role === 'user' ? 'Вы' : 'Помощник';
  const body = document.createElement('p');
  body.textContent = text;
  msg.append(who, body);
  el.assistantLog.append(msg);
  el.assistantLog.scrollTop = el.assistantLog.scrollHeight;
}

function openAssistant() {
  setError(el.assistantError, '');
  openModal('assistantModal');
  window.setTimeout(() => el.assistantInput.focus({ preventScroll: true }), 30);
}

async function submitAssistant(event) {
  event.preventDefault();
  if (assistantBusy) return;
  setError(el.assistantError, '');
  const question = el.assistantInput.value.trim();
  if (!question) {
    setError(el.assistantError, 'Введите вопрос или запрос.');
    el.assistantInput.focus();
    return;
  }
  if (el.assistantEmpty) el.assistantEmpty.hidden = true;
  appendAssistantMessage('user', question);
  el.assistantInput.value = '';
  const submit = el.assistantForm.querySelector('button[type="submit"]');
  const label = $('span', submit) || submit;
  const original = label.textContent;
  assistantBusy = true;
  submit.disabled = true;
  label.textContent = 'Думаю…';
  try {
    const plan = await askAssistant(
      question,
      state.data.rows,
      { llm: state.data.settings.llm, date: todayISO() },
      llmFetch,
    );
    appendAssistantMessage('assistant', plan.reply);
    if (plan.add.length || plan.remove.length) {
      const removeRows = state.data.rows.filter((row) => plan.remove.includes(row.id));
      const items = plan.add.map((row) => ({ ...row, target: suggestPreviewTarget(row, state.data.rows) }));
      openPreview({
        eyebrow: 'ИИ-помощник',
        title: 'Предпросмотр изменений',
        hint: 'Проверьте изменения. Записи можно отредактировать и сопоставить с существующими, удаление можно отметить или снять.',
        addTitle: 'Добавить или дополнить',
        items,
        removeRows,
        applyLabel: 'Применить',
        onBack: () => closeModal('previewModal'),
        onApply: ({ items: parsedItems, removeIds }) => {
          const result = applyPreview(state.data.rows, parsedItems, removeIds);
          state.data.rows = result.rows;
          persist();
          closeModal('previewModal');
          renderDateFilter();
          applyFilters();
          renderDataStats();
          appendAssistantMessage('assistant', `Применено: добавлено ${result.added}, дополнено ${result.updated}, удалено ${result.removed}.`);
          toast('Изменения применены');
        },
      });
    }
  } catch (error) {
    setError(el.assistantError, error.message || 'Не удалось получить ответ.');
  } finally {
    assistantBusy = false;
    submit.disabled = false;
    label.textContent = original;
  }
}

/**
 * В Android WebView page origin — appassets.androidplatform.net, поэтому прямой fetch
 * к API провайдеров упирается в CORS. В приложении запрос идёт через нативный мост.
 */
function llmFetch(url, init) {
  const bridge = window.CodeTableBridge;
  if (!bridge || typeof bridge.llmPost !== 'function') return fetch(url, init);
  return new Promise((resolve, reject) => {
    let data;
    try {
      data = JSON.parse(bridge.llmPost(url, init?.headers?.Authorization || '', init?.body || ''));
    } catch (_) {
      reject(new Error('network'));
      return;
    }
    if (!data || !data.status) {
      reject(new Error(data?.body || 'network'));
      return;
    }
    resolve({
      ok: Boolean(data.ok),
      status: data.status,
      json: async () => {
        try { return JSON.parse(data.body || '{}'); } catch (_) { return {}; }
      },
    });
  });
}

let textImportBusy = false;

async function submitTextImport(event) {
  event.preventDefault();
  if (textImportBusy) return;
  setError(el.textImportError, '');
  const date = el.textImportDate.value;
  if (!date) {
    setError(el.textImportError, 'Укажите дату занятия.');
    el.textImportDate.focus();
    return;
  }
  const text = el.textImportText.value;
  if (!text.trim()) {
    setError(el.textImportError, 'Вставьте список кодов.');
    el.textImportText.focus();
    return;
  }
  if (importMode() === 'ai') {
    const submit = el.textImportForm.querySelector('button[type="submit"]');
    const label = submit.querySelector('span') || submit;
    const original = label.textContent;
    textImportBusy = true;
    submit.disabled = true;
    label.textContent = 'Распознаю…';
    setError(el.textImportError, '');
    try {
      const parsed = await parseCodesWithLlm(text, textImportOptions(), llmFetch);
      closeModal('textImportModal');
      showImportPreview(parsed.rows);
    } catch (error) {
      setError(el.textImportError, error.message || 'Не удалось распознать текст через ИИ.');
    } finally {
      textImportBusy = false;
      submit.disabled = false;
      label.textContent = original;
    }
    return;
  }
  const parsed = parseCodesText(text, textImportOptions());
  if (!parsed.rows.length) {
    setError(el.textImportError, parsed.warnings[0] || 'В тексте не найдено ни одной записи с кодом.');
    return;
  }
  closeModal('textImportModal');
  showImportPreview(parsed.rows);
}

function resetToSample() {
  askConfirm({
    title: 'Сбросить к образцу?',
    text: 'Все текущие записи будут заменены 38 записями из образца. Значения по умолчанию и список мест сохранятся.',
    okText: 'Сбросить',
    onOk: () => {
      state.data.rows = SAMPLE_ROWS.map((row) => sanitizeRow({ ...row, id: makeId(), codes: [...row.codes] }));
      state.filters = { query: '', flags: [], date: '' };
      persist();
      renderFlagFilters();
      renderDateFilter();
      applyFilters();
      renderSettings();
      toast('Данные восстановлены из образца');
    },
  });
}

/* ============================ События ============================ */

function bindEvents() {
  el.searchInput.addEventListener('input', () => {
    state.filters.query = el.searchInput.value;
    applyFilters();
  });
  el.searchClear.addEventListener('click', () => {
    el.searchInput.value = '';
    state.filters.query = '';
    applyFilters();
    el.searchInput.focus();
  });

  el.flagFilters.addEventListener('click', (event) => {
    const chip = event.target.closest('.flag-chip');
    if (!chip) return;
    const flag = chip.dataset.flag;
    const index = state.filters.flags.indexOf(flag);
    if (index >= 0) state.filters.flags.splice(index, 1);
    else state.filters.flags.push(flag);
    chip.setAttribute('aria-pressed', String(index < 0));
    applyFilters();
  });

  el.dateFilter.addEventListener('change', () => {
    state.filters.date = el.dateFilter.value;
    applyFilters();
  });

  el.tableBody.addEventListener('click', (event) => {
    const flagBtn = event.target.closest('[data-action="flag"]');
    if (flagBtn) {
      event.stopPropagation();
      const tr = flagBtn.closest('tr');
      if (tr) toggleFlag(tr.dataset.id, flagBtn.dataset.flag);
      return;
    }
    const deleteBtn = event.target.closest('[data-action="delete"]');
    if (deleteBtn) {
      event.stopPropagation();
      const tr = deleteBtn.closest('tr');
      if (tr) deleteRow(tr.dataset.id);
      return;
    }
    const tr = event.target.closest('tr[data-id]');
    if (tr) {
      const row = findRow(tr.dataset.id);
      if (row) openRowEditor(row);
    }
  });

  el.tableBody.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    if (event.target.closest('button')) return;
    const tr = event.target.closest('tr[data-id]');
    if (!tr) return;
    event.preventDefault();
    const row = findRow(tr.dataset.id);
    if (row) openRowEditor(row);
  });

  $('#addBtn').addEventListener('click', () => openRowEditor());
  $('#addTopBtn').addEventListener('click', () => openRowEditor());
  el.generateBtn.addEventListener('click', openGenerate);
  el.assistantBtn.addEventListener('click', openAssistant);
  el.assistantForm.addEventListener('submit', submitAssistant);
  el.settingsBtn.addEventListener('click', showSettings);
  el.settingsBack.addEventListener('click', showTable);

  el.addCodeBtn.addEventListener('click', () => {
    if ($$('.code-field', el.codeFields).length >= MAX_CODES) return;
    const field = createCodeField('');
    el.codeFields.append(field);
    updateCodeButtons();
    $('input', field).focus();
  });

  el.rowForm.addEventListener('submit', submitRow);
  el.rowFlags.addEventListener('click', (event) => {
    const pill = event.target.closest('.flag-pill');
    if (!pill) return;
    pill.setAttribute('aria-pressed', String(pill.getAttribute('aria-pressed') !== 'true'));
  });

  el.generateForm.addEventListener('submit', submitGenerate);
  el.genDr.addEventListener('input', () => {
    el.genDr.value = el.genDr.value.replace(/\D/g, '').slice(0, 8);
  });

  el.selectList.addEventListener('click', (event) => {
    const item = event.target.closest('.select-item');
    if (!item) return;
    const id = item.dataset.id;
    if (generateSelection.has(id)) generateSelection.delete(id);
    else generateSelection.add(id);
    item.setAttribute('aria-pressed', String(generateSelection.has(id)));
    renderSelectionMetaOnly();
  });

  $('#selectAllBtn').addEventListener('click', () => {
    generateRows.forEach((row) => generateSelection.add(row.id));
    renderSelection();
  });
  $('#selectNoneBtn').addEventListener('click', () => {
    generateSelection.clear();
    renderSelection();
  });

  el.copyBtn.addEventListener('click', copyResult);

  el.genPlace.addEventListener('input', () => {
    renderPlaceList();
  });
  el.genPlace.addEventListener('focus', () => {
    renderPlaceList();
  });
  el.genPlace.addEventListener('keydown', (event) => {
    const options = $$('.combo-option', el.placeList);
    if (!options.length) return;
    const activeIndex = options.findIndex((option) => option.classList.contains('active'));
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      options[Math.min(activeIndex + 1, options.length - 1)].classList.add('active');
      options.forEach((option, index) => {
        if (index !== Math.min(activeIndex + 1, options.length - 1)) option.classList.remove('active');
      });
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const next = Math.max(activeIndex - 1, 0);
      options[next].classList.add('active');
      options.forEach((option, index) => {
        if (index !== next) option.classList.remove('active');
      });
    } else if (event.key === 'Enter' && activeIndex >= 0) {
      event.preventDefault();
      choosePlace(options[activeIndex].dataset.value);
    } else if (event.key === 'Escape') {
      if (!el.placeList.hidden) {
        event.stopPropagation();
        closePlaceList();
      }
    }
  });
  el.placeList.addEventListener('mousedown', (event) => event.preventDefault());
  el.placeList.addEventListener('click', (event) => {
    const option = event.target.closest('.combo-option');
    if (option) choosePlace(option.dataset.value);
  });
  el.placeToggle.addEventListener('click', () => {
    if (el.placeList.hidden) {
      el.genPlace.focus();
      renderPlaceList();
    } else {
      closePlaceList();
    }
  });
  document.addEventListener('click', (event) => {
    if (!el.placeCombo.contains(event.target)) closePlaceList();
  });

  document.addEventListener('click', (event) => {
    const closer = event.target.closest('[data-close]');
    if (closer) closeModal(closer.dataset.close);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (anyModalOpen()) {
        closeTopModal();
      } else if (!el.settingsScreen.hidden) {
        showTable();
      }
    }
  });

  el.confirmOk.addEventListener('click', () => {
    const action = confirmAction;
    confirmAction = null;
    closeModal('confirmModal');
    if (action) window.setTimeout(action, 30);
  });

  el.exportBtn.addEventListener('click', exportData);
  el.importBtn.addEventListener('click', pickImportFile);
  el.textImportBtn.addEventListener('click', openTextImport);
  el.textImportForm.addEventListener('submit', submitTextImport);
  el.textImportText.addEventListener('input', updateTextImportHint);
  el.textImportDate.addEventListener('change', updateTextImportHint);

  el.importMode.addEventListener('click', (event) => {
    const option = event.target.closest('.mode-option');
    if (option) chooseImportMode(option.dataset.mode);
  });
  el.textImportMode.addEventListener('click', (event) => {
    const option = event.target.closest('.mode-option');
    if (option) chooseImportMode(option.dataset.mode);
  });
  el.llmProvider.addEventListener('change', () => {
    chooseLlmProvider(el.llmProvider.value);
    updateTextImportHint();
  });
  for (const input of [el.llmBaseUrl, el.llmModel, el.llmApiKey]) {
    input.addEventListener('input', () => {
      scheduleLlmSave();
      updateLlmHint();
      updateTextImportHint();
    });
  }
  el.llmApiKey.addEventListener('input', () => {
    if (!el.llmKeyHint) return;
    el.llmKeyHint.hidden = false;
    el.llmKeyHint.textContent = 'Ключ сохраняется… Нажмите «Сохранить ключ», чтобы записать сразу.';
  });
  el.llmApiKey.addEventListener('change', () => {
    window.clearTimeout(saveTimer);
    scheduleLlmSave();
    persist();
  });
  el.llmSaveBtn.addEventListener('click', saveLlmKey);
  el.previewBack.addEventListener('click', () => {
    if (previewConfig && previewConfig.onBack) previewConfig.onBack();
    else closeModal('previewModal');
  });
  el.previewApply.addEventListener('click', submitPreviewApply);
  el.importFile.addEventListener('change', async () => {
    const file = el.importFile.files && el.importFile.files[0];
    if (!file) return;
    try {
      handleImportText(await file.text());
    } catch (_) {
      toast('Не удалось прочитать файл');
    }
  });

  el.defaultIof.addEventListener('input', () => {
    state.data.settings.iof = el.defaultIof.value;
    el.defaultsHint.textContent = 'Сохранено';
    persistSoon();
    window.setTimeout(() => { el.defaultsHint.textContent = 'Изменения сохраняются автоматически'; }, 1200);
  });
  el.defaultDr.addEventListener('input', () => {
    el.defaultDr.value = el.defaultDr.value.replace(/\D/g, '').slice(0, 8);
    state.data.settings.dr = el.defaultDr.value;
    el.defaultsHint.textContent = 'Сохранено';
    persistSoon();
    window.setTimeout(() => { el.defaultsHint.textContent = 'Изменения сохраняются автоматически'; }, 1200);
  });

  el.placesList.addEventListener('input', (event) => {
    const input = event.target.closest('input[data-index]');
    if (!input) return;
    const index = Number(input.dataset.index);
    if (!Number.isInteger(index) || !state.data.settings.places[index]) return;
    state.data.settings.places[index] = input.value;
    persistSoon();
  });
  el.placesList.addEventListener('change', (event) => {
    const input = event.target.closest('input[data-index]');
    if (!input) return;
    const index = Number(input.dataset.index);
    const value = normalizePlaceValue(input.value);
    if (!value) {
      input.value = state.data.settings.places[index] || '';
      return;
    }
    state.data.settings.places[index] = value;
    input.value = value;
    persist();
  });
  el.placesList.addEventListener('click', (event) => {
    const remove = event.target.closest('.place-remove');
    if (!remove) return;
    if (state.data.settings.places.length <= 1) {
      toast('Должно остаться хотя бы одно место');
      return;
    }
    state.data.settings.places.splice(Number(remove.dataset.index), 1);
    persist();
    renderPlaces();
    toast('Место удалено');
  });
  el.addPlaceBtn.addEventListener('click', addPlace);
  el.newPlaceInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      addPlace();
    }
  });
  el.resetBtn.addEventListener('click', resetToSample);

  if (el.themeGrid) {
    el.themeGrid.addEventListener('click', (event) => {
      const option = event.target.closest('.theme-option');
      if (option) chooseTheme(option.dataset.theme);
    });
  }

  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY) return;
    state.data = loadState();
    applyTheme(state.data.settings.theme);
    renderDateFilter();
    applyFilters();
    if (!el.settingsScreen.hidden) renderSettings();
  });
}

function renderSelectionMetaOnly() {
  const selected = selectedRows();
  el.selectMeta.textContent = `Выбрано ${selected.length} из ${generateRows.length}`;
  el.generateForm.querySelector('button[type="submit"]').disabled = selected.length === 0;
  $$('.select-item', el.selectList).forEach((item) => {
    item.setAttribute('aria-pressed', String(generateSelection.has(item.dataset.id)));
  });
}

/* ============================ Мост Android ============================ */

window.__applySafeArea = (top = 0, right = 0, bottom = 0, left = 0) => {
  const style = document.documentElement.style;
  style.setProperty('--safe-top', `${Math.max(0, Number(top) || 0)}px`);
  style.setProperty('--safe-right', `${Math.max(0, Number(right) || 0)}px`);
  style.setProperty('--safe-bottom', `${Math.max(0, Number(bottom) || 0)}px`);
  style.setProperty('--safe-left', `${Math.max(0, Number(left) || 0)}px`);
};
window.__onImportText = handleImportText;
window.__onExportDone = (ok) => toast(ok ? 'Файл экспорта сохранён' : 'Не удалось сохранить файл');
window.__appBack = () => {
  if (anyModalOpen()) {
    closeTopModal();
    return true;
  }
  if (!el.settingsScreen.hidden) {
    showTable();
    return true;
  }
  return false;
};

/* ============================ Заставка и запуск ============================ */

function initSplash() {
  const params = new URLSearchParams(window.location.search);
  if (params.has('native')) {
    el.splash.remove();
    return;
  }
  const standalone = window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true;
  if (!standalone && !params.has('splash')) {
    el.splash.remove();
    return;
  }
  el.splash.hidden = false;
  window.setTimeout(() => {
    el.splash.style.transition = 'opacity 0.45s ease';
    el.splash.style.opacity = '0';
    window.setTimeout(() => el.splash.remove(), 500);
  }, 5000);
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  // В APK файлы уже лежат локально, service worker только риск устаревшего кэша.
  if (new URLSearchParams(window.location.search).has('native')) return;
  if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => { /* офлайн-кэш не критичен */ });
  });
}

function init() {
  applyTheme(state.data.settings.theme);
  initSplash();
  el.appVersion.textContent = APP_VERSION;
  persist();
  renderFlagFilters();
  renderDateFilter();
  applyFilters();
  renderDataStats();
  bindEvents();
  registerServiceWorker();
  if (bridge && typeof bridge.ready === 'function') {
    try { bridge.ready(); } catch (_) { /* noop */ }
  }
}

init();
