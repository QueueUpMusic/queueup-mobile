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
    '@/lib/notification-responses': {},
    'expo-status-bar': { StatusBar: 'StatusBar' },
    '@/context/auth': { AuthProvider: 'AuthProvider', useAuth: () => auth },
    '@/components/onboarding-modal': { OnboardingModal: 'OnboardingModal' },
    '@/components/season-welcome': { SeasonWelcome: 'SeasonWelcome' },
    '@/components/app-update-prompt': { AppUpdatePrompt: 'AppUpdatePrompt' },
    '@/components/startup-splash': { StartupSplash: 'StartupSplash' },
    '@/components/web-app-bootstrap': { WebAppBootstrap: 'WebAppBootstrap' },
    '@/lib/native-push': {},
    '@/constants/theme': { colors: {} },
    '@/lib/web-page-title': {},
  });
  const authStack = Layout().props.children.props.children[1];
  const visible = (onboarding, status = 'approved', seasonWelcome = null) => {
    auth = { status, onboarding, seasonWelcome };
    return authStack.type().props.children[2].props.showPushPrompt;
  };
  assert.equal(visible({ native_push_prompt_seen: false, native_notifications_enabled: false }), true);
  assert.equal(visible({ native_push_prompt_seen: true, native_notifications_enabled: true }), false);
  assert.equal(visible({ native_push_prompt_seen: false, native_notifications_enabled: true }), false);
  assert.equal(visible({ native_push_prompt_seen: false, native_notifications_enabled: false }, 'pending'), false);
  assert.equal(visible({ native_push_prompt_seen: false, native_notifications_enabled: false }, 'approved', { id: 4 }), false);
});

test('web waits for the session before mounting routes and sends pending accounts to approval', () => {
  let status = 'booting';
  let effect;
  const destinations = [];
  const Stack = Object.assign('Stack', { Screen: 'Screen', Protected: 'Protected' });
  const { default: Layout } = load('src/app/_layout.tsx', {
    react: { useRef: (value) => ({ current: value }), useEffect: (callback) => { effect = callback; } },
    'react-native': { ActivityIndicator: 'ActivityIndicator', Platform: { OS: 'web' }, View: 'View', useColorScheme: () => 'dark' },
    'expo-router': { ThemeProvider: 'ThemeProvider', Stack, usePathname: () => '/about', useRouter: () => ({ replace: (path) => destinations.push(path) }) },
    'expo-splash-screen': {},
    '@/lib/notification-responses': {},
    'expo-status-bar': { StatusBar: 'StatusBar' },
    '@/context/auth': { AuthProvider: 'AuthProvider', useAuth: () => ({ status }) },
    '@/components/onboarding-modal': { OnboardingModal: 'OnboardingModal' },
    '@/components/season-welcome': { SeasonWelcome: 'SeasonWelcome' },
    '@/components/app-update-prompt': { AppUpdatePrompt: 'AppUpdatePrompt' },
    '@/components/startup-splash': { StartupSplash: 'StartupSplash' },
    '@/components/web-app-bootstrap': { WebAppBootstrap: 'WebAppBootstrap' },
    '@/lib/native-push': {},
    '@/constants/theme': { colors: {} },
    '@/lib/web-page-title': {},
  });
  const children = Layout().props.children.props.children;
  assert.equal(children.some((child) => child?.type === 'AppUpdatePrompt'), false);
  const authStack = children[1].type;
  assert.equal(authStack().props.children.props.accessibilityLabel, 'Checking your session');
  status = 'pending';
  authStack().props.children[3].type();
  effect();
  assert.deepEqual(destinations, ['/pending']);
});

test('startup hands off to the patterned splash without holding up a fast session check', () => {
  let status = 'booting';
  let pathname = '/native-entry';
  let hideCalls = 0;
  let ref = { current: false };
  let effect;
  const { StartupSplash } = load('src/components/startup-splash.tsx', {
    react: {
      useCallback: (callback) => callback,
      useEffect: (callback) => { effect = callback; },
      useRef: () => ref,
    },
    'react-native': { Image: 'Image', View: 'View', StyleSheet: { create: (styles) => styles } },
    'expo-router': { usePathname: () => pathname },
    'expo-splash-screen': { hideAsync: async () => { hideCalls++; } },
    '@/context/auth': { useAuth: () => ({ status }) },
    '@/components/welcome-background': { WelcomeBackground: 'WelcomeBackground' },
    '../../assets/images/queueup-logo-transparent.png': 'logo',
  });

  const splash = StartupSplash();
  assert.equal(splash.props.children[0].type, 'WelcomeBackground');
  effect();
  assert.equal(hideCalls, 0);
  splash.props.onLayout();
  assert.equal(hideCalls, 1);

  status = 'approved';
  assert.ok(StartupSplash());
  pathname = '/';
  assert.equal(StartupSplash(), null);
  effect();
  assert.equal(hideCalls, 1);

  ref = { current: false };
  assert.equal(StartupSplash(), null);
  effect();
  assert.equal(hideCalls, 2);
});

function setupNavigation({ initialPath = '/', initialStatus = 'approved', initialRoute } = {}) {
  const history = [initialPath];
  const actions = [];
  const states = [];
  const refs = [];
  const dependencies = [];
  const effects = [];
  let stateIndex, refIndex, effectIndex, onResponse;
  let status = initialStatus;
  const response = (id, route) => ({ notification: { request: { identifier: id, content: { data: { route } } } } });
  const pathname = () => history.at(-1) === '/(app)' ? '/' : history.at(-1);
  const router = {
    push(destination) { actions.push(['push', destination]); history.push(destination); },
    replace(destination) { actions.push(['replace', destination]); history[history.length - 1] = destination; },
  };
  const Stack = Object.assign('Stack', { Screen: 'Screen', Protected: 'Protected' });
  const { default: Layout } = load('src/app/_layout.tsx', {
    react: {
      useRef(value) {
        const index = refIndex++;
        return refs[index] ??= { current: value };
      },
      useState(value) {
        const index = stateIndex++;
        if (!(index in states)) states[index] = value;
        return [states[index], (next) => {
          states[index] = typeof next === 'function' ? next(states[index]) : next;
        }];
      },
      useEffect(effect, deps) {
        const index = effectIndex++;
        if (!dependencies[index] || deps.some((value, i) => value !== dependencies[index][i])) {
          dependencies[index] = deps;
          effects.push(effect);
        }
      },
    },
    'react-native': { Platform: { OS: 'ios' }, useColorScheme: () => 'dark' },
    'expo-router': { ThemeProvider: 'ThemeProvider', Stack, useRouter: () => router, usePathname: pathname },
    'expo-splash-screen': { preventAutoHideAsync: () => {} },
    '@/lib/notification-responses': {
      addNotificationResponseReceivedListener: (listener) => { onResponse = listener; return { remove() {} }; },
      getLastNotificationResponse: () => initialRoute ? response('initial', initialRoute) : null,
    },
    'expo-status-bar': { StatusBar: 'StatusBar' },
    '@/context/auth': { AuthProvider: 'AuthProvider', useAuth: () => ({ status, user: { is_staff: true } }) },
    '@/components/onboarding-modal': { OnboardingModal: 'OnboardingModal' },
    '@/components/season-welcome': { SeasonWelcome: 'SeasonWelcome' },
    '@/components/app-update-prompt': { AppUpdatePrompt: 'AppUpdatePrompt' },
    '@/components/startup-splash': { StartupSplash: 'StartupSplash' },
    '@/components/web-app-bootstrap': { WebAppBootstrap: 'WebAppBootstrap' },
    '@/lib/native-push': {},
    '@/constants/theme': { colors: {} },
    '@/lib/web-page-title': {},
  });
  const authStack = Layout().props.children.props.children[1];
  refIndex = effectIndex = 0;
  const navigation = authStack.type().props.children[0];
  effects.length = dependencies.length = refs.length = 0;

  return {
    actions,
    back() { history.pop(); return pathname(); },
    setStatus(next) { status = next; },
    tap(id, route) { onResponse(response(id, route)); },
    render() {
      stateIndex = refIndex = effectIndex = 0;
      navigation.type();
      effects.splice(0).forEach((effect) => effect());
    },
  };
}

for (const [route, expected] of [
  ['/admin/players', '/admin/players'],
  ['/admin/players/', '/admin/players'],
  ['/admin/players/123', '/(app)'],
  ['https://example.com/admin/players', '/(app)'],
  ['/profile', '/profile'],
  ['/profile/', '/profile'],
]) {
  test(`warm notification taps route ${route} to ${expected}`, async () => {
    const app = setupNavigation({ initialPath: '/archive' });
    app.render();
    await tick();
    app.tap('tap', route);
    app.render();
    app.tap('tap', route);
    app.render();
    assert.deepEqual(app.actions, [['push', expected]]);
  });
}

for (const [route, expected] of [
  ['/profile', '/profile'],
  ['/seasons/4/recap/', '/season/4/recap'],
  ['/round/12/', '/round/12'],
]) {
  test(`cold launch to ${route} leaves Home in the back stack`, async () => {
    const app = setupNavigation({ initialPath: '/native-entry', initialStatus: 'booting', initialRoute: route });
    app.render();
    await tick();
    app.render();
    assert.deepEqual(app.actions, []);

    app.setStatus('approved');
    app.render();
    assert.deepEqual(app.actions, [['replace', '/(app)']]);

    app.render();
    assert.deepEqual(app.actions, [['replace', '/(app)'], ['push', expected]]);
    assert.equal(app.back(), '/');
  });
}

test('a notification received while Home opens still navigates to Profile', async () => {
  const app = setupNavigation({ initialPath: '/native-entry' });
  app.render();
  await tick();
  app.render();
  app.tap('late', '/profile');
  app.render();
  assert.deepEqual(app.actions, [['replace', '/(app)'], ['push', '/profile']]);
});

test('a live tap takes precedence over the startup notification response', async () => {
  const app = setupNavigation({ initialRoute: '/round/12' });
  app.render();
  app.tap('newer', '/profile');
  await tick();
  app.render();
  assert.deepEqual(app.actions, [['push', '/profile']]);
});
