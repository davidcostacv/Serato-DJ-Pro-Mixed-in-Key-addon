/** Where the button and the strip sit over Serato. All numbers are screen points. */
/** @typedef {{x:number,y:number,width:number,height:number}} Rect */
export const TAB = { width: 156, height: 26 };

/** @param {Rect} serato @returns {{tab:Rect,strip:Rect}} */
export function place(serato) {
  const right = serato.x + serato.width, bottom = serato.y + serato.height;
  const height = Math.round(Math.min(620, Math.max(360, serato.height * 0.575)));
  return {
    tab: { x: right - TAB.width - 8, y: bottom - TAB.height - 3, ...TAB },
    strip: { x: right - 390 - 7, y: bottom - 31 - height, width: 390, height },
  };
}
