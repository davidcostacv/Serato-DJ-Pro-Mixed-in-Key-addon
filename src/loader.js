/**
 * Selects a song in Serato, and loads it, with Serato's own keyboard shortcuts.
 * It checks in Serato's database that the right song is selected before it loads anything.
 * Letters are never typed, only pasted: in Serato, letters start and stop the decks.
 */

/**
 * @typedef {'find'|'all'|'paste'|'list'|'down'|'up'|'load1'|'load2'} Key
 * @typedef {{list:number,asset:number}} Selected
 * @typedef {{focus():void,inFront():boolean,press(k:Key):void,selection():Selected[],loaded():boolean,copy(text:string):unknown,sleep(ms:number):Promise<unknown>}} Driver
 * @typedef {'ok'|'no-focus'|'not-found'|'not-loaded'} Result
 */

/** Words Serato can search for. @param {string} title @param {string} artist */
export function searchText(title, artist) {
  /** @param {string} s */
  const words = s => (s.match(/[\p{L}\p{N}]+/gu) ?? []).filter(w => w.length > 1);
  const picked = [...words(title.replace(/[([](feat|ft)\b.*?[)\]]/i, '')).slice(0, 6), ...words(artist.split(/[,/&]/)[0]).slice(0, 2)];
  return picked.join(' ') || title;
}

const TICK = 10;
/** Serato searches about 420 ms after the last change to the text. */
const SEARCH = 700;
/** Serato writes a new selection about 15 ms after a key. This is how long to wait before calling it a miss. */
const MOVE = 400;

/**
 * `again` means this song was the last one selected here, so it may still be selected.
 * @param {Driver} d @param {{text:string,ids:Set<number>,deck:1|2|null,again?:boolean}} job @returns {Promise<Result>}
 */
export async function sendToSerato(d, job) {
  /** @param {() => boolean} done @param {number} ms */
  const until = async (done, ms) => {
    for (let t = 0; !done(); t += TICK) {
      if (t >= ms) return false;
      await d.sleep(TICK);
    }
    return true;
  };
  /** @param {Key} k @param {number} ms */
  const press = async (k, ms) => {
    if (!d.inFront()) return false;
    d.press(k);
    await d.sleep(ms);
    return true;
  };
  const before = new Map(d.selection().map(s => [s.list, s.asset]));
  /** @type {Set<number>} */
  const moved = new Set();
  let last = JSON.stringify(d.selection());
  const changed = () => {
    const now = d.selection(), text = JSON.stringify(now);
    for (const [list, asset] of before) if (!now.some(s => s.list === list && s.asset === asset)) moved.add(list);
    for (const s of now) if (!before.has(s.list)) moved.add(s.list);
    const is = text !== last;
    last = text;
    return is;
  };
  const right = () => {
    changed();
    const now = d.selection();
    // Another panel may hold an old selection, so trust a list only if it moved or is the only one.
    return now.some(s => job.ids.has(s.asset) && (moved.has(s.list) || now.length === 1));
  };
  /** @returns {Promise<Result>} */
  const finish = async () => {
    if (!job.deck) return 'ok';
    if (!await press(job.deck === 1 ? 'load1' : 'load2', 50)) return 'no-focus';
    // Serato writes down every load, so wait for that before saying it worked.
    for (let i = 0; !d.loaded(); i++) {
      if (i === 30) return 'not-loaded';
      await d.sleep(100);
    }
    return 'ok';
  };

  // Windows can take a moment to bring Serato forward. Once it is, leaving it cancels everything.
  for (let i = 0; !d.inFront(); i++) {
    if (i === 90) return 'no-focus';
    if (i % 30 === 0) d.focus();
    await d.sleep(TICK);
  }
  // 'list' leaves the search box: only a song active in the list can be loaded, by key or by controller.
  if (job.again && right()) {
    if (!await press('find', 30) || !await press('list', 40)) return 'no-focus';
    if (right()) return finish();
  }
  await d.copy(job.text);
  if (!await press('find', 30) || !await press('all', 20)) return 'no-focus';
  changed();
  if (!await press('paste', 0)) return 'no-focus';
  // The old selection goes away when the results arrive, and often the new one comes by itself.
  await until(changed, SEARCH);
  await until(() => d.selection().length > 0, 60);
  if (!await press('list', 40)) return 'no-focus';

  // After a key that seemed to do nothing, Serato may only be late, so give it time to catch up before loading.
  let missed = false;
  const sure = async () => {
    if (!right()) return false;
    await d.sleep(missed ? MOVE : 40);
    return right();
  };
  if (await sure()) return finish();
  for (const [key, most] of /** @type {[Key,number][]} */ ([['down', 6], ['up', 12]])) {
    for (let i = 0, misses = 0; i < most && misses < 2; i++) {
      changed();
      if (!await press(key, 0)) return 'no-focus';
      // One key at a time: the next goes out only after Serato has shown what this one did.
      if (!await until(changed, MOVE)) { misses++; missed = true; }
      await until(() => d.selection().length > 0, 60);
      if (await sure()) return finish();
    }
  }
  return 'not-found';
}
