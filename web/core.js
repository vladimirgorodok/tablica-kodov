// Чистая логика приложения без обращения к DOM.
// Модуль используется и в браузере, и в Node-тестах.

export const STORAGE_KEY = 'codeTable.v1';
export const APP_VERSION = '1.5.0';

export const FLAGS = [
  { key: 'funnel', label: 'Воронка', short: 'В', hint: 'Показать записи без отметки «Воронка»' },
  { key: 'guide', label: 'Проводник', short: 'П', hint: 'Показать записи без отметки «Проводник»' },
  { key: 'monad', label: 'Монада', short: 'М', hint: 'Показать записи без отметки «Монада»' },
];

/** Доступные темы оформления. Ключи совпадают с [data-theme] в styles.css. */
export const THEMES = [
  { key: 'dark', label: 'Ночная', hint: 'Тёмный фон с золотом', meta: '#08070f', scheme: 'dark' },
  { key: 'light', label: 'Светлая', hint: 'Светлый интерфейс', meta: '#f4f1f9', scheme: 'light' },
  { key: 'sepia', label: 'Сепия', hint: 'Тёплая бумага', meta: '#f3e7d0', scheme: 'light' },
  { key: 'contrast', label: 'Контрастная', hint: 'Чёрный фон, яркие акценты', meta: '#000000', scheme: 'dark' },
];

export const DEFAULT_THEME = 'dark';

/**
 * Провайдеры ИИ с OpenAI-совместимым API /chat/completions.
 * baseUrl и model подставляются при выборе провайдера в настройках.
 */
export const LLM_PROVIDERS = [
  {
    key: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'openai/gpt-4o-mini',
    models: ['openai/gpt-4o-mini', 'google/gemini-2.0-flash-001', 'anthropic/claude-3.5-haiku'],
  },
  {
    key: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4o'],
  },
  {
    key: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    models: ['deepseek-chat', 'deepseek-reasoner'],
  },
  {
    key: 'custom',
    label: 'Свой (OpenAI-совместимый)',
    baseUrl: '',
    model: '',
    models: [],
  },
];

export const DEFAULT_LLM = {
  provider: 'openrouter',
  baseUrl: 'https://openrouter.ai/api/v1',
  model: 'openai/gpt-4o-mini',
  apiKey: '',
};

export const DEFAULT_SETTINGS = {
  iof: 'Владимир Владимирович Кравченко',
  dr: '04111978',
  places: ['Ленинградская область Мурино'],
  theme: DEFAULT_THEME,
  importMode: 'local',
  llm: DEFAULT_LLM,
};

/** Оставляет только цифры кода. */
export function digitsOf(value) {
  return String(value ?? '').replace(/\D/g, '');
}

/** Приводит код к виду «123 456 789». */
export function formatCode(value) {
  const digits = digitsOf(value).slice(0, 9);
  return digits.replace(/(\d{3})(?=\d)/g, '$1 ').trim();
}

/** Код считается корректным, когда в нём ровно 9 цифр. */
export function isValidCode(value) {
  return digitsOf(value).length === 9;
}

/** Количество слов в строке. */
export function wordCount(value) {
  const text = String(value ?? '').trim();
  return text ? text.split(/\s+/).length : 0;
}

/**
 * Форматирует «Место» для итогового текста.
 * Если слов больше двух, после каждого слова «область» и «район»
 * добавляется перенос строки. Иначе строка выводится как есть.
 */
export function formatPlace(value) {
  const text = String(value ?? '').trim().replace(/\s+/g, ' ');
  if (!text || wordCount(text) <= 2) return text;
  return text
    .replace(/(область|район)(?=\s|$)/gi, '$1\n')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

/**
 * Таблица букв в цифры из системы Хамилия.
 * Ё = 7, Е = 6; латиница и служебные символы не участвуют.
 */
const LETTER_DIGITS = {
  А: 1, И: 1, С: 1, Ъ: 1,
  Б: 2, Й: 2, Т: 2, Ы: 2,
  В: 3, К: 3, У: 3, Ь: 3,
  Г: 4, Л: 4, Ф: 4, Э: 4,
  Д: 5, М: 5, Х: 5, Ю: 5,
  Е: 6, Н: 6, Ц: 6, Я: 6,
  Ё: 7, О: 7, Ч: 7,
  Ж: 8, П: 8, Ш: 8,
  З: 9, Р: 9, Щ: 9,
};

/** Сворачивает число до одной цифры. */
export function digitalRoot(value) {
  const number = Math.abs(Math.trunc(Number(value)));
  if (!Number.isFinite(number)) return null;
  return number === 0 ? 0 : 1 + ((number - 1) % 9);
}

/** Цифра ИОФ: сумма цифр всех букв имени, отчества и фамилии. */
export function iofDigit(iof) {
  const text = String(iof ?? '').toLocaleUpperCase('ru');
  let sum = 0;
  let found = false;
  for (const letter of text) {
    if (LETTER_DIGITS[letter]) {
      sum += LETTER_DIGITS[letter];
      found = true;
    }
  }
  return found ? digitalRoot(sum) : null;
}

/** Цифра даты рождения: сумма всех цифр ДДММГГГГ. */
export function birthDateDigit(value) {
  const digits = digitsOf(value);
  if (!digits) return null;
  return digitalRoot([...digits].reduce((sum, digit) => sum + Number(digit), 0));
}

/**
 * Вторая часть двойного кода.
 * Порядок компонентов берётся из формулы как она написана:
 * «ИОФ + ДР + 9 + 1,4,7 … + 312» → ИОФ, ДР, программа, 1,4,7, суффикс.
 * По умолчанию используется именно эфирный порядок, а не порядок урока.
 */
export function makePersonalCode(
  baseCode,
  iof,
  dr,
  programDigit,
  suffix,
  order = ['iof', 'dr', 'program', 'positions', 'suffix'],
) {
  const base = digitsOf(baseCode);
  const program = digitsOf(programDigit);
  const tail = digitsOf(suffix);
  const iofValue = iofDigit(iof);
  const drValue = birthDateDigit(dr);
  if (base.length !== 9 || program.length !== 1 || tail.length !== 3 || iofValue === null || drValue === null) {
    return '';
  }
  const parts = {
    iof: String(iofValue),
    dr: String(drValue),
    program,
    positions: `${base[0]}${base[3]}${base[6]}`,
    suffix: tail,
  };
  const code = order.map((part) => parts[part] ?? '').join('');
  return code.length === 9 ? formatCode(code) : '';
}

function extractSpacedCodes(line) {
  const codes = [];
  const re = /(?:^|[^\d])(\d{3})\s+(\d{3})\s+(\d{3})(?!\d)/g;
  let match = re.exec(line);
  while (match) {
    codes.push(formatCode(`${match[1]}${match[2]}${match[3]}`));
    match = re.exec(line);
  }
  return codes;
}

function extractContiguousCodes(line) {
  const codes = [];
  const re = /(?:^|[^\d])(\d{9})(?!\d)/g;
  let match = re.exec(line);
  while (match) {
    codes.push(formatCode(match[1]));
    match = re.exec(line);
  }
  return codes;
}

function extractCodes(line) {
  return [...new Set([...extractSpacedCodes(line), ...extractContiguousCodes(line)])];
}

function firstCodeIndex(line) {
  const match = /(?:^|[^\d])(?:\d{3}\s+\d{3}\s+\d{3}|\d{9})(?!\d)/.exec(line);
  return match ? match.index + (match[0].length - match[0].trimStart().length) : -1;
}

/** Собирает код из строки вида «268 + Тело (1) + Эмоции (6) + 246». */
function extractAssembledCode(line) {
  if (line.includes(':') || !line.includes('+')) return '';
  const parts = line.split('+').map((part) => part.trim()).filter(Boolean);
  if (parts.length < 2) return '';
  const chunks = parts.map((part) => {
    const direct = /^(\d{1,3})$/.exec(part);
    if (direct) return direct[1];
    const parenthetical = /\((\d{1,3})\)/.exec(part);
    return parenthetical ? parenthetical[1] : '';
  });
  const joined = chunks.join('');
  return joined.length === 9 ? formatCode(joined) : '';
}

function parsePersonalFormula(line) {
  if (!/ИОФ/i.test(line) || !/ДР/i.test(line)) return null;
  const parts = line.split('+').map((part) => part.trim()).filter(Boolean);
  const order = [];
  let programDigit = '';
  let suffix = '';
  for (const part of parts) {
    if (/ИОФ/i.test(part)) {
      order.push('iof');
    } else if (/ДР/i.test(part)) {
      order.push('dr');
    } else if (/^\d$/.test(part)) {
      order.push('program');
      programDigit = part;
    } else if (/1\s*[,/]\s*4\s*[,/]\s*7/i.test(part)) {
      order.push('positions');
    } else if (/^\d{3}$/.test(part)) {
      order.push('suffix');
      suffix = part;
    }
  }
  const needed = ['iof', 'dr', 'program', 'positions', 'suffix'];
  if (!programDigit || !suffix || needed.some((part) => !order.includes(part))) return null;
  return { programDigit, suffix, order };
}

function cleanName(value) {
  return String(value ?? '')
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .replace(/[\s:–—-]+$/, '')
    .replace(/^Двойной код\s*[-–—:]\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function lineValue(line) {
  const formula = parsePersonalFormula(line);
  if (formula) return { formula };
  const codes = extractCodes(line);
  if (codes.length) {
    const index = firstCodeIndex(line);
    const prefix = index > 0 ? cleanName(line.slice(0, index)) : '';
    return { codes, name: prefix, bare: !prefix };
  }
  const assembled = extractAssembledCode(line);
  if (assembled) return { codes: [assembled], name: '', bare: true };
  return null;
}

function isAllCapsHeading(line) {
  const letters = line.replace(/[^A-Za-zА-Яа-яЁё]/g, '');
  return Boolean(letters) && letters === letters.toLocaleUpperCase('ru');
}

/**
 * Разбирает вставленный список кодов с эфира/занятия.
 * Поддерживает строки «Название: 123 456 789», коды на следующей строке,
 * составные коды через «+» и формулы второй части двойного кода.
 */
export function parseCodesText(text, options = {}) {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  const date = toISODate(options.date) || options.date || todayISO();
  const iof = options.iof ?? DEFAULT_SETTINGS.iof;
  const dr = options.dr ?? DEFAULT_SETTINGS.dr;
  const rows = [];
  const warnings = [];
  let pendingName = '';

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trim();
    if (!line) continue;

    const value = lineValue(line);
    if (value && value.formula) {
      const baseRow = rows[rows.length - 1];
      if (!baseRow || !baseRow.codes.length) {
        warnings.push(`Формула без базового кода: ${line}`);
        continue;
      }
      const personal = makePersonalCode(
        baseRow.codes[0],
        iof,
        dr,
        value.formula.programDigit,
        value.formula.suffix,
        value.formula.order,
      );
      if (!personal) {
        warnings.push(`Не удалось собрать персональный код: ${line}`);
      } else if (!baseRow.codes.includes(personal)) {
        baseRow.codes.push(personal);
      }
      continue;
    }

    if (value && value.codes.length) {
      const name = cleanName(value.name || pendingName);
      if (!name) {
        warnings.push(`Код без названия: ${line}`);
        pendingName = '';
        continue;
      }
      const row = sanitizeRow({ name, codes: value.codes, date });
      if (row) rows.push(row);
      pendingName = '';
      continue;
    }

    if (isAllCapsHeading(line)) {
      pendingName = '';
      continue;
    }

    let nextLine = '';
    for (let next = index + 1; next < lines.length; next += 1) {
      if (lines[next].trim()) {
        nextLine = lines[next].trim();
        break;
      }
    }
    const nextValue = nextLine ? lineValue(nextLine) : null;
    if (nextValue && nextValue.bare) {
      const candidate = cleanName(line);
      if (candidate) pendingName = candidate;
    }
  }

  return { rows, warnings };
}

/* ============================ ИИ-разбор списка кодов ============================ */

/** Инструкция для модели: вернуть только JSON-массив записей. */
export function buildLlmMessages(text) {
  return [
    {
      role: 'system',
      content: [
        'Ты разбираешь список кодов из текста эфира или занятия на структурированные записи.',
        'Верни ТОЛЬКО JSON-массив без пояснений и без markdown: [{"name": "...", "codes": ["123 456 789"]}]',
        'Правила: name — короткое название записи без эмодзи, нумерации и лишних двоеточий;',
        'code — ровно 9 цифр в формате «123 456 789»; коды в тексте могут быть написаны с пробелами, дефисами, слитно или с опечатками — исправляй очевидные ошибки распознавания;',
        'не путай коды со строками формул вроде «ИОФ + ДР + 3 + 1,4,7 … + 358» — это не отдельные коды, а описание второй части двойного кода;',
        'если у записи несколько кодов (например двойной код) — перечисли их в codes по порядку;',
        'записи-заголовки без кодов и мусорные строки пропускай;',
        'ничего не выдумывай: если кода в тексте нет — не добавляй его.',
      ].join(' '),
    },
    { role: 'user', content: text },
  ];
}

/** Достаёт JSON-массив из ответа модели (на случай обёртки ```json ... ```). */
function extractJsonArray(content) {
  const raw = String(content ?? '').trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw);
  const body = fenced ? fenced[1].trim() : raw;
  try {
    return JSON.parse(body);
  } catch (_) {
    const start = body.indexOf('[');
    const end = body.lastIndexOf(']');
    if (start >= 0 && end > start) {
      try { return JSON.parse(body.slice(start, end + 1)); } catch (_) { /* ниже */ }
    }
    return null;
  }
}

/** Записи из ответа модели → обычные строки таблицы (с проверкой кодов). */
export function rowsFromLlm(list, date) {
  if (!Array.isArray(list)) return [];
  const iso = toISODate(date) || date || todayISO();
  return list
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const rawCodes = Array.isArray(item.codes) ? item.codes : String(item.codes ?? item.code ?? '').split(/[\n,;]+/);
      const codes = [...new Set(rawCodes.map(formatCode).filter((code) => isValidCode(code)))];
      const name = cleanName(item.name);
      if (!name || !codes.length) return null;
      return sanitizeRow({
        name,
        codes,
        date: iso,
        funnel: item.funnel,
        guide: item.guide,
        monad: item.monad,
      });
    })
    .filter(Boolean);
}

/** Один POST к OpenAI-совместимому /chat/completions. Возвращает content ответа. */
async function llmChat(llmValue, messages, fetchImpl, temperature = 0) {
  const llm = sanitizeLlm(llmValue);
  const endpoint = llmEndpoint(llm.baseUrl);
  if (!endpoint) throw new Error('Укажите адрес API провайдера в настройках.');
  if (!llm.model) throw new Error('Укажите модель в настройках.');
  if (typeof fetchImpl !== 'function') throw new Error('Сеть недоступна.');
  let response;
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(llm.apiKey ? { Authorization: `Bearer ${llm.apiKey}` } : {}),
      },
      body: JSON.stringify({ model: llm.model, temperature, messages }),
    });
  } catch (_) {
    throw new Error('Нет связи с провайдером. Проверьте интернет и адрес API.');
  }
  if (!response.ok) {
    let detail = '';
    try {
      const data = await response.json();
      detail = data?.error?.message || data?.message || '';
    } catch (_) { /* тело не JSON */ }
    throw new Error(`Провайдер вернул ошибку ${response.status}${detail ? `: ${detail}` : ''}`);
  }
  const data = await response.json();
  return data?.choices?.[0]?.message?.content;
}

/**
 * Разбор текста через ИИ (OpenAI-совместимый /chat/completions).
 * Ключ и запрос уходят только на выбранный пользователем адрес.
 */
export async function parseCodesWithLlm(text, options = {}, fetchImpl = globalThis.fetch) {
  const source = String(text ?? '').trim();
  if (!source) throw new Error('Вставьте список кодов.');
  const content = await llmChat(options.llm, buildLlmMessages(source), fetchImpl, 0);
  const list = extractJsonArray(content);
  if (!Array.isArray(list)) throw new Error('Не удалось разобрать ответ модели.');
  const rows = rowsFromLlm(list, options.date);
  if (!rows.length) throw new Error('Модель не нашла записей с кодами.');
  return { rows, warnings: [] };
}

/* ============================ ИИ-помощник ============================ */

function dbSnapshot(rows) {
  return (rows || []).map((row) => ({
    id: row.id,
    name: row.name,
    codes: row.codes || [],
    date: row.date,
    funnel: Boolean(row.funnel),
    guide: Boolean(row.guide),
    monad: Boolean(row.monad),
  }));
}

/** Сообщения для ИИ-помощника: вопрос + снимок базы, ответ строго JSON. */
export function buildAssistantMessages(question, rows, options = {}) {
  const today = toISODate(options.date) || options.date || todayISO();
  return [
    {
      role: 'system',
      content: [
        'Ты ИИ-помощник приложения «Таблица кодов». Отвечай по-русски кратко.',
        'Верни ТОЛЬКО JSON-объект без markdown и пояснений:',
        '{"reply":"ответ пользователю","add":[{"name":"...","codes":["123 456 789"],"date":"YYYY-MM-DD","funnel":false,"guide":false,"monad":false}],"remove":["id"]}',
        'Если пользователь только спрашивает — add и remove оставь пустыми, ответь в reply по данным базы.',
        'Если просит добавить — заполни add; коды только 9 цифр, формат «123 456 789», не выдумывай коды, которых нет в запросе.',
        'Если просит удалить — перечисли в remove точные id существующих записей из базы.',
        'Если для add не указана дата — ставь сегодняшнюю: ' + today + '.',
        'Если непонятно, какую запись удалить, или данных не хватает — ничего не меняй, объясни в reply.',
        'База (JSON): ' + JSON.stringify(dbSnapshot(rows)),
      ].join(' '),
    },
    { role: 'user', content: String(question ?? '').trim() },
  ];
}

function extractJsonObject(content) {
  const raw = String(content ?? '').trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw);
  const body = fenced ? fenced[1].trim() : raw;
  try {
    const parsed = JSON.parse(body);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch (_) {
    const start = body.indexOf('{');
    const end = body.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        const parsed = JSON.parse(body.slice(start, end + 1));
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
      } catch (_) { /* ниже */ }
    }
    return null;
  }
}

/** Ответ помощника → { reply, add, remove } с проверкой id и кодов. */
export function parseAssistantReply(content, rows, date) {
  const raw = String(content ?? '').trim();
  const obj = extractJsonObject(raw);
  if (!obj) return { reply: raw || 'Модель не дала ответа.', add: [], remove: [] };
  const knownIds = new Set((rows || []).map((row) => row.id));
  const rawRemove = Array.isArray(obj.remove) ? obj.remove : [];
  const remove = [...new Set(rawRemove.map((item) => (typeof item === 'string' ? item : item && item.id)))]
    .filter((id) => knownIds.has(id));
  const add = rowsFromLlm(Array.isArray(obj.add) ? obj.add : [], date);
  const reply = String(obj.reply ?? obj.answer ?? '').trim()
    || (add.length || remove.length ? 'Готово. Проверьте изменения в предпросмотре.' : 'Готово.');
  return { reply, add, remove };
}

/** Запрос к ИИ-помощнику по базе. */
export async function askAssistant(question, rows, options = {}, fetchImpl = globalThis.fetch) {
  const source = String(question ?? '').trim();
  if (!source) throw new Error('Введите вопрос.');
  const content = await llmChat(options.llm, buildAssistantMessages(source, rows, options), fetchImpl, 0.2);
  return parseAssistantReply(content, rows, options.date);
}

/**
 * Применяет предпросмотр: add — новые/дополненные записи (target: 'new' | 'skip' | id),
 * removeIds — id записей к удалению. Возвращает новый массив записей.
 */
export function applyPreview(rows, items = [], removeIds = []) {
  const removeSet = new Set(removeIds);
  const next = (rows || []).map((row) => ({ ...row, codes: [...(row.codes || [])] }));
  let added = 0;
  let updated = 0;
  for (const item of items || []) {
    const target = item.target || 'new';
    if (target === 'skip') continue;
    if (target === 'new') {
      const row = sanitizeRow({ ...item, id: undefined });
      if (!row) continue;
      next.push(row);
      added += 1;
      continue;
    }
    if (removeSet.has(target)) {
      throw new Error('Нельзя одновременно дополнить и удалить одну запись.');
    }
    const existing = next.find((row) => row.id === target);
    if (!existing) throw new Error('Сопоставленная запись не найдена. Обновите предпросмотр.');
    existing.name = item.name || existing.name;
    existing.date = item.date || existing.date || '';
    existing.codes = [...new Set([...(existing.codes || []), ...(item.codes || []).map(formatCode).filter(isValidCode)])];
    for (const flag of FLAGS) {
      if (typeof item[flag.key] === 'boolean') existing[flag.key] = item[flag.key];
    }
    updated += 1;
  }
  const result = next.filter((row) => !removeSet.has(row.id));
  const removed = next.length - result.length;
  return { rows: result, added, updated, removed };
}

/** ISO-дата (2026-03-14) → 14.03.2026. */
export function formatDateRu(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? ''));
  if (!m) return String(iso ?? '');
  return `${m[3]}.${m[2]}.${m[1]}`;
}

/** Приводит дату из ISO или ДД.ММ.ГГГГ к ISO. */
export function toISODate(value) {
  const text = String(value ?? '').trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})[.\/](\d{1,2})[.\/](\d{4})$/.exec(text);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return '';
}

/** Сегодняшняя дата в локальном часовом поясе, ISO. */
export function todayISO(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function makeId() {
  try {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
      return globalThis.crypto.randomUUID();
    }
  } catch (_) {
    // ниже — запасной вариант
  }
  return `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Проверяет и нормализует одну запись. Возвращает null, если запись пустая. */
export function sanitizeRow(row) {
  if (!row || typeof row !== 'object') return null;
  const name = String(row.name ?? '').trim().replace(/\s+/g, ' ');
  const rawCodes = Array.isArray(row.codes)
    ? row.codes
    : typeof row.codes === 'string'
      ? row.codes.split(/[\n,;]+/)
      : String(row.code ?? '').split(/[\n,;]+/);
  const codes = rawCodes
    .map(formatCode)
    .filter((code) => isValidCode(code));
  if (!name && codes.length === 0) return null;
  return {
    id: typeof row.id === 'string' && row.id ? row.id : makeId(),
    name,
    codes,
    funnel: Boolean(row.funnel ?? row.funnelFlag ?? false),
    guide: Boolean(row.guide ?? row.guideFlag ?? false),
    monad: Boolean(row.monad ?? row.monadFlag ?? false),
    date: toISODate(row.date),
  };
}

/** Настройки ИИ-разборщика: провайдер, адрес, модель, ключ. */
export function sanitizeLlm(value) {
  const source = value && typeof value === 'object' ? value : {};
  const provider = LLM_PROVIDERS.some((item) => item.key === source.provider)
    ? source.provider
    : DEFAULT_LLM.provider;
  const baseUrl = String(source.baseUrl ?? DEFAULT_LLM.baseUrl).trim().replace(/\/+$/, '');
  return {
    provider,
    baseUrl,
    model: String(source.model ?? DEFAULT_LLM.model).trim(),
    apiKey: String(source.apiKey ?? '').trim(),
  };
}

/** Адрес запроса: к базовому URL дописывается /chat/completions, если его нет. */
export function llmEndpoint(baseUrl) {
  const url = String(baseUrl ?? '').trim().replace(/\/+$/, '');
  if (!url) return '';
  return /\/chat\/completions$/.test(url) ? url : `${url}/chat/completions`;
}

export function sanitizeSettings(value) {
  const source = value && typeof value === 'object' ? value : {};
  const places = Array.isArray(source.places)
    ? [...new Set(source.places.map((p) => String(p ?? '').trim().replace(/\s+/g, ' ')).filter(Boolean))]
    : [...DEFAULT_SETTINGS.places];
  const theme = THEMES.some((item) => item.key === source.theme) ? source.theme : DEFAULT_THEME;
  return {
    iof: String(source.iof ?? DEFAULT_SETTINGS.iof).trim() || DEFAULT_SETTINGS.iof,
    dr: String(source.dr ?? DEFAULT_SETTINGS.dr).trim() || DEFAULT_SETTINGS.dr,
    places: places.length ? places : [...DEFAULT_SETTINGS.places],
    theme,
    importMode: source.importMode === 'ai' ? 'ai' : 'local',
    llm: sanitizeLlm(source.llm),
  };
}

/** Данные первого запуска. */
export function createDefaultState(sampleRows) {
  return {
    version: APP_VERSION,
    rows: (sampleRows || []).map(sanitizeRow).filter(Boolean),
    settings: sanitizeSettings(DEFAULT_SETTINGS),
  };
}

/**
 * Фильтрация: поиск по наименованию, отметки (логическое И), дата.
 * Отметки работают в обратной логике: включённый фильтр оставляет записи,
 * у которых соответствующая отметка НЕ стоит.
 */
export function filterRows(rows, filters = {}) {
  const query = String(filters.query ?? '').trim().toLocaleLowerCase('ru');
  const flags = Array.isArray(filters.flags) ? filters.flags : [];
  const date = String(filters.date ?? '');
  return rows.filter((row) => {
    if (query && !String(row.name).toLocaleLowerCase('ru').includes(query)) return false;
    for (const flag of flags) {
      if (row[flag]) return false;
    }
    if (date && row.date !== date) return false;
    return true;
  });
}

/** Уникальные даты в порядке возрастания. */
export function uniqueDates(rows) {
  return [...new Set(rows.map((r) => r.date).filter(Boolean))].sort();
}

/**
 * Итоговый текст: для каждой записи — ИОФ, ДР, Место, затем коды.
 * Двойной код выводится последовательно, каждый на новой строке.
 */
export function buildText(rows, values) {
  const iof = String(values.iof ?? '').trim();
  const dr = String(values.dr ?? '').trim();
  const place = formatPlace(values.place);
  if (!rows.length) return '';
  const blocks = rows.map((row) => {
    const codes = (row.codes || []).map(formatCode).filter((c) => digitsOf(c).length);
    return [iof, dr, place, ...codes].join('\n');
  });
  return `${blocks.join('\n')}\n`;
}

/**
 * Разбор импортированного JSON.
 * Поддерживает как полный экспорт {rows, settings}, так и простой массив записей.
 */
export function parseImport(raw) {
  let data;
  try {
    data = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch (_) {
    throw new Error('Файл не является корректным JSON.');
  }

  let rawRows;
  let settings;
  if (Array.isArray(data)) {
    rawRows = data;
  } else if (data && typeof data === 'object' && Array.isArray(data.rows)) {
    rawRows = data.rows;
    settings = data.settings;
  } else {
    throw new Error('В файле нет массива записей rows.');
  }

  const rows = rawRows.map(sanitizeRow).filter(Boolean);
  if (rawRows.length && !rows.length) {
    throw new Error('В файле не найдено ни одной корректной записи.');
  }
  return { rows, settings: settings ? sanitizeSettings(settings) : null };
}

/** Полный объект для экспорта. */
export function buildExport(state, now = new Date()) {
  return {
    app: 'Таблица кодов',
    version: APP_VERSION,
    exportedAt: now.toISOString(),
    settings: sanitizeSettings(state.settings),
    rows: state.rows.map(sanitizeRow).filter(Boolean),
  };
}

/** Строка для экспорта: аккуратный JSON с отступом. */
export function exportJSON(state, now = new Date()) {
  return `${JSON.stringify(buildExport(state, now), null, 2)}\n`;
}

/** Подсказка для поля «Место»: известные значения, подходящие под ввод. */
export function placeSuggestions(places, query) {
  const q = String(query ?? '').trim().toLocaleLowerCase('ru');
  const list = [...new Set((places || []).map((p) => String(p).trim()).filter(Boolean))];
  return q ? list.filter((p) => p.toLocaleLowerCase('ru').includes(q)) : list;
}

/** Краткая статистика для шапки. */
export function summarize(rows) {
  return {
    count: rows.length,
    dates: uniqueDates(rows).length,
    codes: rows.reduce((sum, row) => sum + (row.codes ? row.codes.length : 0), 0),
  };
}
