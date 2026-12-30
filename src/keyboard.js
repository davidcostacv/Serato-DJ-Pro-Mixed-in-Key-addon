/** Sends Serato's shortcuts, and only while Serato is the window in front. */
import koffi from 'koffi';
/** @typedef {import('./loader.js').Key} Key */

const user32 = koffi.load('user32.dll');
koffi.struct('KEYBDINPUT', { vk: 'uint16_t', scan: 'uint16_t', flags: 'uint32_t', time: 'uint32_t', extra: 'uintptr_t' });
koffi.struct('KEYINPUT', { type: 'uint32_t', ki: 'KEYBDINPUT', pad: koffi.array('uint8_t', 8) });
const SendInput = user32.func('uint32_t SendInput(uint32_t, KEYINPUT*, int)');
const SIZE = koffi.sizeof('KEYINPUT');

const CTRL = 0x11, SHIFT = 0x10, EXTENDED = 1, UP = 2;
/** @type {Record<Key,[number,number][]>} virtual key and flags */
export const KEYS = {
  find: [[CTRL, 0], [0x46, 0]], all: [[CTRL, 0], [0x41, 0]], paste: [[CTRL, 0], [0x56, 0]],
  list: [[0x09, 0]], down: [[0x28, EXTENDED]], up: [[0x26, EXTENDED]],
  load1: [[SHIFT, 0], [0x25, EXTENDED]], load2: [[SHIFT, 0], [0x27, EXTENDED]],
};
export const inputSize = SIZE;

/** @param {Key} name */
export function press(name) {
  /** @param {[number,number]} k @param {number} extra */
  const event = ([vk, flags], extra) => ({ type: 1, ki: { vk, scan: 0, flags: flags | extra, time: 0, extra: 0 }, pad: Array(8).fill(0) });
  const chord = KEYS[name];
  const events = [...chord.map(k => event(k, 0)), ...chord.toReversed().map(k => event(k, UP))];
  if (SendInput(events.length, events, SIZE) !== events.length) throw new Error(`Windows blocked the shortcut ${name}`);
}
