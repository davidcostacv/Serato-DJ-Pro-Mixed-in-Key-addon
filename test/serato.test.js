import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { parseLogLine, LogTail, readLibrary, readHistory } from '../src/serato.js';
import { Decks } from '../src/decks.js';

const LINE = "I20261229 17:40:36.114658 28852 :0] [Audio] Creating audio cache store resource for 'cache://D:/Musica DJ/Reggaeton/11. Zion - More.mp3:deck_0_instrumental?sample_rate=44100&length=10619136'";
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'keymix-'));

test('log line gives deck, file and time', () => {
  assert.deepEqual(parseLogLine(LINE), {
    deck: 1, path: 'D:/Musica DJ/Reggaeton/11. Zion - More.mp3', at: new Date(2026, 11, 29, 17, 40, 36, 114).getTime(),
  });
  assert.equal(parseLogLine('I20261229 17:40:36.114658 28852 :0] [Audio] other'), null);
});
test('log tail follows one pid and waits for whole lines, accents included', () => {
  const dir = tmp(), file = path.join(dir, '20261229-173608.77.log');
  fs.writeFileSync(path.join(dir, '20261229-180000.78.log'), LINE + '\n');
  const bytes = Buffer.from(LINE.replace('More', 'Mírame') + '\n');
  const cut = bytes.indexOf(0xc3) + 1;
  fs.writeFileSync(file, bytes.subarray(0, cut));
  const tail = new LogTail(dir);
  assert.equal(tail.attach(77)?.started, new Date(2026, 11, 29, 17, 36, 8).getTime());
  assert.equal(tail.attach(77), null);
  assert.deepEqual(tail.read(), []);
  fs.appendFileSync(file, bytes.subarray(cut));
  assert.match(tail.read()[0].path, /Mírame/);
  assert.deepEqual(tail.read(), []);
});
test('library skips unplugged drives and songs without key or BPM; history gives open songs', () => {
  const file = path.join(tmp(), 'm.sqlite'), db = new DatabaseSync(file);
  db.exec(`create table connection(location_id, database_uri);
    insert into connection values (2,'C:\\Users\\x\\Serato\\Library\\root.sqlite'),(4,'D:/_Serato_/Library/location.sqlite');
    create table asset(id integer primary key,type,is_missing,location_id,portable_id,file_name,name,artist,key,bpm,genre);
    insert into asset(type,is_missing,location_id,portable_id,file_name,name,artist,key,bpm,genre) values
     ('audio',0,4,'M/a.mp3','a.mp3','A','Z','Fm',128,'Pop'),('audio',0,2,'Users/b.mp3','b.mp3','','','C',90,null),
     ('audio',0,3,'c.mp3','c.mp3','C','','Fm',128,''),('audio',0,4,'d.mp3','d.mp3','D','','',128,''),
     ('audio',0,4,'e.mp3','e.mp3','E','','Fm',null,'');
    create table container(id,parent_id,name);
    insert into container values (5,0,'Serato Library root'),(6,0,'Stems root'),(20,5,'Party'),(21,5,'M'),(22,21,'Inside'),(23,6,'Hidden');
    create table location_container(id,container_id);
    insert into location_container values (1,20),(2,21),(3,22),(4,23);
    create table container_asset(asset_id,location_container_id);
    insert into container_asset values (1,1),(1,2),(1,3),(1,4),(1,1);
    create table history_entry(deck,location_id,portable_id,start_time,end_time);
    insert into history_entry values ('1',4,'M/a.mp3',100,-1),('2',4,'old.mp3',100,120),('2',2,'Users/b.mp3',10,-1);`);
  db.close();
  assert.deepEqual(readLibrary(file).map(s => [s.path, s.title]), [['D:/M/a.mp3', 'A'], ['C:/Users/b.mp3', 'b']]);
  assert.deepEqual(readLibrary(file).map(s => s.genres), [['M', 'Party', 'Inside'], ['No crate']], 'the crate named like the folder goes first');
  assert.deepEqual(readHistory(file, 50000), [{ deck: 1, path: 'D:/M/a.mp3', at: 100000 }]);
});
test('decks follow the newest song and ignore the same start reported twice', () => {
  const d = new Decks();
  assert.equal(d.apply({ deck: 1, path: 'D:/a', at: 1000 }), true);
  assert.equal(d.apply({ deck: 1, path: 'd:/A', at: 2000 }), false);
  assert.equal(d.apply({ deck: 2, path: 'D:/b', at: 9000 }), true);
  assert.equal(d.follow, 2);
  assert.equal(d.apply({ deck: 1, path: 'D:/old', at: 500 }), false);
  d.setByHand(1, 'D:/c', 10000);
  assert.equal(d.follow, 1);
});
test('a load counts only on its deck, after the click, with the right file', () => {
  const d = new Decks();
  d.apply({ deck: 2, path: 'D:/a', at: 50000 });
  /** @param {string} p */
  const isA = p => p === 'D:/a';
  assert.equal(d.loadedSince(2, 50900, isA), true);
  assert.equal(d.loadedSince(2, 60000, isA), false);
  assert.equal(d.loadedSince(1, 50000, isA), false);
  assert.equal(d.loadedSince(2, 50000, p => p === 'D:/b'), false);
});
