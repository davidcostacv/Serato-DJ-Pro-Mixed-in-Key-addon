import { createStrip } from './strip.js';
const api = /** @type {any} */ (window).keymix;
const root = /** @type {HTMLElement} */ (document.getElementById('strip'));
const strip = createStrip(root, {
  follow: api.follow, search: api.search, send: api.send,
  drag(path, e) { e.preventDefault(); api.drag(path); },
});
api.on('songs', strip.setSongs);
api.on('decks', strip.setDecks);
api.on('hint', strip.setHint);
api.ready();
