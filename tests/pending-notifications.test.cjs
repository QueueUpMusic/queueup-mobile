const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

function load(file, mocks) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(resolve(__dirname, '..', file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  runInNewContext(code, { exports, require: (name) => mocks[name] ?? require(name) });
  return exports;
}
const tick = () => new Promise((done) => setImmediate(done));

function setup({ result = { status: 'enabled' }, enable, acknowledge, platform = 'ios' } = {}) {
  const calls = [];
  const states = [], refs = [];
  let si = 0, ri = 0;
  const { PendingNotificationOptIn } = load('src/components/pending-notification-opt-in.tsx', {
    react: {
      useState: (value) => {
        const i = si++;
        if (!(i in states)) states[i] = value;
        return [states[i], (next) => { states[i] = next; }];
      },
      useRef: (value) => refs[ri++] ?? (refs[ri - 1] = { current: value }),
    },
    'react-native': { Platform: { OS: platform }, View: 'View', Text: 'Text', Pressable: 'Pressable', ActivityIndicator: 'Spinner', StyleSheet: { create: (styles) => styles }, Linking: {} },
    '@/constants/theme': { colors: {}, Radii: {}, Spacing: {} },
    '@/context/auth': { useAuth: () => ({ onboarding: null, acknowledgeNativePushPrompt: async () => { calls.push('acknowledge'); await acknowledge?.(); } }) },
    '@/lib/native-push': { enableNativePush: async () => { calls.push('enable'); return enable ? enable() : result; } },
  });
  const render = () => { si = ri = 0; return PendingNotificationOptIn(); };
  return { calls, render, button: () => render().props.children[4] };
}

test('opt-in registers, saves the prompt choice, then shows enabled; duplicate taps are blocked', async () => {
  let finish;
  const app = setup({ enable: () => new Promise((done) => { finish = done; }) });
  const button = app.button();
  button.props.onPress();
  button.props.onPress();
  assert.deepEqual(app.calls, ['enable']);
  assert.equal(app.button().props.disabled, true);
  finish({ status: 'enabled' });
  await tick();
  assert.deepEqual(app.calls, ['enable', 'acknowledge']);
  assert.equal(app.button().props.children.props.children, 'Notifications enabled');
});

for (const status of ['denied', 'failed']) {
  test(`${status} does not suppress the future prompt or claim success`, async () => {
    const app = setup({ result: { status } });
    app.button().props.onPress();
    await tick();
    assert.deepEqual(app.calls, ['enable']);
    assert.equal(app.button().props.disabled, false);
    assert.equal(app.button().props.children.props.children, 'Enable notifications');
  });
}

test('saving errors allow retry and web hides the native opt-in', async () => {
  const app = setup({ acknowledge: async () => { throw new Error('offline'); } });
  app.button().props.onPress();
  await tick();
  assert.equal(app.button().props.disabled, false);
  assert.equal(app.render().props.children[3].props.accessibilityRole, 'alert');
  assert.equal(setup({ platform: 'web' }).render(), null);
});

test('Home prompt stays hidden for users who already enabled notifications', () => {
  let auth;
  const Stack = Object.assign('Stack', { Screen: 'Screen', Protected: 'Protected' });
  const { default: Layout } = load('src/app/_layout.tsx', {
    react: { useRef: (value) => ({ current: value }), useEffect: () => {} },
    'react-native': { Platform: { OS: 'ios' }, useColorScheme: () => 'dark' },
    'expo-router': { ThemeProvider: 'ThemeProvider', Stack },
    'expo-splash-screen': { preventAutoHideAsync: () => {} },
    'expo-notifications': {},
    'expo-status-bar': { StatusBar: 'StatusBar' },
    '@/context/auth': { AuthProvider: 'AuthProvider', useAuth: () => auth },
    '@/components/native-push-opt-in-modal': { NativePushOptInModal: 'Modal' },
    '@/lib/native-push': {},
  });
  const authStack = Layout().props.children.props.children[1];
  const visible = (onboarding, status = 'approved') => {
    auth = { status, onboarding };
    return authStack.type().props.children[2].props.visible;
  };
  assert.equal(visible({ native_push_prompt_seen: false, native_notifications_enabled: false }), true);
  assert.equal(visible({ native_push_prompt_seen: true, native_notifications_enabled: true }), false);
  assert.equal(visible({ native_push_prompt_seen: false, native_notifications_enabled: true }), false);
  assert.equal(visible({ native_push_prompt_seen: false, native_notifications_enabled: false }, 'pending'), false);
});

for (const [route, expected] of [
  ['/admin/players', '/admin/players'],
  ['/admin/players/', '/admin/players'],
  ['/admin/players/123', '/(app)'],
  ['https://example.com/admin/players', '/(app)'],
]) {
  test(`notification taps route ${route} to ${expected}`, async () => {
    const effects = [];
    const destinations = [];
    let onResponse;
    const response = (id) => ({ notification: { request: { identifier: id, content: { data: { route } } } } });
    const router = { push: (destination) => destinations.push(destination) };
    const Stack = Object.assign('Stack', { Screen: 'Screen', Protected: 'Protected' });
    const { default: Layout } = load('src/app/_layout.tsx', {
      react: {
        useRef: (value) => ({ current: value }),
        useState: (value) => [value, () => {}],
        useEffect: (effect) => effects.push(effect),
      },
      'react-native': { Platform: { OS: 'ios' }, useColorScheme: () => 'dark' },
      'expo-router': { ThemeProvider: 'ThemeProvider', Stack, useRouter: () => router, usePathname: () => '/(app)' },
      'expo-splash-screen': { preventAutoHideAsync: () => {} },
      'expo-notifications': {
        addNotificationResponseReceivedListener: (listener) => { onResponse = listener; return { remove() {} }; },
        getLastNotificationResponseAsync: async () => response('initial'),
      },
      'expo-status-bar': { StatusBar: 'StatusBar' },
      '@/context/auth': { AuthProvider: 'AuthProvider', useAuth: () => ({ status: 'approved', user: { is_staff: true } }) },
      '@/components/native-push-opt-in-modal': { NativePushOptInModal: 'Modal' },
      '@/lib/native-push': {},
    });
    const authStack = Layout().props.children.props.children[1];
    const navigation = authStack.type().props.children[0];
    // Only run the notification navigation effects, not the parent splash effect.
    effects.length = 0;
    navigation.type();
    effects.forEach((effect) => effect());
    await tick();
    assert.deepEqual(destinations, [expected], 'the initial notification uses the allowlist');
    onResponse(response('tap'));
    onResponse(response('tap'));
    assert.deepEqual(destinations, [expected, expected], 'live taps use the allowlist and duplicate responses are ignored');
  });
}
