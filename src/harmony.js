/** Harmonic matching. Pure logic, used by the window and by the tests. */

/**
 * @typedef {{id:number,path:string,title:string,artist:string,n:number,l:'A'|'B',bpm:number,genres:string[],group:string}} Song `genres` starts with the main one
 * @typedef {{id:string,n:number,l:'A'|'B',label:string,shift:boolean}} Move
 * @typedef {{song:Song,tempo:number,times:number,semitones:number}} Match
 * @typedef {{range:number,halfDouble:boolean,genre:string}} Filters an empty genre means all
 */

const MINOR = ['Abm', 'Ebm', 'Bbm', 'Fm', 'Cm', 'Gm', 'Dm', 'Am', 'Em', 'Bm', 'F#m', 'C#m'];
const MAJOR = ['B', 'F#', 'C#', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E'];
/** Other spellings of the same key. @type {Record<string,string>} */
const SAME = { 'G#': 'Ab', 'D#': 'Eb', 'A#': 'Bb', Gb: 'F#', Db: 'C#', Cb: 'B' };

export const NO_CRATE = 'No crate';
/** For libraries without crates. */
const GENRES = ['Reggaeton', 'Latin', 'Hip hop', 'Electronic', 'Pop', 'Rock / alternative', 'R&B', 'Other'];
const GENRE_TESTS = [
  /reggaeton|реггетон/, /latin|латин/, /hip.?hop|\brap\b|хип/, /electr|электр|dance|танц|house|techno|техно/,
  /pop|поп/, /rock|altern|рок|альтерн/, /r&b/,
];

/** @param {string|null} text @returns {{n:number,l:'A'|'B'}|null} */
export function parseKey(text) {
  const t = (text ?? '').trim();
  const camelot = /^0?(1[0-2]|[1-9])([ABab])$/.exec(t);
  if (camelot) return { n: Number(camelot[1]), l: camelot[2].toUpperCase() === 'A' ? 'A' : 'B' };
  const m = /^([A-G][#b]?)(m?)$/.exec(t);
  if (!m) return null;
  const root = SAME[m[1]] ?? m[1];
  const i = m[2] ? MINOR.findIndex(k => k === root + 'm' || k === m[1] + 'm') : MAJOR.indexOf(root);
  return i < 0 ? null : { n: i + 1, l: m[2] ? 'A' : 'B' };
}

/** @param {string|null} text */
export function genreOf(text) {
  const i = GENRE_TESTS.findIndex(r => r.test((text ?? '').toLowerCase()));
  return GENRES[i < 0 ? GENRES.length - 1 : i];
}

/** Same title and main artist means the same song, even in two folders. @param {string} title @param {string} artist */
export const groupOf = (title, artist) =>
  `${title}|${artist.split(/[,/&]/)[0]}`.toLowerCase().replace(/\s+/g, ' ').trim();

/** Copies that sound alike: same song, key and tempo. Titles alone also match other versions. @param {Song} a @param {Song} b */
export const sameRecording = (a, b) => a.group === b.group && a.n === b.n && a.l === b.l && Math.abs(a.bpm - b.bpm) < 0.5;

/** @param {number} n */
const wrap = n => ((n - 1) % 12 + 12) % 12 + 1;

/** @param {{n:number,l:'A'|'B'}} key @returns {Move[]} */
export function movesFrom({ n, l }) {
  const flip = l === 'A' ? 'B' : 'A';
  return [
    { id: 'down', n: wrap(n - 1), l, label: 'Calmer', shift: false },
    { id: 'same', n, l, label: 'Same key', shift: false },
    { id: 'up', n: wrap(n + 1), l, label: 'Lifts', shift: false },
    { id: 'flip', n, l: flip, label: flip === 'B' ? 'Brighter' : 'Darker', shift: false },
    { id: 'jump', n: wrap(n + 2), l, label: 'Energy jump', shift: false },
    { id: 'shift', n, l, label: 'Shift key', shift: true },
  ];
}

/**
 * Semitones a song must move to reach a key. One semitone up is seven steps on the wheel.
 * @param {number} from @param {number} to
 */
export function semitoneTo(from, to) {
  if (wrap(from + 7) === to) return 1;
  if (wrap(from - 7) === to) return -1;
  return 0;
}

/** Tempo change, in percent, the next song needs. @param {number} current @param {number} bpm @param {boolean} halfDouble */
export function tempoTo(current, bpm, halfDouble) {
  let best = { tempo: (current / bpm - 1) * 100, times: 1 };
  if (halfDouble) for (const times of [2, 0.5]) {
    const tempo = (current / (bpm * times) - 1) * 100;
    if (Math.abs(tempo) < Math.abs(best.tempo)) best = { tempo, times };
  }
  return best;
}

/** @param {Song[]} songs @param {Song} current @param {Move} move @param {Filters} f @returns {Match[]} */
export function findMatches(songs, current, move, f) {
  /** @type {Match[]} */
  const found = [];
  for (const song of songs) {
    if (song.l !== move.l || song.group === current.group) continue;
    if (f.genre && !song.genres.includes(f.genre)) continue;
    const semitones = move.shift ? semitoneTo(song.n, move.n) : 0;
    if (move.shift ? !semitones : song.n !== move.n) continue;
    const t = tempoTo(current.bpm, song.bpm, f.halfDouble);
    if (Math.abs(t.tempo) <= f.range) found.push({ song, ...t, semitones });
  }
  found.sort((a, b) => Math.abs(a.tempo) - Math.abs(b.tempo) || a.song.title.localeCompare(b.song.title));
  const seen = new Set();
  return found.filter(m => !seen.has(m.song.group) && seen.add(m.song.group));
}

/**
 * Songs in every key that mixes as it is, closest tempo first. At the same tempo, the safer key wins.
 * Songs that need a key shift stay out: they clash until someone shifts them.
 * @param {Song[]} songs @param {Song} current @param {Filters} f @returns {Match[]}
 */
export function findInAllKeys(songs, current, f) {
  const safest = ['same', 'up', 'down', 'flip', 'jump'];
  const found = movesFrom(current).filter(m => !m.shift)
    .sort((a, b) => safest.indexOf(a.id) - safest.indexOf(b.id))
    .flatMap(m => findMatches(songs, current, m, f));
  // Sorting keeps the order of equals, so the safer key stays ahead. Tiny tempo differences do not count.
  const step = (/** @type {Match} */ m) => Math.round(Math.abs(m.tempo) * 10);
  found.sort((a, b) => step(a) - step(b));
  const seen = new Set();
  return found.filter(m => !seen.has(m.song.group) && seen.add(m.song.group));
}
