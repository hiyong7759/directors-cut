// 두 화면이 함께 쓰는 화면 조각. 감독과 AI가 쓴 말은 늘 글자로만 넣는다.
import { save } from './state.js';

export const $ = (id) => document.getElementById(id);
export function el(tag, props = {}, ...kids) {
  const { cls, ...rest } = props, n = document.createElement(tag);
  if (cls) n.className = cls;
  for (const [k, v] of Object.entries(rest)) k.startsWith('on') || k in n ? n[k] = v : n.setAttribute(k, v);
  n.append(...kids.filter(Boolean));
  return n;
}
export const btn = (text, onclick, cls = '', more = {}) => el('button', { type: 'button', cls, onclick, ...more }, text);
export const barLine = (text, ...buttons) => el('div', { cls: 'bar' }, el('p', { role: 'status' }, text), el('div', { cls: 'btns' }, ...buttons));

// 글이 길어지면 칸도 따라 길어진다
export const fit = (t) => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + t.offsetHeight - t.clientHeight}px`; };
export const fitAll = () => document.querySelectorAll('textarea').forEach(fit);
// 쓰는 동안에는 화면을 다시 그리지 않는다. 다시 그리면 한글 조합이 끊긴다
export const area = (value, set, more = {}) => el('textarea', { rows: 1, value, oninput: (e) => { set(e.target.value); fit(e.target); save(); }, ...more });
