/** Finds Serato's window, and keeps our own windows above it. It never moves, clicks or types in Serato. */
import koffi from 'koffi';

const user32 = koffi.load('user32.dll'), kernel32 = koffi.load('kernel32.dll');
koffi.struct('RECT', { left: 'long', top: 'long', right: 'long', bottom: 'long' });
const FindWindowExW = user32.func('intptr_t FindWindowExW(intptr_t, intptr_t, str16, str16)');
const GetWindowThreadProcessId = user32.func('uint32_t GetWindowThreadProcessId(intptr_t, _Out_ uint32_t*)');
const GetForegroundWindow = user32.func('intptr_t GetForegroundWindow()');
const GetWindowRect = user32.func('bool GetWindowRect(intptr_t, _Out_ RECT*)');
const IsIconic = user32.func('bool IsIconic(intptr_t)');
const GetWindowLongW = user32.func('int32_t GetWindowLongW(intptr_t, int)');
const SetWindowPos = user32.func('bool SetWindowPos(intptr_t, intptr_t, int, int, int, int, uint32_t)');
const MonitorFromWindow = user32.func('intptr_t MonitorFromWindow(intptr_t, uint32_t)');
const OpenProcess = kernel32.func('intptr_t OpenProcess(uint32_t, bool, uint32_t)');
const CloseHandle = kernel32.func('bool CloseHandle(intptr_t)');
const QueryFullProcessImageNameW = kernel32.func('bool QueryFullProcessImageNameW(intptr_t, uint32_t, _Out_ uint16_t*, _Inout_ uint32_t*)');

/** @param {number} hwnd */
function pidOf(hwnd) {
  const out = [0];
  GetWindowThreadProcessId(hwnd, out);
  return out[0];
}

const SetForegroundWindow = user32.func('bool SetForegroundWindow(intptr_t)');
/** @param {number} hwnd */
export const bringToFront = hwnd => { SetForegroundWindow(hwnd); };
/** @param {number} hwnd */
export const inFront = hwnd => Number(GetForegroundWindow()) === hwnd;

/** @typedef {{x:number,y:number,width:number,height:number}} Rect */

/** @param {number} hwnd @returns {Rect & {topmost:boolean}} */
export function windowState(hwnd) {
  const r = { left: 0, top: 0, right: 0, bottom: 0 };
  GetWindowRect(hwnd, r);
  return { x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top, topmost: (GetWindowLongW(hwnd, -20) & 8) !== 0 };
}

/**
 * Puts one of our windows on top at an exact place, in screen pixels. Electron cannot do this:
 * its always-on-top goes under the taskbar, which Serato covers, and Windows enforces a minimum height.
 * @param {number} hwnd @param {Rect} r @returns {boolean} true if it had to be fixed
 */
export function pin(hwnd, r) {
  const s = windowState(hwnd);
  if (s.topmost && s.x === r.x && s.y === r.y && s.width === r.width && s.height === r.height) return false;
  SetWindowPos(hwnd, -1, r.x, r.y, r.width, r.height, 0x0010 | 0x0400); // NOACTIVATE | NOSENDCHANGING
  return true;
}

koffi.struct('ACCENT', { state: 'uint32_t', flags: 'uint32_t', tint: 'uint32_t', animation: 'uint32_t' });
koffi.struct('COMPOSITION', { attribute: 'uint32_t', data: 'ACCENT*', size: 'size_t' });
const SetWindowCompositionAttribute = user32.func('bool SetWindowCompositionAttribute(intptr_t, COMPOSITION*)');
const SetWindowRgn = user32.func('int SetWindowRgn(intptr_t, intptr_t, bool)');
const CreateRoundRectRgn = koffi.load('gdi32.dll').func('intptr_t CreateRoundRectRgn(int, int, int, int, int, int)');

/**
 * Blurs what is behind one of our windows. Windows does it on the graphics card. Electron's own
 * acrylic turns solid when a window is not focused, and the strip never is.
 * @param {number} hwnd
 */
export const glass = hwnd => SetWindowCompositionAttribute(hwnd, { attribute: 19, data: { state: 3, flags: 0, tint: 0, animation: 0 }, size: 16 });
/** Rounds a window, because the blur fills its whole rectangle. @param {number} hwnd @param {number} width @param {number} height @param {number} radius in screen pixels */
export const round = (hwnd, width, height, radius) => { SetWindowRgn(hwnd, CreateRoundRectRgn(0, 0, width + 1, height + 1, radius * 2, radius * 2), true); };

/** @type {Map<number,boolean>} */
const known = new Map();
/** @param {number} pid */
function isSerato(pid) {
  const cached = known.get(pid);
  if (cached !== undefined) return cached;
  const h = OpenProcess(0x1000, false, pid);
  if (!h) return false;
  const buf = new Uint16Array(1024), len = [1024];
  const ok = QueryFullProcessImageNameW(h, 0, buf, len);
  CloseHandle(h);
  const name = ok ? String.fromCharCode(...buf.subarray(0, len[0])) : '';
  const yes = /\\Serato DJ Pro\.exe$/i.test(name);
  known.set(pid, yes);
  return yes;
}

/**
 * @param {number} ownPid
 * @returns {{hwnd:number,pid:number,minimized:boolean,visible:boolean,rect:{x:number,y:number,width:number,height:number}}|null}
 */
export function findSerato(ownPid) {
  for (let h = 0, i = 0; i < 20; i++) {
    h = Number(FindWindowExW(0, h, null, 'Serato DJ Pro'));
    if (!h) break;
    const pid = pidOf(h);
    if (!isSerato(pid)) continue;
    const r = { left: 0, top: 0, right: 0, bottom: 0 };
    GetWindowRect(h, r);
    const front = Number(GetForegroundWindow()), frontPid = front ? pidOf(front) : 0;
    const uncovered = frontPid === pid || frontPid === ownPid || !front
      || Number(MonitorFromWindow(front, 2)) !== Number(MonitorFromWindow(h, 2));
    return {
      hwnd: h, pid, minimized: IsIconic(h), visible: !IsIconic(h) && uncovered,
      rect: { x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top },
    };
  }
  known.clear();
  return null;
}
