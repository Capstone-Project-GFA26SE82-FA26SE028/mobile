import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const staffEvents = ['WaiterUpdated', 'CashierUpdated', 'InventoryUpdated', 'KitchenUpdated', 'MenuUpdated'];

function mountHook(path, role, active = true) {
  const handlers = new Map();
  const invalidations = [];
  const cleanups = [];
  let started = 0;
  let stopped = 0;
  let reconnected;
  const connection = {
    on: (event, callback) => handlers.set(event.toLowerCase(), callback),
    onreconnected: (callback) => { reconnected = callback; },
    start: async () => { started++; },
    stop: async () => { stopped++; },
  };
  class Builder {
    withUrl() { return this; }
    withAutomaticReconnect() { return this; }
    configureLogging() { return this; }
    build() { return connection; }
  }
  const state = {
    auth: { user: role ? { id: 'staff-1', role } : null },
    waiter: { authMode: 'api', signedIn: role === 'waiter', waiter: { id: 'staff-1' } },
  };
  const statusEvents = [];
  const modules = {
    react: {
      useState: (value) => [value, () => {}],
      useEffect: (effect) => { const cleanup = effect(); if (cleanup) cleanups.push(cleanup); },
    },
    'react-native': { AppState: { currentState: active ? 'active' : 'background', addEventListener: () => ({ remove() {} }) } },
    '@tanstack/react-query': { useQueryClient: () => ({ invalidateQueries: ({ queryKey }) => { invalidations.push(Array.from(queryKey)); return Promise.resolve(); } }) },
    '@microsoft/signalr': { HubConnectionBuilder: Builder, LogLevel: { Warning: 3 } },
    '@/api/signalr': { buildApiHubUrl: (hub) => `http://local${hub}` },
    '@/api/realtimeStatus': { setMobileHubConnected: (hub, connected) => statusEvents.push({ hub, connected }) },
    '@/app/hooks': { useAppSelector: (selector) => selector(state) },
    '@/features/auth/api/authApi': { authService: { token: async () => 'token' } },
  };
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  runInNewContext(code, { exports, require: (name) => {
    assert.ok(name in modules, `Unexpected import ${name}`);
    return modules[name];
  } });
  Object.values(exports)[0]();
  return { handlers, invalidations, statusEvents, reconnected: () => reconnected?.(), cleanup: () => cleanups.forEach((fn) => fn()), started: () => started, stopped: () => stopped };
}

const waiter = '../src/features/waiter/shared/hooks/useWaiterRealtime.ts';
const inventory = '../src/features/inventory/shared/hooks/useInventoryRealtime.ts';
const notifications = '../src/features/notifications/hooks/useNotificationRealtime.ts';

for (const [path, role] of [[waiter, 'waiter'], [inventory, 'inventory']]) {
  test(`${role} handles every restaurant broadcast and ignores events after cleanup`, async () => {
    const hook = mountHook(path, role);
    await Promise.resolve();
    assert.equal(hook.started(), 1);
    for (const event of staffEvents) {
      assert.ok(hook.handlers.has(event.toLowerCase()), `Missing ${event}`);
      hook.handlers.get(event.toLowerCase())({ scope: 'orders', action: 'item_availability' });
    }
    hook.reconnected();
    assert.ok(hook.invalidations.length > 0);
    assert.ok(hook.invalidations.every((key) => key[1] === 'staff-1'));
    hook.cleanup();
    const before = hook.invalidations.length;
    for (const handler of hook.handlers.values()) handler({});
    hook.reconnected();
    assert.equal(hook.invalidations.length, before);
    assert.equal(hook.stopped(), 1);
  });
}

test('cashier broadcasts refresh waiter tables, orders and cash collection', async () => {
  const hook = mountHook(waiter, 'waiter');
  await Promise.resolve();
  hook.invalidations.length = 0;
  hook.handlers.get('cashierupdated')({});
  assert.deepEqual(hook.invalidations.map((key) => key[2]).sort(), ['cash-collection', 'order', 'orders', 'tables']);
});

test('service request broadcasts refresh waiter staff calls and payment requests', async () => {
  const hook = mountHook(waiter, 'waiter');
  await Promise.resolve();
  hook.invalidations.length = 0;
  hook.handlers.get('waiterupdated')({ scope: 'service-requests' });
  assert.deepEqual(hook.invalidations.map((key) => key[2]).sort(), [
    'cash-collection', 'staff-calls', 'tables',
  ]);
});

test('inventory broadcasts refresh waiter menu availability and orders', async () => {
  const hook = mountHook(waiter, 'waiter');
  await Promise.resolve();
  hook.invalidations.length = 0;
  hook.handlers.get('inventoryupdated')({});
  assert.deepEqual(hook.invalidations.map((key) => key[2]).sort(), ['menu', 'menu-item', 'order', 'orders']);
});

test('notification events refresh only the signed-in role notification cache', async () => {
  for (const role of ['waiter', 'inventory']) {
    const hook = mountHook(notifications, role);
    await Promise.resolve();
    hook.invalidations.length = 0;
    hook.handlers.get('notificationreceived')({});
    assert.deepEqual(hook.invalidations[0], role === 'waiter' ? ['waiter-api', 'staff-1', 'notifications'] : ['inventory-notifications', 'staff-1']);
    hook.cleanup();
  }
});

test('background and signed-out hooks do not open connections', () => {
  for (const [path, role] of [[waiter, 'waiter'], [inventory, 'inventory'], [notifications, 'waiter']]) {
    assert.equal(mountHook(path, role, false).started(), 0);
    assert.equal(mountHook(path, null).started(), 0);
  }
});

test('notification sync and profile updates refresh caches and track connection status', async () => {
  const hook = mountHook(notifications, 'waiter');
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(hook.statusEvents, [{ hub: 'notifications', connected: true }]);
  hook.invalidations.length = 0;
  hook.handlers.get('notificationsupdated')({ action: 'read_all' });
  hook.handlers.get('userprofileupdated')({ action: 'profile_updated' });
  assert.deepEqual(hook.invalidations, [
    ['waiter-api', 'staff-1', 'notifications'],
    ['staff-profile', 'staff-1'],
  ]);
  hook.cleanup();
  assert.deepEqual(hook.statusEvents.at(-1), { hub: 'notifications', connected: false });
});
