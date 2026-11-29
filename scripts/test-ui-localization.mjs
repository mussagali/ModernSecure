import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
const nativeRequire = createRequire(import.meta.url);
const modules = new Map();
const cookieValues = new Map();
const writes = [];
function load(file) {
  const filename = path.resolve(file);
  if (modules.has(filename)) return modules.get(filename).exports;
  const mod = { exports: {} }; modules.set(filename, mod);
  const output = ts.transpileModule(readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const require = name => {
    if (name === 'next/headers') return { cookies: async () => ({ get: key => cookieValues.has(key) ? { value: cookieValues.get(key) } : undefined, set: (key, value, options) => writes.push({ key, value, options }) }) };
    if (name === 'next/link') return { __esModule: true, default: ({ children, ...props }) => React.createElement('a', props, children) };
    if (name.endsWith('/NavIcon')) return { NavIcon: () => null };
    if (!name.startsWith('.')) return nativeRequire(name);
    const base = path.resolve(path.dirname(filename), name);
    return load([base, `${base}.ts`, `${base}.tsx`].find(existsSync));
  };
  new Function('require', 'module', 'exports', output)(require, mod, mod.exports);
  return mod.exports;
}
const { uiText } = load('lib/ui-text.ts');
const { kazakhUi } = load('lib/ui-translations.ts');
const { clientDate, clientLabel } = load('lib/client-language.ts');
const { clientNotificationTitle } = load('lib/client-notification.ts');
const { getClientLanguage, getUiText } = load('lib/client-language-server.ts');
const { setClientLanguage } = load('app/account/language.ts');
assert.equal(await getClientLanguage(), 'ru');
cookieValues.set('client_language', 'kk'); assert.equal(await getClientLanguage(), 'kk');
cookieValues.set('ui_language', 'ru'); assert.equal(await getClientLanguage(), 'ru');
cookieValues.set('ui_language', 'kk'); assert.equal((await getUiText())('Войти'), 'Кіру');
cookieValues.set('ui_language', '<script>'); assert.equal(await getClientLanguage(), 'ru');
for (const language of ['ru', 'kk']) {
  const form = new FormData(); form.set('language', language); await setClientLanguage(form);
  assert.deepEqual(writes.at(-2), { key: 'client_language', value: '', options: { path: '/account', maxAge: 0 } });
  assert.equal(writes.at(-1).options.path, '/'); assert.equal(writes.at(-1).options.httpOnly, true);
  assert.equal(writes.at(-1).value, language);
}
const count = writes.length; const bad = new FormData(); bad.set('language', 'en'); await setClientLanguage(bad); assert.equal(writes.length, count);
assert.equal(uiText('ru', ' Войти '), ' Войти '); assert.equal(uiText('kk', ' Войти '), ' Кіру ');
assert.equal(uiText('kk', 'Сообщение клиента без перевода'), 'Сообщение клиента без перевода');
assert.match(clientDate('2026-11-29T23:30:00Z', 'kk'), /30 қараша 2026/);
assert.equal(clientDate('2026-11-29T23:30:00Z', 'kk', { hour: '2-digit', minute: '2-digit' }), '04:30');
for (const preset of load('lib/service-presets.ts').servicePresets) {
  for (const title of [preset.name, ...preset.stages, ...preset.documents.map(doc => doc.title)]) assert.notEqual(clientLabel('kk', title), title, `Missing preset label: ${title}`);
}
assert.equal(clientNotificationTitle('kk', { kind: 'task_deadline', title: 'Срок задачи сегодня' }), 'Тапсырманың мерзімі бүгін');
assert.equal(clientNotificationTitle('ru', { kind: 'task_deadline', title: 'Срок задачи сегодня' }), 'Срок задачи сегодня');
assert.equal(clientNotificationTitle('kk', { kind: 'task', title: 'Новая задача: Мой текст' }), 'Жаңа тапсырма: Мой текст');
assert.equal(clientNotificationTitle('kk', { kind: 'custom', title: 'Срок задачи сегодня' }), 'Срок задачи сегодня');
const { UiLanguage } = load('components/UiLanguage.tsx');
const { ListPagination } = load('components/ListControls.tsx');
const pagination = renderToStaticMarkup(React.createElement(UiLanguage, { language: 'kk' }, React.createElement(ListPagination, { path: '/account/select-case', page: 2, count: 80 })));
assert.match(pagination, /Келесі бет/); assert.doesNotMatch(pagination, /Следующая страница|Предыдущая страница|Страница 2/);
function files(dir) { return readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? files(path.join(dir, e.name)) : /\.tsx$/.test(e.name) ? [path.join(dir, e.name)] : []); }
let labels = 0;
for (const filename of [...files('app'), ...files('components')]) {
  const tree = ts.createSourceFile(filename, readFileSync(filename, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  function visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText(tree) === 'tr' && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) {
      const key = node.arguments[0].text.trim(); assert.ok(kazakhUi[key], `${filename}: missing ${key}`); labels++;
    }
    if (ts.isBinaryExpression(node) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken].includes(node.operatorToken.kind)) {
      for (const operand of [node.left, node.right]) assert.ok(!(ts.isCallExpression(operand) && operand.expression.getText(tree) === 'tr'), `${filename}: translated text must not be a stored-data discriminator`);
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
}
console.log(`PASS bilingual cookie migration/validation, UI rendering, ${labels} translated label uses, preset coverage, notifications and Almaty dates`);
