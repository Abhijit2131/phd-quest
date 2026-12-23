// PhD Quest website. A static page: data lives in this browser and, if the user connects one, in a
// private GitHub repository. The merge rules match SyncMerge.kt in the phone app; keep the two in step.
{
const LS = 'phdquest-web-v1';
const GH = 'phdquest-web-github';
const GH_FILE = 'phdquest-data.json';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const isoDay = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseDay = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const daysBetween = (a, b) => Math.round((parseDay(isoDay(b)) - parseDay(isoDay(a))) / 864e5);
const fmtDay = d => d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const words = s => (String(s).match(/\S+/g) || []).length;
const fmtMin = m => m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}` : `${m} min`;
const ago = t => { if (!t) return 'never'; const s = (Date.now() - t) / 1000; return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : new Date(t).toLocaleString(); };
let lastId = 0;
const newId = () => { let v = Date.now() * 1000 + Math.floor(Math.random() * 1000); if (v <= lastId) v = lastId + 1; return (lastId = v); };

const CATS = { INVENTORY: 'Research inventory', STRUCTURE: 'Thesis structure', INTRODUCTION: 'Introduction & objectives', LITERATURE: 'Literature review', METHODOLOGY: 'Methodology & architecture', ALGORITHM: 'Algorithm', SVM_MODEL: 'Model', DATASET: 'Dataset & implementation', RESULTS: 'Results & performance', COMPARISON: 'Comparative analysis', HOSPITAL: 'Hospital validation', CONCLUSION: 'Conclusions & future scope', FIGURES: 'Figures & tables', REFERENCES: 'References', ABSTRACT: 'Abstract', REVIEW: 'Review & editing', SUPERVISOR: 'Supervisor', ADMIN: 'Administration', VIVA: 'Viva preparation', OTHER: 'Other' };
const STATUS = { PENDING: 'Pending', IN_PROGRESS: 'In progress', PAUSED: 'Paused', PARTIAL: 'Partially done', BLOCKED: 'Blocked', POSTPONED: 'Postponed (approved)', DONE: 'Completed', DROPPED: 'Dropped' };
const OPEN = new Set(['PENDING', 'IN_PROGRESS', 'PAUSED', 'PARTIAL', 'BLOCKED']);
const ACTIVITIES = ['Thesis writing', 'Literature reading / review', 'Algorithm / coding', 'Experiments / results analysis', 'Data preparation', 'Hospital validation', 'Supervisor meeting', 'Figures & tables', 'References & citations', 'Revision / editing', 'University admin / paperwork', 'Teaching / other duties', 'Other'];
const AREAS = ['Front matter / abstract', 'Ch 1 Introduction', 'Ch 2 Literature review', 'Ch 3 Methodology', 'Ch 4 Implementation', 'Ch 5 Results & discussion', 'Ch 6 Conclusion', 'Hospital validation', 'Publications', 'Viva preparation', 'General'];
const LOG_STATUS = ['Completed', 'In progress', 'Blocked', 'Planned'];

// ------------------------------------------------------------------ merge (same rules as SyncMerge.kt)
const TABLES = { tasks: 'id', slots: 'id', revisions: 'id', requirements: 'id', chapters: 'id', visits: 'id', events: 'id', focus: 'id', journal: 'date', xp: 'id', achievements: 'key', overrides: 'date', aiOutputs: 'id', workLog: 'id', documents: 'id' };
const canon = v => v === undefined ? 'undefined' : JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k2 => [k2, x[k2]])) : x);
const same = (a, b) => canon(a) === canon(b);
const index = (arr, key) => { const m = new Map(); for (const r of Array.isArray(arr) ? arr : []) if (r && r[key] != null) m.set(String(r[key]), r); return m; };
function mergeFields(target, old, nw) {
  const m = { ...target };
  for (const f of new Set([...Object.keys(old), ...Object.keys(nw)])) if (!same(old[f], nw[f])) { if (!(f in nw)) delete m[f]; else m[f] = nw[f]; }
  return m;
}
function syncMerge(target, seen, incoming) {
  const out = { ...target };
  const tp = target.profile, sp = seen?.profile, ip = incoming.profile;
  out.profile = !ip ? tp : !tp ? ip : mergeFields(tp, sp || {}, ip);
  for (const [table, key] of Object.entries(TABLES)) {
    const t = index(target[table], key), s = index(seen?.[table], key), n = index(incoming[table], key);
    const result = new Map(t);
    for (const id of new Set([...s.keys(), ...n.keys()])) {
      const old = s.get(id), nw = n.get(id);
      if (same(old, nw)) continue;
      if (!nw) result.delete(id);
      else if (!old) result.set(id, t.has(id) ? { ...t.get(id), ...nw } : nw);
      else if (t.has(id)) result.set(id, mergeFields(t.get(id), old, nw));
    }
    out[table] = [...result.values()];
  }
  return out;
}

// ------------------------------------------------------------------ state
const CHAPTERS = ['Front matter, abstract & references', 'Introduction', 'Literature Review', 'Methodology', 'Implementation', 'Results & Discussion', 'Conclusion'];
const blankData = (thesisTitle = '', sprintStart = isoDay(new Date()), sprintDays = 15) => ({
  version: 1, exportedAt: Date.now(), profile: { id: 1, thesisTitle, titleConfirmed: false, sprintStart, sprintDays, dailyMinutes: 60 },
  ...Object.fromEntries(Object.keys(TABLES).map(t => [t, []])),
  chapters: CHAPTERS.map((name, i) => ({ id: i + 1, key: ['front', 'intro', 'lit', 'method', 'impl', 'results', 'concl'][i], number: i, name, sections: '', targetWords: 0, verifiedWords: 0, status: 'NOT_STARTED', availableInfo: '', pendingInfo: '', figures: 0, tables: 0, references: 0, feedback: '', revision: '', criteria: '', needsValidation: false, weight: 1 })),
});
// data: current data; base: the phone data last merged; sha: the GitHub version this browser last read or wrote;
// start: the data this browser's unsent edits began from; dirty: there are edits not yet on GitHub.
let S = { data: blankData(), base: null, start: null, dirty: false, sha: null, savedAt: 0, changedAt: 0, backupAt: 0, starter: true };
let storeErr = false;
function load() { try { const l = JSON.parse(localStorage.getItem(LS) || 'null'); if (l && l.data && l.data.profile) { S = l; return true; } } catch (e) { } return false; }
load();
const persist = () => { try { localStorage.setItem(LS, JSON.stringify(S)); storeErr = false; } catch (e) { storeErr = true; } };
const D = () => S.data;
const P = () => S.data.profile || {};

function touch() {
  if (!S.dirty) { S.start = structuredClone(lastClean); S.dirty = true; }
  S.starter = false; S.changedAt = Date.now(); persist(); scheduleSave();
}
// Edits change S.data in place, so the state before them is kept here for the merge.
let lastClean = structuredClone(S.data);
const markClean = () => { lastClean = structuredClone(S.data); };
function commit() { touch(); render(); }

// ------------------------------------------------------------------ GitHub (optional)
let gh = null, saving = false, pulling = false, saveTimer = null, lastSync = 0, syncErr = null;
try { gh = JSON.parse(localStorage.getItem(GH) || 'null'); } catch (e) { }
const utf8b64 = s => { const b = new TextEncoder().encode(s); let o = ''; for (let i = 0; i < b.length; i += 32768) o += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(o); };
const b64text = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
async function ghCall(path, opts = {}, cfg = gh) {
  let r;
  try { r = await fetch(`https://api.github.com/repos/${cfg.repo}${path}`, { cache: 'no-store', ...opts, headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + cfg.token, ...opts.headers } }); }
  catch (e) { throw Object.assign(new Error('No connection to GitHub. Changes are kept on this device.'), { status: 0 }); }
  if (r.ok) return r;
  const text = { 401: 'GitHub did not accept the access key. It may have expired: set it up again.', 403: 'The access key is not allowed to do this. It needs Contents: Read and write.', 404: 'GitHub cannot find that repository with this access key.' }[r.status] || `GitHub answered with error ${r.status}. Try again in a moment.`;
  throw Object.assign(new Error(text), { status: r.status });
}
async function readRemote() {
  let j;
  try { j = await (await ghCall(`/contents/${GH_FILE}`)).json(); } catch (e) { if (e.status === 404) return null; throw e; }
  if (j.sha === S.sha) return { sha: j.sha };
  // Files over 1 MB come without content and must be asked for in raw form.
  const text = j.content ? b64text(j.content) : await (await ghCall(`/contents/${GH_FILE}`, { headers: { Accept: 'application/vnd.github.raw+json' } })).text();
  return { sha: j.sha, env: checkEnv(JSON.parse(text)) };
}
function checkEnv(env) {
  if (env?.format !== 'phdquest-sync' || !env.data?.profile || !Array.isArray(env.data.tasks)) throw new Error('That is not a PhD Quest file with data in it.');
  return env;
}
async function pull() {
  if (!gh || pulling || saving) return;
  if (edTimer) edSave();
  pulling = true; setSync('busy', 'Checking GitHub…');
  try {
    const r = await readRemote();
    if (r?.env) {
      const firstTime = !S.sha;
      if (S.starter) S.data = r.env.data;
      else if (firstTime) { S.data = syncMerge(r.env.data, null, S.data); S.dirty = true; }
      else if (S.dirty) S.data = syncMerge(r.env.data, S.start, S.data);
      else S.data = r.env.data;
      S.start = S.dirty ? structuredClone(r.env.data) : null;
      if (r.env.base) S.base = r.env.base;
      S.sha = r.sha; S.savedAt = r.env.savedAt || 0; S.starter = false;
      markClean(); persist(); render(); refreshEditor();
    } else if (!r && !S.starter) { S.sha = null; S.dirty = true; }
    lastSync = Date.now(); syncErr = null;
  } catch (e) { syncErr = e.message; }
  pulling = false; showSync();
  if (S.dirty && !syncErr) scheduleSave(500);
}
function scheduleSave(ms = 4000) { showSync(); if (!gh) return; clearTimeout(saveTimer); saveTimer = setTimeout(save, ms); }
const envelope = (data, savedAt) => ({ format: 'phdquest-sync', version: 1, device: 'web', savedAt, data, base: S.base || {} });
async function save() {
  if (!gh || saving || pulling || !S.dirty || S.starter) return;
  saving = true; showSync();
  const savedAt = Date.now(), snapshot = structuredClone(S.data);
  let conflict = false;
  try {
    const body = { message: 'Save PhD Quest data', content: utf8b64(JSON.stringify(envelope(snapshot, savedAt))), ...(S.sha ? { sha: S.sha } : {}) };
    const j = await (await ghCall(`/contents/${GH_FILE}`, { method: 'PUT', body: JSON.stringify(body) })).json();
    S.sha = j.content.sha; S.savedAt = savedAt;
    if (same(S.data, snapshot)) { S.dirty = false; S.start = null; markClean(); } else S.start = snapshot;
    persist(); syncErr = null; lastSync = Date.now();
  } catch (e) {
    conflict = e.status === 409 || e.status === 422;   // another device saved first: merge, then save again
    if (!conflict) syncErr = 'Not saved to GitHub: ' + e.message;
  }
  saving = false; showSync();
  if (conflict) await pull(); else if (S.dirty && !syncErr) scheduleSave();
}
function setupGithub() {
  dialog(`<h3>Automatic saving to GitHub</h3>
    <ol class="steps"><li>Have a <b>private</b> repository just for this data.</li>
    <li><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Create an access key on GitHub</a>. Choose Only select repositories, pick that one repository, and under Permissions set Contents to Read and write.</li>
    <li>Paste the key here. It is stored only in this browser.</li></ol>
    <label>Repository (owner/name)<input id="gg-repo" required pattern="[\\w.\\-]+/[\\w.\\-]+" autocapitalize="none" autocomplete="off" value="${esc(gh?.repo || '')}"></label>
    <label>Access key<input id="gg-tok" type="password" required autocomplete="off"></label>`, async f => {
    const cfg = { repo: f.querySelector('#gg-repo').value.trim(), token: f.querySelector('#gg-tok').value.trim() };
    setSync('busy', 'Connecting…');
    try {
      const info = await (await ghCall('', {}, cfg)).json();
      if (!info.private) throw new Error('That repository is public, so anyone could read your data. Choose a private one.');
      if (gh?.repo !== cfg.repo) S.sha = null;
      gh = cfg; localStorage.setItem(GH, JSON.stringify(gh)); syncErr = null; $('banner').classList.add('hide');
      await pull(); render();
    } catch (e) { banner('Not connected: ' + e.message); showSync(); }
  }, 'Connect');
}

// ------------------------------------------------------------------ files
async function backup() {
  const savedAt = Date.now();
  downloadFile(`PhDQuest-web-${new Date(savedAt).toISOString().replace(/[:.]/g, '-')}.json`, JSON.stringify(envelope(S.data, savedAt)), 'application/json');
  S.backupAt = savedAt; persist(); render();
}
async function bringIn(file) {
  let env;
  try { env = checkEnv(JSON.parse(await file.text())); } catch (e) { return banner(e instanceof SyntaxError ? 'That file could not be read. Choose a PhDQuest-web or PhDQuest-phone file.' : e.message); }
  const apply = data => {
    S.data = data; if (env.device === 'phone') S.base = env.data; else if (env.base?.profile) S.base = env.base;
    commit(); refreshEditor(); banner(`Brought in ${file.name}: ${tasks().length} missions, ${(D().workLog || []).length} log entries, ${(D().documents || []).length} drafts.`); setTimeout(() => $('banner').classList.add('hide'), 8000);
  };
  if (S.starter) return apply(env.data);
  if (env.device === 'phone') return apply(syncMerge(S.data, S.base, env.data));
  dialog(`<h3>Replace what is here?</h3><p>${esc(file.name)} was saved ${esc(env.savedAt ? new Date(env.savedAt).toLocaleString() : 'at an unknown time')}. It will replace the plan, drafts and work log on this website. Save a backup file first if you are unsure.</p>`, () => apply(env.data), 'Replace');
}
function startBlank() {
  dialog(`<h3>Start an empty plan</h3><label>Working title of the thesis<input id="sb-t" maxlength="300"></label>
    <div class="grid2"><label>First day<input id="sb-d" type="date" required value="${isoDay(new Date())}"></label><label>Number of days<input id="sb-n" type="number" min="1" max="60" required value="15"></label></div>`,
    f => { S.data = blankData(f.querySelector('#sb-t').value.trim(), f.querySelector('#sb-d').value, +f.querySelector('#sb-n').value); commit(); }, 'Start');
}

function setSync(s, t) { $('sync').dataset.s = s; $('sync-t').textContent = t; }
function showSync() {
  $('sync-now').textContent = gh ? 'Sync now' : 'Back up'; $('sync-now').classList.toggle('hide', S.starter && !gh);
  if (storeErr) return setSync('err', 'This browser could not store the change: save a backup file now');
  if (gh) {
    if (syncErr) return setSync('err', syncErr);
    if (saving) return setSync('busy', 'Saving to GitHub…');
    if (S.dirty) return setSync('dirty', 'Saving shortly…');
    return setSync('ok', `Saved to GitHub · checked ${ago(lastSync)}`);
  }
  if (S.starter) return setSync('ok', 'Nothing stored yet');
  if (S.changedAt > S.backupAt) return setSync('dirty', 'Saved here · not backed up');
  setSync('ok', 'Saved here · backed up');
}
function banner(text, btn, fn) {
  const b = $('banner-t'); b.textContent = text;
  if (btn) { const x = document.createElement('button'); x.type = 'button'; x.textContent = btn; x.onclick = () => { $('banner').classList.add('hide'); fn(); }; b.append(x); }
  $('banner').classList.remove('hide');
}

// ------------------------------------------------------------------ derived
const sprintStart = () => parseDay(P().sprintStart || isoDay(new Date()));
const sprintDays = () => P().sprintDays || 15;
const dayIndex = () => daysBetween(sprintStart(), new Date()) + 1;
const dateOf = n => addDays(sprintStart(), n - 1);
const tasks = () => D().tasks || [];
const taskById = id => tasks().find(t => String(t.id) === String(id));
const isOpen = t => OPEN.has(t.status);

function todaysTasks() {
  const today = isoDay(new Date());
  const ids = new Set((D().slots || []).filter(s => s.date === today).map(s => String(s.taskId)));
  const di = dayIndex();
  tasks().forEach(t => { if (t.targetDay === di && (isOpen(t) || ids.has(String(t.id)) || (t.completedAt && isoDay(new Date(t.completedAt)) === today))) ids.add(String(t.id)); });
  tasks().forEach(t => { if (t.completedAt && isoDay(new Date(t.completedAt)) === today) ids.add(String(t.id)); });
  return [...ids].map(taskById).filter(Boolean).filter(t => t.status !== 'DROPPED').sort((a, b) => (a.status === 'DONE') - (b.status === 'DONE'));
}

// ------------------------------------------------------------------ edits
function award(amount, reason, taskId) { (D().xp ||= []).push({ id: newId(), at: Date.now(), amount, reason, taskId: taskId ?? null }); }
function updateTask(id, f) { D().tasks = tasks().map(t => String(t.id) === String(id) ? f({ ...t }) : t); }
function completeTask(id, deliverable, minutes, toLog) {
  const t = taskById(id); if (!t || !isOpen(t)) return;
  updateTask(id, x => ({ ...x, status: 'DONE', completedAt: Date.now(), actualDeliverable: deliverable.trim(), spentMin: (x.spentMin || 0) + (minutes || 0) }));
  award(t.xp || 10, `Mission completed: ${t.title}`, t.id);
  if (toLog) addLog({ date: isoDay(new Date()), minutes: minutes || 0, activity: activityFor(t.category), area: areaFor(t.category), title: t.title, output: deliverable.trim(), status: 'Completed', taskId: t.id });
  commit();
}
function setStatus(id, st) {
  if (st === 'DONE') return askDone(id);
  updateTask(id, x => ({ ...x, status: st, completedAt: st === 'DONE' ? x.completedAt : null }));
  commit();
}
const activityFor = c => ({ LITERATURE: 'Literature reading / review', REFERENCES: 'References & citations', FIGURES: 'Figures & tables', HOSPITAL: 'Hospital validation', SUPERVISOR: 'Supervisor meeting', ADMIN: 'University admin / paperwork', REVIEW: 'Revision / editing', DATASET: 'Data preparation', RESULTS: 'Experiments / results analysis' }[c] || 'Thesis writing');
const areaFor = c => ({ INTRODUCTION: 'Ch 1 Introduction', LITERATURE: 'Ch 2 Literature review', METHODOLOGY: 'Ch 3 Methodology', ALGORITHM: 'Ch 3 Methodology', SVM_MODEL: 'Ch 3 Methodology', DATASET: 'Ch 4 Implementation', RESULTS: 'Ch 5 Results & discussion', COMPARISON: 'Ch 5 Results & discussion', CONCLUSION: 'Ch 6 Conclusion', ABSTRACT: 'Front matter / abstract', HOSPITAL: 'Hospital validation', VIVA: 'Viva preparation' }[c] || 'General');
function addLog(e) {
  const now = Date.now();
  const first = !(D().workLog || []).some(w => w.date === e.date);
  (D().workLog ||= []).push({ id: newId(), date: e.date, startTime: e.startTime || '', endTime: e.endTime || '', minutes: e.minutes || 0, activity: e.activity || '', area: e.area || '', title: e.title || '', details: e.details || '', output: e.output || '', words: e.words || 0, papers: e.papers || 0, status: e.status || 'Completed', problems: e.problems || '', nextSteps: e.nextSteps || '', focus: e.focus || 0, taskId: e.taskId ?? null, createdAt: now, updatedAt: now });
  if (first) award(5, 'Work log for ' + e.date, null);
}

// ------------------------------------------------------------------ prompts for an AI assistant
function context() {
  const p = P(), dl = dateOf(sprintDays());
  return [`Thesis (${p.titleConfirmed ? 'registered title' : 'working title, not yet confirmed'}): ${p.thesisTitle}`,
    `Method: ${p.algorithmName || 'not given'}`,
    `University: ${p.university || 'not given'}. Citation style: ${p.citationStyle || 'not given'}.`,
    `Objectives: ${p.objectives || 'not given'}`, `Dataset: ${p.datasetSummary || 'not given'}`, `Verified results: ${p.resultsSummary || 'none given yet'}`,
    `Status: first full draft due ${fmtDay(dl)} with about ${p.dailyMinutes || 60} minutes a day.`].join('\n');
}
const RULES = 'Integrity rules: never invent results, metrics, dataset details, references, quotations or patient information. Where a fact, number or source is needed and not given above, write [VERIFY: what to check] or [CITATION NEEDED]. Do not include patient details. Plain text only, no Markdown symbols such as # or **; use short headings on their own line and numbered steps.';
async function ask(prompt, outEl) {
  let done = true;
  try { await navigator.clipboard.writeText(prompt); } catch (e) { done = false; }
  outEl.innerHTML = `<b>${done ? 'Prompt copied.' : 'Select and copy this prompt.'}</b> Paste it into the AI assistant you use.<textarea readonly rows="6" aria-label="Prompt" style="margin-top:8px"></textarea>`;
  outEl.querySelector('textarea').value = prompt; outEl.classList.remove('hide');
}

// ------------------------------------------------------------------ views
const VIEWS = ['today', 'plan', 'write', 'log', 'help'];
function route() {
  const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'today';
  VIEWS.forEach(x => $('v-' + x).classList.toggle('hide', x !== v));
  document.querySelectorAll('#nav a').forEach(a => a.toggleAttribute('aria-current', a.getAttribute('href') === '#' + v));
  render();
}

function render() {
  renderToday(); renderPlan(); renderWriteList(); renderLog();
  $('welcome').classList.toggle('hide', !S.starter); $('t-main').classList.toggle('hide', S.starter);
  $('f-data').textContent = S.starter ? 'nothing stored yet' : `${tasks().length} missions · ${(D().workLog || []).length} log entries · ${(D().documents || []).length} drafts`;
  $('h-state').textContent = S.starter ? 'Nothing is stored in this browser yet.' : `Last backup file: ${ago(S.backupAt)}. Last change: ${ago(S.changedAt)}.`;
  $('h-gh').textContent = gh ? `On: saving to ${gh.repo}.` : 'Off on this device.'; $('gh-off').classList.toggle('hide', !gh); $('b-save').disabled = S.starter;
  showSync();
}

function renderToday() {
  const di = dayIndex(), n = sprintDays(), dl = dateOf(n), left = daysBetween(new Date(), dl);
  $('t-day').textContent = di < 1 ? `Sprint starts ${fmtDay(sprintStart())}` : di > n ? 'Sprint finished' : `Day ${di} of ${n}`;
  $('t-sub').textContent = `First draft due ${fmtDay(dl)} · ${left > 0 ? left + ' days left' : left === 0 ? 'due today' : Math.abs(left) + ' days past'} · ${P().titleConfirmed ? '' : 'working title: '}${P().thesisTitle || ''}`;
  const byDay = d => tasks().filter(t => t.targetDay === d && t.status !== 'DROPPED');
  $('t-strip').innerHTML = Array.from({ length: n }, (_, i) => { const d = i + 1, ts = byDay(d), done = ts.filter(t => t.status === 'DONE').length; const pc = ts.length ? Math.round(100 * done / ts.length) : 0; return `<div class="${d === di ? 'now' : ''}" title="Day ${d}: ${done}/${ts.length} done"><i style="height:${pc}%"></i>${d}</div>`; }).join('');
  const all = tasks().filter(t => t.status !== 'DROPPED'), done = all.filter(t => t.status === 'DONE').length;
  const words = (D().chapters || []).reduce((a, c) => a + (c.verifiedWords || 0), 0);
  const today = isoDay(new Date());
  const logMin = (D().workLog || []).filter(w => w.date === today).reduce((a, w) => a + (w.minutes || 0), 0);
  const tt = todaysTasks(), planned = tt.filter(isOpen).reduce((a, t) => a + Math.max(5, (t.estimateMin || 0) - (t.spentMin || 0)), 0);
  $('t-figs').innerHTML = [[`${done}/${all.length}`, 'missions completed', ''], [fmtMin(planned), 'left for today', 'red'], [words.toLocaleString(), 'verified thesis words', ''], [fmtMin(logMin), 'logged today', '']]
    .map(([b, s, c]) => `<div class="fig"><b class="${c}">${esc(b)}</b><span>${esc(s)}</span></div>`).join('');
  $('t-note').textContent = tt.length ? 'Tap "Guide me" for the steps, then mark it done with what you produced.' : 'Nothing is planned for today. Look at the plan for anything overdue.';
  $('t-list').innerHTML = tt.map(card).join('');
  const over = tasks().filter(t => isOpen(t) && t.targetDay && t.targetDay < di && !tt.includes(t));
  $('t-over').innerHTML = over.length ? `<h2>Still open from earlier days</h2><div class="cards">${over.map(card).join('')}</div>` : '';
}
function card(t) {
  const st = t.status, open = isOpen(t);
  return `<article class="card ${st === 'DONE' ? 'done' : ''}" data-id="${esc(t.id)}">
    <div class="meta"><span>${esc(CATS[t.category] || t.category)}</span><span>${fmtMin(Math.max(5, (t.estimateMin || 0) - (t.spentMin || 0)))}</span>${t.mandatory ? '' : '<span>optional</span>'}${t.targetDay ? `<span>day ${esc(t.targetDay)}</span>` : ''}
      <span class="tag ${st === 'DONE' ? 'ok' : st === 'BLOCKED' ? 'red' : ''}">${esc(STATUS[st] || st)}</span></div>
    <h3>${esc(t.title)}</h3>
    ${t.deliverable ? `<div class="note">Deliverable: ${esc(t.deliverable)}</div>` : ''}
    ${st === 'DONE' && t.actualDeliverable ? `<div class="note">Produced: ${esc(t.actualDeliverable)}</div>` : ''}
    ${st === 'BLOCKED' && t.blockedReason ? `<div class="note">Blocked: ${esc(t.blockedReason)}</div>` : ''}
    <div class="row">
      <button type="button" data-act="guide">Guide me</button>
      ${open ? '<button type="button" class="pri" data-act="done">Mark done</button><button type="button" class="ghost" data-act="block">I am stuck</button>' : '<button type="button" class="ghost" data-act="reopen">Reopen</button>'}
    </div>
    <div class="guide hide" data-g></div>
  </article>`;
}
function openGuide(cardEl, t) {
  const g = cardEl.querySelector('[data-g]');
  if (!g.classList.contains('hide')) { g.classList.add('hide'); return; }
  g.classList.remove('hide');
  const steps = String(t.steps || '').split('\n').filter(Boolean);
  g.innerHTML = `${t.purpose ? `<p><b>Why:</b> ${esc(t.purpose)}</p>` : ''}
    ${steps.length ? `<b>Steps</b><ol>${steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
    ${t.criteria ? `<p><b>Done when:</b> ${esc(t.criteria)}</p>` : ''}
    ${t.resources ? `<p class="note">You need: ${esc(String(t.resources).split('\n').join(', '))}</p>` : ''}
    <div class="row"><button type="button" data-act="ask">Copy a prompt for a detailed walk-through</button></div><div class="ai hide" data-out></div>`;
}
function askGuide(cardEl, t) {
  const out = cardEl.querySelector('[data-out]');
  ask(`${context()}\n\n${RULES}\n\nToday's thesis mission: ${t.title}\nWhy it matters: ${t.purpose || ''}\nPlanned steps:\n${t.steps || ''}\nDeliverable: ${t.deliverable || ''}\nDone when: ${t.criteria || ''}\nTime available: about ${Math.max(5, (t.estimateMin || 0) - (t.spentMin || 0))} minutes.\n\nGive a practical walk-through to finish this mission in that time: what to open first and the first two minutes, then numbered steps with a rough time for each, the exact prompt to use with an AI assistant where it would save time (keeping the integrity rules), and a short checklist to confirm it is done. Under 350 words.`, out);
}

function dialog(html, onSubmit, ok = 'Save') {
  const d = $('dlg'), f = $('dlg-f');
  f.innerHTML = html + `<div class="row"><button class="pri" value="ok">${esc(ok)}</button><button value="cancel" formnovalidate>Cancel</button></div>`;
  d.onclose = () => { if (d.returnValue === 'ok') onSubmit(f); };
  d.returnValue = ''; d.showModal();
}
function askDone(id) {
  const t = taskById(id); if (!t) return;
  dialog(`<h3>Mission done</h3><p>${esc(t.title)}</p>
    <label>What did you produce?<textarea id="dd-del" rows="3" required>${esc(t.deliverable || '')}</textarea></label>
    <label>Minutes spent<input id="dd-min" type="number" min="0" max="600" value="${esc(Math.max(0, (t.estimateMin || 0) - (t.spentMin || 0)))}"></label>
    <label><input id="dd-log" type="checkbox" checked style="width:auto;min-height:0"> Also add it to the work log</label>`,
    f => completeTask(id, f.querySelector('#dd-del').value, +f.querySelector('#dd-min').value || 0, f.querySelector('#dd-log').checked));
}
function askBlock(id) {
  const t = taskById(id); if (!t) return;
  dialog(`<h3>What is stopping you?</h3><p>${esc(t.title)}</p>
    <label>Reason<select id="bb-r"><option>Waiting for the supervisor</option><option>Missing data or results</option><option>Waiting for hospital information</option><option>Do not know how to start</option><option>Not enough time today</option><option>Other</option></select></label>
    <label>Note<input id="bb-n"></label>
    <p class="note">If you do not know how to start, close this and use "Guide me" instead: it breaks the mission into small steps.</p>`,
    f => { updateTask(id, x => ({ ...x, status: 'BLOCKED', blockedReason: [f.querySelector('#bb-r').value, f.querySelector('#bb-n').value].filter(Boolean).join(': ') })); commit(); });
}

function renderPlan() {
  const n = sprintDays(), di = dayIndex();
  const opts = Object.entries(STATUS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
  let html = '';
  for (let d = 1; d <= n; d++) {
    const ts = tasks().filter(t => t.targetDay === d);
    html += `<div class="day"><h3>Day ${d}<small>${esc(fmtDay(dateOf(d)))}${d === di ? ' · today' : ''} · ${ts.filter(t => t.status === 'DONE').length}/${ts.length} done</small></h3>
      ${ts.map(t => `<div class="trow" data-id="${esc(t.id)}"><div><div class="t ${t.status === 'DONE' ? 'done' : ''}">${esc(t.title)}</div><div class="note">${esc(CATS[t.category] || t.category)} · ${fmtMin(t.estimateMin || 0)}${t.mandatory ? '' : ' · optional'}</div></div>
        <select aria-label="Status of ${esc(t.title)}" data-st>${opts.replace(`value="${t.status}"`, `value="${t.status}" selected`)}</select></div>`).join('') || '<p class="note">Nothing planned.</p>'}</div>`;
  }
  const other = tasks().filter(t => !t.targetDay || t.targetDay > n);
  if (other.length) html += `<div class="day"><h3>Not yet placed</h3>${other.map(t => `<div class="trow" data-id="${esc(t.id)}"><div class="t">${esc(t.title)}</div><select data-st aria-label="Status">${opts.replace(`value="${t.status}"`, `value="${t.status}" selected`)}</select></div>`).join('')}</div>`;
  $('p-days').innerHTML = html;
  const sel = $('nt-day'); if (!sel.options.length) {
    sel.innerHTML = Array.from({ length: n }, (_, i) => `<option value="${i + 1}">Day ${i + 1} · ${esc(fmtDay(dateOf(i + 1)))}</option>`).join('');
    sel.value = String(Math.min(Math.max(di, 1), n));
    $('nt-cat').innerHTML = Object.entries(CATS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
  }
}
function addTask(e) {
  e.preventDefault();
  const title = $('nt-title').value.trim(); if (!title) return;
  const min = Math.min(300, Math.max(5, +$('nt-min').value || 30));
  D().tasks.push({ id: newId(), requirementId: null, title, category: $('nt-cat').value, purpose: '', steps: '', resources: '', deliverable: $('nt-del').value.trim(), criteria: '', promptKey: null,
    estimateMin: min, spentMin: 0, priority: 'MEDIUM', mandatory: $('nt-must').checked, difficulty: 'MODERATE', status: 'PENDING', targetDay: +$('nt-day').value, dependsOn: '', chapterKey: null,
    xp: Math.max(10, Math.round(min * 0.8)), aiAccelerable: false, external: false, splittable: true, supervisorInstruction: false, fixedDate: null, createdAt: Date.now(), completedAt: null,
    actualDeliverable: '', blockedReason: '', notes: 'Added on the website', fromSeed: false });
  $('nt-title').value = ''; $('nt-del').value = '';
  commit();
}

// ---- writing studio
let curDoc = null, edTimer = null;
const docs = () => (D().documents || []).slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
const chapterLabel = c => c.number === 0 ? c.name : `${c.number}. ${c.name}`;
function renderWriteList() {
  $('d-list').innerHTML = docs().map(d => `<button type="button" class="item" data-doc="${esc(d.id)}" ${String(d.id) === String(curDoc) ? 'aria-current="true"' : ''}><b>${esc(d.title || 'Untitled draft')}</b><small>${esc([d.area, (d.words || 0) + ' words', new Date(d.updatedAt || 0).toLocaleDateString()].filter(Boolean).join(' · '))}</small></button>`).join('') || '<p class="note">No drafts yet.</p>';
  $('d-chap').innerHTML = (D().chapters || []).slice().sort((a, b) => a.number - b.number).map(c => `<div>${esc(chapterLabel(c))}: ${esc(c.verifiedWords || 0)} / ${esc(c.targetWords || 0)} verified words</div>`).join('');
  const d = (D().documents || []).find(x => String(x.id) === String(curDoc));
  if (!d && curDoc) { curDoc = null; showEditor(null); }
}
function showEditor(d) {
  $('ed').classList.toggle('hide', !d); $('ed-empty').classList.toggle('hide', !!d);
  if (!d) return;
  $('ed-area').innerHTML = ['', ...(D().chapters || []).slice().sort((a, b) => a.number - b.number).map(chapterLabel), 'Notes', 'Supervisor email'].map(a => `<option value="${esc(a)}">${esc(a || 'None')}</option>`).join('');
  $('ed-title').value = d.title || ''; $('ed-area').value = d.area || ''; $('ed-text').value = d.content || '';
  $('ed-wc').textContent = `${words(d.content || '')} words`; $('ed-saved').textContent = '';
  $('ed-out').classList.add('hide');
}
// After new data arrives, show it in the open draft unless the user is in the middle of typing there.
function refreshEditor() {
  if (!curDoc || edTimer) return;
  showEditor((D().documents || []).find(x => String(x.id) === String(curDoc)));
}
function openDoc(id) { curDoc = id; showEditor((D().documents || []).find(x => String(x.id) === String(id))); renderWriteList(); }
function newDoc() {
  const now = Date.now(), d = { id: newId(), title: 'Untitled draft', area: '', content: '', words: 0, createdAt: now, updatedAt: now };
  (D().documents ||= []).push(d); commit(); openDoc(d.id); $('ed-title').select();
}
function edInput() {
  $('ed-wc').textContent = `${words($('ed-text').value)} words`; $('ed-saved').textContent = 'Typing…';
  clearTimeout(edTimer); edTimer = setTimeout(edSave, 900);
}
function edSave() {
  clearTimeout(edTimer); edTimer = null;
  const d = (D().documents || []).find(x => String(x.id) === String(curDoc)); if (!d) return;
  const title = $('ed-title').value, area = $('ed-area').value, content = $('ed-text').value;
  if (d.title === title && d.area === area && d.content === content) { $('ed-saved').textContent = ''; return; }
  Object.assign(d, { title, area, content, words: words(content), updatedAt: Date.now() });
  touch(); renderWriteList(); $('ed-saved').textContent = 'Saved';
}
const ACTS = [
  ['Outline this chapter', 'Write a detailed outline for this chapter/area of the thesis: numbered section headings, and under each, two or three lines on what it must say and which facts or sources it needs. Use the draft below only as notes.'],
  ['Turn my notes into prose', 'Turn the notes/draft below into clear academic paragraphs for this chapter. Keep every claim from the notes and add nothing factual that is not there; mark gaps.'],
  ['Improve the selected text', 'Improve the clarity, flow and academic tone of the text below without changing its meaning or adding facts. Return only the improved text.'],
  ['What is missing?', 'Review the draft below as a strict supervisor would: list what is missing for this chapter, weak or unsupported claims, and every fact, number or citation that must be verified. Be specific and brief.'],
];
function runAct(i) {
  edSave();
  const ta = $('ed-text'), sel = ta.value.slice(ta.selectionStart, ta.selectionEnd);
  const text = i === 2 && sel.trim() ? sel : ta.value;
  if (!text.trim() && i !== 0) { $('ed-out').classList.remove('hide'); $('ed-out').textContent = 'Write some notes or text first.'; return; }
  const [, instr] = ACTS[i];
  ask(`${context()}\n\n${RULES}\n\nChapter/area: ${$('ed-area').value || 'not chosen'}\nDraft title: ${$('ed-title').value}\n\n${instr}\n\n--- DRAFT ---\n${text.slice(0, 60000) || '(empty)'}`, $('ed-out'));
}
async function copy(text, btn) {
  try { await navigator.clipboard.writeText(text); flash(btn, 'Copied'); } catch (e) { flash(btn, 'Select the text and copy it'); }
}
function flash(btn, t) { const o = btn.textContent; btn.textContent = t; setTimeout(() => btn.textContent = o, 1800); }
const safeName = s => (String(s || 'draft').replace(/[^\w \-]+/g, '').trim() || 'draft').slice(0, 80);
const docHtml = (title, text) => `<html><head><meta charset="utf-8"><title>${esc(title)}</title></head><body style="font-family:'Times New Roman',serif;font-size:12pt;line-height:1.5"><h1>${esc(title)}</h1>${String(text).split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('')}</body></html>`;
function downloadFile(filename, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type })), x = document.createElement('a');
  x.href = url; x.download = filename; document.body.append(x); x.click(); x.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function download(btn, filename, data, type) { downloadFile(filename, data, type); flash(btn, 'Downloaded'); }

// ---- work log
function fillSelect(id, list, first) { $(id).innerHTML = (first ? [`<option value="">${esc(first)}</option>`] : []).concat(list.map(x => Array.isArray(x) ? `<option value="${esc(x[0])}">${esc(x[1])}</option>` : `<option>${esc(x)}</option>`)).join(''); }
function minutesBetween(a, b) { if (!a || !b) return null; const [h1, m1] = a.split(':').map(Number), [h2, m2] = b.split(':').map(Number); let d = h2 * 60 + m2 - (h1 * 60 + m1); if (d < 0) d += 1440; return d; }
let minTouched = false;
function resetLog() {
  $('logform').reset(); $('l-id').value = ''; $('l-date').value = isoDay(new Date()); minTouched = false;
  $('l-save').textContent = 'Save entry'; $('l-cancel').classList.add('hide');
}
function renderLog() {
  if (!$('l-act').options.length) { fillSelect('l-act', ACTIVITIES); fillSelect('l-area', AREAS); fillSelect('l-status', LOG_STATUS); resetLog(); }
  const cur = $('l-task').value;
  fillSelect('l-task', tasks().filter(t => t.status !== 'DROPPED').map(t => [String(t.id), `Day ${t.targetDay || '–'}: ${t.title}`]), 'None'); $('l-task').value = cur;
  const rows = (D().workLog || []).slice().sort((a, b) => b.date.localeCompare(a.date) || String(b.startTime || '').localeCompare(String(a.startTime || '')) || (b.createdAt || 0) - (a.createdAt || 0));
  const groups = {}; rows.forEach(r => (groups[r.date] ||= []).push(r));
  $('l-list').innerHTML = Object.entries(groups).map(([d, rs]) => `<h3 style="margin-top:24px">${esc(fmtDay(parseDay(d)))} <small class="note">· ${fmtMin(rs.reduce((a, r) => a + (r.minutes || 0), 0))}</small></h3>
    <table class="stack"><thead><tr><th>Time</th><th>What I worked on</th><th>Activity</th><th>Output</th><th>Status</th><th></th></tr></thead><tbody>
    ${rs.map(r => `<tr data-log="${esc(r.id)}"><td>${esc([r.startTime, r.endTime].filter(Boolean).join('–'))} ${r.minutes ? esc(fmtMin(r.minutes)) : ''}</td><td><b>${esc(r.title)}</b>${r.details ? `<div class="note">${esc(r.details)}</div>` : ''}</td><td>${esc(r.activity)}${r.area ? `<div class="note">${esc(r.area)}</div>` : ''}</td><td>${esc(r.output)}${r.words ? `<div class="note">${esc(r.words)} words</div>` : ''}</td><td>${esc(r.status)}</td><td><button type="button" class="ghost" data-edit>Edit</button><button type="button" class="ghost" data-delete>Delete</button></td></tr>`).join('')}
    </tbody></table>`).join('') || '<p class="note">No entries yet. Add what you worked on today above.</p>';
}
function saveLog(e) {
  e.preventDefault();
  const v = id => $(id).value.trim(), num = id => Math.max(0, parseInt($(id).value, 10) || 0);
  const entry = { date: v('l-date') || isoDay(new Date()), startTime: v('l-start'), endTime: v('l-end'), minutes: num('l-min'), activity: v('l-act'), area: v('l-area'), title: v('l-title'), details: v('l-det'), output: v('l-out'),
    words: num('l-words'), papers: num('l-papers'), status: v('l-status'), problems: v('l-prob'), nextSteps: v('l-next'), focus: num('l-focus'), taskId: v('l-task') ? Number(v('l-task')) : null };
  const id = $('l-id').value;
  if (id) { const r = (D().workLog || []).find(x => String(x.id) === id); if (r) Object.assign(r, entry, { updatedAt: Date.now() }); }
  else addLog(entry);
  resetLog(); commit();
}
function editLog(id) {
  const r = (D().workLog || []).find(x => String(x.id) === String(id)); if (!r) return;
  const set = (k, val) => { $(k).value = val ?? ''; };
  set('l-id', r.id); set('l-date', r.date); set('l-start', r.startTime); set('l-end', r.endTime); set('l-min', r.minutes || ''); set('l-act', r.activity); set('l-area', r.area); set('l-title', r.title); set('l-det', r.details); set('l-out', r.output);
  set('l-words', r.words || ''); set('l-papers', r.papers || ''); set('l-status', r.status); set('l-prob', r.problems); set('l-next', r.nextSteps); set('l-focus', String(r.focus || 0)); set('l-task', r.taskId == null ? '' : String(r.taskId));
  minTouched = true; $('l-save').textContent = 'Save changes'; $('l-cancel').classList.remove('hide'); $('logform').scrollIntoView({ behavior: 'smooth' });
}

// ---- Excel (.xlsx) writer: Office Open XML in a stored zip, as in the app's Xlsx.kt
const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (~c) >>> 0; };
function zip(files) {
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  for (const f of files) {
    const n = enc.encode(f.name), d = enc.encode(f.data), c = crc32(d);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(12, 0x21, true);
    h.setUint32(14, c, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, n.length, true);
    parts.push(h, n, d);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(14, 0x21, true);
    ch.setUint32(16, c, true); ch.setUint32(20, d.length, true); ch.setUint32(24, d.length, true); ch.setUint16(28, n.length, true); ch.setUint32(42, off, true);
    central.push(ch, n); off += 30 + n.length + d.length;
  }
  const size = central.reduce((a, x) => a + x.byteLength, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  return [...parts, ...central, e];
}
const xesc = s => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const colName = i => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
const serial = iso => (parseDay(iso) - new Date(1899, 11, 30)) / 864e5;
function sheetXml(cols, rows) {
  const cell = (v, r, c) => { const ref = colName(c) + r; if (v == null || v === '') return ''; if (v.day) return `<c r="${ref}" s="1"><v>${Math.round(serial(v.day))}</v></c>`; if (typeof v === 'number') return `<c r="${ref}" s="3"><v>${v}</v></c>`; const s = String(v); return `<c r="${ref}" t="inlineStr" s="${/^[=+\-@]/.test(s) ? 3 : 3}"><is><t xml:space="preserve">${xesc(s)}</t></is></c>`; };
  const head = `<row r="1">${cols.map((c, i) => `<c r="${colName(i)}1" t="inlineStr" s="2"><is><t>${xesc(c[0])}</t></is></c>`).join('')}</row>`;
  const body = rows.map((r, ri) => `<row r="${ri + 2}">${r.map((v, ci) => cell(v, ri + 2, ci)).join('')}</row>`).join('');
  const last = colName(cols.length - 1) + (rows.length + 1);
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c[1]}" customWidth="1"/>`).join('')}</cols><sheetData>${head}${body}</sheetData>${rows.length ? `<autoFilter ref="A1:${last}"/>` : ''}</worksheet>`;
}
function logTables() {
  const rows = (D().workLog || []).slice().sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ? 0 : 1) - (b.startTime ? 0 : 1) || String(a.startTime).localeCompare(String(b.startTime)) || (a.createdAt || 0) - (b.createdAt || 0));
  const dayName = d => parseDay(d).toLocaleDateString('en-GB', { weekday: 'long' });
  const cols = [['Date', 12], ['Day', 11], ['Start Time', 10], ['End Time', 10], ['Duration (min)', 13], ['Duration (hours)', 14], ['Activity Type', 24], ['Thesis Chapter / Area', 24], ['What I Worked On', 40], ['Details / Description', 50], ['Output / Deliverable', 36], ['Words Written', 12], ['Papers Read', 11], ['Status', 12], ['Problems / Blockers', 36], ['Next Steps', 36], ['Focus (1-5)', 10], ['Linked Mission', 36], ['Entry Saved At', 18]];
  const data = rows.map(r => [{ day: r.date }, dayName(r.date), r.startTime, r.endTime, r.minutes || 0, Math.round((r.minutes || 0) / 6) / 10, r.activity, r.area, r.title, r.details, r.output, r.words || 0, r.papers || 0, r.status, r.problems, r.nextSteps, r.focus || '', taskById(r.taskId)?.title || '', new Date(r.updatedAt || r.createdAt || 0).toLocaleString('en-GB')]);
  const days = [...new Set(rows.map(r => r.date))];
  const sumCols = [['Date', 12], ['Day', 11], ['Log Entries', 11], ['Logged Time (min)', 16], ['Logged Time (hours)', 17], ['Words Written', 13], ['Papers Read', 11], ['Missions Completed', 17], ['Activities', 50]];
  const sum = days.map(d => { const rs = rows.filter(r => r.date === d), m = rs.reduce((a, r) => a + (r.minutes || 0), 0); return [{ day: d }, dayName(d), rs.length, m, Math.round(m / 6) / 10, rs.reduce((a, r) => a + (r.words || 0), 0), rs.reduce((a, r) => a + (r.papers || 0), 0), tasks().filter(t => t.completedAt && isoDay(new Date(t.completedAt)) === d).length, [...new Set(rs.map(r => r.activity).filter(Boolean))].join(', ')]; });
  return { cols, data, sumCols, sum };
}
function xlsxParts() {
  const { cols, data, sumCols, sum } = logTables();
  const ns = 'http://schemas.openxmlformats.org/';
  return zip([
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>` },
    { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${ns}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${ns}spreadsheetml/2006/main" xmlns:r="${ns}officeDocument/2006/relationships"><sheets><sheet name="Work Log" sheetId="1" r:id="rId1"/><sheet name="Daily Summary" sheetId="2" r:id="rId2"/></sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${ns}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${ns}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${ns}officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: 'xl/styles.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="${ns}spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF4B3FB5"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>` },
    { name: 'xl/worksheets/sheet1.xml', data: sheetXml(cols, data) },
    { name: 'xl/worksheets/sheet2.xml', data: sheetXml(sumCols, sum) },
  ]);
}

// ------------------------------------------------------------------ events
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const cardEl = b.closest('[data-id]'), t = cardEl && taskById(cardEl.dataset.id);
  switch (b.dataset.act) {
    case 'guide': return openGuide(cardEl, t);
    case 'ask': return askGuide(cardEl, t);
    case 'done': return askDone(t.id);
    case 'block': return askBlock(t.id);
    case 'reopen': updateTask(t.id, x => ({ ...x, status: 'PENDING', completedAt: null })); return commit();
  }
  if (b.dataset.doc) return openDoc(b.dataset.doc);
  const tr = b.closest('[data-log]');
  if (tr && b.hasAttribute('data-edit')) return editLog(tr.dataset.log);
  if (tr && b.hasAttribute('data-delete')) { dialog('<h3>Delete this entry?</h3><p>It is also removed from the phone when you next bring this website\'s file in there.</p>', () => { D().workLog = D().workLog.filter(x => String(x.id) !== tr.dataset.log); commit(); }, 'Delete'); }
});
document.addEventListener('change', e => { const s = e.target.closest('[data-st]'); if (s) { const id = s.closest('[data-id]').dataset.id; setStatus(id, s.value); if (s.value === 'DONE') renderPlan(); } });
$('taskform').addEventListener('submit', addTask);
$('logform').addEventListener('submit', saveLog);
$('l-cancel').onclick = resetLog;
$('l-min').addEventListener('input', () => { minTouched = true; });
for (const id of ['l-start', 'l-end']) $(id).addEventListener('change', () => { const m = minutesBetween($('l-start').value, $('l-end').value); if (m != null && (!minTouched || !$('l-min').value)) $('l-min').value = m; });
$('d-new').onclick = newDoc;
$('ed-text').addEventListener('input', edInput);
$('ed-title').addEventListener('input', edInput);
$('ed-area').addEventListener('change', edSave);
$('ed-acts').innerHTML = ACTS.map(([l], i) => `<button type="button" data-ai="${i}">${esc(l)}</button>`).join('');
$('ed-acts').addEventListener('click', e => { const b = e.target.closest('[data-ai]'); if (b) runAct(+b.dataset.ai); });
$('ed-copy').onclick = e => { edSave(); copy($('ed-text').value, e.currentTarget); };
$('ed-doc').onclick = e => { edSave(); download(e.currentTarget, safeName($('ed-title').value) + '.doc', docHtml($('ed-title').value, $('ed-text').value), 'application/msword'); };
$('ed-md').onclick = e => { edSave(); download(e.currentTarget, safeName($('ed-title').value) + '.md', `# ${$('ed-title').value}\n\n${$('ed-text').value}\n`, 'text/markdown'); };
$('ed-del').onclick = () => dialog('<h3>Delete this draft?</h3><p>It is also removed from the phone when you next bring this website\'s file in there.</p>', () => { D().documents = D().documents.filter(x => String(x.id) !== String(curDoc)); curDoc = null; showEditor(null); commit(); }, 'Delete');
$('l-xlsx').onclick = e => download(e.currentTarget, `PhDQuest-WorkLog-${isoDay(new Date())}.xlsx`, new Blob(xlsxParts()), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
$('sync-now').onclick = async () => { if (!gh) return backup(); syncErr = null; await pull(); };
$('b-save').onclick = backup;
$('gh-off').onclick = () => { gh = null; localStorage.removeItem(GH); syncErr = null; render(); };
$('file').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) bringIn(f); });
document.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if ('file' in b.dataset) $('file').click(); else if ('ghset' in b.dataset) setupGithub(); else if ('blank' in b.dataset) startBlank(); });
// Another tab of this website changed the data.
addEventListener('storage', e => { if (e.key === LS && load()) { markClean(); render(); refreshEditor(); } });
addEventListener('hashchange', route);
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (edTimer) edSave(); if (S.dirty) save(); } else pull(); });
addEventListener('pagehide', () => { if (edTimer) edSave(); });

// Stacked table rows on small screens take their labels from the column headings.
new MutationObserver(() => { for (const c of document.querySelectorAll('.stack td:not([data-l])')) c.dataset.l = c.closest('table').rows[0].cells[c.cellIndex]?.textContent || ''; }).observe($('l-list'), { childList: true, subtree: true });

route();
navigator.storage?.persist?.().catch(() => { });
navigator.serviceWorker?.register('sw.js').catch(() => { });
if (gh) pull();
setInterval(() => { if (!document.hidden) gh ? pull() : showSync(); }, 60000);
}
