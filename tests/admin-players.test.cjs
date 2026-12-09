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
  runInNewContext(code, { exports, require: (name) => mocks[name] ?? (name === '@/lib/alert' ? mocks['react-native'] : require(name)) });
  return exports;
}

const tick = () => new Promise((done) => setImmediate(done));
const native = Object.fromEntries(['View', 'Text', 'Pressable', 'FlatList', 'TextInput', 'RefreshControl', 'ActivityIndicator'].map((name) => [name, name]));
native.StyleSheet = { create: (styles) => styles };
native.Platform = { OS: 'ios' };

test('player rows preserve newest-first API order while avatar profiles remain pending', async () => {
  const profiles = [];
  const effects = [];
  const players = [
    { id: 2, username: 'new', first_name: '', approved: false },
    { id: 3, username: 'alice', first_name: 'Alice', approved: true },
    { id: 1, username: 'bob', first_name: 'Bob', approved: true },
  ];
  const { default: Screen } = load('src/app/admin/players.tsx', {
    react: { useState: (value) => [value, () => {}], useEffect: (effect) => effects.push(effect) },
    'react-native': native,
    '@/components/admin-read-list': { AdminReadList: 'AdminReadList', styles: {} },
    '@/components/player-avatar': { PlayerAvatar: 'PlayerAvatar' },
    '@/components/profile-link': { ProfileLink: 'ProfileLink' },
    '@/lib/api': {
      getStaffPlayers: async () => ({ players }),
      getProfile: (username) => { profiles.push(username); return new Promise(() => {}); },
    },
  });
  const list = Screen();
  assert.deepEqual(Array.from(await list.props.loadItems(''), (player) => player.id), [2, 3, 1]);
  assert.deepEqual(profiles, [], 'loading the list must not fetch any full profiles');
  const row = list.props.renderItem(players[0]);
  const avatar = row.props.children[0].props.children[0];
  assert.equal(avatar.type(avatar.props).props.pictureUrl, undefined);
  assert.equal(row.props.children[1].props.children[0].props.children.props.children, 'Approve');
  effects.pop()();
  assert.deepEqual(profiles, ['new'], 'only a mounted avatar requests its profile');
  const withPicture = list.props.renderItem({ ...players[0], picture_url: '/avatar.jpg' }).props.children[0].props.children[0];
  withPicture.type(withPicture.props);
  effects.pop()();
  assert.deepEqual(profiles, ['new'], 'list-provided avatars need no profile lookup');
});

function setupList(loadItems) {
  const states = [], refs = [], callbacks = [];
  let si = 0, ri = 0, ci = 0, focused, cleanup;
  const { AdminReadList } = load('src/components/admin-read-list.tsx', {
    react: {
      useState: (value) => {
        const i = si++;
        if (!(i in states)) states[i] = value;
        return [states[i], (next) => { states[i] = next; }];
      },
      useRef: (value) => refs[ri++] ?? (refs[ri - 1] = { current: value }),
      useCallback: (fn, deps) => {
        const i = ci++;
        if (!callbacks[i] || deps.some((value, j) => value !== callbacks[i].deps[j])) callbacks[i] = { fn, deps };
        return callbacks[i].fn;
      },
    },
    'react-native': native,
    'expo-router': { useFocusEffect: (fn) => {
      if (fn !== focused) { cleanup?.(); focused = fn; cleanup = fn(); }
    } },
    'react-native-safe-area-context': {},
    '@/components/auth-ui': {},
    '@/components/queueup-icon': {},
    '@/constants/theme': { colors: {}, Radii: {}, Spacing: {} },
    '@/lib/navigation': {},
    '@/types': {},
  });
  return (reloadKey = 0) => {
    si = ri = ci = 0;
    return AdminReadList({ title: 'Players', label: 'Players', loadItems, reloadKey, renderItem: () => null }).props.children;
  };
}

function search(list) {
  return list.props.ListHeaderComponent.props.children[2].props.children[1];
}

test('search only submits on demand, ignores stale results, and survives approval reloads', async () => {
  const requests = [];
  const render = setupList((query) => new Promise((done) => requests.push({ query, done })));
  render();
  requests[0].done([{ id: 1 }]);
  await tick();
  let list = render();
  assert.equal(list.type, 'FlatList', 'rows must be virtualized');
  search(list).props.onChangeText('alice');
  list = render();
  assert.equal(requests.length, 1, 'typing must not refetch the unfiltered list');
  search(list).props.onSubmitEditing();
  assert.equal(requests[1].query, 'alice');
  search(list).props.onChangeText('bob');
  list = render();
  search(list).props.onSubmitEditing();
  requests[2].done([{ id: 3 }]);
  await tick();
  requests[1].done([{ id: 2 }]);
  await tick();
  assert.equal(render().props.data[0].id, 3, 'a slower previous search must not replace newer results');
  render(1);
  assert.equal(requests[3].query, 'bob', 'approval refresh preserves the current search');
  requests[3].done([{ id: 3, approved: true }]);
  await tick();
  assert.equal(render(1).props.data[0].approved, true);
});
