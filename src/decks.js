/** Which song is on each deck. Matches follow the last song loaded: Serato does not record which deck is playing. */
/** @typedef {import('./serato.js').DeckEvent} DeckEvent */

export class Decks {
  constructor() { this.clear(); }

  clear() {
    /** @type {{1:DeckEvent|null,2:DeckEvent|null}} */
    this.on = { 1: null, 2: null };
    /** @type {1|2} */
    this.follow = 1;
  }

  /** Newest event wins. The log and the history report the same load about a second apart. @param {DeckEvent} e */
  apply(e) {
    const old = this.on[e.deck];
    if (old && e.at <= old.at) return false;
    if (old && old.path.toLowerCase() === e.path.toLowerCase()) {
      if (e.at - old.at < 5000) return false;
    }
    this.on[e.deck] = e;
    const other = this.on[e.deck === 1 ? 2 : 1];
    if (!other || e.at >= other.at) this.follow = e.deck;
    return true;
  }

  /** Did Serato load one of these files on this deck after `since`? @param {1|2} deck @param {number} since @param {(path:string)=>boolean} wanted */
  loadedSince(deck, since, wanted) {
    const e = this.on[deck];
    // The history only has whole seconds, so allow the second it started in.
    return !!e && e.at >= since - 1000 && wanted(e.path);
  }

  /** @param {1|2} deck @param {string} path @param {number} at */
  setByHand(deck, path, at) { this.on[deck] = { deck, path, at }; this.follow = deck; }
}
