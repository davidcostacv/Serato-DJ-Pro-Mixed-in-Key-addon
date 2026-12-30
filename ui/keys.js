/** Serato's own key colours, so a key looks the same in both windows. */
const HUES = ['#00d58f', '#3bfe3c', '#98fe00', '#e8d800', '#f7901f', '#fc6a32', '#ff5344', '#f83fc0', '#a56bff', '#5d92ff', '#00c0fe', '#00e0e0'];
/** @param {{n:number}} key */
export const keyStyle = key => `--k:${HUES[key.n - 1]}`;
