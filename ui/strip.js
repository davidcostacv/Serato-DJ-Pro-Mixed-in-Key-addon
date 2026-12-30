import { movesFrom, findMatches, findInAllKeys, NO_CRATE } from '../src/harmony.js';
import { keyStyle } from './keys.js';

/**
 * @typedef {import('../src/harmony.js').Song} Song
 * @typedef {{decks:{1:string|null,2:string|null},follow:1|2}} DeckState paths per deck
 * @typedef {{follow(deck:1|2):void,search(deck:1|2):void,drag(path:string,e:DragEvent):void,send(path:string,deck:1|2|null):Promise<string>}} Bridge
 */

/** @param {unknown} s */
export const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
/** @param {number} b */
export const bpm = b => String(+b.toFixed(1));
/** @param {number} p */
const percent = p => (Math.abs(p) < 0.05 ? '0%' : `${p > 0 ? '+' : '−'}${Math.abs(p).toFixed(1)}%`);
const LENS = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 4 4"/></svg>';
const CROSS = '<svg width="8" height="8" viewBox="0 0 8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m1 1 6 6m0-6-6 6"/></svg>';
const LIMIT = 150, ANY = 9999;
const HINT = 'Load on deck 1 or 2, or click a song to find it in Serato.';
/** @type {Record<string,string>} */
const FAILED = { 'not-loaded': 'Serato did not load it. It may be locking a deck that is playing.', 'not-found': 'Serato did not show that song. Nothing was loaded.', 'no-focus': 'Serato was not in front. Try again.', busy: 'Still working on the last song.', error: 'Something failed. Nothing was loaded.' };

/** @param {HTMLElement} root @param {Bridge} bridge */
export function createStrip(root, bridge) {
  /** @type {Song[]} */ let songs = [];
  /** @type {Map<string,Song>} */ let byPath = new Map();
  /** @type {DeckState} */ let deck = { decks: { 1: null, 2: null }, follow: 1 };
  const f = { range: 4, halfDouble: true, genre: '' };
  /** @type {string[]} */ let genres = [];
  let move = 'same', view = 'list', hint = HINT, chosen = '', sure = '', turn = 0;

  /** Serato does not say which deck is playing, so any deck with a song may be. @param {1|2} d */
  const mayPlay = d => !!deck.decks[d];
  /** @param {1|2} d */
  const songOn = d => byPath.get((deck.decks[d] ?? '').toLowerCase()) ?? null;
  /** @param {string} act @param {boolean|null} on @param {string} html @param {string} [extra] */
  const btn = (act, on, html, extra = '') =>
    `<button data-act="${esc(act)}" ${on === null ? '' : `aria-pressed="${on}"`} ${extra}>${html}</button>`;

  /** @param {1|2} d */
  function deckRow(d) {
    const s = songOn(d), known = deck.decks[d];
    const name = s ? `<div class="cut">${esc(s.title)}</div><div class="cut mute">${esc(s.artist)}</div>`
      : `<div class="mute">${known ? 'This song has no key or BPM in Serato' : 'No song yet'}</div>`;
    return `<div class="deck">${btn(`follow:${d}`, deck.follow === d, `<span class="num n">${d}</span><span class="cut">${name}</span><span class="n right">${s ? bpm(s.bpm) : ''}</span><span class="n right key" style="${s ? keyStyle(s) : ''}">${s ? s.n + s.l : ''}</span>`, `class="pick" title="Match songs to deck ${d}"`)}${btn(`find:${d}`, null, LENS, `class="find" title="Choose the song on deck ${d}" aria-label="Choose the song on deck ${d}"`)}</div>`;
  }
  /** @param {import('../src/harmony.js').Match} m */
  function row(m) {
    const notes = [m.semitones ? `${m.semitones > 0 ? '+1' : '−1'} semitone` : '', m.times === 2 ? 'double time' : m.times === 0.5 ? 'half time' : ''].filter(Boolean);
    const { path } = m.song;
    return `<div class="row${chosen === path ? ' chosen' : ''}" draggable="true" data-path="${esc(path)}">${btn(`select:${path}`, null, `<span class="bpm n">${bpm(m.song.bpm)}</span><span class="cut"><div class="cut">${esc(m.song.title)}</div><div class="cut mute">${esc([...notes, m.song.artist || 'Unknown artist'].join(' · '))}</div>${f.genre ? '' : `<div class="cut tag">${esc(m.song.genres[0])}</div>`}</span><span class="n fit">${move === 'all' || m.semitones ? `<b style="${keyStyle(m.song)}">${m.song.n + m.song.l}</b>` : ''}<span class="mute">${percent(m.tempo)}</span></span>`,
      `class="pick" title="${esc(`${m.song.title} – ${m.song.artist}`)}"`)}${loadCell(path)}</div>`;
  }
  /** @param {string} path */
  function loadCell(path) {
    const d = sure.endsWith(`:${path}`) ? sure[0] : '';
    if (d) return `<div class="load">${btn(`load${d}:${path}`, null, `Replace<br>deck ${d}?`, 'class="sure"')}</div>`;
    return `<div class="load">${[1, 2].map(n => btn(`load${n}:${path}`, null, String(n), `class="n" title="Load on deck ${n}" aria-label="Load on deck ${n}"`)).join('')}</div>`;
  }
  /** All, the genre of the song on the deck, the chosen one, and the full list. @param {Song} cur */
  function genreBar(cur) {
    const own = cur.genres[0], names = f.genre && f.genre !== own ? [own, f.genre] : [own];
    return `<div class="genres">${btn('genre:', !f.genre, 'All')}${names.map(g => `<span class="chip">${btn(`genre:${g}`, f.genre === g, esc(g), `class="cut" title="${esc(`Only songs in ${g}`)}"`)}${f.genre === g ? btn('genre:', null, CROSS, 'class="clear" title="Remove this filter" aria-label="Remove this filter"') : ''}</span>`).join('')}${btn('genres', null, 'Genres ›', 'class="more"')}</div>`;
  }
  /** Songs for the chosen key button. @param {Song} cur @param {import('../src/harmony.js').Filters} filters */
  const matches = (cur, filters) => (move === 'all' ? findInAllKeys(songs, cur, filters)
    : findMatches(songs, cur, movesFrom(cur).find(m => m.id === move) ?? movesFrom(cur)[1], filters));
  function listView() {
    const cur = songOn(deck.follow);
    if (!cur) return `<div class="list"><p class="empty">Play a song in Serato and its matches show up here. You can also choose one with the magnifier.</p></div>`;
    const moves = movesFrom(cur), found = matches(cur, f);
    const rest = f.range === ANY ? 0 : matches(cur, { ...f, range: ANY }).length - found.length;
    return `<div class="moves">${btn('move:all', move === 'all', `<b>All keys</b><span class="n mute">${findInAllKeys(songs, cur, f).length}</span><i class="mute">Closest BPM first</i>`, 'class="every" title="Every key that mixes with this song"')}${moves.map(m => btn(`move:${m.id}`, move === m.id, `<b>${m.shift ? '±1' : m.n + m.l}</b><span class="n mute">${findMatches(songs, cur, m, f).length}</span><i class="mute">${m.label}</i>`, `style="${keyStyle(m)}"`)).join('')}</div>
      <div class="filters"><div class="range">${[2, 4, 8, ANY].map(r => btn(`range:${r}`, f.range === r, r === ANY ? 'Any BPM' : `±${r}%`, 'class="n" title="How far the tempo can be"')).join('')}</div>${btn('half', f.halfDouble, '½ 2×', 'title="Include half time and double time"')}</div>${genreBar(cur)}
      <div class="list">${found.slice(0, LIMIT).map(row).join('') || '<p class="empty">No songs here. Try a wider BPM range or another genre.</p>'}${found.length > LIMIT ? `<p class="empty">Closest ${LIMIT} of ${found.length}.</p>` : ''}${rest > 0 ? btn(`range:${ANY}`, null, `Show ${rest} more with a bigger tempo change`, 'class="wider"') : ''}</div>`;
  }
  function genreView() {
    const cur = songOn(deck.follow), m = cur && (movesFrom(cur).find(x => x.id === move) ?? movesFrom(cur)[1]);
    /** @param {string} genre */
    const count = genre => (cur ? matches(cur, { ...f, genre }).length : 0);
    const title = move === 'all' ? 'Songs that fit in all keys' : m ? `Songs that fit in ${m.shift ? '±1 semitone' : m.n + m.l}` : 'Genres';
    return `<div class="head">${btn('back', null, '‹ Back', 'class="back"')}<span class="mute">${title}</span></div><div class="list">${['', ...genres].map(g => btn(`genre:${g}`, f.genre === g, `<span class="cut">${esc(g || 'All genres')}</span><span class="n mute">${count(g)}</span>`, 'class="row big"')).join('')}</div>`;
  }
  function render(keep = false) {
    const top = keep ? root.querySelector('.list')?.scrollTop ?? 0 : 0;
    root.innerHTML = `${deckRow(1)}${deckRow(2)}${view === 'list' ? listView() : genreView()}<div class="foot cut" role="status">${esc(hint)}</div>`;
    const list = root.querySelector('.list');
    if (list) list.scrollTop = top;
  }
  /** @param {string} path @param {1|2|null} to */
  async function send(path, to) {
    const mine = ++turn;
    const title = byPath.get(path.toLowerCase())?.title ?? '';
    sure = ''; chosen = path; hint = `Looking for “${title}” in Serato…`;
    render(true);
    const r = await bridge.send(path, to);
    if (mine !== turn) return;
    hint = r === 'ok' ? (to ? `“${title}” is on deck ${to}.` : `“${title}” is selected. Load it from here or your controller.`) : FAILED[r] ?? FAILED.error;
    if (r !== 'ok') chosen = '';
    render(true);
  }
  root.addEventListener('click', e => {
    const el = /** @type {HTMLElement} */ (e.target).closest('[data-act]');
    if (!el) return;
    const act = /** @type {HTMLElement} */ (el).dataset.act ?? '', cut = act.indexOf(':');
    const name = cut < 0 ? act : act.slice(0, cut), arg = act.slice(cut + 1);
    const d = arg === '2' ? 2 : 1;
    if (name === 'follow') { view = 'list'; bridge.follow(d); return render(); }
    if (name === 'find') return bridge.search(d);
    if (name === 'select') { send(arg, null); return; }
    if (name === 'load1' || name === 'load2') {
      // The red button appears under the pointer, so a double click must not press it.
      if (e.detail > 1) return;
      const to = name === 'load1' ? 1 : 2, id = `${to}:${arg}`;
      if (mayPlay(to) && sure !== id) {
        sure = id; hint = `Deck ${to} may be playing. Press again to replace it.`; render(true);
        // Serato takes half a second to find a song, so find it while the question is on screen.
        turn++;
        bridge.send(arg, null);
        return;
      }
      send(arg, to);
      return;
    }
    sure = '';
    if (name === 'move') move = arg;
    if (name === 'range') f.range = Number(arg);
    if (name === 'half') f.halfDouble = !f.halfDouble;
    if (name === 'genres') view = 'genres';
    if (name === 'genre') { f.genre = arg; view = 'list'; }
    if (name === 'back') view = 'list';
    render();
  });
  root.addEventListener('dragstart', e => {
    const p = /** @type {HTMLElement} */ (e.target).dataset?.path;
    if (p) bridge.drag(p, e);
  });
  render();
  return {
    /** @param {Song[]} list */
    setSongs(list) {
      songs = list; genres = [...new Set(list.flatMap(s => s.genres))].sort((a, b) => Number(a === NO_CRATE) - Number(b === NO_CRATE) || a.localeCompare(b));
      if (!genres.includes(f.genre)) f.genre = '';
      byPath = new Map(list.map(s => [s.path.toLowerCase(), s])); render(true); },
    /** @param {DeckState} d */
    setDecks(d) {
      const same = songOn(deck.follow)?.path === byPath.get((d.decks[d.follow] ?? '').toLowerCase())?.path;
      deck = d;
      // A load started here keeps its own message.
      if (!same && chosen !== d.decks[d.follow]) { hint = HINT; chosen = ''; sure = ''; }
      if (view !== 'genres') render(same);
    },
    /** @param {string} text */
    setHint(text) { hint = text; render(true); },
    current: () => songOn(deck.follow),
  };
}

/** @param {HTMLElement} el @param {{n:number,l:string}|null} key @param {boolean} open */
export function drawTab(el, key, open) {
  el.setAttribute('aria-expanded', String(open));
  el.innerHTML = `<b style="${key ? keyStyle(key) : ''}">${key ? key.n + key.l : '–'}</b>Mix in key<svg viewBox="0 0 10 6" fill="none" stroke="currentColor" stroke-width="1.6"><path d="m1 5 4-4 4 4"/></svg>`;
}
