import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const Module = require('node:module');
const calls = [];
let respond;
const client = Object.fromEntries(['get', 'post', 'patch'].map(method => [method, async (...args) => {
  calls.push({ method, args });
  return respond(method, ...args);
}]));
const filename = new URL('../src/features/kitchen/kds/api/kdsApi.ts', import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1');
const compiled = ts.transpileModule(readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const loaded = new Module(filename);
loaded.filename = filename;
loaded.paths = Module._nodeModulePaths(process.cwd());
const originalRequire = loaded.require.bind(loaded);
loaded.require = name =>
  name === '@/api/axiosClient'
    ? { axiosClient: client }
    : name === '@/api/realtimeStatus'
      ? { mobilePollInterval: (_hub, ms) => ms }
      : originalRequire(name);
loaded._compile(compiled, filename);
const { kdsApi, kdsList, kdsError, kdsPollInterval } = loaded.exports;
const reply = result => ({ data: { isSuccess: true, result } });

test('task reads include all statuses and every page, forwarding cancellation', async () => {
  calls.length = 0;
  const signal = new AbortController().signal;
  respond = (_, path, config) => {
    assert.equal(path, '/api/kitchen-tasks');
    assert.equal(config.signal, signal);
    assert.equal(config.params.status, 'all');
    return reply({ items: [{ kitchenTaskId: `task-${config.params.page}` }], totalCount: 2 });
  };
  assert.equal((await kdsApi.allTasks(signal)).length, 2);
  assert.equal(calls.length, 2);
});

test('versioned writes preserve server concurrency tokens for tasks and availability', async () => {
  calls.length = 0;
  respond = () => reply({});
  const task = { kitchenTaskId: 'task-1', version: 'v1' };
  await kdsApi.update(task, 'status', 'Cooking');
  await kdsApi.update(task, 'priority', 5);
  await kdsApi.availability({ itemId: 'dish-1', version: 'v2' }, 'OutOfStock');
  assert.deepEqual(calls.map(c => [c.method, ...c.args]), [
    ['patch', '/api/kitchen-tasks/task-1/status', { status: 'Cooking', version: 'v1' }],
    ['patch', '/api/kitchen-tasks/task-1/priority', { priority: 5, version: 'v1' }],
    ['patch', '/api/items/dish-1/status', { availability: 'OutOfStock', version: 'v2' }],
  ]);
});

test('summary and batch reads omit the station parameter for the all-stations view', async () => {
  calls.length = 0;
  respond = () => reply({});
  await kdsApi.summary('');
  await kdsApi.batches('');
  assert.equal(calls[0].args[1].params, undefined);
  assert.equal(calls[1].args[1].params, undefined);
  await kdsApi.summary('station-1');
  assert.deepEqual(calls[2].args[1].params, { kitchenStationId: 'station-1' });
});

test('batch, remake and course activation send the same commands as web KDS', async () => {
  calls.length = 0;
  respond = () => reply({ affectedCount: 2, activatedCount: 1 });
  await kdsApi.batch('start', ['a', 'b']);
  await kdsApi.batch('complete', ['c']);
  await kdsApi.remake('a', 'Sai định lượng');
  await kdsApi.fire('session', 'order', 'Tráng miệng');
  assert.deepEqual(calls.map(c => c.args), [
    ['/api/kitchen-tasks/batches/start', { taskIds: ['a', 'b'] }],
    ['/api/kitchen-tasks/batches/complete', { taskIds: ['c'] }],
    ['/api/kitchen-tasks/a/remake', { reason: 'Sai định lượng' }],
    ['/api/kitchen-tasks/fire-course', { tableSessionId: 'session', orderId: 'order', course: 'Tráng miệng' }],
  ]);
});

test('recipes support dishes and options and ingredient reads support array responses', async () => {
  calls.length = 0;
  respond = () => reply([]);
  await kdsApi.activeRecipe('dish');
  await kdsApi.activeOptionRecipe('option');
  assert.deepEqual(await kdsApi.ingredients(), []);
  assert.deepEqual(calls.map(c => c.args[0]), ['/api/items/dish/recipes/active', '/api/options/option/recipes/active', '/api/ingredients']);
});

test('permission errors stop polling and conflict messages explain why refresh is needed', async () => {
  for (const status of [401, 403]) {
    assert.equal(kdsPollInterval(30000)({ state: { error: { isAxiosError: true, response: { status } } } }), false);
  }
  assert.equal(kdsError({ isAxiosError: true, response: { status: 409, data: { message: 'Version đã đổi' } } }), 'Version đã đổi');
  respond = () => ({ data: { isSuccess: false, message: 'Không có quyền' } });
  await assert.rejects(() => kdsList('/api/items'), /Không có quyền/);
});
