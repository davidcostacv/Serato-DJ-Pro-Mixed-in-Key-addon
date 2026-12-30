import test from 'node:test';
import assert from 'node:assert/strict';
import { place } from '../src/place.js';
test('sits bottom right of a maximized Serato, under its toolbar', () => {
  const { tab, strip } = place({ x: -1, y: -1, width: 1922, height: 1082 });
  assert.equal(strip.x + strip.width <= 1920 && tab.x + tab.width <= 1920, true);
  assert.equal(strip.y, 430);
  assert.equal(strip.y + strip.height <= tab.y, true);
});
test('stays inside a small Serato window on the second screen', () => {
  const s = { x: -1920, y: 0, width: 1100, height: 700 }, { strip } = place(s);
  assert.equal(strip.x >= s.x && strip.y >= s.y, true);
});
