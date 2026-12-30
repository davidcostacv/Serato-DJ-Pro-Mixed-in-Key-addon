/** Keeps what was copied while a search is pasted into Serato. */
import { ClipboardItem, clipboard } from 'electron';

/** Reads everything now, because the contents go away once something else is copied. @returns {Promise<()=>Promise<void>>} puts it back */
export async function keepClipboard() {
  /** @type {Record<string,any>[]} */
  const saved = [];
  for (const item of await clipboard.read()) {
    /** @type {Record<string,any>} */
    const data = {};
    for (const type of item.types) {
      try { data[type] = await item.getType(type); } catch { /* a format that cannot be read cannot be kept */ }
    }
    if (Object.keys(data).length) saved.push(data);
  }
  return async () => { if (saved.length) await clipboard.write(saved.map(d => new ClipboardItem(d))); };
}
