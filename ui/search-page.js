import { bpm, esc } from './strip.js';
import { keyStyle } from './keys.js';
/** @typedef {import('../src/harmony.js').Song} Song */
const api = /** @type {any} */ (window).keymix;
const deck = location.hash === '#2' ? 2 : 1;
const root = /** @type {HTMLElement} */ (document.getElementById('search'));
root.innerHTML = `<button class="back" data-back>‹ Back</button><input placeholder="Song on deck ${deck}" aria-label="Search your library"><div class="list"></div>`;
const input = /** @type {HTMLInputElement} */ (root.querySelector('input')), list = /** @type {HTMLElement} */ (root.querySelector('.list'));
/** @type {{song:Song,text:string}[]} */
let songs = [];
/** @param {string} s */
const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function draw() {
  const words = fold(input.value).split(/\s+/).filter(Boolean);
  const hits = words.length ? songs.filter(s => words.every(w => s.text.includes(w))).slice(0, 60) : [];
  list.innerHTML = hits.map(({ song: s }) => `<button class="row" data-path="${esc(s.path)}"><span class="bpm n">${bpm(s.bpm)}</span><span class="cut"><div class="cut">${esc(s.title)}</div><div class="cut mute">${esc(s.artist)}</div></span><span class="n key" style="${keyStyle(s)}">${s.n + s.l}</span></button>`).join('')
    || `<p class="empty">${words.length ? 'No song with that name.' : 'Type a song or artist.'}</p>`;
}
input.addEventListener('input', draw);
root.addEventListener('click', e => {
  const el = /** @type {HTMLElement} */ (e.target).closest('button');
  if (el) api.searchDone(deck, el.dataset.path ?? null);
});
addEventListener('keydown', e => { if (e.key === 'Escape') api.searchDone(deck, null); });
api.on('songs', (/** @type {Song[]} */ all) => { songs = all.map(song => ({ song, text: fold(`${song.title} ${song.artist}`) })); draw(); });
draw();
input.focus();
api.ready();
