import test from 'node:test';
import assert from 'node:assert/strict';
import { searchText, sendToSerato } from '../src/loader.js';
import { inputSize, KEYS } from '../src/keyboard.js';

/** A pretend Serato: search shows `results`, arrows move, load takes what is selected. @param {number[]} results */
function fake(results, { frontFor = 99, slowFront = 0, others = /** @type {{list:number,asset:number}[]} */ ([]), start = 500, auto = false, locked = false } = {}) {
  let inList = false, at = -1, left = frontFor, slow = slowFront, selected = start;
  /** @type {string[]} */ const keys = [];
  /** @type {[string,number][]} */ const loaded = [];
  return {
    keys, loaded,
    driver: {
      focus() {}, inFront: () => (slow > 0 ? slow-- < 0 : left-- > 0), copy() {}, sleep: async () => {},
      selection: () => [{ list: 5, asset: selected }, ...others],
      loaded: () => loaded.length > 0,
      /** @param {import('../src/loader.js').Key} k */
      press(k) {
        keys.push(k);
        if (k === 'paste' && auto && results.length) { at = 0; selected = results[0]; }
        if (k === 'down') at = Math.min(at + 1, results.length - 1);
        if (k === 'up') at = Math.max(at - 1, 0);
        if ((k === 'down' || k === 'up') && results.length) selected = results[at];
        if (k === 'list') inList = true;
        if ((k === 'load1' || k === 'load2') && inList && !locked) loaded.push([k, selected]);
      },
    },
  };
}
const job = { text: 'x', ids: new Set([7]), deck: /** @type {1|2|null} */ (2) };

test('search text drops guests and punctuation, keeps accents', () => {
  assert.equal(searchText("Pumpin'", 'Across Boundaries'), 'Pumpin Across Boundaries');
  assert.equal(searchText('Elegí (feat. Farruko)', 'Rauw Alejandro, Dalex'), 'Elegí Rauw Alejandro');
  assert.equal(searchText('$', ''), '$');
});
test('loads the right song when it is first, later, or already selected by the search', async () => {
  for (const [r, auto] of /** @type {[number[],boolean][]} */ ([[[7], false], [[1, 2, 7], false], [[7, 1], true], [[7], true]])) {
    const f = fake(r, { auto });
    assert.equal(await sendToSerato(f.driver, job), 'ok');
    assert.deepEqual(f.loaded, [['load2', 7]]);
  }
});
test('loads nothing if the song never shows up', async () => {
  const f = fake([1, 2, 3]);
  assert.equal(await sendToSerato(f.driver, job), 'not-found');
  assert.deepEqual(f.loaded, []);
});
test('an old selection in another panel does not count', async () => {
  const f = fake([1, 2], { others: [{ list: 4, asset: 7 }] });
  assert.equal(await sendToSerato(f.driver, job), 'not-found');
  assert.deepEqual(f.loaded, []);
});
test('stops at once if Serato is no longer in front', async () => {
  const f = fake([7], { frontFor: 3 });
  assert.equal(await sendToSerato(f.driver, job), 'no-focus');
  assert.deepEqual(f.keys, ['find', 'all']);
});
test('says so when Serato refuses the load', async () => {
  assert.equal(await sendToSerato(fake([7], { locked: true }).driver, job), 'not-loaded');
});
test('waits for Windows to bring Serato forward, and gives up without pressing keys', async () => {
  const f = fake([7], { slowFront: 6 });
  assert.equal(await sendToSerato(f.driver, job), 'ok');
  const never = fake([7], { slowFront: 999 });
  assert.equal(await sendToSerato(never.driver, job), 'no-focus');
  assert.deepEqual(never.keys, []);
});
test('select only does not load', async () => {
  const f = fake([7]);
  assert.equal(await sendToSerato(f.driver, { ...job, deck: null }), 'ok');
  assert.deepEqual(f.loaded, []);
  assert.equal(f.keys.includes('list'), true, 'the song must be active in the list for the controller');
});
for (const lag of [0, 15, 150, 250, 350]) test(`never loads the neighbour when Serato writes the selection ${lag} ms late`, async () => {
  const rows = [1, 7, 3];
  let at = -1, now = 0;
  const log = [{ t: -1000, asset: 500 }];
  /** @type {number[]} */ const loaded = [];
  const result = await sendToSerato({
    focus() {}, inFront: () => true, copy() {}, loaded: () => loaded.length > 0,
    sleep: async ms => { now += ms; },
    selection: () => [{ list: 5, asset: log.findLast(e => e.t + lag <= now)?.asset ?? 500 }],
    press(k) {
      if (k === 'down') at = Math.min(at + 1, 2);
      if (k === 'up') at = Math.max(at - 1, 0);
      if (k === 'down' || k === 'up') log.push({ t: now, asset: rows[at] });
      if (k === 'load2') loaded.push(rows[at]);
    },
  }, job);
  assert.equal(loaded.every(x => x === 7), true, `loaded ${loaded}`);
  assert.equal(result, 'ok');
});
test('each deck gets its own arrow, with shift', () => {
  assert.deepEqual(KEYS.load1.map(k => k[0]), [0x10, 0x25]);
  assert.deepEqual(KEYS.load2.map(k => k[0]), [0x10, 0x27]);
  assert.deepEqual([KEYS.find, KEYS.all, KEYS.paste].map(c => c.map(k => k[0])), [[0x11, 0x46], [0x11, 0x41], [0x11, 0x56]]);
});
test('Windows key events have the size SendInput expects', () => assert.equal(inputSize, 40));
test('a song that is still selected loads without searching again', async () => {
  const f = fake([7], { start: 7 });
  assert.equal(await sendToSerato(f.driver, { ...job, again: true }), 'ok');
  assert.deepEqual(f.keys, ['find', 'list', 'load2']);
});
test('searches again if something else was selected since', async () => {
  const f = fake([7], { start: 3 });
  assert.equal(await sendToSerato(f.driver, { ...job, again: true }), 'ok');
  assert.equal(f.keys.includes('paste'), true);
  assert.deepEqual(f.loaded, [['load2', 7]]);
});
