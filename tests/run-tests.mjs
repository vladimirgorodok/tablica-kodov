import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DEFAULT_SETTINGS,
  THEMES,
  birthDateDigit,
  buildText,
  exportJSON,
  filterRows,
  formatCode,
  formatDateRu,
  formatPlace,
  iofDigit,
  isValidCode,
  makePersonalCode,
  llmEndpoint,
  parseCodesText,
  parseCodesWithLlm,
  askAssistant,
  applyPreview,
  buildAssistantMessages,
  parseAssistantReply,
  parseImport,
  placeSuggestions,
  rowsFromLlm,
  sanitizeLlm,
  sanitizeRow,
  sanitizeSettings,
  summarize,
  toISODate,
  uniqueDates,
  wordCount,
} from '../web/core.js';

const etherText = readFileSync(new URL('./fixtures/ether-2026-11-14.txt', import.meta.url), 'utf8');
const energyText = readFileSync(new URL('./fixtures/energy-resource-2026-11-08.txt', import.meta.url), 'utf8');

let passed = 0;
const failures = [];

const pending = [];
function test(name, fn) {
  pending.push((async () => {
    try {
      await fn();
      passed += 1;
      console.log(`  ✓ ${name}`);
    } catch (error) {
      failures.push({ name, error });
      console.log(`  ✗ ${name}`);
    }
  })());
}

function row(overrides = {}) {
  return {
    id: 'r1',
    name: 'Тестовый код',
    codes: ['123 456 789'],
    funnel: true,
    guide: false,
    monad: false,
    date: '2026-03-14',
    ...overrides,
  };
}

console.log('\nКоды');
test('formatCode форматирует девять цифр разрядами по три', () => {
  assert.equal(formatCode('123456789'), '123 456 789');
  assert.equal(formatCode('123 456 789'), '123 456 789');
  assert.equal(formatCode('12-34-56-789'), '123 456 789');
});
test('formatCode ограничивает ввод девятью цифрами', () => {
  assert.equal(formatCode('123456789000'), '123 456 789');
  assert.equal(formatCode(''), '');
});
test('isValidCode принимает только девять цифр', () => {
  assert.equal(isValidCode('123 456 789'), true);
  assert.equal(isValidCode('123 456 78'), false);
  assert.equal(isValidCode('123 456 7890'), false);
  assert.equal(isValidCode('abc'), false);
});

console.log('\nМесто');
test('два слова и меньше выводятся без переносов', () => {
  assert.equal(formatPlace('Ленинградская область'), 'Ленинградская область');
  assert.equal(formatPlace('Москва Хамовники'), 'Москва Хамовники');
  assert.equal(formatPlace(' Мурино '), 'Мурино');
});
test('перенос после «область» при трёх словах', () => {
  assert.equal(formatPlace('Ленинградская область Мурино'), 'Ленинградская область\nМурино');
});
test('перенос после «область» и «район»', () => {
  assert.equal(
    formatPlace('Московская область Одинцовский район г. Одинцово'),
    'Московская область\nОдинцовский район\nг. Одинцово',
  );
});
test('перенос не зависит от регистра и лишних пробелов', () => {
  assert.equal(
    formatPlace('  московская   ОБЛАСТЬ   одинцовский РАЙОН   г. Одинцово '),
    'московская ОБЛАСТЬ\nодинцовский РАЙОН\nг. Одинцово',
  );
});
test('слова «областной» и «районный» не разрезаются', () => {
  assert.equal(formatPlace('Областной центр районный дом культуры'), 'Областной центр районный дом культуры');
});
test('wordCount считает слова', () => {
  assert.equal(wordCount('  один   два  '), 2);
  assert.equal(wordCount(''), 0);
});

console.log('\nДаты');
test('даты приводятся к ISO и обратно', () => {
  assert.equal(toISODate('14.03.2026'), '2026-03-14');
  assert.equal(toISODate('2026-03-14'), '2026-03-14');
  assert.equal(toISODate('1.3.2026'), '2026-03-01');
  assert.equal(formatDateRu('2026-03-01'), '01.03.2026');
});
test('uniqueDates сортирует и убирает повторы', () => {
  assert.deepEqual(uniqueDates([
    row({ date: '2026-05-16' }),
    row({ date: '2026-03-14' }),
    row({ date: '2026-05-16' }),
    row({ date: '' }),
  ]), ['2026-03-14', '2026-05-16']);
});

console.log('\nФильтры');
const rows = [
  row({ id: '1', name: 'Финансы', funnel: true, guide: false, monad: true, date: '2026-03-14' }),
  row({ id: '2', name: 'Кундалини', funnel: true, guide: true, monad: true, date: '2026-03-31' }),
  row({ id: '3', name: 'Вода', funnel: true, guide: false, monad: false, date: '2026-05-16' }),
];
test('поиск по наименованию без учёта регистра', () => {
  assert.deepEqual(filterRows(rows, { query: 'финан' }).map((r) => r.id), ['1']);
  assert.deepEqual(filterRows(rows, { query: 'КУНД' }).map((r) => r.id), ['2']);
});
test('несколько отметок работают по обратной логике «И»', () => {
  assert.deepEqual(filterRows(rows, { flags: ['monad'] }).map((r) => r.id), ['3']);
  assert.deepEqual(filterRows(rows, { flags: ['monad', 'guide'] }).map((r) => r.id), ['3']);
});
test('фильтр по дате', () => {
  assert.deepEqual(filterRows(rows, { date: '2026-03-31' }).map((r) => r.id), ['2']);
});
test('фильтры складываются', () => {
  assert.deepEqual(filterRows(rows, { query: 'а', flags: ['guide'], date: '2026-05-16' }).map((r) => r.id), ['3']);
});

console.log('\nИтоговый текст');
test('одиночный код: ИОФ, ДР, место, код', () => {
  const text = buildText([row()], {
    iof: 'Владимир Владимирович Кравченко',
    dr: '04111978',
    place: 'Москва Хамовники',
  });
  assert.equal(text, 'Владимир Владимирович Кравченко\n04111978\nМосква Хамовники\n123 456 789\n');
});
test('двойной код выводится двумя строками подряд', () => {
  const text = buildText([row({ codes: ['019 910 581', '449 095 936'] })], {
    iof: 'И',
    dr: 'Д',
    place: 'М',
  });
  assert.equal(text, 'И\nД\nМ\n019 910 581\n449 095 936\n');
});
test('место с районом разбивается, следующий код идёт новой строкой', () => {
  const text = buildText([row(), row({ id: 'r2', codes: ['987 654 321'] })], {
    iof: 'ИОФ',
    dr: '01012000',
    place: 'Московская область Одинцовский район г. Одинцово',
  });
  assert.equal(text,
    'ИОФ\n01012000\nМосковская область\nОдинцовский район\nг. Одинцово\n123 456 789\n'
    + 'ИОФ\n01012000\nМосковская область\nОдинцовский район\nг. Одинцово\n987 654 321\n');
});
test('пустой список даёт пустую строку', () => {
  assert.equal(buildText([], { iof: 'И', dr: 'Д', place: 'М' }), '');
});

console.log('\nРазбор списка кодов');
test('цифра ИОФ и даты рождения считаются по таблице Хамилии', () => {
  assert.equal(iofDigit('Владимир Владимирович Кравченко'), 4);
  assert.equal(birthDateDigit('04111978'), 4);
  assert.equal(iofDigit('Иван Иванович Иванов'), 7);
  assert.equal(birthDateDigit('25.02.1964'), 2);
  assert.equal(iofDigit(''), null);
  assert.equal(birthDateDigit(''), null);
});
test('вторая часть двойного кода собирается по порядку формулы', () => {
  assert.equal(
    makePersonalCode('698 275 512', 'Иван Иванович Иванов', '25.02.1964', 3, '358', ['program', 'iof', 'dr', 'positions', 'suffix']),
    '372 625 358',
  );
  assert.equal(makePersonalCode('698 275 512', DEFAULT_SETTINGS.iof, DEFAULT_SETTINGS.dr, 3, '358'), '443 625 358');
  assert.equal(makePersonalCode('276 813 762', DEFAULT_SETTINGS.iof, DEFAULT_SETTINGS.dr, 9, '312'), '449 287 312');
  assert.equal(makePersonalCode('123', DEFAULT_SETTINGS.iof, DEFAULT_SETTINGS.dr, 3, '358'), '');
});
test('список с эфира разбирается в 19 записей и 22 кода', () => {
  const parsed = parseCodesText(etherText, { date: '2026-11-14' });
  assert.equal(parsed.rows.length, 19);
  assert.equal(parsed.rows.reduce((count, item) => count + item.codes.length, 0), 22);
  assert.deepEqual(parsed.warnings, []);
  assert.equal(parsed.rows[0].name, 'Восстановление тела через события');
  assert.deepEqual(parsed.rows[0].codes, ['327 982 725']);
  assert.equal(parsed.rows[0].date, '2026-11-14');
  assert.equal(parsed.rows[0].funnel, false);
});
test('двойные коды получают персональную вторую часть', () => {
  const parsed = parseCodesText(etherText, { date: '2026-11-14' });
  const byName = Object.fromEntries(parsed.rows.map((item) => [item.name, item.codes]));
  assert.deepEqual(byName['ДНК силы молодости и красоты'], ['698 275 512', '443 625 358']);
  assert.deepEqual(byName['Новая программа'], ['138 555 162', '449 151 932']);
  assert.deepEqual(byName['Кортизол'], ['276 813 762', '449 287 312']);
  assert.deepEqual(byName['Осознанное восприятие'], ['268 169 246']);
});
test('заголовки и пояснения не превращаются в записи', () => {
  const parsed = parseCodesText(etherText, { date: '2026-11-14' });
  const names = parsed.rows.map((item) => item.name);
  assert.ok(!names.includes('ВЫДАННЫЕ КОДЫ НА ЭФИРЕ'));
  assert.ok(!names.includes('ДНК заболевания закрыть/обнулить'));
  assert.ok(!names.some((name) => name.startsWith('Коды с эфира')));
});
test('код на следующей строке получает название заголовка', () => {
  const parsed = parseCodesText('Новый код:\n123 456 789\nЕщё код: 987 654 321', { date: '2026-11-14' });
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0].name, 'Новый код');
  assert.deepEqual(parsed.rows[1].codes, ['987 654 321']);
});
test('список без двоеточий и с эмодзи разбирается', () => {
  const parsed = parseCodesText(energyText, { date: '2026-11-08' });
  assert.equal(parsed.rows.length, 10);
  assert.equal(parsed.rows.reduce((count, item) => count + item.codes.length, 0), 10);
  assert.deepEqual(parsed.warnings, []);
  assert.equal(parsed.rows[0].name, 'Код на активность преобразований');
  assert.deepEqual(parsed.rows[0].codes, ['267 158 853']);
  assert.equal(parsed.rows[9].name, 'Код на открытие нового мира');
  assert.deepEqual(parsed.rows[9].codes, ['357 358 246']);
  assert.ok(parsed.rows.every((item) => /^[\p{L}\p{N}]/u.test(item.name)));
  assert.equal(parsed.rows[0].date, '2026-11-08');
});
test('список без кодов возвращает предупреждения, а не записи', () => {
  const parsed = parseCodesText('Просто текст без кодов', { date: '2026-11-14' });
  assert.equal(parsed.rows.length, 0);
});

console.log('\nИмпорт и экспорт');
test('sanitizeRow нормализует запись', () => {
  const result = sanitizeRow({
    name: '  Новый   код ',
    codes: ['123456789', '12'],
    funnel: 1,
    date: '14.03.2026',
  });
  assert.equal(result.name, 'Новый код');
  assert.deepEqual(result.codes, ['123 456 789']);
  assert.equal(result.funnel, true);
  assert.equal(result.date, '2026-03-14');
});
test('parseImport принимает полный экспорт', () => {
  const raw = JSON.stringify({
    rows: [{ name: 'Код', codes: ['123 456 789'], date: '2026-03-14' }],
    settings: { iof: 'И', dr: 'Д', places: ['Место'] },
  });
  const parsed = parseImport(raw);
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.rows[0].name, 'Код');
  assert.deepEqual(parsed.settings, { ...sanitizeSettings(null), iof: 'И', dr: 'Д', places: ['Место'] });
  assert.equal(parsed.settings.importMode, 'local');
});
test('parseImport принимает простой массив', () => {
  const parsed = parseImport('[{"name":"Код","codes":["123456789"],"date":"14.03.2026"}]');
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.rows[0].date, '2026-03-14');
  assert.equal(parsed.settings, null);
});
test('parseImport сообщает об ошибке', () => {
  assert.throws(() => parseImport('{oops'), /JSON/);
  assert.throws(() => parseImport('{"a":1}'), /rows/);
});
test('экспорт и повторный импорт сохраняют данные', () => {
  const state = {
    rows: [row()],
    settings: {
      iof: 'И', dr: '04111978', places: ['Ленинградская область Мурино'], theme: 'dark',
      importMode: 'ai',
      llm: { provider: 'deepseek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', apiKey: 'sk-test' },
    },
  };
  const json = exportJSON(state, new Date('2026-11-14T00:00:00Z'));
  const parsed = parseImport(json);
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.rows[0].name, 'Тестовый код');
  assert.deepEqual(parsed.settings, state.settings);
  assert.match(json, /"exportedAt": "2026-11-14T00:00:00.000Z"/);
});
test('sanitizeSettings добавляет значения по умолчанию', () => {
  assert.deepEqual(sanitizeSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(sanitizeSettings({ places: ['  A ', 'A', ''] }).places, ['A']);
});
test('темы оформления валидируются', () => {
  assert.equal(THEMES.length, 4);
  assert.deepEqual(THEMES.map((item) => item.key), ['dark', 'light', 'sepia', 'contrast']);
  assert.equal(sanitizeSettings(null).theme, 'dark');
  assert.equal(sanitizeSettings({ theme: 'sepia' }).theme, 'sepia');
  assert.equal(sanitizeSettings({ theme: 'neon' }).theme, 'dark');
  assert.equal(sanitizeSettings({ theme: '' }).theme, 'dark');
});
test('поворот экрана разрешён для планшета', () => {
  const manifest = JSON.parse(readFileSync(new URL('../web/manifest.webmanifest', import.meta.url), 'utf8'));
  assert.equal(manifest.orientation, 'any');
  const android = readFileSync(new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8');
  assert.match(android, /android:screenOrientation="fullUser"/);
});
test('подсказки мест фильтруются и не повторяются', () => {
  assert.deepEqual(placeSuggestions(['Москва', 'Мурино', 'Москва'], 'мур'), ['Мурино']);
  assert.deepEqual(placeSuggestions(['Москва', 'Мурино'], ''), ['Москва', 'Мурино']);
});
test('summarize считает записи, коды и даты', () => {
  assert.deepEqual(summarize([
    row({ codes: ['123 456 789', '987 654 321'] }),
    row({ id: 'r2', date: '2026-03-31' }),
  ]), { count: 2, dates: 2, codes: 3 });
});

console.log('\nРаспознавание ИИ');
test('sanitizeLlm чистит провайдера, адрес и ключ', () => {
  assert.deepEqual(sanitizeLlm(null), DEFAULT_SETTINGS.llm);
  assert.equal(sanitizeLlm({ provider: 'neon' }).provider, DEFAULT_SETTINGS.llm.provider);
  const llm = sanitizeLlm({ provider: 'custom', baseUrl: ' https://example.com/v1/// ', model: ' my-model ', apiKey: ' sk-1 ' });
  assert.deepEqual(llm, { provider: 'custom', baseUrl: 'https://example.com/v1', model: 'my-model', apiKey: 'sk-1' });
});
test('llmEndpoint дописывает /chat/completions один раз', () => {
  assert.equal(llmEndpoint('https://api.openai.com/v1'), 'https://api.openai.com/v1/chat/completions');
  assert.equal(llmEndpoint('https://api.openai.com/v1/chat/completions'), 'https://api.openai.com/v1/chat/completions');
  assert.equal(llmEndpoint('  '), '');
});
test('rowsFromLlm проверяет коды и отбрасывает мусор', () => {
  const rows = rowsFromLlm([
    { name: ' Восстановление тела ', codes: ['327 982 725', '327982725', '12345', 'abc'] },
    { name: 'Без кода', codes: ['12 34'] },
    { name: '', codes: ['111 222 333'] },
    { name: 'Двойной', code: '698-275-512' },
    'строка',
  ], '2026-11-14');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].name, 'Восстановление тела');
  assert.deepEqual(rows[0].codes, ['327 982 725']);
  assert.equal(rows[0].date, '2026-11-14');
  assert.deepEqual(rows[1].codes, ['698 275 512']);
});
test('parseCodesWithLlm шлёт запрос на выбранный адрес и разбирает ответ', async () => {
  let seen = null;
  const fakeFetch = async (url, init) => {
    seen = { url, init };
    return {
      ok: true,
      json: async () => ({
        choices: [{ message: { content: '```json\n[{"name":"Код А","codes":["123 456 789"]}]\n```' } }],
      }),
    };
  };
  const llm = { provider: 'custom', baseUrl: 'https://example.com/v1', model: 'my-model', apiKey: 'sk-test' };
  const parsed = await parseCodesWithLlm('Код А 123456789', { date: '2026-11-14', llm }, fakeFetch);
  assert.equal(seen.url, 'https://example.com/v1/chat/completions');
  assert.equal(seen.init.headers.Authorization, 'Bearer sk-test');
  const body = JSON.parse(seen.init.body);
  assert.equal(body.model, 'my-model');
  assert.equal(body.messages[0].role, 'system');
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.rows[0].name, 'Код А');
  assert.deepEqual(parsed.rows[0].codes, ['123 456 789']);
});
test('parseCodesWithLlm отдаёт понятные ошибки', async () => {
  const llm = { provider: 'custom', baseUrl: 'https://example.com/v1', model: 'm', apiKey: '' };
  await assert.rejects(() => parseCodesWithLlm('   ', { llm }, async () => ({})), /Вставьте/);
  await assert.rejects(
    () => parseCodesWithLlm('текст', { llm }, async () => { throw new Error('net'); }),
    /Нет связи/,
  );
  await assert.rejects(
    () => parseCodesWithLlm('текст', { llm }, async () => ({ ok: false, status: 401, json: async () => ({ error: { message: 'bad key' } }) })),
    /401: bad key/,
  );
  await assert.rejects(
    () => parseCodesWithLlm('текст', { llm }, async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: 'не json' } }] }) })),
    /Не удалось разобрать/,
  );
  await assert.rejects(
    () => parseCodesWithLlm('текст', { llm }, async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: '[]' } }] }) })),
    /не нашла записей/,
  );
  await assert.rejects(
    () => parseCodesWithLlm('текст', { llm: { ...llm, baseUrl: '' } }, async () => ({})),
    /адрес API/,
  );
});

console.log('\nИИ-помощник и предпросмотр');
test('buildAssistantMessages передаёт вопрос и базу', () => {
  const messages = buildAssistantMessages('Какие коды?', [row()], { date: '2026-11-14' });
  assert.equal(messages[0].role, 'system');
  assert.match(messages[0].content, /123 456 789/);
  assert.equal(messages[1].content, 'Какие коды?');
});
test('parseAssistantReply проверяет id удаления и коды добавления', () => {
  const answer = JSON.stringify({
    reply: 'Готово',
    add: [{ name: ' Новый ', codes: ['123456789', '12'] }, { name: '', codes: ['123 456 789'] }],
    remove: ['r1', 'нет-такого'],
  });
  const plan = parseAssistantReply('```json\n' + answer + '\n```', [row()], '2026-11-14');
  assert.equal(plan.reply, 'Готово');
  assert.equal(plan.add.length, 1);
  assert.equal(plan.add[0].name, 'Новый');
  assert.deepEqual(plan.add[0].codes, ['123 456 789']);
  assert.deepEqual(plan.remove, ['r1']);
});
test('parseAssistantReply принимает обычный текст без JSON', () => {
  const plan = parseAssistantReply('В базе одна запись.', [row()], '2026-11-14');
  assert.equal(plan.reply, 'В базе одна запись.');
  assert.deepEqual(plan.add, []);
  assert.deepEqual(plan.remove, []);
});
test('askAssistant шлёт запрос и возвращает план изменений', async () => {
  let seen = null;
  const fakeFetch = async (url, init) => {
    seen = { url, init };
    return {
      ok: true,
      json: async () => ({
        choices: [{ message: { content: JSON.stringify({ reply: 'Добавил', add: [{ name: 'Код Б', codes: ['987 654 321'] }], remove: [] }) } }],
      }),
    };
  };
  const llm = { provider: 'custom', baseUrl: 'https://example.com/v1', model: 'm', apiKey: 'sk-test' };
  const plan = await askAssistant('Добавь Код Б 987654321', [row()], { llm, date: '2026-11-14' }, fakeFetch);
  assert.equal(seen.url, 'https://example.com/v1/chat/completions');
  assert.equal(seen.init.headers.Authorization, 'Bearer sk-test');
  const body = JSON.parse(seen.init.body);
  assert.match(body.messages[0].content, /Тестовый код/);
  assert.equal(plan.reply, 'Добавил');
  assert.equal(plan.add.length, 1);
  assert.equal(plan.add[0].date, '2026-11-14');
  await assert.rejects(() => askAssistant('   ', [row()], { llm }, fakeFetch), /Введите/);
});
test('applyPreview добавляет, дополняет, пропускает и удаляет записи', () => {
  const rows = [row(), row({ id: 'r2', name: 'Второй', codes: ['111 222 333'], date: '2026-03-31' })];
  const result = applyPreview(rows, [
    { target: 'new', name: 'Новый', codes: ['555 666 777'], date: '2026-04-01' },
    { target: 'r1', name: 'Тестовый код', codes: ['999 888 777', '123 456 789'], date: '2026-03-14', funnel: true, guide: true },
    { target: 'skip', name: 'Не важно', codes: ['000 000 000'], date: '2026-04-01' },
  ], ['r2']);
  assert.equal(result.added, 1);
  assert.equal(result.updated, 1);
  assert.equal(result.removed, 1);
  assert.equal(result.rows.length, 2);
  assert.ok(!result.rows.some((item) => item.id === 'r2'));
  const merged = result.rows.find((item) => item.id === 'r1');
  assert.deepEqual(merged.codes, ['123 456 789', '999 888 777']);
  assert.equal(merged.guide, true);
  const fresh = result.rows.find((item) => item.name === 'Новый');
  assert.deepEqual(fresh.codes, ['555 666 777']);
  assert.throws(
    () => applyPreview(rows, [{ target: 'r2', name: 'X', codes: ['123 456 789'], date: '2026-03-31' }], ['r2']),
    /одновременно/,
  );
});

await Promise.all(pending);
console.log(`\nИтого: ${passed} успешно, ${failures.length} с ошибкой`);
if (failures.length) {
  for (const { name, error } of failures) {
    console.error(`\n${name}\n${error.stack}`);
  }
  process.exit(1);
}
