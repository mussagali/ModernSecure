// Render the real components against synthetic data; no network or account writes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const nativeRequire = createRequire(import.meta.url);
const caseId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const stages = ['first', 'skipped', 'third'].map((id, index) => ({ id, position: index + 1, title: id, client_description: null }));
const rows = Array.from({ length: 52 }, (_, index) => ({
  id: String(index).padStart(3, '0'), case_id: caseId,
  to_stage_id: 'third', client_note: `Event ${String(index).padStart(3, '0')}`,
  occurred_at: '2026-11-14T10:00:00Z',
}));
let accessAllowed = true;
const selections = [];
const supabase = {
  rpc: async () => ({ data: 0, error: null }),
  from(table) {
    const filters = [];
    const orders = [];
    let bounds;
    const query = {
      select(columns) { selections.push({ table, columns }); return query; },
      eq(key, value) { filters.push([key, value]); return query; },
      order(key, options) { orders.push([key, options]); return query; },
      is() { return query; },
      in() { return query; },
      limit() { return query; },
      maybeSingle: async () => ({ data: table === 'service_template_versions' ? { service_id: 'service' } : { name: 'Real service' }, error: null }),
      range(start, end) { bounds = [start, end]; return query; },
      then(resolve, reject) {
        return Promise.resolve().then(() => {
          if (table === 'stage_templates') return { data: stages, error: null };
          if (table === 'case_assignments') return { data: [{ staff_user_id: 'lawyer' }], error: null };
          if (table === 'staff_members') return { data: [{ user_id: 'lawyer', role: 'lawyer', display_name: 'Assigned lawyer' }], error: null };
          if (table !== 'case_stage_events') return { data: [], error: null };
          assert.deepEqual(filters, [['case_id', caseId]]);
          assert.deepEqual(JSON.parse(JSON.stringify(orders)), [['occurred_at', { ascending: false }], ['id', { ascending: false }]]);
          if (!bounds) return { data: [{ ...rows.at(-1), from_stage_id: 'first' }], error: null };
          assert.equal(bounds[1] - bounds[0] + 1, 25);
          return { data: [...rows].reverse().slice(bounds[0], bounds[1] + 1), count: rows.length, error: null };
        }).then(resolve, reject);
      },
    };
    return query;
  },
};
const modules = new Map();
function load(filename) {
  const absolute = path.resolve(filename);
  if (modules.has(absolute)) return modules.get(absolute).exports;
  const original = readFileSync(absolute, 'utf8');
  const loadedModule = { exports: {} }; modules.set(absolute, loadedModule);
  const source = ts.transpileModule(original, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const require = specifier => {
    if (specifier === 'next/link') return { default: ({ children, ...props }) => React.createElement('a', props, children) };
    if (specifier.endsWith('/client-language-server')) return { getClientLanguage: async () => 'ru', getUiText: async () => text => text };
    if (specifier === './actions' || specifier.endsWith('/notifications/actions')) return {};
    if (specifier.endsWith('/client-case')) return {
      requireClientCase: async id => {
        assert.equal(id, caseId);
        if (!accessAllowed) throw new Error('No access');
        return { supabase, userId: 'client', item: { service_version_id: 'version', case_number: 'CASE-123', title: 'Real matter', status: 'open', current_stage_id: 'third', is_suspended: false } };
      },
      formatKzDate: value => value,
    };
    if (specifier.endsWith('/ReferenceIcon') || specifier === './ReferenceIcon') return { ReferenceIcon: () => null };
    if (specifier.endsWith('/NavIcon')) return { NavIcon: () => null };
    if (specifier.startsWith('.')) {
      const base = path.resolve(path.dirname(absolute), specifier);
      for (const extension of ['.tsx', '.ts', '']) {
        try { return load(base + extension); } catch (error) { if (error.code !== 'ENOENT') throw error; }
      }
      throw new Error(`Missing module ${specifier}`);
    }
    return nativeRequire(specifier);
  };
  vm.runInNewContext(`(function(require,module,exports){${source}\n})`, { URLSearchParams })(require, loadedModule, loadedModule.exports);
  return loadedModule.exports;
}

const Overview = load('app/account/cases/[id]/CaseOverview.tsx').default;
const renderOverview = async () => renderToStaticMarkup(await Overview({ params: Promise.resolve({ id: caseId }) }));
const html = await renderOverview();
assert.doesNotMatch(html, /банкрот|картотек|Завершено дел|Опыт/);
assert.equal((html.match(/aria-current="step"/g) ?? []).length, 1);
assert.equal((html.match(/data-state="done"/g) ?? []).length, 1);
assert.match(html, /data-state="upcoming"[^>]*>.*?<strong>skipped<\/strong>/);
for (const value of ['CASE-123', 'Real matter', 'Real service', 'Assigned lawyer']) assert.ok(html.includes(value));

const History = load('app/account/cases/[id]/history/page.tsx').default;
const renderPage = async page => renderToStaticMarkup(await History({ params: Promise.resolve({ id: caseId }), searchParams: Promise.resolve({ page }) }));
const seen = [];
for (const page of ['1', '2', '3']) {
  const markup = await renderPage(page);
  seen.push(...[...markup.matchAll(/Event (\d{3})/g)].map(match => match[1]));
}
assert.equal(seen.length, 52);
assert.equal(new Set(seen).size, 52);
assert.match(await renderPage('999'), /Event 000/);
assert.match(await renderPage(['2', '3']), /Event 051/);
assert.ok(selections.filter(entry => entry.table === 'case_stage_events').every(entry => !entry.columns.includes('change_reason')));
accessAllowed = false;
await assert.rejects(renderPage('1'), /No access/);
await assert.rejects(renderOverview(), /No access/);
console.log('PASS actual case render: real metadata, no inferred completion; full bounded history, stable ordering, clamped page, access guard, public fields only');
