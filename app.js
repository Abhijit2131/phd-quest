// PhD Quest website: address handling, drawing and events. Screens return HTML; actions change the data.
import * as St from './store.js';
import { icon, esc, toast, ask, confirm, p } from './ui.js';
import * as Plan from './screens.js';
import * as Aca from './academy.js';

const $ = id => document.getElementById(id), main = $('main');
const TABS = [['home', 'Home', 'home'], ['brain', 'Brain', 'psychology'], ['studio', 'Studio', 'auto_awesome'], ['journey', 'Journey', 'map'], ['academy', 'Academy', 'school'], ['progress', 'Progress', 'insights']];
const screens = { ...Plan.screens, ...Aca.screens }, actions = { ...Plan.actions, ...Aca.actions };
const views = new Map(), kept = new Map(), scrolls = new Map(), stack = [];
let route = '', V = {}, leave = null;

const KEEP = /^(worklog\/|journal|chapter\/|add|academy\/lesson|academy\/viva|academy\/mentor)/, isTab = r => TABS.some(t => t[0] === r);
const routeNow = () => { const r = decodeURIComponent(location.hash.replace(/^#\/?/, '')).replace(/\/+$/, ''); return r && !['today', 'plan', 'write', 'log', 'help'].includes(r) ? r : 'home'; };
/** The screen for an address: the longest name that fits; the rest are its values. */
function resolve(r) { const a = r.split('/'); for (let n = a.length; n; n--) { const k = a.slice(0, n).join('/'); if (screens[k]) return [screens[k], a.slice(n)]; } return [screens.home, []]; }

export const ctx = {
  go(r) { if (r === route) return draw(); location.hash = '#/' + r; },
  back() { if (stack.length > 1) history.back(); else location.replace('#/' + (route.startsWith('academy/') ? 'academy' : 'home')); },
  replace(r) { stack[stack.length - 1] = r; views.set(r, V); route = r; history.replaceState(null, '', '#/' + r); },
  draw: () => draw(), forget: () => { kept.delete(route); fresh = true; }, get V() { return V; }, get route() { return route; },
};
let fresh = false;
const inputs = () => [...main.querySelectorAll('input[id],textarea[id],select[id]')];
const edited = () => inputs().filter(e => e.type === 'checkbox' || e.type === 'radio' ? e.checked !== e.defaultChecked : e.type === 'range' || e.value !== e.defaultValue).map(e => [e.id, e.value, e.checked]);
const restore = l => l.forEach(([id, value, checked]) => { const e = $(id); if (!e) return; if (e.type === 'checkbox' || e.type === 'radio') e.checked = checked; else e.value = value; });

function draw() {
  const starter = St.S.starter && !['settings', 'welcome', 'onboarding'].includes(route.split('/')[0]), [fn, args] = resolve(starter ? 'welcome' : route);
  const l = fresh ? [] : edited(), f = document.activeElement, at = f?.id && main.contains(f) ? [f.id, f.selectionStart, f.selectionEnd] : null; fresh = false;
  main.innerHTML = fn(V, ...args); restore(l);
  if (at && $(at[0])) { $(at[0]).focus({ preventScroll: true }); try { if (at[1] != null) $(at[0]).setSelectionRange(at[1], at[2]); } catch { } }
  main.querySelectorAll('[data-out]').forEach(showRange);
  const chrome = isTab(route) && !starter; document.body.classList.toggle('nav', !St.S.starter); $('nav').classList.toggle('hide', St.S.starter || (!chrome && innerWidth < 900)); $('fab').classList.toggle('hide', !chrome || route === 'academy');
  const tab = isTab(route) ? route : route.startsWith('academy') ? 'academy' : ''; $('nav').querySelectorAll('a').forEach(a => a.toggleAttribute('aria-current', a.dataset.t === tab));
  const th = St.P().theme; document.documentElement.dataset.theme = th === 'light' || (th === 'system' && matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark';
  document.title = (main.querySelector('h1')?.textContent || 'PhD Quest') + (main.querySelector('h1')?.textContent === 'PhD Quest' ? '' : ' · PhD Quest');
  fn.after?.(V, ...args);
}
function enter() {
  const r = routeNow(), old = route; if (r === route) return;  if ($('dlg').open) $('dlg').close();
  if (old) { if (KEEP.test(old) && !fresh) { const e = edited(); e.length ? kept.set(old, e) : kept.delete(old); } scrolls.set(old, scrollY); leave?.(); }
  const isBack = stack.length > 1 && stack[stack.length - 2] === r; isBack ? stack.pop() : stack.push(r);
  if (!isBack && !isTab(r) && !KEEP.test(r)) views.delete(r);
  if (!views.has(r)) views.set(r, {}); V = views.get(r); route = r; main.innerHTML = ''; fresh = true;
  const [fn, args] = resolve(r); leave = null; if (!St.S.starter) leave = fn.enter?.(V, ...args) || null; if (route !== r) return;
  draw(); if (kept.has(r)) { restore(kept.get(r)); fn.kept?.(V); }
  scrollTo(0, isBack ? scrolls.get(r) || 0 : 0); if (old) main.focus({ preventScroll: true });
}
const showRange = e => { const o = $(e.dataset.out); if (o) o.textContent = o.dataset.f ? o.dataset.f.replace('#', e.value) : e.value; };

function run(e, el) { const fn = actions[el.dataset.a]; if (fn) fn(el.dataset.v ?? el.value, el, V, ctx); }
document.addEventListener('click', e => {
  const c = e.target.closest('input[data-clear]'); if (c) { if (c.dataset.was) { c.checked = false; delete c.dataset.was; } else { document.getElementsByName(c.name).forEach(x => delete x.dataset.was); c.dataset.was = 1; } return; }
  const el = e.target.closest('[data-a],[data-go]'); if (!el || el.matches('input,select,textarea') || el.disabled || e.target.closest('label')) return;
  if (el.dataset.a) run(e, el); else if (el.dataset.go) ctx.go(el.dataset.go);
});
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('div.tap')) { e.preventDefault(); e.target.click(); } });
document.addEventListener('change', e => { if (e.target.matches('[data-a]:not([data-live])')) run(e, e.target); });
document.addEventListener('input', e => { if (e.target.dataset.out) showRange(e.target); if (e.target.matches('[data-live]')) run(e, e.target); });
$('toast').lastElementChild.onclick = () => $('toast').classList.remove('on');
$('file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const r = St.bringIn(await f.text()); if (typeof r === 'string') { toast(r); fresh = true; draw(); } else confirm('Replace what is here?', r.ask, 'Replace', () => { toast(r.go()); fresh = true; draw(); }); } catch (x) { ask({ title: 'Not brought in', body: p(x.message), ok: '', cancel: 'Close' }); }
};

// Rewards appear one after another for a moment; a tap closes them.
const queue = []; let partyTimer;
function party() {
  const c = queue[0], b = $('party'); if (!c) return b.classList.remove('on');
  b.innerHTML = `<div class="card ${c.level || c.badges?.length ? 'goldc' : 'hero'}">${icon(c.badges?.length ? 'emoji_events' : 'auto_awesome')}${c.xp ? `<div class="xp">+${c.xp} XP</div>` : ''}<b>${esc(c.reason)}</b>${c.level ? `<h2>New level: ${esc(c.level)}</h2>` : ''}${(c.badges || []).map(x => `<h2>${esc(x)}</h2>`).join('')}</div>`;
  b.classList.add('on'); clearTimeout(partyTimer); partyTimer = setTimeout(() => { queue.shift(); party(); }, c.level || c.badges?.length ? 2600 : 1300);
}


St.listen(part => { if (part === 'sync') { const b = $('sync'); if (b) b.outerHTML = Plan.syncLine(); } else if (route) draw(); },
  c => { if (St.P().animations === false) return toast([c.xp ? `+${c.xp} XP` : '', c.reason, c.level && 'New level: ' + c.level, ...(c.badges || [])].filter(Boolean).join(' · ')); queue.push(c); if (queue.length === 1) party(); }, toast);
// The lock: with a private link in this browser, nothing is shown before the PIN is right. It returns after five minutes away.
let open = false, newKey = '', hiddenAt = 0;
const parts = () => ['nav', 'main', 'fab'].map($);
/** The owner's private link: #p= and the key. The key leaves the address at once, so it is not shared by accident. */
function readLink() {
  const m = /^#\/?([pk])=([\w-]*)/.exec(location.hash); if (!m) return false; history.replaceState(null, '', '#/' + (route || 'home'));
  if (m[1] === 'p' && m[2].length === 43) { newKey = m[2]; lock(); return true; }
  setTimeout(() => ask({ title: 'This link did not open', body: p(m[1] === 'k' ? 'This is the old link. Open the new private link, which asks for your PIN.' : 'The link is not complete. Copy the whole link and open it again.'), ok: '', cancel: 'Close' }), 300); return false;
}
/** A browser that used the link from before the PIN stays closed until the new link is opened. Its data is kept. */
function askNewLink() { $('lock').className = ''; $('lock').innerHTML = `<form>${icon('lock')}<h1>PhD Quest</h1><p>This website now has a PIN. Open your new private link in this browser once. Your plan and progress here are kept.</p></form>`; }
function lock() {
  open = false; const d = $('dlg'); if (d.open) d.close(); Plan.flush(); parts().forEach(x => { x.inert = true; x.style.visibility = 'hidden'; }); $('toast').classList.remove('on');
  const l = $('lock'); l.className = ''; l.innerHTML = `<form>${icon('lock')}<h1>PhD Quest</h1><p id="pin-t">Enter your PIN to open it.</p><input id="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" aria-labelledby="pin-t"><p class="err" role="alert"></p><button class="btn wide">Open</button></form>`;
  const f = l.firstChild, i = $('pin'), say = t => { f.querySelector('.err').textContent = t; }; let busy = false;
  f.onsubmit = async e => {
    e.preventDefault(); if (busy) return; if (!/^\d{6}$/.test(i.value)) return say('Your PIN has 6 digits.'); busy = true; say(''); f.querySelector('span')?.remove(); f.lastChild.disabled = true; f.lastChild.textContent = 'Opening…';
    try { const t = await St.unlock(i.value, newKey); newKey = ''; l.className = 'hide'; l.innerHTML = ''; unlocked(!t); if (t) toast(t); } catch (x) { say(x.message); i.value = ''; f.lastChild.disabled = false; f.lastChild.textContent = 'Open'; i.focus(); } busy = false;
  };
  i.oninput = () => { say(''); if (i.value.length === 6) f.requestSubmit(); }; i.focus();
}
/** keep: come back to the same page as it was, with a half-written form still in it. */
function unlocked(keep) { open = true; parts().forEach(x => { x.inert = false; x.style.visibility = ''; }); St.freshPlan(); if (!route) enter(); else if (!keep) { fresh = true; draw(); } St.pull(); }
Plan.actions.lock = actions.lock = lock;
addEventListener('hashchange', () => { if (!readLink() && open) enter(); });
addEventListener('storage', e => St.otherTab(e.key));
document.addEventListener('visibilitychange', () => { if (document.hidden) { hiddenAt = Date.now(); Plan.flush(); St.save(); } else if (open && St.linkKey() && hiddenAt && Date.now() - hiddenAt > 3e5) lock(); else if (open) { St.freshPlan(); St.gh ? St.pull() : draw(); } });
addEventListener('pagehide', () => { Plan.flush(); leave?.(); });
setInterval(() => { if (!document.hidden && open) St.pull(); }, 60000);
setInterval(() => { const n = main.querySelector('[data-tick]'); if (n) actions.tick?.(null, n, V, ctx); }, 1000);
matchMedia('(prefers-color-scheme: light)').onchange = () => draw();

$('nav').innerHTML = '<div class="logo">PhD Quest</div>' + TABS.map(([r, l, i]) => `<a href="#/${r}" data-t="${r}">${icon(i)}<span>${l}</span></a>`).join('');
$('fab').innerHTML = icon('add');
St.load(); if (!readLink()) St.linkKey() ? lock() : St.oldLink() ? askNewLink() : unlocked();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
