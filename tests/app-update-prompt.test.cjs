const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

const source = readFileSync(join(__dirname, '../src/components/app-update-prompt.tsx'), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const tick = () => new Promise((resolve) => setImmediate(resolve));

function launch(platform) {
  const alerts = [];
  const requests = [];
  const openedUrls = [];
  let listener;
  let cleanup;
  const mocks = {
    react: { useEffect: (effect) => { cleanup = effect(); } },
    'expo-application': { applicationId: 'com.queueupmusic.queueup', nativeApplicationVersion: '1.3.0' },
    'react-native': {
      Alert: { alert: (title, message, buttons) => alerts.push({ title, message, buttons }) },
      AppState: {
        currentState: 'active',
        addEventListener: (_event, callback) => {
          listener = callback;
          return { remove: () => { listener = undefined; } };
        },
      },
      Linking: { openURL: async (url) => { openedUrls.push(url); } },
      Platform: { OS: platform },
    },
    '@/lib/api': {
      apiGet: (path, signal) => new Promise((resolve, reject) => requests.push({ path, signal, resolve, reject })),
    },
  };
  const exports = {};
  runInNewContext(code, { exports, require: (name) => mocks[name], AbortController, URLSearchParams });
  exports.AppUpdatePrompt();
  return { alerts, requests, openedUrls, changeState: (state) => listener?.(state), close: cleanup };
}

test('checks on launch and each reopen, and opens the correct store from the prompt', async () => {
  const app = launch('ios');
  assert.equal(app.requests[0].path, 'mobile/update/?platform=ios&version=1.3.0');
  app.requests[0].resolve({ message: 'QueueUp 1.4 is ready.' });
  await tick();
  assert.equal(app.alerts[0].message, 'QueueUp 1.4 is ready.');
  app.alerts[0].buttons[0].onPress();

  app.changeState('inactive');
  app.changeState('active');
  assert.equal(app.requests.length, 1);
  app.changeState('background');
  app.changeState('active');
  app.requests[1].resolve({ message: '' });
  await tick();
  assert.match(app.alerts[1].message, /new version of QueueUp/);
  app.alerts[1].buttons[1].onPress();
  assert.deepEqual(app.openedUrls, ['https://apps.apple.com/app/id6811379575']);
  app.close();
});

test('ignores a response from a previous opening and recovers after a failed check', async () => {
  const app = launch('android');
  app.changeState('background');
  assert.equal(app.requests[0].signal.aborted, true);
  app.changeState('active');
  app.requests[0].resolve({ message: 'Stale response' });
  app.requests[1].reject(new Error('Offline'));
  await tick();
  assert.equal(app.alerts.length, 0);

  app.changeState('background');
  app.changeState('active');
  app.requests[2].resolve({ message: null });
  await tick();
  assert.equal(app.alerts.length, 0);

  app.changeState('background');
  app.changeState('active');
  app.requests[3].resolve({ message: 'An Android update is ready.' });
  await tick();
  app.alerts[0].buttons[1].onPress();
  assert.deepEqual(app.openedUrls, ['https://play.google.com/store/apps/details?id=com.queueupmusic.queueup']);
  app.close();
});

test('web never requests the update policy', () => {
  const app = launch('web');
  app.changeState('active');
  assert.equal(app.requests.length, 0);
  assert.equal(app.alerts.length, 0);
});
