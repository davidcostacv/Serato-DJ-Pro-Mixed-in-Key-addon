/** Everything read from Serato. Read-only: this file never writes to Serato's data. */
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { parseKey, genreOf, groupOf, NO_CRATE } from './harmony.js';

/** @typedef {import('./harmony.js').Song} Song */
/** @typedef {{deck:1|2,path:string,at:number}} DeckEvent `at` is in milliseconds */

/** One spelling per file, so log and database paths compare equal. @param {string} p */
export const pathId = p => p.replace(/\\/g, '/').normalize('NFC').toLowerCase();

/** Decks 3 and 4 sit on the left and right side. @param {number} d @returns {1|2} */
const side = d => (d % 2 ? 1 : 2);

/** @param {string} file @template T @param {(db:DatabaseSync)=>T} fn @returns {T} */
function withDb(file, fn) {
  const db = new DatabaseSync(file, { readOnly: true, timeout: 500 });
  try { return fn(db); } finally { db.close(); }
}

/** Drive root of each connected Serato library. @param {DatabaseSync} db */
function driveRoots(db) {
  /** @type {Map<number,string>} */
  const roots = new Map();
  for (const r of db.prepare('select location_id, database_uri from connection').all()) {
    const uri = String(r.database_uri).replace(/\\/g, '/');
    const external = /^([A-Za-z]:\/)_Serato_\//.exec(uri);
    if (external) roots.set(Number(r.location_id), external[1]);
    else if (/\/Library\/root\.sqlite$/i.test(uri)) roots.set(Number(r.location_id), uri.slice(0, 3));
  }
  return roots;
}

/**
 * The crates each song is in. DJs sort crates by genre, and the genre tag inside a file is often wrong.
 * @param {DatabaseSync} db @returns {Map<number,string[]>}
 */
function cratesOf(db) {
  /** @type {Map<number,string[]>} */
  const crates = new Map();
  if (!db.prepare("select 1 from sqlite_master where name = 'container_asset'").get()) return crates;
  const rows = db.prepare(`with recursive crate(id, name) as (
      select id, name from container where parent_id = (select id from container where name = 'Serato Library root')
      union select c.id, c.name from container c join crate on c.parent_id = crate.id)
    select distinct ca.asset_id as song, crate.name as name from crate
      join location_container lc on lc.container_id = crate.id
      join container_asset ca on ca.location_container_id = lc.id order by crate.id`).all();
  for (const r of rows) {
    const names = crates.get(Number(r.song)) ?? [];
    if (!names.includes(String(r.name))) names.push(String(r.name));
    crates.set(Number(r.song), names);
  }
  return crates;
}

/** The crate named like the song's folder goes first. Tags are only for libraries without crates. @param {string[]} crates @param {string} folder @param {string|null} tag @param {boolean} sorted does this library have crates? */
function genresFor(crates, folder, tag, sorted) {
  if (!crates.length) return [sorted ? NO_CRATE : genreOf(tag)];
  return crates.includes(folder) ? [folder, ...crates.filter(c => c !== folder)] : crates;
}

/** Songs with key and BPM on drives that are connected. @param {string} file @returns {Song[]} */
export function readLibrary(file) {
  return withDb(file, db => {
    const roots = driveRoots(db), crates = cratesOf(db);
    /** @type {Song[]} */
    const songs = [];
    const rows = db.prepare(`select id, location_id, portable_id, file_name, name, artist, key, bpm, genre
      from asset where type = 'audio' and is_missing = 0 and bpm > 0`).all();
    for (const r of rows) {
      const root = roots.get(Number(r.location_id));
      const key = parseKey(/** @type {string|null} */ (r.key));
      if (!root || !key) continue;
      const title = String(r.name ?? '').trim() || path.parse(String(r.file_name)).name;
      const artist = String(r.artist ?? '').trim();
      songs.push({
        id: Number(r.id), path: root + r.portable_id, title, artist, ...key, bpm: Number(r.bpm),
        genres: genresFor(crates.get(Number(r.id)) ?? [], path.posix.basename(path.posix.dirname(String(r.portable_id))), /** @type {string|null} */ (r.genre), crates.size > 0),
        group: groupOf(title, artist),
      });
    }
    return songs;
  });
}

/** Songs still marked as playing since Serato opened. @param {string} file @param {number} since @returns {DeckEvent[]} */
export function readHistory(file, since) {
  return withDb(file, db => {
    const roots = driveRoots(db);
    return db.prepare(`select deck, location_id, portable_id, start_time from history_entry
      where start_time >= ? and end_time = -1 order by start_time`).all(Math.floor(since / 1000))
      .filter(r => roots.has(Number(r.location_id)) && Number(r.deck) > 0)
      .map(r => ({
        deck: side(Number(r.deck)), at: Number(r.start_time) * 1000,
        path: `${roots.get(Number(r.location_id))}${r.portable_id}`,
      }));
  });
}

/** Reads the song selected in each list Serato has open. Stays open to be fast, so close it after each job. @param {string} file */
export function openSelection(file) {
  const db = new DatabaseSync(file, { readOnly: true, timeout: 500 });
  const query = db.prepare(`select s.assetlist_id as list, s.asset_id as asset from selection_asset s
    join assetlist_context c on c.id = s.assetlist_id where c.is_active = 1`);
  return { read: () => query.all().map(r => ({ list: Number(r.list), asset: Number(r.asset) })), close: () => db.close() };
}

const LOG_LINE = /^\w(\d{4})(\d\d)(\d\d) (\d\d):(\d\d):(\d\d)\.(\d{3})\d*.*?'cache:\/\/(.+):deck_(\d)_\w+\?/;

/** @param {string} line @returns {DeckEvent|null} */
export function parseLogLine(line) {
  const m = LOG_LINE.exec(line);
  if (!m) return null;
  const [y, mo, d, h, mi, s, ms] = m.slice(1, 8).map(Number);
  return { deck: side(Number(m[9]) + 1), path: m[8], at: new Date(y, mo - 1, d, h, mi, s, ms).getTime() };
}

/** Follows the log of the Serato that is open now. */
export class LogTail {
  /** @param {string} dir */
  constructor(dir) { this.dir = dir; this.file = ''; this.offset = 0; this.rest = Buffer.alloc(0); }

  /** @param {number} pid @returns {{started:number}|null} the time Serato opened, when its log is first found */
  attach(pid) {
    const name = fs.readdirSync(this.dir).filter(f => f.endsWith(`.${pid}.log`)).sort().at(-1);
    const file = name ? path.join(this.dir, name) : '';
    if (!name || file === this.file) return null;
    Object.assign(this, { file, offset: 0, rest: Buffer.alloc(0) });
    const m = /^(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)/.exec(name);
    const [y, mo, d, h, mi, s] = (m ?? []).slice(1).map(Number);
    return { started: m ? new Date(y, mo - 1, d, h, mi, s).getTime() : fs.statSync(file).birthtimeMs };
  }

  /** @returns {DeckEvent[]} events added since the last call */
  read() {
    if (!this.file) return [];
    const fd = fs.openSync(this.file, 'r');
    try {
      const size = fs.fstatSync(fd).size;
      if (size <= this.offset) return [];
      const chunk = Buffer.alloc(size - this.offset);
      const got = fs.readSync(fd, chunk, 0, chunk.length, this.offset);
      this.offset += got;
      const all = Buffer.concat([this.rest, chunk.subarray(0, got)]);
      const cut = all.lastIndexOf(10) + 1;
      this.rest = all.subarray(cut);
      return all.toString('utf8', 0, cut).split('\n').map(parseLogLine).filter(e => e !== null);
    } finally { fs.closeSync(fd); }
  }
}
