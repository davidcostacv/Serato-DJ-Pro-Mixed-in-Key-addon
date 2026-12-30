import test from 'node:test';
import assert from 'node:assert/strict';
import { parseKey, movesFrom, semitoneTo, tempoTo, findMatches, groupOf, genreOf, sameRecording, findInAllKeys } from '../src/harmony.js';

/** @param {string} key @param {number} bpm @param {string} [title] @param {string} [artist] */
const song = (key, bpm, title = key + bpm, artist = 'X') => ({
  id: 1, path: `D:/${title}.mp3`, title, artist, bpm, genres: ['House'], group: groupOf(title, artist),
  .../** @type {{n:number,l:'A'|'B'}} */ (parseKey(key)),
});
const all = { range: 4, halfDouble: true, genre: '' };
/** @param {string} id @param {ReturnType<typeof song>} cur */
const move = (id, cur) => /** @type {import('../src/harmony.js').Move} */ (movesFrom(cur).find(m => m.id === id));

test('reads the keys Serato writes', () => {
  assert.deepEqual(parseKey('Fm'), { n: 4, l: 'A' });
  assert.deepEqual(parseKey('C#m'), { n: 12, l: 'A' });
  assert.deepEqual(parseKey('G#m'), { n: 1, l: 'A' });
  assert.deepEqual(parseKey('Db'), { n: 3, l: 'B' });
  assert.deepEqual(parseKey('08A'), { n: 8, l: 'A' });
  assert.equal(parseKey(''), null);
  assert.equal(parseKey(null), null);
});
test('4A offers 3A, 4A, 5A, 4B, 6A', () => {
  assert.deepEqual(movesFrom({ n: 4, l: 'A' }).slice(0, 5).map(m => m.n + m.l), ['3A', '4A', '5A', '4B', '6A']);
});
test('the wheel wraps', () => {
  assert.deepEqual(movesFrom({ n: 12, l: 'B' }).slice(0, 5).map(m => m.n + m.l), ['11B', '12B', '1B', '12A', '2B']);
});
test('Em plus one semitone is Fm, F#m minus one is Fm', () => {
  assert.equal(semitoneTo(9, 4), 1);
  assert.equal(semitoneTo(11, 4), -1);
  assert.equal(semitoneTo(4, 4), 0);
});
test('tempo counts half and double time only when asked', () => {
  assert.deepEqual(tempoTo(172, 86, true), { tempo: 0, times: 2 });
  assert.equal(tempoTo(172, 86, false).tempo, 100);
  assert.equal(tempoTo(70, 140, true).times, 0.5);
});
test('matches are in range, closest first, without the current song or copies', () => {
  const cur = song('Fm', 128, 'Now');
  const lib = [cur, song('Fm', 131), song('Fm', 128), song('Fm', 140), song('Cm', 128),
    { ...song('Fm', 128), path: 'C:/copy.mp3' }, { ...cur, path: 'C:/other-copy.mp3' }];
  assert.deepEqual(findMatches(lib, cur, move('same', cur), all).map(m => m.song.bpm), [128, 131]);
});
test('shift finds both neighbours with the right direction', () => {
  const cur = song('Fm', 128);
  const got = findMatches([song('Em', 128), song('F#m', 128), song('Gm', 128)], cur, move('shift', cur), all);
  assert.deepEqual(got.map(m => [m.song.n, m.semitones]), [[9, 1], [11, -1]]);
});
test('all keys: closest tempo first, safer key on a tie, no song that needs a key shift', () => {
  const cur = song('Fm', 100, 'Now');
  const lib = [cur, song('Gm', 100, 'jump'), song('Cm', 101, 'up'), song('Fm', 103, 'same'), song('Ab', 100, 'flip'), song('Bbm', 100.02, 'down'),
    song('Em', 100, 'needs a shift'), song('Dm', 100, 'clashes'), song('Fm', 130, 'too fast')];
  assert.deepEqual(findInAllKeys(lib, cur, all).map(m => m.song.title), ['down', 'flip', 'jump', 'up', 'same']);
  const twice = [song('Fm', 103, 'Twin'), { ...song('Cm', 100, 'Twin'), path: 'D:/2.mp3' }];
  assert.deepEqual(findInAllKeys(twice, cur, all).map(m => m.song.bpm), [100], 'one row per song, the closest one');
});
test('another version of a song is not the same recording', () => {
  const a = song('Fm', 100.38, 'No Buses', 'Arctic Monkeys');
  assert.equal(sameRecording(a, { ...a, id: 2, path: 'C:/copy.mp3', bpm: 100.4 }), true);
  assert.equal(sameRecording(a, song('Fm', 202.67, 'No Buses', 'Arctic Monkeys')), false);
  assert.equal(sameRecording(a, song('Ab', 100.38, 'No Buses', 'Arctic Monkeys')), false);
});
test('genres group across languages', () => {
  assert.equal(genreOf('Rap/Hip Hop/Latin Music'), 'Latin');
  assert.equal(genreOf('Reggaeton'), 'Reggaeton');
  assert.equal(genreOf('Электронная музыка'), 'Electronic');
  assert.equal(genreOf(null), 'Other');
});
test('a genre keeps every song in that crate, also those in two', () => {
  const cur = song('Fm', 90, 'Now'), a = { ...song('Fm', 90, 'A'), genres: ['Reggaeton'] }, b = { ...song('Fm', 91, 'B'), genres: ['House', 'Reggaeton'] };
  const lib = [cur, a, b, song('Fm', 92, 'C')];
  assert.deepEqual(findMatches(lib, cur, move('same', cur), { ...all, genre: 'Reggaeton' }).map(m => m.song.title), ['A', 'B']);
});
