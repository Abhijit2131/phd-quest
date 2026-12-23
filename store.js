// Data and actions of PhD Quest. Everything lives in this browser and, if the user connects one, in a
// PRIVATE GitHub repository. Lessons, prompts and thesis texts come from the user's own private file.
import * as R from './rules.js';
import * as A from './academy-rules.js';

const LS = 'phdquest-web-v1', GH = 'phdquest-web-github', PACK = 'phdquest-pack', TIMER = 'phdquest-timer';
const GH_FILE = 'phdquest-data.json', GH_PACK = 'phdquest-pack.json';
const { iso, OPEN, CH } = R;
export const todayIso = () => iso(new Date());
export const dayOfMs = ms => iso(new Date(ms));
let lastId = 0;
export const newId = () => { let v = Date.now() * 1000 + Math.floor(Math.random() * 1000); if (v <= lastId) v = lastId + 1; return lastId = v; };
const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };

// ---------------------------------------------------------------- records (field names as in the phone app)
const PROFILE = {
  id: 1, name: '', thesisTitle: '', titleConfirmed: false, algorithmName: '', university: '', citationStyle: '', supervisorName: '', objectives: '', datasetSummary: '', resultsSummary: '',
  sprintStart: '', sprintDays: 15, dailyMinutes: 60, onboarded: false, lastPlanDate: '', thesisSubmitted: false, hospitalTimeSeparate: true, validationStatus: 'Initiated', approvedTarget: null, protocolNote: '',
  sessionTime: '19:00', sessionOn: true, theme: 'dark', animations: true, focusMinutes: 25, breakMinutes: 5,
};
const now = () => Date.now();
const NEW = {
  tasks: () => ({ requirementId: null, title: '', category: 'OTHER', purpose: '', steps: '', resources: '', deliverable: '', criteria: '', promptKey: null, estimateMin: 20, spentMin: 0, priority: 'MEDIUM', mandatory: true, difficulty: 'MODERATE', status: 'PENDING', targetDay: null, dependsOn: '', chapterKey: null, xp: 0, aiAccelerable: false, external: false, splittable: true, supervisorInstruction: false, fixedDate: null, createdAt: now(), completedAt: null, actualDeliverable: '', blockedReason: '', notes: '', fromSeed: false }),
  slots: () => ({ taskId: 0, date: '', minutes: 0 }),
  revisions: () => ({ at: now(), reason: '', summary: '', feasibility: '', mandatoryLoad: 0, capacity: 0, deficit: 0, deadlineChange: false }),
  requirements: () => ({ at: now(), raw: '', kind: 'TASK', category: 'OTHER', title: '', status: 'confirmed', notes: '' }),
  chapters: () => ({ key: '', number: 0, name: '', sections: '', targetWords: 0, verifiedWords: 0, status: 'NOT_STARTED', availableInfo: '', pendingInfo: '', figures: 0, tables: 0, references: 0, feedback: '', revision: '', criteria: 'Every section drafted, verified against sources, and accepted by your supervisor', needsValidation: false, weight: 1 }),
  visits: () => ({ date: '', durationMin: 0, patientsTested: 0, patientsApproximate: false, successful: 0, incomplete: 0, observations: '', issues: '', findings: '', pending: '' }),
  events: () => ({ kind: 'meeting', date: '', time: '10:00', title: '', notes: '', done: false }),
  focus: () => ({ taskId: null, date: todayIso(), startedAt: now(), endedAt: now(), minutes: 0, achieved: '', mode: 'focus' }),
  journal: () => ({ completed: '', pending: '', difficulties: '', unplanned: '', additional: '', remember: '', at: now() }),
  xp: () => ({ at: now(), amount: 0, reason: '', taskId: null }),
  achievements: () => ({ unlockedAt: now() }),
  overrides: () => ({ minutes: 0, rest: false, note: '' }),
  aiOutputs: () => ({ at: now(), promptKey: '', taskId: null, text: '', verified: false, source: 'external' }),
  workLog: () => ({ date: todayIso(), startTime: '', endTime: '', minutes: 0, activity: '', area: '', title: '', details: '', output: '', words: 0, papers: 0, status: 'Completed', problems: '', nextSteps: '', focus: 0, taskId: null, createdAt: now(), updatedAt: now() }),
  documents: () => ({ title: '', area: '', content: '', words: 0, createdAt: now(), updatedAt: now() }),
};
const LESSON = () => ({ position: 0, predictionSeen: false, prediction: '', startedAt: now(), lastOpenedAt: now(), finishedAt: null, minutes: 0, bookmarked: false, note: '', explanation: '' });
const CHAPTERS = [['front', 'Front matter, abstract & references'], ['intro', 'Introduction'], ['lit', 'Literature Review'], ['method', 'Methodology'], ['impl', 'Implementation'], ['results', 'Results & Discussion'], ['concl', 'Conclusion']];
const blank = () => ({ version: 1, exportedAt: now(), profile: { ...PROFILE, sprintStart: todayIso() }, ...Object.fromEntries(Object.keys(R.TABLES).map(t => [t, []])), academy: { state: null, lessons: [], attempts: [], cards: [], doubts: [], viva: [], awards: [] } });

// ---------------------------------------------------------------- state
// data: current data; base: the phone data last merged; sha: the GitHub version last read or written;
// start: the data this browser's unsent edits began from; dirty: edits not yet on GitHub.
export let S = { data: blank(), base: null, start: null, dirty: false, sha: null, savedAt: 0, changedAt: 0, backupAt: 0, starter: true };
export let kit = null, academy = null, search = null, plan = null, storeErr = false;
let priv = null, clean, onChange = () => { }, onParty = () => { }, onToast = () => { };
export const listen = (change, party, toast) => { onChange = change; onParty = party; onToast = toast; };
const shape = d => {
  for (const t of Object.keys(R.TABLES)) if (!Array.isArray(d[t])) d[t] = [];
  d.profile = { ...PROFILE, ...d.profile };
  if (d.tasks.length || d.workLog.length || d.chapters.length) d.profile.onboarded = true;
  d.academy ??= {}; d.academy.state ??= null; for (const t of Object.keys(R.ACADEMY)) if (!Array.isArray(d.academy[t])) d.academy[t] = [];
  return d;
};
export function load() {
  const l = read(LS); if (l?.data?.profile) S = l;
  shape(S.data); clean = structuredClone(S.data); usePrivate(read(PACK));
}
const persist = () => { try { localStorage.setItem(LS, JSON.stringify(S)); storeErr = false; } catch { storeErr = true; } };
function touch() {
  if (!S.dirty) { S.start = structuredClone(clean); S.dirty = true; }
  S.starter = false; S.changedAt = now(); viewCache = null; persist(); scheduleSave();
}
export const commit = () => { touch(); onChange(); };
export const D = () => S.data, P = () => S.data.profile;
export const theSprint = () => R.sprint(P());
export const dayIdx = () => theSprint().dayIndex(todayIso());
const find = (t, id) => D()[t].find(r => String(r.id) === String(id));
export const task = id => find('tasks', id), chapter = id => find('chapters', id), doc = id => find('documents', id), logEntry = id => find('workLog', id), visit = id => find('visits', id), event = id => find('events', id);
const add = (t, rec) => { const r = { id: newId(), ...NEW[t](), ...rec }; D()[t].push(r); return r; };
const remove = (t, id) => { D()[t] = D()[t].filter(r => String(r.id) !== String(id)); };
export const isOpen = t => OPEN.has(t.status);
export const remaining = t => Math.max(t.estimateMin - (t.spentMin || 0), ['PARTIAL', 'IN_PROGRESS'].includes(t.status) ? 5 : 0);
export const depIds = t => String(t.dependsOn || '').split(',').map(x => x.trim()).filter(Boolean);
export const catLabel = c => kit?.categories?.[c] || R.CATS[c] || R.CATS.OTHER;

// ---------------------------------------------------------------- the private file: lessons, prompts and thesis texts
function usePrivate(p) {
  priv = p; kit = p?.kit || null; academy = null; search = null; viewCache = null;
  if (p?.pack) try { academy = new A.Academy(A.checkPack(p.pack)); search = new A.Search(academy, kit); } catch (e) { console.error(e); }
}
export const hasPrivate = () => !!priv;
export const packInfo = () => academy && { version: academy.pack.version, date: academy.pack.date, notes: academy.pack.notes };
function setPrivate(p, upload = true) {
  if (p.pack) A.checkPack(p.pack);
  try { localStorage.setItem(PACK, JSON.stringify(p)); } catch { throw new Error('This browser has no room left to store the lessons.'); }
  usePrivate(p); if (upload && gh) { S.packSha = null; persist(); syncPack().catch(() => { }); }
}

// ---------------------------------------------------------------- planning
const planTask = t => ({ id: t.id, title: t.title, category: t.category, minutes: remaining(t), priority: t.priority, mandatory: t.mandatory, deps: depIds(t).map(x => D().tasks.find(y => String(y.id) === x)?.id ?? x), targetDay: t.targetDay, splittable: t.splittable !== false, blocked: t.status === 'BLOCKED', supervisor: !!t.supervisorInstruction, ai: !!t.aiAccelerable, chapterKey: t.chapterKey });
export const planTasks = () => D().tasks.filter(t => isOpen(t) && !t.external && remaining(t) > 0).map(planTask);
export const minutesOn = d => D().focus.filter(f => f.date === d).reduce((a, f) => a + f.minutes, 0);
/** Plans from today to the locked deadline. Past days are kept as history; the deadline never moves here. */
function replan(reason, { ids = new Set(), merged = 0, record = true } = {}) {
  const p = P(); if (!p.onboarded || !R.validDay(p.sprintStart)) { plan = null; return ''; }
  const s = theSprint(), t0 = todayIso(), first = Math.max(1, s.dayIndex(t0)), over = new Map(D().overrides.map(o => [o.date, o])), days = [];
  for (let d = first; d <= s.days; d++) { const date = s.dateOf(d), o = over.get(date); days.push({ day: d, cap: o?.minutes ?? p.dailyMinutes, used: date === t0 ? minutesOn(t0) : 0, rest: !!o?.rest }); }
  const seen = new Set(), past = D().slots.filter(x => x.date < t0 && !seen.has(x.taskId + x.date) && seen.add(x.taskId + x.date)), old = D().slots.filter(x => x.date >= t0);
  const before = old.map(x => ({ taskId: x.taskId, day: s.dayIndex(x.date), minutes: x.minutes }));
  plan = R.schedule(planTasks(), days, first, s.days);
  const next = plan.slots.map((x, i) => ({ id: R.epochDay(s.dateOf(x.day)) * 1e5 + i, taskId: x.taskId, date: s.dateOf(x.day), minutes: x.minutes }));
  const sig = l => l.map(x => `${x.taskId}|${x.date}|${x.minutes}`).sort().join();
  if (sig(old) !== sig(next)) D().slots = [...past, ...next]; else if (past.length + old.length !== D().slots.length) D().slots = [...past, ...old];
  const summary = R.planDiff(before, plan.slots, ids, plan.report, merged), r = plan.report;
  if (record) add('revisions', { reason, summary, feasibility: r.feasibility, mandatoryLoad: r.mandatoryLoad, capacity: r.capacity, deficit: r.deficit });
  p.lastPlanDate = t0; return summary;
}
/** Plans again after a change, saves, and tells the user what moved. */
function changed(reason, opt = {}) { const s = replan(reason, opt); commit(); if (opt.record !== false && s) onToast(s); return s; }
/** Once a day unfinished work moves forward; otherwise only the numbers are recalculated. */
export function freshPlan() {
  const p = P(); if (S.starter || !p.onboarded) return;
  const t0 = todayIso(), snap = structuredClone(S.data);
  if (p.lastPlanDate === t0) replan('Plan loaded', { record: false });
  else {
    const missed = new Set(D().slots.filter(s => p.lastPlanDate && s.date >= p.lastPlanDate && s.date < t0).map(s => s.taskId).filter(id => { const t = task(id); return t && isOpen(t); }));
    replan(missed.size ? `New day: ${missed.size} unfinished mission(s) moved forward` : 'New day', { record: missed.size > 0 });
  }
  if (!R.same(snap, S.data)) touch();
}

// ---------------------------------------------------------------- views computed from the data
export function todayView() {
  const t0 = todayIso(), di = Math.max(1, dayIdx()), mins = new Map(), dep = new Map();
  D().slots.filter(s => s.date === t0).forEach(s => mins.set(String(s.taskId), (mins.get(String(s.taskId)) || 0) + s.minutes));
  D().tasks.forEach(t => depIds(t).forEach(d => dep.set(d, (dep.get(d) || 0) + 1)));
  const cand = (t, m) => ({ id: t.id, minutes: m, mandatory: t.mandatory, score: R.score(planTask(t), dep.get(String(t.id)) || 0, di) }), placed = new Set(D().slots.map(s => String(s.taskId)));
  const c = [...mins].map(([id, m]) => [task(id), m]).filter(([t]) => t && isOpen(t)).map(([t, m]) => cand(t, m));
  const pool = D().tasks.filter(t => isOpen(t) && !t.mandatory && !t.external && !mins.has(String(t.id)) && t.status !== 'BLOCKED').sort((a, b) => !placed.has(String(a.id)) - !placed.has(String(b.id)) || (a.targetDay ?? 99) - (b.targetDay ?? 99)).map(t => cand(t, remaining(t)));
  const quests = R.quests(c, pool).map(q => ({ ...q, task: task(q.id) })), done = D().tasks.filter(t => t.completedAt && dayOfMs(t.completedAt) === t0), core = quests.filter(q => q.type !== 'BONUS');
  return { quests, done, core, main: quests.find(q => q.type === 'MAIN'), total: core.length + done.length, planned: [...mins.values()].reduce((a, b) => a + b, 0) };
}
export const totalXp = () => D().xp.reduce((a, x) => a + x.amount, 0);
export const chapterWeight = c => (CH[c.status] || CH.NOT_STARTED)[1];
export function thesis() {
  const c = D().chapters, w = c.reduce((a, x) => a + (x.weight ?? 1), 0), words = c.reduce((a, x) => a + (x.verifiedWords || 0), 0), target = c.reduce((a, x) => a + (x.targetWords || 0), 0);
  return { draft: w > 0 ? c.reduce((a, x) => a + chapterWeight(x) * (x.weight ?? 1), 0) / w : null, words, target, wordShare: target ? Math.min(1, words / target) : null, drafted: c.filter(x => chapterWeight(x) >= .7).length };
}
export const activeDays = () => new Set([...D().focus.filter(f => f.minutes >= 5).map(f => f.date), ...D().tasks.filter(t => t.completedAt).map(t => dayOfMs(t.completedAt)), ...D().workLog.filter(w => w.minutes >= 5).map(w => w.date)]);
export const streak = () => R.streak(activeDays(), new Set(D().overrides.filter(o => o.rest).map(o => o.date)), todayIso());
export const patients = () => ({ n: D().visits.reduce((a, v) => a + v.patientsTested, 0), approx: D().visits.some(v => v.patientsApproximate), ok: D().visits.reduce((a, v) => a + v.successful, 0), failed: D().visits.reduce((a, v) => a + v.incomplete, 0) });
let viewCache = null;
export const academyView = () => !academy ? null : viewCache?.day === todayIso() ? viewCache.v : (viewCache = { day: todayIso(), v: A.academyView(academy, D().academy, todayIso()) }).v;

// ---------------------------------------------------------------- rewards
function award(amount, reason, taskId = null) {
  if (amount <= 0) return; const b = totalXp(); add('xp', { amount, reason, taskId });
  const l = R.levelOf(b + amount); onParty({ xp: amount, reason, level: l.number > R.levelOf(b).number ? l.name : null });
}
function achievements() {
  const t = D().tasks, c = D().chapters, of = f => t.filter(f), op = l => l.filter(isOpen).length, dn = l => l.filter(x => x.status === 'DONE').length;
  const lit = of(x => x.mandatory && x.category === 'LITERATURE'), meth = of(x => x.mandatory && ['METHODOLOGY', 'ALGORITHM', 'SVM_MODEL'].includes(x.category)), sp = of(x => x.fromSeed && x.mandatory);
  const got = R.earned({ onboarded: P().onboarded, words: thesis().words, missions: dn(t), drafted: thesis().drafted, chapters: c.length, litOpen: op(lit), litDone: dn(lit), methOpen: op(meth), methDone: dn(meth), visits: D().visits.length, longest: streak().longest, stuck: D().xp.filter(x => x.reason.startsWith('Stuck recovery')).length, sprintOpen: op(sp), sprintDone: dn(sp), submitted: P().thesisSubmitted });
  const have = new Set(D().achievements.map(a => a.key)), fresh = got.filter(k => !have.has(k));
  fresh.forEach(key => D().achievements.push({ key, unlockedAt: now() }));
  if (fresh.length) onParty({ xp: 0, reason: 'Achievement unlocked', badges: fresh.map(k => R.ACHIEVEMENTS.find(a => a.key === k).title) });
}

// ---------------------------------------------------------------- missions
const cap = s => (s || '').trim();
function manual(taskId, minutes, note) { add('focus', { taskId: taskId ?? null, startedAt: now() - minutes * 6e4, minutes, achieved: note, mode: 'manual' }); const t = taskId != null && task(taskId); if (t) t.spentMin += minutes; }
function insertDrafts(drafts, requirementId, fromSeed = false) {
  const ids = {};
  drafts.forEach(d => { ids[d.key] = add('tasks', { requirementId, title: d.title, category: d.category, purpose: d.purpose, steps: d.steps.join('\n'), resources: d.resources.join('\n'), deliverable: d.deliverable, criteria: d.criteria, promptKey: d.promptKey, estimateMin: d.minutes, priority: d.priority, mandatory: d.mandatory, difficulty: d.difficulty, targetDay: d.targetDay, chapterKey: d.chapterKey, xp: R.xpFor(d.minutes, d.difficulty), aiAccelerable: d.ai, external: d.external, splittable: d.splittable, supervisorInstruction: d.supervisor, fromSeed }).id; });
  drafts.filter(d => d.deps.length).forEach(d => { task(ids[d.key]).dependsOn = d.deps.map(k => ids[k]).filter(Boolean).join(','); });
  return new Set(Object.values(ids));
}
export const mission = {
  complete(id, made, minutes = 0) {
    const t = task(id); if (!t || !isOpen(t)) return; if (minutes > 0) manual(id, minutes, made);
    Object.assign(t, { status: 'DONE', completedAt: now(), actualDeliverable: cap(made) });
    const c = D().chapters.find(x => x.key === t.chapterKey);
    if (c) {
      const l = t.title.toLowerCase(), to = l.startsWith('draft') || l.includes('write') || l.startsWith('document') || l.startsWith('explain') ? 'DRAFTING' : l.includes('outline') ? 'OUTLINE' : 'INFO_COLLECTION';
      if (CH[to][1] > chapterWeight(c)) c.status = to; c.availableInfo = cap(`${c.availableInfo || ''}\n✓ ${t.title}${t.actualDeliverable ? ': ' + t.actualDeliverable : ''}`);
    }
    award(t.xp > 0 ? t.xp : R.xpFor(t.estimateMin, t.difficulty), 'Mission completed: ' + t.title, t.id); achievements(); changed('Mission completed: ' + t.title, { record: false });
  },
  partial(id, share, note, minutes) {
    const t = task(id); if (!t) return; if (minutes > 0) manual(id, minutes, note);
    t.estimateMin = t.spentMin + Math.max(5, Math.trunc((1 - share) * t.estimateMin)); t.status = 'PARTIAL'; t.notes = cap(`${t.notes || ''}\nPartial (${Math.round(share * 100)}%): ${note}`);
    award(Math.trunc(t.xp * share * .8), 'Partial progress: ' + t.title, t.id); changed('Partially completed: ' + t.title);
  },
  block(id, why) { const t = task(id); t.status = 'BLOCKED'; t.blockedReason = why; changed(`Blocked: ${t.title} (${why})`); },
  unblock(id) { const t = task(id); t.status = t.spentMin > 0 ? 'PARTIAL' : 'PENDING'; t.blockedReason = ''; changed('Unblocked: ' + t.title); },
  reschedule(id, d) { const t = task(id); t.targetDay = d; changed(`Rescheduled by you: ${t.title} → Day ${d}`); },
  update(id, f) { const t = Object.assign(task(id), f); t.xp = R.xpFor(t.estimateMin, t.difficulty); changed('Edited: ' + t.title); },
  postpone(ids, why) { ids.map(task).filter(Boolean).forEach(t => { t.status = 'POSTPONED'; t.notes = cap(`${t.notes || ''}\nPostponed after the draft: ${why}`); }); changed(`Approved postponement of ${ids.length} task(s): ${why}`); },
  restore(id) { const t = task(id); t.status = 'PENDING'; changed('Returned to plan: ' + t.title); },
};

// ---------------------------------------------------------------- focus timer (kept on this device only)
export const timer = {
  get: () => read(TIMER),
  set(t) { t ? localStorage.setItem(TIMER, JSON.stringify(t)) : localStorage.removeItem(TIMER); },
  elapsed(t = this.get()) { return t ? t.accum + (t.startedAt ? now() - t.startedAt : 0) : 0; },
  status(id, from, to) { const t = id && task(id); if (t && from.includes(t.status)) { t.status = to; touch(); } },
  start(taskId, minutes, mode) { this.set({ taskId, startedAt: now(), accum: 0, planned: minutes, mode }); this.status(taskId, ['PENDING', 'PAUSED', 'PARTIAL'], 'IN_PROGRESS'); onChange(); },
  pause() { const t = this.get(); if (!t?.startedAt) return; this.set({ ...t, accum: this.elapsed(t), startedAt: null }); this.status(t.taskId, ['IN_PROGRESS'], 'PAUSED'); onChange(); },
  resume() { const t = this.get(); if (!t || t.startedAt) return; this.set({ ...t, startedAt: now() }); this.status(t.taskId, ['PAUSED', 'PENDING', 'PARTIAL'], 'IN_PROGRESS'); onChange(); },
  stop(achieved) {
    const t = this.get(); if (!t) return 0; const ms = this.elapsed(t), minutes = Math.floor(ms / 6e4); this.set(null);
    if (minutes > 0) {
      add('focus', { taskId: t.taskId ?? null, startedAt: now() - ms, minutes, achieved, mode: t.mode || 'focus' }); const k = t.taskId && task(t.taskId);
      if (k) { k.spentMin += minutes; if (k.status === 'IN_PROGRESS') k.status = 'PAUSED'; } achievements(); changed(`Focus session recorded (${minutes} min)`, { record: false });
    } else onChange();
    return minutes;
  },
};

// ---------------------------------------------------------------- Research Brain
export const known = () => D().tasks.map(t => ({ id: t.id, title: t.title, category: t.category, open: isOpen(t) }));
export const interpret = (text, prefix) => R.interpret(text, known(), prefix, kit);
export function confirmEntry(i, drafts, doneIds, mergeInto) {
  const req = add('requirements', { raw: i.raw, kind: i.kind, category: i.category, title: i.title, status: i.kind === 'IDEA' && !drafts.length ? 'note' : 'confirmed', notes: [...i.missing.map(m => 'Missing: ' + m), ...i.assumptions].join('\n') });
  if (i.kind === 'PROGRESS_UPDATE') { doneIds.forEach(id => mission.complete(id, i.raw)); commit(); return doneIds.length ? `${doneIds.length} mission(s) marked complete from your update. Your original thesis deadline remains unchanged.` : 'Progress noted in the Research Brain.'; }
  if (mergeInto) { const t = task(mergeInto); if (t) t.notes = cap(`${t.notes || ''}\nAlso: ${i.raw}`); return changed('Merged into existing task: ' + i.title, { merged: 1 }); }
  if (!drafts.length) { commit(); return 'Saved to the Research Brain as a note.'; }
  const ids = insertDrafts(drafts, req.id), ext = drafts.filter(d => d.external).length;
  return changed('Research Brain: ' + i.title, { ids: new Set([...ids].filter(id => !task(id).external)) }) + (ext ? ` ${ext} off-desk activity is tracked separately from your daily budget.` : '');
}
export function importDrafts(drafts, source) { const r = add('requirements', { raw: source.slice(0, 2000), title: `Imported plan (${drafts.length} tasks)` }); return changed(`Imported ${drafts.length} task(s)`, { ids: insertDrafts(drafts, r.id) }); }

// ---------------------------------------------------------------- chapters, visits, days, log, journal, drafts
export const act = {
  saveChapter(id, f) {
    const old = id && chapter(id); if (!old) { add('chapters', { ...f, key: 'custom' + now() % 100000, number: Math.max(0, ...D().chapters.map(c => c.number)) + 1 }); return commit(); }
    const words = f.verifiedWords - old.verifiedWords, up = (CH[f.status] || CH.NOT_STARTED)[1] > chapterWeight(old); Object.assign(old, f);
    if (words >= 50) award(Math.floor(words / 50), `${words} verified words in ${old.name}`); if (up) award(30, `${old.name}: ${CH[old.status][0]}`); achievements(); commit();
  },
  deleteChapter(id) { remove('chapters', id); commit(); },
  saveVisit(id, f) { if (id) Object.assign(visit(id), f); else { add('visits', f); award(60, 'Hospital validation visit logged'); } achievements(); commit(); },
  deleteVisit(id) { remove('visits', id); commit(); },
  saveEvent(id, f) { if (id) Object.assign(event(id), f); else add('events', f); commit(); },
  deleteEvent(id) { remove('events', id); commit(); },
  saveProfile(f, reason) { Object.assign(P(), f); achievements(); if (reason) changed(reason, { record: false }); else commit(); },
  dayOverride(date, minutes, rest, note) { D().overrides = [...D().overrides.filter(o => o.date !== date), { date, minutes, rest, note }]; changed(rest ? 'Planned rest day on ' + date : `Capacity on ${date} set to ${minutes} min`); },
  clearDay(date) { D().overrides = D().overrides.filter(o => o.date !== date); changed(`Capacity on ${date} reset to default`); },
  moreTime(extra) {
    const s = theSprint(), over = new Map(D().overrides.map(o => [o.date, o]));
    for (let d = Math.max(1, dayIdx()); d <= s.days; d++) { const date = s.dateOf(d), o = over.get(date); if (!o?.rest) over.set(date, { date, minutes: (o?.minutes ?? P().dailyMinutes) + extra, rest: false, note: `Temporary increase (+${extra} min)` }); }
    D().overrides = [...over.values()]; changed(`Approved: +${extra} min per day for the remaining sprint`);
  },
  changeDeadline(days, reason) {
    const old = theSprint().deadline; P().sprintDays = days; const nw = theSprint().deadline;
    add('revisions', { reason: 'Deadline changed with your approval: ' + reason, summary: `Deadline moved from ${old} to ${nw}.`, deadlineChange: true }); changed('Re-planned to the approved deadline ' + nw);
  },
  saveLog(id, f) { if (id) Object.assign(logEntry(id), f, { updatedAt: now() }); else { const first = !D().workLog.some(w => w.date === f.date); add('workLog', f); if (first) award(5, 'Work log for ' + f.date); } achievements(); commit(); },
  deleteLog(id) { remove('workLog', id); commit(); },
  saveDoc(id, f, quiet) { const d = id && doc(id) ? Object.assign(doc(id), f) : add('documents', f); d.words = R.countWords(d.content); d.updatedAt = now(); quiet ? touch() : commit(); return d.id; },
  deleteDoc(id) { remove('documents', id); commit(); },
  saveJournal(f) { const t0 = todayIso(), old = D().journal.find(j => j.date === t0); if (old) Object.assign(old, f, { at: now() }); else { D().journal.push({ date: t0, ...NEW.journal(), ...f }); award(10, 'Daily research review'); } commit(); },
  stuck(label, achieved, minutes, taskId) { manual(taskId ?? null, minutes, 'Restart step: ' + achieved); award(15, `Stuck recovery (${label})`); achievements(); changed('Restart mission recorded', { record: false }); },
  saveOutput(f) { add('aiOutputs', f); commit(); },
  verifyOutput(id) { find('aiOutputs', id).verified = true; commit(); },
};
/** Sets up a new sprint, with the user's own chapters and missions when their private file is loaded. */
export function onboard(f) {
  S.data = blank(); Object.assign(P(), f, { onboarded: true, ...(kit ? { algorithmName: kit.ctx.algorithm } : {}) });
  (kit?.chapters || CHAPTERS.map(([key, name], number) => ({ key, name, number }))).forEach(c => add('chapters', { ...c, pendingInfo: c.needsValidation ? 'Further hospital validation results (approved target not yet specified)' : '' }));
  if (kit) { insertDrafts([...kit.seed, R.draft(kit.onboard.extra)], null, true); add('visits', kit.onboard.visit); add('requirements', { raw: 'Initial research status recorded during onboarding', kind: 'PROGRESS_UPDATE', category: 'INVENTORY', title: kit.onboard.note, status: 'note' }); }
  clean = structuredClone(S.data); S.starter = false; achievements(); changed(`Initial ${f.sprintDays}-day thesis sprint created`);
}

// ---------------------------------------------------------------- Academy
const AC = () => D().academy;
const lessonRow = id => { let r = AC().lessons.find(l => l.lessonId === id); if (!r) AC().lessons.push(r = { lessonId: id, ...LESSON() }); return r; };
const stateRow = () => AC().state ??= { id: 1, mode: 'SIMPLE', dailyMinutes: 15, countInBudget: true, pendingSeconds: 0, currentLesson: '', reminderOn: true, reminderTime: '20:00', revisionOn: false, revisionTime: '08:30', wordingAsked: false };
function aAward(w, badge) {
  if (!w || AC().awards.some(x => x.key === w.key)) return; const b = AC().awards.reduce((a, x) => a + x.amount, 0); AC().awards.push({ ...w, at: now() });
  const l = A.alevel(b + w.amount); onParty({ xp: w.amount, reason: w.reason, level: l.number > A.alevel(b).number ? 'Academy ' + l.name : null, badges: badge ? [badge] : [] });
}
const passed = v => v.total > 0 && v.ticked / v.total >= A.PASS;
function progress() {
  viewCache = null; const v = academyView(), has = p => AC().awards.filter(w => w.key.startsWith(p));
  academy.lessons.forEach(l => { if (v.understood.has(l.id)) aAward(A.award.understood(l)); if (v.mastery[l.id] === 'MASTERED') aAward(A.award.mastered(l)); });
  const ever = new Set([...has('lesson:').map(w => w.key.slice(7)), ...v.understood]);
  A.earnedBadges(kit, academy, ever, has('doubt:').length, has('rev:').length, new Set(v.viva.filter(passed).map(x => x.vivaId)).size).filter(k => !v.badges.has(k)).forEach(k => { const b = A.badgesOf(kit).find(x => x.key === k); aAward({ key: 'badge:' + k, amount: 0, reason: 'Academy badge: ' + b.title }, b.title); });
}
export const study = {
  state(f) { Object.assign(stateRow(), f); commit(); },
  open(id) { lessonRow(id).lastOpenedAt = now(); stateRow().currentLesson = id; touch(); },
  lesson(id, f, quiet) { Object.assign(lessonRow(id), f); quiet ? touch() : commit(); },
  finish(id) { lessonRow(id).finishedAt ??= now(); commit(); },
  explain(id, text, ticked, total) { lessonRow(id).explanation = text.trim(); if (text.trim().length >= 40 && passed({ ticked, total })) aAward(A.award.explained(academy.lesson(id))); commit(); },
  /** Whole minutes go to the lesson and, when chosen, to the day's research time. The deadline never changes. */
  time(id, seconds) {
    if (seconds < 5) return; const s = stateRow(), total = s.pendingSeconds + Math.min(seconds, 1800), m = Math.floor(total / 60); s.pendingSeconds = total % 60;
    if (m) { lessonRow(id).minutes += m; if (s.countInBudget) { add('focus', { startedAt: now() - m * 6e4, minutes: m, achieved: 'Academy: ' + (academy.lesson(id)?.title ?? 'Lesson'), mode: 'academy' }); replan(`Academy study recorded (${m} min)`, { record: false }); } }
    touch();
  },
  answer(q, score, text) { AC().attempts.push({ id: newId(), questionId: q.id, lessonId: q.lesson, area: q.area, score, date: todayIso(), at: now(), answer: text.slice(0, 2000) }); lessonRow(q.lesson); aAward(A.award.question(q, score)); progress(); commit(); },
  card(cardId, recall) {
    const old = AC().cards.find(c => c.cardId === cardId), n = { cardId, ...A.spacing(old, recall, todayIso()), lastAt: now() }; if (old) Object.assign(old, n); else AC().cards.push(n);
    viewCache = null; if (!academyView().due.length) { aAward(A.award.revision(todayIso())); progress(); } commit();
  },
  doubt(id, f) {
    let d = AC().doubts.find(x => String(x.id) === String(id)); if (!d) AC().doubts.push(d = { id: newId(), createdAt: now(), updatedAt: 0, lessonId: '', question: '', context: '', answer: '', answerSource: '', status: 'UNRESOLVED' });
    Object.assign(d, f, { updatedAt: now() }); if (d.status === 'UNDERSTOOD' && d.answer.trim()) { aAward(A.award.doubt(d.id)); if (academy) progress(); } commit(); return d.id;
  },
  deleteDoubt(id) { AC().doubts = AC().doubts.filter(d => String(d.id) !== String(id)); commit(); },
  viva(q, answer, ticked) { AC().viva.push({ id: newId(), vivaId: q.id, date: todayIso(), answer: answer.slice(0, 4000), ticked, total: q.points.length, at: now() }); if (answer.trim().length >= 40 && passed({ ticked, total: q.points.length })) aAward(A.award.viva(q)); progress(); commit(); },
};
// Older default texts can carry wording that the user's file corrects. Nothing changes until they apply it.
const fixText = s => (kit?.wording || []).reduce((t, [a, b]) => t.replaceAll(a, b), s || ''), wrong = s => (kit?.wording || []).some(([a]) => (s || '').includes(a));
export function wordingChanges() {
  const out = [], check = (where, old) => { if (wrong(old)) out.push({ where, old, new: fixText(old) }); };
  check('Thesis title', P().thesisTitle); check('Algorithm name', P().algorithmName);
  D().tasks.filter(t => t.fromSeed).forEach(t => { check('Mission', t.title); check('Mission purpose', t.purpose); (t.steps || '').split('\n').forEach(s => check('Step in: ' + fixText(t.title), s)); });
  D().chapters.forEach(c => (c.sections || '').split('\n').forEach(s => check('Section of ' + c.name, s))); return out;
}
export function applyWording(yes) {
  if (yes) { P().thesisTitle = fixText(P().thesisTitle); P().algorithmName = fixText(P().algorithmName); D().tasks.filter(t => t.fromSeed).forEach(t => ['title', 'purpose', 'steps'].forEach(k => { t[k] = fixText(t[k]); })); D().chapters.forEach(c => { c.sections = fixText(c.sections); }); }
  study.state({ wordingAsked: true });
}

// ---------------------------------------------------------------- prompts and reports
export const INTEGRITY = `Rules you must follow:
- Use only the facts I provide. Do not invent results, metrics, datasets, references, publications, patient data or clinical findings.
- Where a fact is missing, write [VERIFY: what is needed] instead of guessing.
- Do not produce citations unless I supply them; write [CITATION NEEDED] where a claim needs one.
- Write in formal academic English suitable for a PhD thesis in engineering. Avoid hype.
- This is a draft I will verify and rewrite in my own words before use.`;
export function renderPrompt(t, p, k, validation) {
  const l = [`Context: I am ${/^[aeiou]/i.test(k.ctx.role) ? 'an' : 'a'} ${k.ctx.role}. My thesis is "${p.thesisTitle || k.ctx.title}"${p.titleConfirmed ? '' : ' (working title; terminology to be confirmed)'}.`, k.ctx.about.replace('{algorithm}', p.algorithmName || k.ctx.algorithm)];
  if (p.university) l.push(`University: ${p.university}.`); if (p.objectives && !t.template.includes('{objectives}')) l.push('Research objectives: ' + p.objectives); if (p.datasetSummary) l.push('Dataset: ' + p.datasetSummary);
  if (p.resultsSummary && ['RESULTS', 'COMPARISON', 'ABSTRACT', 'CONCLUSION'].includes(t.category)) l.push('Verified results summary: ' + p.resultsSummary);
  const b = t.template.replaceAll('{objectives}', p.objectives || '[PASTE OBJECTIVES]').replaceAll('{validation}', validation || '[PASTE AGGREGATE STATUS]').replaceAll('{style}', p.citationStyle || "my university's required");
  return l.join('\n') + '\n\n' + (t.key === 'plan_import' ? b : `Task: ${b}\n\n${INTEGRITY}`);
}
export function validationSummary() {
  const p = P(), x = patients(), n = D().visits.length;
  return `Status: ${p.validationStatus}. ${n} hospital visit(s) logged; ${x.approx ? `about ${x.n}-${x.n + 1} patients tested (exact count pending confirmation)` : x.n + ' patients tested'}${x.ok ? `; ${x.ok} tests completed successfully` : ''}. Approved validation target: ${p.approvedTarget ?? 'not yet specified'}.${p.protocolNote ? ` Protocol: ${p.protocolNote}.` : ''}`;
}
export const prompts = () => kit?.prompts || [];
export const promptText = t => renderPrompt(t, P(), kit, validationSummary());
export function csv() {
  const e = s => '"' + String(s ?? '').replaceAll('"', '""').replace(/^[=+\-@]/, "'$&") + '"';
  return ['id,title,category,status,priority,mandatory,estimate_min,spent_min,target_day,completed_at,deliverable', ...D().tasks.map(t => [t.id, e(t.title), t.category, t.status, t.priority, t.mandatory, t.estimateMin, t.spentMin, t.targetDay ?? '', t.completedAt ? new Date(t.completedAt).toISOString() : '', e(t.actualDeliverable)].join()),
    '', 'focus_date,minutes,mode,task_id,achieved', ...D().focus.map(f => [f.date, f.minutes, f.mode, f.taskId ?? '', e(f.achieved)].join()), '', 'visit_date,duration_min,patients_tested,approximate,successful,incomplete', ...D().visits.map(v => [v.date, v.durationMin, v.patientsTested, v.patientsApproximate, v.successful, v.incomplete].join())].join('\n') + '\n';
}
export function report() {
  const p = P(), s = theSprint(), r = plan?.report, t = D().tasks, done = t.filter(x => x.status === 'DONE'), n = k => t.filter(x => x.status === k).length, log = D().workLog;
  return [`PhD Quest progress report, ${todayIso()}`, `Thesis: ${p.thesisTitle}${p.titleConfirmed ? '' : ' (title to be confirmed)'}`, `Sprint: ${s.start} to ${s.deadline} (locked), day ${Math.min(s.days, Math.max(1, dayIdx()))} of ${s.days}`,
    r ? `Feasibility: ${R.FEAS[r.feasibility]}. Mandatory work left ${R.fmt(r.mandatoryLoad)}; capacity left ${R.fmt(r.capacity)}.` : '', '', 'Chapters (verified words / target, status):', ...D().chapters.map(c => `  ${c.number}. ${c.name}: ${c.verifiedWords}/${c.targetWords}, ${(CH[c.status] || CH.NOT_STARTED)[0]}`), `Total verified words: ${thesis().words}`, '',
    'Hospital validation: ' + validationSummary(), '', `Missions completed: ${done.length} of ${t.length}`, ...done.map(x => `  ✓ ${x.title}${x.actualDeliverable ? ': ' + x.actualDeliverable : ''}`), `Blocked: ${n('BLOCKED')}; postponed (approved): ${n('POSTPONED')}`,
    `Research time recorded: ${R.fmt(D().focus.reduce((a, f) => a + f.minutes, 0))}`, `Work log: ${log.length} entries over ${new Set(log.map(w => w.date)).size} day(s), ${R.fmt(log.reduce((a, w) => a + w.minutes, 0))} logged`, '', `XP: ${totalXp()} (${R.levelOf(totalXp()).name}). XP measures effort and is not thesis completion.`].join('\n');
}

// ---------------------------------------------------------------- files
const envelope = (data, savedAt) => ({ format: 'phdquest-sync', version: 1, device: 'web', savedAt, data: phoneData(data), base: S.base || {} });
/** The phone reads these records strictly, so missing or empty required fields are filled in. */
function phoneData(d) {
  const nullable = new Set(['requirementId', 'promptKey', 'targetDay', 'chapterKey', 'fixedDate', 'completedAt', 'taskId', 'approvedTarget', 'finishedAt', 'timerTaskId', 'timerStartedAt']);
  const fix = (r, base) => { const o = { ...base, ...r }; for (const k of Object.keys(o)) if (o[k] == null && !nullable.has(k)) { if (k in base) o[k] = base[k]; else delete o[k]; } return o; };
  const out = { ...d, version: 1, exportedAt: now(), profile: fix(d.profile, PROFILE) }; for (const t of Object.keys(R.TABLES)) out[t] = d[t].map(r => fix(r, NEW[t]()));
  return out;
}
export const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
export function backupFile() { S.backupAt = now(); persist(); onChange(); return JSON.stringify(envelope(S.data, S.backupAt)); }
/** A complete phone backup: the app's "Restore from backup" takes this one, with the Academy progress. */
export const phoneFile = () => JSON.stringify(phoneData(S.data));
export function privateFile() { return JSON.stringify({ format: 'phdquest-private', version: 1, savedAt: now(), pack: priv.pack, kit: priv.kit, plan: envelope(S.data, now()) }); }
const checkEnv = e => { if (e?.format === 'phdquest-sync' && e.data?.profile && Array.isArray(e.data.tasks)) return e; if (e?.profile && Array.isArray(e.tasks) && e.version === 1) return { device: 'phone', savedAt: e.exportedAt, data: e }; throw new Error('That is not a PhD Quest file.'); };
function adopt(env, how) {
  const d = structuredClone(env.data); if (!d.academy && how === 'replace') d.academy = S.data.academy;
  S.data = shape(how === 'merge' ? R.merge(S.data, S.base, d) : d);
  if (env.device === 'phone') S.base = env.data; else if (env.base?.profile) S.base = env.base;
  S.starter = false; replan('Updates from a file'); commit();
}
/** Reads any PhD Quest file. Returns a message, or {ask, go} when the user must confirm a replacement. */
export function bringIn(text) {
  let j; try { j = JSON.parse(text); } catch { throw new Error('That file could not be read. Choose a PhD Quest .json file.'); }
  if (j.format === 'phdquest-academy') { if (academy && j.version <= academy.pack.version) throw new Error(`This lesson pack is version ${j.version}. You already have version ${academy.pack.version}.`); setPrivate({ ...priv, pack: j }); onChange(); return `Lessons updated to version ${j.version}. Your progress is kept.`; }
  if (j.format === 'phdquest-private') {
    if (!j.pack || !j.kit) throw new Error('This private file is incomplete.');
    const older = academy && j.pack.version < academy.pack.version; setPrivate({ pack: older ? priv.pack : j.pack, kit: j.kit });
    const n = `${academy.lessons.length} lessons, ${j.kit.prompts.length} prompts`; if (S.starter && j.plan) { adopt(checkEnv(j.plan), 'replace'); return `Ready: ${n} and ${D().tasks.length} missions.`; } onChange(); return `Ready: ${n}. Your plan here was not changed.`;
  }
  const env = checkEnv(j), count = () => `${D().tasks.length} missions, ${D().workLog.length} log entries, ${D().documents.length} drafts.`;
  if (S.starter) { adopt(env, 'replace'); return 'Brought in: ' + count(); }
  if (env.device === 'phone') { adopt(env, 'merge'); return 'Phone changes added: ' + count(); }
  return { ask: `This website file was saved ${env.savedAt ? new Date(env.savedAt).toLocaleString() : 'at an unknown time'}. It will replace the plan, drafts, work log and progress here. Save a backup first if you are unsure.`, go() { adopt(env, 'replace'); return 'Replaced: ' + count(); } };
}
// ---------------------------------------------------------------- private link and PIN
// private.bin holds the owner's lessons and plan, locked with AES-256-GCM. Opening it takes two things: the long key in the
// owner's private link (after the #, which browsers never send to a server) and the PIN. Neither is stored in this repository.
const LINK = 'phdquest-link', bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const link = () => { const l = read(LINK); return l?.v === 2 ? l : null; };
export const linkKey = () => link()?.key;
export const oldLink = () => !!read(LINK) && !link();
export const pinWait = () => Math.max(0, Math.ceil(((read(TRIES)?.until || 0) - now()) / 1000));
const TRIES = 'phdquest-tries';
function wrongPin() { const n = (read(TRIES)?.n || 0) + 1; localStorage.setItem(TRIES, JSON.stringify({ n, until: n < 5 ? 0 : now() + Math.min(900, 30 * 2 ** (n - 5)) * 1000 })); return new Error(n < 5 ? 'Wrong PIN. Try again.' : `Wrong PIN. Wait ${pinWait()} seconds before the next try.`); }
/** Checks the PIN by unlocking the file with it. Returns what to tell the user, if anything. */
export async function unlock(pin, key) {
  const old = link(), first = !!key && key !== old?.key; key ||= old?.key; if (pinWait()) throw new Error(`Wait ${pinWait()} seconds before the next try.`);
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
  const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(key), iterations: 600000 }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  let b; try { const r = await fetch('private.bin', { cache: 'no-cache' }); if (!r.ok) throw 0; b = new Uint8Array(await r.arrayBuffer()); } catch { throw new Error('The website could not check the PIN. Connect to the internet and try again.'); }
  let z; try { z = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, k, b.slice(12)); } catch { throw wrongPin(); }
  localStorage.removeItem(TRIES); const mark = String(b.slice(0, 12)); let said = '';
  if (old?.mark !== mark || !academy) { said = bringIn(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).text()); if (!first) said = 'Your lessons were updated.'; }
  localStorage.setItem(LINK, JSON.stringify({ v: 2, key, mark })); return said;
}
export function forget() { [LS, GH, PACK, TIMER, LINK, TRIES].forEach(k => localStorage.removeItem(k)); }

// ---------------------------------------------------------------- GitHub (optional, private repository only)
export let gh = read(GH), sync = { busy: false, err: null, at: 0 };
let saving = false, pulling = false, saveTimer = null;
const b64 = s => { const b = new TextEncoder().encode(s); let o = ''; for (let i = 0; i < b.length; i += 32768) o += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(o); };
const unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
async function call(path, opt = {}, cfg = gh) {
  let r; try { r = await fetch(`https://api.github.com/repos/${cfg.repo}${path}`, { cache: 'no-store', ...opt, headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + cfg.token, ...opt.headers } }); } catch { throw Object.assign(new Error('No connection to GitHub. Changes are kept on this device.'), { status: 0 }); }
  if (r.ok) return r;
  throw Object.assign(new Error({ 401: 'GitHub did not accept the access key. It may have expired: set it up again.', 403: 'The access key is not allowed to do this. It needs Contents: Read and write.', 404: 'GitHub cannot find that repository with this access key.' }[r.status] || `GitHub answered with error ${r.status}. Try again in a moment.`), { status: r.status });
}
async function readFile(name, sha) {
  let j; try { j = await (await call('/contents/' + name)).json(); } catch (e) { if (e.status === 404) return null; throw e; }
  if (sha && j.sha === sha) return { sha };
  // Files over 1 MB come without content and must be asked for in raw form.
  return { sha: j.sha, json: JSON.parse(j.content ? unb64(j.content) : await (await call('/contents/' + name, { headers: { Accept: 'application/vnd.github.raw+json' } })).text()) };
}
const writeFile = async (name, text, sha, message) => (await (await call('/contents/' + name, { method: 'PUT', body: JSON.stringify({ message, content: b64(text), ...(sha ? { sha } : {}) }) })).json()).content.sha;
/** Keeps the lessons and texts in the same private repository, so a second device gets them by itself. */
async function syncPack() {
  if (!gh || (S.packSha && priv)) return; const r = await readFile(GH_PACK);
  if (r && !priv) { setPrivate(r.json, false); S.packSha = r.sha; onChange(); }
  else if (priv && r && R.same(r.json, priv)) S.packSha = r.sha;
  else if (priv) S.packSha = await writeFile(GH_PACK, JSON.stringify(priv), r?.sha, 'Save lessons');
  persist();
}
export async function pull() {
  if (!gh || pulling || saving) return; pulling = true; sync.busy = true; onChange('sync');
  try {
    const r = await readFile(GH_FILE, S.sha);
    if (r?.json) {
      const env = checkEnv(r.json), remote = env.data, first = !S.sha;
      if (S.starter) S.data = remote; else if (first) { S.data = R.merge(remote, null, S.data); S.dirty = true; } else S.data = S.dirty ? R.merge(remote, S.start, S.data) : remote;
      S.data = shape(structuredClone(S.data)); if (env.base?.profile) S.base = env.base;
      S.start = S.dirty ? structuredClone(remote) : null; S.sha = r.sha; S.savedAt = env.savedAt || 0; S.starter = false; viewCache = null; clean = structuredClone(S.data); persist(); freshPlan();
    } else if (!r && !S.starter) { S.sha = null; S.dirty = true; }
    await syncPack(); sync.at = now(); sync.err = null;
  } catch (e) { sync.err = e.message; }
  pulling = false; sync.busy = false; onChange(); if (S.dirty && !sync.err) scheduleSave(500);
}
function scheduleSave(ms = 4000) { if (!gh) return; clearTimeout(saveTimer); saveTimer = setTimeout(save, ms); }
export async function save() {
  if (!gh || saving || pulling || !S.dirty || S.starter) return; clearTimeout(saveTimer); saving = true; sync.busy = true; onChange('sync');
  const savedAt = now(), snap = structuredClone(S.data); let conflict = false;
  try {
    S.sha = await writeFile(GH_FILE, JSON.stringify(envelope(snap, savedAt)), S.sha, 'Save PhD Quest data'); S.savedAt = savedAt; clean = snap;
    if (R.same(S.data, snap)) { S.dirty = false; S.start = null; } else S.start = structuredClone(snap); persist(); sync.err = null; sync.at = now();
  } catch (e) { conflict = e.status === 409 || e.status === 422; if (!conflict) sync.err = 'Not saved to GitHub: ' + e.message; } // another device saved first: merge, then save again
  saving = false; sync.busy = false; onChange('sync'); if (conflict) await pull(); else if (S.dirty && !sync.err) scheduleSave();
}
export async function connect(cfg) {
  const info = await (await call('', {}, cfg)).json(); if (!info.private) throw new Error('That repository is public, so anyone could read your data. Choose a private one.');
  if (gh?.repo !== cfg.repo) { S.sha = null; S.packSha = null; } gh = cfg; localStorage.setItem(GH, JSON.stringify(cfg)); sync.err = null; await pull();
}
export function disconnect() { gh = null; localStorage.removeItem(GH); S.sha = null; S.packSha = null; persist(); onChange(); }
/** Another tab of this website changed the data. */
export function otherTab(key) { if (key === LS || key === PACK) { load(); freshPlan(); onChange(); } if (key === TIMER) onChange(); if (key === GH) { gh = read(GH); onChange(); } }
