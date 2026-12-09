const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

const tick = () => new Promise((done) => setImmediate(done));
const previousSeason = { id: 1, name: 'Season one', starts_at: '2026-01-01T00:00:00Z' };
const nextSeason = { id: 2, name: 'Season two', starts_at: '2026-03-01T00:00:00Z', active: true };

function setup(screen) {
  const states = [];
  const refs = [];
  let stateIndex, refIndex, focus;
  let now = Date.parse('2026-02-15T00:00:00Z');
  let viewed = false;
  const seasons = [nextSeason, previousSeason];
  const archiveSeasons = () => [{ ...previousSeason, recap: { available: true, viewed } }];
  const native = Object.fromEntries(
    ['ActivityIndicator', 'RefreshControl', 'ScrollView', 'Text', 'View'].map((name) => [name, name])
  );
  native.StyleSheet = { create: (styles) => styles };
  native.Platform = { OS: 'ios' };
  const mocks = {
    react: {
      useState(initial) {
        const index = stateIndex++;
        if (!(index in states)) states[index] = initial;
        return [states[index], (next) => {
          states[index] = typeof next === 'function' ? next(states[index]) : next;
        }];
      },
      useRef: (value) => refs[refIndex++] ??= { current: value },
      useCallback: (fn) => fn,
      useEffect: () => {},
    },
    'react-native': native,
    'expo-router': { useFocusEffect: (fn) => { focus = fn; } },
    '@/components/auth-ui': {},
    '@/components/player-header': { PlayerHeader: 'PlayerHeader' },
    '@/components/queueup-icon': {},
    '@/components/recap-banner': { RecapBanner: 'RecapBanner' },
    '@/components/homepage-countdown': {},
    '@/components/profile-link': {},
    '@/components/season-picker': { SeasonPicker: 'SeasonPicker', defaultSeasonId: () => nextSeason.id },
    '@/config/server': {},
    '@/constants/theme': { colors: {}, Radii: {}, Spacing: {} },
    '@/context/auth': { useAuth: () => ({}) },
    '@/lib/api': {
      getDashboard: async () => ({}),
      getSeasons: async () => ({ seasons }),
      getArchive: async () => ({ seasons: archiveSeasons(), rounds: [] }),
      getLeaderboard: async (id = nextSeason.id) => ({
        season: seasons.find((season) => season.id === id), seasons, leaderboard: [],
      }),
    },
    '@/types': {},
    '@/hooks/use-live-refresh': { useLiveRefresh: () => {} },
    '@/hooks/use-countdown-refresh': { useCountdownRefresh: () => now },
  };
  const exports = {};
  const path = resolve(__dirname, '..', 'src/app/(app)', `${screen}.tsx`);
  const code = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  class MockDate extends Date {
    static now() { return now; }
  }
  runInNewContext(code, { exports, Date: MockDate, require: (name) => mocks[name] ?? require(name) });
  const render = () => {
    stateIndex = refIndex = 0;
    return exports.default();
  };
  return {
    render,
    async focus() {
      render();
      focus();
      await tick();
      return render();
    },
    markViewed() { viewed = true; },
    startNextSeason() { now = Date.parse(nextSeason.starts_at); },
  };
}

function find(tree, type) {
  if (tree?.type === type) return tree;
  const children = tree?.props?.children;
  return (Array.isArray(children) ? children : [children]).filter(Boolean)
    .map((child) => child?.props && find(child, type)).find(Boolean);
}

test('Home keeps the latest recap after viewing and clears it at the next season start', async () => {
  const home = setup('index');
  assert.equal(find(await home.focus(), 'RecapBanner')?.props.season.id, previousSeason.id);
  home.markViewed();
  assert.equal(find(await home.focus(), 'RecapBanner')?.props.season.id, previousSeason.id);
  home.startNextSeason();
  assert.equal(find(home.render(), 'RecapBanner'), undefined);
  assert.equal(find(await home.focus(), 'RecapBanner'), undefined);
});

for (const screen of ['archive', 'rankings']) {
  test(`${screen} keeps the viewed recap on the selected past season after the next season starts`, async () => {
    const app = setup(screen);
    app.startNextSeason();
    app.markViewed();
    const initial = await app.focus();
    assert.equal(find(initial, 'RecapBanner'), undefined);
    find(initial, 'SeasonPicker').props.onSelect(previousSeason.id);
    await tick();
    assert.equal(find(app.render(), 'RecapBanner')?.props.season.id, previousSeason.id);
    assert.equal(find(await app.focus(), 'RecapBanner')?.props.season.id, previousSeason.id);
    find(app.render(), 'SeasonPicker').props.onSelect(nextSeason.id);
    await tick();
    assert.equal(find(app.render(), 'RecapBanner'), undefined);
  });
}
