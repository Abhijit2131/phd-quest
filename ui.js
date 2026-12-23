// Small building blocks shared by all screens. Every value from data goes through esc().
import { icon } from './icons.js';
export { icon };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const C = { violet: 'var(--violet)', blue: 'var(--blue)', emerald: 'var(--emerald)', gold: 'var(--gold)', amber: 'var(--amber)', red: 'var(--red)', muted: 'var(--muted)' };
const CATC = { INVENTORY: 'muted', STRUCTURE: 'blue', INTRODUCTION: 'violet', LITERATURE: 'blue', METHODOLOGY: 'violet', ALGORITHM: 'amber', SVM_MODEL: 'amber', DATASET: 'emerald', RESULTS: 'emerald', COMPARISON: 'emerald', HOSPITAL: 'red', CONCLUSION: 'violet', FIGURES: 'gold', REFERENCES: 'blue', ABSTRACT: 'violet', REVIEW: 'gold', SUPERVISOR: 'gold', ADMIN: 'muted', VIVA: 'red', OTHER: 'muted' };
export const catColor = c => C[CATC[c] || 'muted'];
export const FEASC = { ON_TRACK: C.emerald, ATTENTION: C.gold, AT_RISK: C.amber, BLOCKED: C.red };
const at = (k, v) => v === undefined || v === null || v === false ? '' : v === true ? ` ${k}` : ` ${k}="${esc(v)}"`;
export const card = (html, { go, a, v, cls = '', label } = {}) => `<div class="card ${cls}${go || a ? ' tap' : ''}"${at('data-go', go)}${at('data-a', a)}${at('data-v', v)}${go || a ? ` tabindex="0" role="${go ? 'link' : 'button'}"` : ''}${at('aria-label', label)}>${html}</div>`;
export const sec = (t, action = '') => `<div class="sec"><h2>${esc(t)}</h2>${action}</div>`;
export const pill = (t, c = C.muted, filled) => `<span class="pill${filled ? ' fill' : ''}" style="--c:${c}">${esc(t)}</span>`;
export const badge = (i, c, size = 40) => `<span class="badge" style="--c:${c};--s:${size}px">${icon(i)}</span>`;
export const bar = (p, c = C.violet, h = 8, cls = '') => `<div class="bar ${cls}" style="--c:${c};--h:${h}px"><i style="width:${Math.min(100, Math.max(0, p * 100))}%"></i></div>`;
export function ring(p, size, stroke, c, inner, cls = '') {
  const r = (size - stroke) / 2, l = 2 * Math.PI * r;
  return `<div class="ring ${cls}" style="width:${size}px;height:${size}px;--c:${c}"><svg viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle class="t" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}"/>${p > 0 ? `<circle class="p" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" stroke-dasharray="${l * Math.min(1, p)} ${l}"/>` : ''}</svg><div>${inner}</div></div>`;
}
export const kv = (k, v, c) => `<div class="kv"><span>${esc(k)}</span><b${c ? ` style="color:${c}"` : ''}>${esc(v)}</b></div>`;
export const btn = (label, { a, v, go, i, cls = '', off, title, type = 'button' } = {}) => `<button type="${type}" class="btn ${cls}"${at('data-a', a)}${at('data-v', v)}${at('data-go', go)}${at('disabled', !!off)}${at('title', title)}>${i ? icon(i) : ''}${label ? `<span>${esc(label)}</span>` : ''}</button>`;
export const ib = (i, label, o) => `<button type="button" class="ib"${at('data-a', o.a)}${at('data-v', o.v)}${at('data-go', o.go)} aria-label="${esc(label)}" title="${esc(label)}">${icon(i)}</button>`;
export function field(id, label, value = '', { rows, type = 'text', hint, max, attrs = '', ph } = {}) {
  const c = `id="${id}"${at('maxlength', max)}${at('placeholder', ph)} ${attrs}`;
  return `<label class="field"><span>${esc(label)}</span>${rows ? `<textarea ${c} rows="${rows}">${esc(value)}</textarea>` : `<input ${c} type="${type}" value="${esc(value)}"${type === 'number' ? ' inputmode="numeric" min="0"' : ''}>`}${hint ? `<small>${esc(hint)}</small>` : ''}</label>`;
}
export const sw = (id, label, on, a) => `<label class="sw"><span>${esc(label)}</span><input type="checkbox" role="switch" id="${id}"${on ? ' checked' : ''}${at('data-a', a)}><i></i></label>`;
export const check = (id, label, on, { a, v } = {}) => `<label class="chk"><input type="checkbox" id="${id}"${on ? ' checked' : ''}${at('data-a', a)}${at('data-v', v)}><span>${esc(label)}</span></label>`;
/** One choice from a list. With clear, a second tap takes the choice back. With a, every choice re-renders. */
export const chips = (name, options, sel, { a, clear, label } = {}) => `<div class="chips" role="radiogroup" aria-label="${esc(label || name)}">${options.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<label class="chip"><input type="radio" name="${name}" id="${name}-${esc(v)}" value="${esc(v)}"${String(v) === String(sel) ? ' checked' : ''}${at('data-a', a)}${clear ? ' data-clear' + (String(v) === String(sel) ? ' data-was="1"' : '') : ''}><span>${esc(l)}</span></label>`; }).join('')}</div>`;
export const tabs = (list, sel) => `<div class="tabs" role="tablist">${list.map((t, i) => `<button type="button" role="tab" aria-selected="${i === sel}" data-a="tab" data-v="${i}">${esc(t)}</button>`).join('')}</div>`;
export const bullets = (l, c = C.violet) => `<ul class="bul" style="--c:${c}">${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
export const steps = l => `<ol class="steps">${l.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`;
export const empty = (i, t, b) => `<div class="empty">${badge(i, C.violet, 56)}<h3>${esc(t)}</h3><p>${esc(b)}</p></div>`;
export const p = (t, cls = '') => `<p class="${cls}">${esc(t)}</p>`;
export const lines = s => String(s || '').split('\n').filter(x => x.trim());
export const row = (title, tag, meta, done, c, go) => card(`<div class="row">${icon(done ? 'check_circle' : 'radio_button_unchecked', 'st')}<div class="grow"><b class="ttl">${esc(title)}</b><small class="one">${esc(meta)}</small></div>${pill(tag, done ? C.emerald : c)}</div>`, { go, cls: 'mrow' + (done ? ' done' : '') }).replace('class="card', `style="--c:${done ? C.emerald : c}" class="card`);
export const pct = x => Math.floor(x * 100 + 1e-9) + '%';
export const shortDay = d => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
export const shortTime = d => new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const ago = t => { if (!t) return 'never'; const s = (Date.now() - t) / 1000; return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : shortTime(t); };
export const num = (id, d = 0) => { const n = parseInt(document.getElementById(id)?.value, 10); return Number.isFinite(n) && n >= 0 ? n : d; };
export const val = id => document.getElementById(id)?.value ?? '';
export const on = id => !!document.getElementById(id)?.checked;
export const chosen = (name, d = '') => document.querySelector(`input[name="${name}"]:checked`)?.value ?? d;

// ---------------------------------------------------------------- dialog, message, download, copy
const dlg = () => document.getElementById('dlg');
/** run returns false (or a text to show) to keep the dialog open. */
export function ask({ title, body = '', ok = 'Save', cancel = 'Cancel', extra = [], run, ready }) {
  const d = dlg();
  d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2><div class="dbody">${body}</div><p class="err" role="alert"></p><div class="acts">${extra.map((e, i) => `<button type="button" class="btn text" data-x="${i}">${esc(e.label)}</button>`).join('')}<button type="button" class="btn text" data-close>${esc(cancel)}</button>${ok ? `<button type="submit" class="btn">${esc(ok)}</button>` : ''}</div></form>`;
  const f = d.firstChild, close = () => d.close();
  const go = async fn => { const r = await fn(f); if (r === false) return; if (typeof r === 'string') { f.querySelector('.err').textContent = r; return; } close(); };
  f.onsubmit = e => { e.preventDefault(); go(run || (() => { })); };
  f.onclick = e => { const x = e.target.closest('[data-x]'); if (x) go(extra[+x.dataset.x].run); else if (e.target.closest('[data-close]')) close(); };
  if (!d.open) d.showModal(); ready?.(f);
}
export const confirm = (title, body, ok, run) => ask({ title, body: p(body, 'pre'), ok, run });
let toastTimer;
export function toast(text) { const t = document.getElementById('toast'); t.firstElementChild.textContent = text; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), Math.max(4500, text.length * 55)); }
export async function copy(text, done = 'Copied') { try { await navigator.clipboard.writeText(text); toast(done); } catch { ask({ title: 'Copy this text', body: `<textarea rows="10" readonly>${esc(text)}</textarea>`, ok: '', cancel: 'Close', ready: f => f.querySelector('textarea').select() }); } }
export function download(name, data, type = 'text/plain') { const u = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })), a = Object.assign(document.createElement('a'), { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 3e4); }
