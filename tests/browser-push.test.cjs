const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

function loadTs(file, globals) {
  const exports = {};
  const source = readFileSync(new URL(file, `file://${__filename}`), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
  runInNewContext(outputText, { exports, ...globals });
  return exports;
}

test('browser push translates Django round, profile, recap, and restricted staff URLs', () => {
  const { getWebNotificationRoute } = loadTs('../src/lib/web-notification-route.ts');
  const path = (input, staff = false) => {
    const route = getWebNotificationRoute(input, staff);
    return typeof route === 'string' ? route : JSON.parse(JSON.stringify(route));
  };
  assert.deepEqual(path('/round/51/'), { pathname: '/round/[id]', params: { id: '51' } });
  assert.deepEqual(path('/stats/tester/'), { pathname: '/profile/[username]', params: { username: 'tester' } });
  assert.deepEqual(path('/seasons/4/recap/'), { pathname: '/season/[id]/recap', params: { id: '4' } });
  assert.equal(path('/control/users/', true), '/admin/players');
  assert.equal(path('/control/users/'), '/(app)');
  assert.equal(path('//other.test/round/51'), '/(app)');
  assert.equal(path('/profile/%2E%2E'), '/(app)');
});

test('only this browser’s registered endpoint enables the setting, and old servers cannot enable Expo Web', async () => {
  let preferences = { webpush_public_key: 'key', subscriptions: [{ endpoint: 'another-device' }] };
  const subscription = { endpoint: 'this-browser' };
  const registration = { pushManager: { getSubscription: async () => subscription } };
  const { getBrowserPushSettings } = loadTs('../src/lib/browser-push.ts', {
    window: { isSecureContext: true },
    navigator: { serviceWorker: { register: async () => registration, ready: Promise.resolve(registration) } },
    require: () => ({ apiGet: async () => preferences }),
  });
  const old = await getBrowserPushSettings();
  assert.equal(old.key, '');
  assert.equal(old.enabled, false);
  preferences = { ...preferences, expo_web_push_supported: true, subscriptions: [{ endpoint: subscription.endpoint }] };
  const enabled = await getBrowserPushSettings();
  assert.equal(enabled.key, 'key');
  assert.equal(enabled.enabled, true);
});

test('failed API registration rolls back only a newly created browser subscription', async () => {
  const order = [];
  const subscription = {
    toJSON: () => ({ endpoint: 'current-browser', keys: {} }),
    unsubscribe: async () => { order.push('unsubscribe'); },
  };
  const { enableBrowserPush } = loadTs('../src/lib/browser-push.ts', {
    atob,
    require: () => ({ apiMutation: async (_path, _method, payload) => {
      assert.equal(payload.client, 'expo-web');
      order.push('api');
      throw Error('offline');
    } }),
  });
  const registration = { pushManager: { subscribe: async () => { order.push('subscribe'); return subscription; } } };
  await assert.rejects(enableBrowserPush({ key: 'AA', registration, subscription: null }), /offline/);
  assert.deepEqual(order, ['subscribe', 'api', 'unsubscribe']);
  order.length = 0;
  await assert.rejects(enableBrowserPush({ key: 'AA', registration, subscription }), /offline/);
  assert.deepEqual(order, ['api']);
});

test('service worker stores the tap, routes an existing window, and gives a cold launch the same destination', async () => {
  const events = new Map();
  const origin = 'https://app.playqueueup.com';
  const calls = [];
  let savedClick;
  const existing = {
    url: origin + '/profile',
    postMessage: (click, [reply]) => { calls.push(click.path); reply.postMessage(true); reply.close(); },
    focus: async () => { calls.push('focused'); },
  };
  let windows = [existing];
  runInNewContext(readFileSync('public/queueup-worker.js', 'utf8'), {
    URL, Response, MessageChannel, setTimeout, clearTimeout,
    caches: { open: async () => ({ put: async (key, response) => {
      assert.equal(key, '/__queueup_notification_click__');
      savedClick = await response.json();
    } }) },
    self: {
      location: { origin },
      addEventListener: (type, listener) => events.set(type, listener),
      registration: { showNotification: async (title, options) => { calls.push(title, options); } },
    },
    clients: {
      matchAll: async () => windows,
      openWindow: async (url) => { calls.push(url); },
    },
  });
  let pending;
  const waitUntil = (promise) => { pending = promise; };
  events.get('push')({ data: { json: () => ({ title: 'Round ready', body: 'Results are in', url: '/round/51/', tag: 'round:51' }) }, waitUntil });
  await pending;
  const [title, options] = calls.splice(0);
  assert.equal(title, 'Round ready');
  assert.equal(options.tag, 'round:51');
  events.get('notificationclick')({ notification: { ...options, close: () => { calls.push('closed'); } }, waitUntil });
  await pending;
  assert.deepEqual(calls.splice(0), ['closed', '/round/51/', 'focused']);
  assert.equal(savedClick.path, '/round/51/');

  windows = [];
  events.get('notificationclick')({ notification: { ...options, close() {} }, waitUntil });
  await pending;
  const coldLaunch = new URL(calls.pop());
  assert.equal(coldLaunch.origin, origin);
  assert.equal(coldLaunch.searchParams.get('notification'), '/round/51/');
  assert.equal(coldLaunch.searchParams.get('notificationAt'), String(savedClick.time));

  events.get('notificationclick')({ notification: { data: { url: '//other.test/' }, close() {} }, waitUntil });
  await pending;
  assert.equal(new URL(calls.pop()).searchParams.get('notification'), '/');
  assert.equal(events.has('fetch'), false);
});

test('a tap still opens its destination when the installed app resumes at Home without a query', async () => {
  let cachedClick = { path: '/round/51/', time: Date.now() };
  const effects = [];
  const routes = [];
  let destination = null;
  const cache = {
    match: async () => cachedClick ? Response.json(cachedClick) : undefined,
    delete: async () => { cachedClick = null; },
  };
  const window = Object.assign(new EventTarget(), { caches: {}, location: { href: 'https://app.playqueueup.com/' } });
  const document = Object.assign(new EventTarget(), { visibilityState: 'hidden' });
  const { WebAppBootstrap } = loadTs('../src/components/web-app-bootstrap.web.tsx', {
    URL, window, document,
    navigator: { serviceWorker: new EventTarget() },
    caches: { open: async () => cache },
    require: (name) => ({
      react: {
        useEffect: (callback) => effects.push(callback),
        useRef: (current) => ({ current }),
        useState: () => [destination, (next) => { destination = next; }],
      },
      'expo-router': { useRouter: () => ({ replace: (route) => routes.push(route) }) },
      '@/context/auth': { useAuth: () => ({ status: 'approved' }) },
      '@/lib/browser-push': { registerWebAppWorker: () => undefined },
      '@/lib/web-notification-route': loadTs('../src/lib/web-notification-route.ts'),
    })[name],
  });
  WebAppBootstrap();
  const unmount = effects.shift()();
  effects.shift()();
  assert.deepEqual(routes, []);

  document.visibilityState = 'visible';
  await window.dispatchEvent(new Event('focus'));
  await new Promise((done) => setImmediate(done));
  assert.equal(cachedClick, null);
  WebAppBootstrap();
  effects[1]();
  assert.deepEqual(JSON.parse(JSON.stringify(routes)), [{ pathname: '/round/[id]', params: { id: '51' } }]);
  unmount();
});
