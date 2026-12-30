import { app, BrowserWindow, Menu, Tray, clipboard, ipcMain, nativeImage, screen } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { LogTail, readHistory, readLibrary, openSelection, pathId } from './serato.js';
import { keepClipboard } from './clipboard.js';
import { sameRecording } from './harmony.js';
import { searchText, sendToSerato } from './loader.js';
import { press } from './keyboard.js';
import { bringToFront, findSerato, glass, inFront, pin, round } from './serato-window.js';
import { Decks } from './decks.js';
import { place } from './place.js';

/** @typedef {import('./harmony.js').Song} Song */
const ROOT = path.join(import.meta.dirname, '..');
const DB = path.join(process.env.LOCALAPPDATA ?? '', 'Serato', 'Library', 'master.sqlite');
const LOGS = path.join(app.getPath('music'), '_Serato_', 'Logs');
const ICON = path.join(ROOT, 'assets', 'icon.png');

const tail = new LogTail(LOGS), decks = new Decks();
/** @type {Song[]} */ let songs = [];
/** @type {Map<string,Song>} */ let byPath = new Map();
let open = true, since = 0, pid = 0, libraryStamp = '', historyStamp = '', libraryAt = 0;
/** @type {BrowserWindow} */ let strip;
/** @type {BrowserWindow} */ let tab;
/** @type {Tray} */ let tray;
let lastLine = '';

/** @param {string} what @param {unknown} e */
const report = (what, e) => {
  const line = `${new Date().toISOString()} ${what} ${e instanceof Error ? e.message : e}`;
  if (line.slice(25) === lastLine) return;
  lastLine = line.slice(25);
  fs.appendFile(path.join(app.getPath('userData'), 'key-mixer.log'), line + '\n', () => {});
};
/** @param {string} from @param {import('./serato.js').DeckEvent} e */
const note = (from, e) => report('deck', `${e.deck} from ${from} after ${((Date.now() - e.at) / 1000).toFixed(1)}s: ${path.basename(e.path)}`);
const stamp = () => [DB, `${DB}-wal`].map(f => { try { const s = fs.statSync(f); return `${s.mtimeMs}:${s.size}`; } catch { return '-'; } }).join('|');

function sendDecks() {
  /** @param {1|2} d */
  const at = d => { const e = decks.on[d]; return e ? byPath.get(pathId(e.path))?.path ?? e.path : null; };
  strip.webContents.send('decks', { decks: { 1: at(1), 2: at(2) }, follow: decks.follow });
  const now = byPath.get(pathId(decks.on[decks.follow]?.path ?? ''));
  tab.webContents.send('tab', { key: now ? { n: now.n, l: now.l } : null, open });
}

function loadLibrary() {
  const s = stamp();
  if (s === libraryStamp) return;
  libraryAt = Date.now();
  try {
    songs = readLibrary(DB);
    byPath = new Map(songs.map(x => [pathId(x.path), x]));
    libraryStamp = s;
    strip.webContents.send('songs', songs);
  } catch (e) { report('library', e); }
}

function readDecks() {
  let changed = false;
  try {
    const found = tail.attach(pid);
    if (found) { decks.clear(); since = found.started; historyStamp = ''; changed = true; }
    for (const e of tail.read()) if (decks.apply(e)) { changed = true; note('log', e); }
  } catch (e) { report('log', e); }
  const s = stamp();
  if (since && s !== historyStamp) {
    try {
      for (const e of readHistory(DB, since)) if (decks.apply(e)) { changed = true; note('history', e); }
      historyStamp = s;
    } catch (e) { report('history', e); }
  }
  if (changed) { loadLibrary(); sendDecks(); }
  else if (Date.now() - libraryAt > 60_000 && s !== libraryStamp) { loadLibrary(); sendDecks(); }
}

const AWAY = -20_000;
/** The size each window was last rounded for. @type {WeakMap<BrowserWindow,string>} */
const shaped = new WeakMap();
/** @param {BrowserWindow} win */
const handle = win => Number(win.getNativeWindowHandle().readBigInt64LE());

/** @param {BrowserWindow} win @param {boolean} on @param {Electron.Rectangle} rect */
function put(win, on, rect) {
  // Put away means off every screen, not hidden: a hidden window comes back without mouse presses.
  if (!win.isVisible()) win.showInactive();
  const r = screen.dipToScreenRect(null, rect);
  const hwnd = handle(win), size = `${r.width}x${r.height}`;
  pin(hwnd, on ? r : { ...r, x: AWAY, y: AWAY });
  if (shaped.get(win) === size) return;
  shaped.set(win, size);
  round(hwnd, r.width, r.height, Math.round((win === tab ? 13 : 22) * r.width / rect.width));
}

let lastSeen = 0;
/** @type {ReturnType<typeof place>} */ let at = place({ x: 0, y: 0, width: 1920, height: 1080 });
function follow() {
  const s = findSerato(process.pid), now = Date.now();
  if (s?.visible) { lastSeen = now; at = place(screen.screenToDipRect(null, s.rect)); }
  // Menus and notifications take the front for a moment. Wait before hiding, so nothing flickers.
  const on = !!s && (s.visible || (!s.minimized && now - lastSeen < 600));
  put(tab, on, at.tab);
  put(strip, on && open, at.strip);
  if (search?.isVisible()) put(search, on && open, at.strip);
  if (s) pid = s.pid;
}

let queue = Promise.resolve(''), turn = 0, selected = 0;
/** One job at a time. A waiting selection gives way to newer clicks, but a load is never dropped. @param {string} p @param {1|2|null} deck @returns {Promise<string>} */
function send(p, deck) {
  const mine = ++turn;
  return queue = queue.then(() => (deck || mine === turn ? run(p, deck) : 'busy'));
}

/** Selects a song in Serato and loads it if a deck is given. @param {string} p @param {1|2|null} deck @returns {Promise<string>} */
async function run(p, deck) {
  const song = byPath.get(pathId(p)), serato = findSerato(process.pid);
  if (!song || !serato) return 'no-focus';
  let restore = async () => {};
  /** @type {ReturnType<typeof openSelection>|null} */ let selection = null;
  try {
    const list = selection = openSelection(DB);
    const started = Date.now(), text = searchText(song.title, song.artist);
    const copies = songs.filter(s => sameRecording(s, song)), paths = new Set(copies.map(s => pathId(s.path)));
    const again = selected === song.id;
    selected = 0;
    const result = await sendToSerato({
      focus: () => bringToFront(serato.hwnd), inFront: () => inFront(serato.hwnd),
      press: k => { if (k.startsWith('load')) report('load', `sent after ${Date.now() - started} ms`); press(k); },
      copy: async t => {
        try { restore = await keepClipboard(); } catch (e) { report('clipboard', e); }
        await clipboard.writeText(t);
      },
      selection: list.read,
      loaded: () => { readDecks(); return !!deck && decks.loadedSince(deck, started, x => paths.has(pathId(x))); },
      sleep: ms => new Promise(r => setTimeout(r, ms)),
    }, { text, deck, again, ids: new Set(copies.map(s => s.id)) });
    if (result === 'ok') selected = song.id;
    report('send', `${result} deck=${deck} ${Date.now() - started} ms search="${text}" wanted=${song.id}`);
    return result;
  } catch (e) { report('send', e); return 'error'; }
  finally {
    selection?.close();
    try { await restore(); } catch (e) { report('clipboard', e); }
  }
}

/** @type {BrowserWindow|null} */
let search = null;
/**
 * The search is its own window, the only one that takes the keyboard. Serato's shortcuts keep working
 * with the strip, and the strip never changes mode: after setFocusable, Windows swallows its clicks.
 * @param {1|2} deck
 */
function openSearch(deck) {
  closeSearch();
  const win = search = makeWindow('search.html', { focusable: true, hash: String(deck) });
  win.once('ready-to-show', () => { if (search !== win) return; win.show(); follow(); win.focus(); win.webContents.focus(); });
  win.on('blur', () => { if (search === win) closeSearch(); });
}

/** Gives the keyboard back to Serato. Otherwise Windows hands it to the desktop. */
function closeSearch() {
  const win = search;
  if (!win) return;
  search = null;
  const serato = inFront(handle(win)) ? findSerato(process.pid) : null;
  if (serato && !serato.minimized) bringToFront(serato.hwnd);
  win.destroy();
}

function toggle() { open = !open; if (!open) closeSearch(); follow(); sendDecks(); }

/** @param {string} page @param {{focusable?:boolean,hash?:string}} [options] */
function makeWindow(page, { focusable = false, hash = '' } = {}) {
  const win = new BrowserWindow({
    show: false, frame: false, resizable: false, minimizable: false, maximizable: false, skipTaskbar: true,
    focusable, hasShadow: false, thickFrame: false, minWidth: 1, minHeight: 1, width: 156, height: 26,
    transparent: true, backgroundColor: '#00000000', icon: ICON,
    webPreferences: { preload: path.join(ROOT, 'src', 'preload.cjs'), backgroundThrottling: false },
  });
  if (!glass(handle(win))) report('glass', 'Windows refused the blur');
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.loadFile(path.join(ROOT, 'ui', page), { hash });
  return win;
}

// Chromium pauses windows it thinks are covered, and they come back without mouse presses.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(() => {
  strip = makeWindow('strip.html');
  tab = makeWindow('tab.html');
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }));
  tray.setToolTip('Key Mixer: shows up when Serato DJ Pro is open');
  tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Show or hide the strip', click: toggle }, { label: 'Quit Key Mixer', click: () => app.quit() }]));

  ipcMain.on('ready', e => { e.sender.send('songs', songs); sendDecks(); });
  ipcMain.on('toggle', toggle);
  ipcMain.on('follow', (_e, d) => { decks.follow = d === 2 ? 2 : 1; sendDecks(); });
  ipcMain.on('search', (_e, d) => openSearch(d === 2 ? 2 : 1));
  ipcMain.on('search-done', (_e, d, p) => {
    closeSearch();
    if (p && byPath.has(pathId(String(p)))) { decks.setByHand(d === 2 ? 2 : 1, String(p), Date.now()); sendDecks(); }
  });
  ipcMain.handle('send', (_e, p, d) => send(String(p), d === 1 || d === 2 ? d : null));
  ipcMain.on('drag', (e, p) => {
    const s = byPath.get(pathId(String(p)));
    if (s && fs.existsSync(s.path)) e.sender.startDrag({ file: path.normalize(s.path), icon: nativeImage.createFromPath(ICON).resize({ width: 32, height: 32 }) });
    else e.sender.send('hint', 'Windows cannot find that file. It may have been moved.');
  });

  loadLibrary();
  setInterval(follow, 200);
  setInterval(() => { if (pid) readDecks(); }, 500);
});
app.on('window-all-closed', () => app.quit());
