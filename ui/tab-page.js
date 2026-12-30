import { drawTab } from './strip.js';
const api = /** @type {any} */ (window).keymix;
const el = /** @type {HTMLElement} */ (document.getElementById('tab'));
el.addEventListener('click', api.toggle);
api.on('tab', (/** @type {{key:{n:number,l:string}|null,open:boolean}} */ v) => drawTab(el, v.key, v.open));
api.ready();
