// The planning rules of PhD Quest: scheduler, brain interpreter, rewards and merge.
// They follow the phone app's own rules one to one. This file holds no personal or research content.

const CAT = [
  ['INVENTORY', 'Research inventory', 0], ['STRUCTURE', 'Thesis structure', 1], ['INTRODUCTION', 'Introduction & objectives', 1], ['LITERATURE', 'Literature review', 1],
  ['METHODOLOGY', 'Methodology & architecture', 1], ['ALGORITHM', 'Algorithm', 1], ['SVM_MODEL', 'Model', 1], ['DATASET', 'Dataset & implementation', 1],
  ['RESULTS', 'Results & performance', 1], ['COMPARISON', 'Comparative analysis', 1], ['HOSPITAL', 'Hospital validation', 0], ['CONCLUSION', 'Conclusions & future scope', 1],
  ['FIGURES', 'Figures & tables', 1], ['REFERENCES', 'References', 1], ['ABSTRACT', 'Abstract', 1], ['REVIEW', 'Review & editing', 1], ['SUPERVISOR', 'Supervisor', 0],
  ['ADMIN', 'Administration', 0], ['VIVA', 'Viva preparation', 0], ['OTHER', 'Other', 0],
];
export const CATS = Object.fromEntries(CAT.map(([k, l]) => [k, l]));
export const CONTENT = new Set(CAT.filter(c => c[2]).map(c => c[0]));
export const KINDS = { TASK: 'Task', MILESTONE: 'Milestone', PROGRESS_UPDATE: 'Progress update', IDEA: 'Idea', DEPENDENCY: 'Dependency', SUPERVISOR_INSTRUCTION: 'Supervisor instruction' };
export const PRIO = { CRITICAL: ['Critical', 40], HIGH: ['High', 30], MEDIUM: ['Medium', 20], LOW: ['Low', 10] };
export const DIFF = { EASY: 'Easy', MODERATE: 'Moderate', HARD: 'Hard' };
export const STATUS = { PENDING: 'Pending', IN_PROGRESS: 'In progress', PAUSED: 'Paused', PARTIAL: 'Partially done', BLOCKED: 'Blocked', POSTPONED: 'Postponed (approved)', DONE: 'Completed', DROPPED: 'Dropped' };
export const OPEN = new Set(['PENDING', 'IN_PROGRESS', 'PAUSED', 'PARTIAL', 'BLOCKED']);
export const CH = { NOT_STARTED: ['Not started', 0], INFO_COLLECTION: ['Information collection', .1], OUTLINE: ['Outline prepared', .25], DRAFTING: ['Drafting', .45], DRAFT_DONE: ['Draft completed', .7], VERIFICATION: ['Verification pending', .75], SUPERVISOR_REVIEW: ['Supervisor review', .85], CORRECTIONS: ['Corrections required', .8], APPROVED: ['Approved', 1] };
export const FEAS = { ON_TRACK: 'On track', ATTENTION: 'Attention required', AT_RISK: 'At risk', BLOCKED: 'Blocked by external dependency' };

export const pad = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const day = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
export const plus = (s, n) => { const d = day(s); return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
export const between = (a, b) => Math.round((Date.UTC(...ymd(b)) - Date.UTC(...ymd(a))) / 864e5);
const ymd = s => { const [y, m, d] = s.split('-').map(Number); return [y, m - 1, d]; };
export const epochDay = s => Date.UTC(...ymd(s)) / 864e5;
export const validDay = s => /^\d{4}-\d\d-\d\d$/.test(s) && iso(day(s)) === s;
export const fmt = m => { m = Math.max(0, m); return m < 60 ? `${m} min` : m % 60 === 0 ? `${m / 60} h` : `${Math.floor(m / 60)} h ${m % 60} min`; };
export const countWords = s => (String(s).match(/\S+/g) || []).length;
const sum = (a, f) => a.reduce((x, y) => x + f(y), 0);
const count = (n, noun) => n === 1 ? `one ${noun}` : `${n} ${noun}s`;

// ---------------------------------------------------------------- sprint and scheduler
export const sprint = p => {
  const start = p.sprintStart, days = p.sprintDays || 15, idx = d => between(start, d) + 1;
  return { start, days, deadline: plus(start, days - 1), dayIndex: idx, dateOf: n => plus(start, n - 1), left: t => Math.min(days, Math.max(0, days - idx(t) + 1)), done: t => Math.min(days, Math.max(0, idx(t) - 1)) };
};
export function score(t, dependents, today) {
  let s = PRIO[t.priority][1];
  if (t.mandatory) s += 25;
  if (t.supervisor) s += 15;
  if (CONTENT.has(t.category)) s += 5;
  s += Math.min(dependents, 5) * 4;
  if (t.targetDay != null && t.targetDay < today) s += Math.min(today - t.targetDay, 5) * 3;
  return s;
}
// tasks: {id, category, minutes, priority, mandatory, deps[], targetDay, splittable, blocked, supervisor, chapterKey}; days: {day, cap, used, rest}
export function schedule(tasks, days, today, last, buffer = 5) {
  const active = tasks.filter(t => t.minutes > 0), byId = new Map(active.map(t => [t.id, t]));
  const freeOf = d => { const x = days.find(y => y.day === d); return !x || x.rest ? 0 : Math.max(0, x.cap - x.used); };
  const free = new Map(); for (let d = today; d <= last; d++) free.set(d, freeOf(d));
  const capacity = [...free.values()].reduce((a, b) => a + b, 0);
  const must = new Set();
  const mark = id => { if (must.has(id)) return; must.add(id); byId.get(id)?.deps.forEach(d => byId.has(d) && mark(d)); };
  active.filter(t => t.mandatory).forEach(t => mark(t.id));
  const blocked = new Set(active.filter(t => t.blocked).map(t => t.id)), waiting = new Set();
  for (let changed = true; changed;) {
    changed = false;
    for (const t of active) if (!blocked.has(t.id) && !waiting.has(t.id) && t.deps.some(d => blocked.has(d) || waiting.has(d))) { waiting.add(t.id); changed = true; }
  }
  const dependents = new Map(); active.forEach(t => t.deps.forEach(d => dependents.set(d, (dependents.get(d) || 0) + 1)));
  const sc = new Map(active.map(t => [t.id, score(t, dependents.get(t.id) || 0, today)]));
  const cmp = (a, b) => (must.has(a.id) ? 0 : 1) - (must.has(b.id) ? 0 : 1) || Math.max(a.targetDay ?? today, today) - Math.max(b.targetDay ?? today, today) || sc.get(b.id) - sc.get(a.id)
    || str(a.chapterKey ?? a.category, b.chapterKey ?? b.category) || a.id - b.id;
  const ordered = topo(active.filter(t => !blocked.has(t.id) && !waiting.has(t.id)), cmp);
  const slots = [], lastDay = new Map(), unMust = new Map(), unOpt = new Map();
  const put = p => p.forEach(s => { free.set(s.day, free.get(s.day) - s.minutes); slots.push(s); });
  const greedy = (t, from, reserve) => {
    let left = t.minutes; const out = [];
    for (let d = from; left > 0 && d <= last; d++) { const take = Math.min((free.get(d) || 0) - reserve, left); if (take > 0 && (take >= 10 || take === left)) { out.push({ taskId: t.id, day: d, minutes: take }); left -= take; } }
    return out;
  };
  const place = (t, from, reserve) => {
    if (!t.splittable) { for (let d = from; d <= last; d++) if ((free.get(d) || 0) - reserve >= t.minutes) return [{ taskId: t.id, day: d, minutes: t.minutes }]; return null; }
    const r = greedy(t, from, reserve); return sum(r, x => x.minutes) === t.minutes ? r : null;
  };
  for (const t of ordered) {
    const m = must.has(t.id), reserve = m ? 0 : buffer, un = m ? unMust : unOpt;
    const ds = t.deps.filter(d => byId.has(d)).map(d => lastDay.get(d) ?? Infinity), ready = ds.length ? Math.max(...ds) : today;
    if (ready === Infinity) { un.set(t.id, t.minutes); continue; }
    const lower = Math.max(today, ready), target = t.targetDay != null ? Math.max(lower, Math.min(t.targetDay, last)) : lower;
    const p = place(t, target, reserve) || place(t, lower, reserve);
    if (p) { put(p); lastDay.set(t.id, Math.max(...p.map(s => s.day))); }
    else { const part = t.splittable ? greedy(t, lower, reserve) : []; put(part); un.set(t.id, t.minutes - sum(part, s => s.minutes)); }
  }
  const stuck = t => blocked.has(t.id) || waiting.has(t.id), load = f => sum(active.filter(f), t => t.minutes);
  const mandatoryLoad = load(t => must.has(t.id) && !stuck(t)), optionalLoad = load(t => !must.has(t.id)), blockedLoad = load(t => must.has(t.id) && stuck(t));
  const deficit = [...unMust.values()].reduce((a, b) => a + b, 0), remainingDays = Math.max(0, last - today + 1), reasons = [];
  let feasibility = 'ON_TRACK';
  if (deficit > 0) {
    feasibility = 'AT_RISK';
    reasons.push(remainingDays === 0 ? 'The locked deadline has passed; remaining mandatory work cannot be scheduled.' : mandatoryLoad > capacity ? `Mandatory work needs ${fmt(mandatoryLoad)} but only ${fmt(capacity)} of research time remains.` : `Dependencies or task sizes leave ${fmt(deficit)} of mandatory work without a slot before the deadline.`);
  } else if (blockedLoad > 0) { feasibility = 'BLOCKED'; reasons.push(`${fmt(blockedLoad)} of mandatory work is waiting on a blocked task or external dependency.`); }
  else if (capacity > 0 && capacity - mandatoryLoad < capacity * .08) { feasibility = 'ATTENTION'; reasons.push('The plan fits, but with less than 8% spare capacity. One missed session would put it at risk.'); }
  return { slots, unMandatory: unMust, unOptional: unOpt, waiting, report: { today, lastDay: last, remainingDays, capacity, mandatoryLoad, optionalLoad, blockedLoad, deficit, feasibility, reasons, buffer: capacity - mandatoryLoad, avg: remainingDays <= 0 ? mandatoryLoad : Math.ceil(mandatoryLoad / remainingDays) } };
}
const str = (a, b) => a < b ? -1 : a > b ? 1 : 0;
function topo(tasks, cmp) {
  const ids = new Set(tasks.map(t => t.id)), deg = new Map(tasks.map(t => [t.id, t.deps.filter(d => ids.has(d)).length]));
  const next = new Map(); tasks.forEach(t => t.deps.filter(d => ids.has(d)).forEach(d => next.set(d, [...(next.get(d) || []), t])));
  const ready = tasks.filter(t => !deg.get(t.id)), out = [];
  while (ready.length) {
    let b = 0; for (let i = 1; i < ready.length; i++) if (cmp(ready[i], ready[b]) < 0) b = i;
    const t = ready.splice(b, 1)[0]; out.push(t);
    (next.get(t.id) || []).forEach(x => { deg.set(x.id, deg.get(x.id) - 1); if (!deg.get(x.id)) ready.push(x); });
  }
  // A circle of dependencies keeps its tasks instead of losing them.
  if (out.length < tasks.length) { const have = new Set(out); out.push(...tasks.filter(t => !have.has(t)).sort(cmp)); }
  return out;
}
export function planDiff(before, after, newIds, report, merged = 0) {
  const first = l => { const m = new Map(); l.forEach(s => m.set(s.taskId, Math.min(m.get(s.taskId) ?? Infinity, s.day))); return m; };
  const a = first(before), b = first(after), parts = [];
  const moved = [...b].filter(([id, d]) => !newIds.has(id) && a.has(id) && a.get(id) !== d).length, removed = [...a.keys()].filter(id => !b.has(id)).length;
  if (newIds.size) parts.push(count(newIds.size, 'new research task') + ' added');
  if (moved) parts.push(count(moved, 'existing task') + ' rescheduled');
  if (merged) parts.push(count(merged, 'duplicate') + ' merged instead of repeated');
  if (removed) parts.push(count(removed, 'task') + ' left the plan (completed, postponed or blocked)');
  const j = parts.join(', '), head = j ? j[0].toUpperCase() + j.slice(1) + '.' : 'Plan recalculated; no task moved.';
  return head + ' Your original thesis deadline remains unchanged' + (report.feasibility === 'AT_RISK' ? `, but ${fmt(report.deficit)} of mandatory work does not fit. A decision is needed.` : report.feasibility === 'BLOCKED' ? '. Some mandatory work is waiting on an external dependency.' : '.');
}
export function recovery(tasks, r, daily) {
  const out = [];
  if (r.deficit > 0 && r.remainingDays > 0) {
    const extra = Math.ceil(r.deficit / r.remainingDays);
    out.push({ kind: 'INCREASE_DAILY_TIME', title: `Work ${daily + extra} min a day for the remaining ${r.remainingDays} days`, detail: `Adds ${extra} min a day, temporarily. Covers the ${fmt(r.deficit)} shortfall if sessions happen as planned.`, minutes: extra, ids: [] });
    const low = tasks.filter(t => t.mandatory && t.priority === 'LOW' && !t.supervisor && t.minutes > 0);
    if (low.length) out.push({ kind: 'POSTPONE_LOW_PRIORITY', title: `Postpone ${low.length} low-priority task(s) until after the draft`, detail: `Frees ${fmt(sum(low, t => t.minutes))}. Only with your approval; they stay in the backlog.`, minutes: sum(low, t => t.minutes), ids: low.map(t => t.id) });
    const ai = tasks.filter(t => t.ai && t.minutes >= 20);
    if (ai.length) out.push({ kind: 'USE_AI_WORKFLOW', title: `Use the AI Thesis Studio prompts for ${ai.length} writing task(s)`, detail: 'Generating a first draft with a prepared prompt and then verifying it is usually faster than writing from scratch. Re-estimate a task yourself after you try it; estimates are never cut automatically.', minutes: 0, ids: ai.map(t => t.id) });
    out.push({ kind: 'CHANGE_DEADLINE', title: 'Change the locked deadline (needs your explicit approval)', detail: 'Only if the options above are not enough. The change and its reason are recorded in the revision history.', minutes: 0, ids: [] });
  }
  if (r.blockedLoad > 0) out.push({ kind: 'RESOLVE_BLOCKER', title: 'Resolve blocked work', detail: `${fmt(r.blockedLoad)} of mandatory work waits on a blocker (for example, supervisor input or hospital access). Independent sections are scheduled meanwhile.`, minutes: 0, ids: [] });
  return out;
}
const QT = { MAIN: 'Main Quest', SIDE: 'Side Quest', QUICK_WIN: 'Quick Win', BONUS: 'Bonus Quest' };
export const QUEST = QT;
// items: {id, minutes, mandatory, score}
export function quests(today, pool) {
  const q = (c, type) => ({ id: c.id, type, minutes: c.minutes });
  if (!today.length) return pool.slice(0, 2).map(c => q(c, 'BONUS'));
  const best = (l, f) => l.reduce((a, b) => f(b, a) > 0 ? b : a);
  const big = today.filter(c => c.minutes > 10);
  const main = big.length ? best(big, (a, b) => a.mandatory - b.mandatory || a.score - b.score || a.minutes - b.minutes) : best(today, (a, b) => a.score - b.score);
  const out = [q(main, 'MAIN'), ...today.filter(c => c.id !== main.id).sort((a, b) => b.score - a.score).map(c => q(c, c.minutes <= 10 ? 'QUICK_WIN' : 'SIDE'))];
  const ids = new Set(out.map(x => x.id));
  return [...out, ...pool.filter(c => !ids.has(c.id)).slice(0, 2).map(c => q(c, 'BONUS'))];
}

// ---------------------------------------------------------------- templates and the Research Brain
const PROMPT_FOR = { STRUCTURE: 'chapter_structure', INVENTORY: 'chapter_structure', INTRODUCTION: 'introduction', LITERATURE: 'literature_review', METHODOLOGY: 'methodology', ALGORITHM: 'algorithm', SVM_MODEL: 'algorithm', DATASET: 'dataset', RESULTS: 'performance_analysis', COMPARISON: 'comparative_analysis', HOSPITAL: 'hospital_validation', CONCLUSION: 'conclusions', FIGURES: 'figures', REFERENCES: 'reference_verification', ABSTRACT: 'abstract', REVIEW: 'academic_rewriting', SUPERVISOR: 'supervisor_feedback', VIVA: 'viva' };
const CHAPTER_FOR = { INTRODUCTION: 'intro', LITERATURE: 'lit', METHODOLOGY: 'method', ALGORITHM: 'method', SVM_MODEL: 'method', DATASET: 'impl', RESULTS: 'results', COMPARISON: 'results', HOSPITAL: 'results', CONCLUSION: 'concl', ABSTRACT: 'front', REFERENCES: 'front', FIGURES: 'front' };
export const promptFor = c => PROMPT_FOR[c] ?? null;
export const chapterFor = c => CHAPTER_FOR[c] ?? null;
export function draft(o) { return { key: 'd1', purpose: '', steps: [], resources: [], deliverable: '', criteria: '', minutes: 20, priority: 'MEDIUM', mandatory: true, difficulty: 'MODERATE', promptKey: null, targetDay: null, splittable: true, ai: false, external: false, deps: [], chapterKey: null, supervisor: false, ...o }; }
const GENERIC = [
  { title: 'Collect material for: {S}', purpose: 'A draft is only as accurate as the facts behind it.', steps: ['Copy the relevant facts, numbers and notes into one document.', 'Mark anything you are unsure of with [VERIFY].'], deliverable: 'Fact sheet for this section', criteria: 'All facts needed are in one document', minutes: 15, difficulty: 'EASY' },
  { title: 'Draft: {S}', purpose: 'Turns your facts into text you can revise.', steps: ['Write the first version from your fact sheet.', 'Leave gaps marked instead of stopping.'], deliverable: 'First draft', criteria: 'The draft exists', minutes: 30, priority: 'HIGH', deps: ['#1'] },
  { title: 'Verify and edit: {S}', purpose: 'You are responsible for every sentence.', steps: ['Check every number and claim against your sources.', 'Remove anything you cannot support.'], deliverable: 'Verified section', criteria: 'No unsupported claim remains', minutes: 15, deps: ['#2'] },
].map((d, i) => draft({ key: '#' + (i + 1), ...d }));
export function fromTemplate(cat, subject, n, prefix, kit) {
  const s = subject.trim().replace(/\.+$/, ''), k = n ?? 5, f = x => x.replaceAll('{S}', s).replaceAll('{N}', k), p = x => x.replace('#', prefix);
  return (kit?.templates?.[cat] || GENERIC).map(t => ({ ...draft(t), category: cat, key: p(t.key), deps: (t.deps || []).map(p), title: f(t.title), purpose: f(t.purpose), steps: t.steps.map(f), resources: (t.resources || []).map(f), deliverable: f(t.deliverable), criteria: f(t.criteria), minutes: t.minutes + (t.perN || 0) * k, perN: undefined,
    ...(kit?.templates?.[cat] ? {} : { promptKey: promptFor(cat), chapterKey: chapterFor(cat) }) }));
}
const RULES = [
  ['HOSPITAL', ['hospital', 'patient', 'clinical', 'validation visit', 'validate', 'validation']], ['SUPERVISOR', ['meeting with', 'meet my supervisor', 'meet supervisor', 'guide meeting']],
  ['COMPARISON', ['comparison', 'compare', 'comparative', 'baseline', 'benchmark']], ['LITERATURE', ['literature', 'paper', 'papers', 'article', 'survey', 'related work', 'research gap', 'review of']],
  ['ALGORITHM', ['optimization algorithm', 'optimisation algorithm', 'proposed algorithm', 'pseudocode', 'fitness']], ['SVM_MODEL', ['kernel', 'hybrid model', 'classifier']],
  ['FIGURES', ['diagram', 'figure', 'flowchart', 'chart', 'table', 'graph', 'plot']], ['METHODOLOGY', ['methodology', 'method chapter', 'architecture', 'proposed system', 'framework']],
  ['DATASET', ['dataset', 'data set', 'preprocessing', 'implementation', 'experimental setup', 'code']], ['RESULTS', ['result', 'accuracy', 'performance', 'metric', 'confusion matrix', 'precision', 'recall', 'auc']],
  ['INTRODUCTION', ['introduction', 'objective', 'problem statement', 'background', 'motivation']], ['CONCLUSION', ['conclusion', 'future scope', 'future work', 'limitation']],
  ['REFERENCES', ['reference', 'citation', 'bibliography', 'zotero', 'mendeley']], ['ABSTRACT', ['abstract']], ['VIVA', ['viva', 'defence', 'defense', 'presentation']],
  ['STRUCTURE', ['chapter outline', 'thesis structure', 'chapter structure', 'outline', 'format', 'template']], ['REVIEW', ['proofread', 'grammar', 'rewrite', 'revise', 'edit', 'review the draft', 'plagiarism']],
  ['INVENTORY', ['organize', 'organise', 'inventory', 'folder', 'collect my', 'gather']], ['ADMIN', ['submit', 'form', 'fee', 'registration', 'office', 'signature', 'approval letter', 'ethics committee']],
];
function category(l, kit) {
  let best = 'OTHER', top = 0;
  for (const [c, words] of RULES) {
    let s = sum([...words, ...(kit?.keywords?.[c] || [])], w => new RegExp('\\b' + w.replace(/[^\w ]/g, '\\$&')).test(l) ? w.length : 0);
    if (c === 'FIGURES') s *= 2; // a requested figure is a figure task, whatever chapter it belongs to
    if (s > top) { best = c; top = s; }
  }
  return best;
}
const kindOf = l => /\b(i have|i've|ive)\s+(completed|finished|done|written|prepared|drawn|collected|organi[sz]ed|submitted)\b|\b(completed|finished|done with)\b/.test(l) && !/\b(need|have to|must|should|plan to)\b/.test(l) ? 'PROGRESS_UPDATE'
  : /\b(supervisor|guide|professor|advisor|adviser)\b.*\b(asked|told|wants|suggested|instructed|said|requested|recommended)\b/.test(l) ? 'SUPERVISOR_INSTRUCTION'
  : /\b(waiting for|depends on|blocked by|cannot .* until|can't .* until|before i can|after .* approves?)\b/.test(l) ? 'DEPENDENCY'
  : /\b(idea|maybe|might|could also|what if|consider)\b/.test(l) ? 'IDEA'
  : /\b(milestone|submit the thesis|thesis submission|complete chapter|finish chapter|pre-?submission)\b/.test(l) ? 'MILESTONE' : 'TASK';
const FILL = ['my supervisor has asked me to', 'my supervisor asked me to', 'supervisor has asked me to', 'supervisor asked me to', 'my supervisor wants me to', 'i need to', 'i have to', 'i must', 'i should', 'i want to', 'i plan to', 'need to', 'i have completed', 'i have finished', "i've completed", "i've finished", 'i completed', 'i finished', 'i have', 'todo:', 'to do:'];
export function subjectOf(raw) {
  let s = raw.trim().replace(/[.!]+$/, ''); const f = FILL.find(x => s.toLowerCase().startsWith(x));
  if (f) s = s.slice(f.length).trim();
  if (!s) s = raw.trim();
  return s && s[0].toUpperCase() + s.slice(1);
}
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20 };
export function countIn(l) {
  const m = l.match(/\b(\d{1,3})\s+(relevant\s+|recent\s+|more\s+|new\s+|research\s+)?(papers|articles|references|patients|studies)/); if (m) return +m[1];
  for (const [w, n] of Object.entries(NUM)) if (new RegExp(`\\b${w}\\s+(relevant\\s+|recent\\s+|more\\s+|new\\s+|research\\s+)?(papers|articles|references|studies)`).test(l)) return n;
  return null;
}
function minutesIn(l) {
  let m = l.match(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h)\b/); if (m) return Math.trunc(+m[1] * 60);
  m = l.match(/(\d+)\s*(minutes?|mins?|m)\b/); if (m) return +m[1];
  return /\b(half an hour|half hour)\b/.test(l) ? 30 : /\b(an hour|one hour)\b/.test(l) ? 60 : null;
}
const STOP = new Set('the a an to of for my and in on with i need have will is be write prepare do chapter thesis completed finished draft collect about'.split(' '));
const words = s => new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2 && !STOP.has(w)).map(w => w.replace(/s$/, '')));
const common = (a, b) => [...a].filter(x => b.has(x)).length;
function similar(a, b) { const x = words(a), y = words(b); if (!x.size || !y.size) return 0; const c = common(x, y); return c / (x.size + y.size - c); }

/** Turns a plain sentence into planned work. Every guess is listed, and nothing is saved before the review. */
export function interpret(text, known = [], prefix = 'n', kit = null) {
  const raw = text.trim(), l = raw.toLowerCase(), assumptions = [], missing = [];
  const cat = category(l, kit), kind = kindOf(l), subject = subjectOf(raw), n = countIn(l), mins = minutesIn(l), content = CONTENT.has(cat);
  if (cat === 'OTHER') assumptions.push('Category not recognised; filed under Other. Change it if needed.');
  let priority = kind === 'SUPERVISOR_INSTRUCTION' ? 'HIGH' : /\b(urgent|asap|immediately|today|tomorrow)\b/.test(l) ? 'CRITICAL' : /\b(important|must|required|mandatory)\b/.test(l) ? 'HIGH' : kind === 'IDEA' ? 'LOW' : content ? 'HIGH' : 'MEDIUM';
  const optional = /\b(optional|if time|if possible|nice to have|maybe|might|could also)\b/.test(l);
  const mandatory = kind === 'SUPERVISOR_INSTRUCTION' ? true : kind === 'IDEA' || optional ? false : content || ['HOSPITAL', 'SUPERVISOR', 'ADMIN'].includes(cat);
  if (!mandatory && kind !== 'IDEA') priority = 'LOW';
  let sub = kind === 'PROGRESS_UPDATE' ? [] : ['OTHER', 'ADMIN', 'VIVA', 'INVENTORY', 'STRUCTURE', 'REVIEW'].includes(cat)
    ? [draft({ key: prefix + '1', title: subject, category: cat, purpose: `You added this to the Research Brain: "${raw}"`, steps: ['Decide the smallest concrete outcome that counts as done.', 'Do it.', 'Record what you produced.'], resources: ['Research notes'], deliverable: `Outcome of: ${subject}`, criteria: 'The outcome you defined exists', minutes: mins ?? 20, promptKey: promptFor(cat), difficulty: (mins ?? 20) <= 15 ? 'EASY' : 'MODERATE' })]
    : fromTemplate(cat, subject, n, prefix, kit);
  if (kind === 'SUPERVISOR_INSTRUCTION' && cat !== 'SUPERVISOR') sub = sub.map(t => ({ ...t, supervisor: true, priority: PRIO[t.priority][1] >= 30 ? t.priority : 'HIGH' }));
  sub = sub.map(t => ({ ...t, mandatory: t.external ? t.mandatory : mandatory && t.mandatory, priority: mandatory ? t.priority : 'LOW' }));
  if (mins != null && sub.length > 1) {
    const total = Math.max(1, sum(sub.filter(t => !t.external), t => t.minutes));
    sub = sub.map(t => t.external ? t : { ...t, minutes: Math.max(5, Math.floor(t.minutes * mins / total)) });
    assumptions.push(`Used your stated ${fmt(mins)} as the total estimate.`);
  } else if (mins != null && sub.length === 1) sub = sub.map(t => ({ ...t, minutes: mins }));
  if (cat === 'HOSPITAL') {
    if (!/\b(\d{1,2}(st|nd|rd|th)?\s+\w+|monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|next week|\d{4}-\d{2}-\d{2})\b/.test(l)) missing.push('Visit date (add it in the Hospital tracker so a reminder can be set)');
    missing.push('Approved protocol and validation target (confirm with your supervisor; the app never decides the sample size)');
    assumptions.push('Hospital visit time is tracked separately from the 60-minute writing budget (change in Settings).');
  }
  if (cat === 'COMPARISON' && !/\b(knn|random forest|decision tree|logistic|naive bayes|ann|neural|xgboost|pso|ga)\b/.test(l)) missing.push('Which methods to compare against (ask or confirm with your supervisor)');
  if (cat === 'LITERATURE' && n == null && kind !== 'PROGRESS_UPDATE') assumptions.push('Assumed 5 papers; edit if you need more.');
  if (cat === 'SUPERVISOR' && !/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|\d)/.test(l)) missing.push('Meeting date and time');
  if (kind === 'DEPENDENCY') assumptions.push('Recorded as a dependency: link it to the task it blocks in the review sheet.');
  const open = known.filter(k => k.open), prog = kind === 'PROGRESS_UPDATE';
  const dup = prog ? [] : open.filter(k => similar(k.title, subject) >= .5);
  const progress = !prog ? [] : open.filter(k => similar(k.title, subject) >= .34 || (k.category === cat && cat !== 'OTHER' && common(words(k.title), words(subject)) >= 1)).sort((a, b) => similar(b.title, subject) - similar(a.title, subject)).slice(0, 3);
  if (dup.length) assumptions.push('Looks similar to existing work; you can merge instead of adding it again.');
  return { raw, kind, category: cat, title: prog ? `Completed: ${subject}` : kind === 'SUPERVISOR_INSTRUCTION' ? `Supervisor: ${subject}` : subject, priority, mandatory, missing, assumptions, dup, progress, subtasks: sub };
}
export const statements = t => t.split(/[\n;]+|(?<=[.!?])\s+|\balso\b|\band then\b/).map(s => s.trim().replace(/^[-*• ]+|[-*• ]+$/g, '')).filter(s => s.length >= 8);
export function parseImport(text) {
  const a = text.indexOf('{'), b = text.lastIndexOf('}'); let p;
  if (a < 0 || b <= a) return { drafts: [], problems: ['No JSON object found. Paste the AI reply that starts with {"tasks": ...'] };
  try { p = JSON.parse(text.slice(a, b + 1)); } catch (e) { return { drafts: [], problems: [`The JSON could not be read: ${e.message.slice(0, 120)}`] }; }
  const problems = [], drafts = [];
  (Array.isArray(p.tasks) ? p.tasks : []).forEach((t, i) => {
    const title = String(t?.title ?? '').trim(); if (!title) { problems.push(`Task ${i + 1} has no title and was skipped.`); return; }
    const cu = String(t.category ?? 'OTHER').toUpperCase(), cat = CATS[cu] ? cu : (problems.push(`"${t.title}": unknown category ${t.category}, set to Other.`), 'OTHER');
    const pr = String(t.priority ?? 'MEDIUM').toUpperCase(); let m = Math.trunc(Number(t.minutes) || 0);
    if (m <= 0) { problems.push(`"${t.title}": no estimate, set to 30 min.`); m = 30; } else if (m > 600) problems.push(`"${t.title}": ${m} min is very large; consider splitting it.`);
    const steps = Array.isArray(t.steps) && t.steps.length ? t.steps : ['Do the task.', 'Record the outcome.'];
    drafts.push(draft({ key: `imp${i}1`, title: title.slice(0, 140), category: cat, purpose: 'Imported from an AI-generated plan; reviewed by you.', steps: steps.map(s => String(s).slice(0, 300)), resources: ['Research notes'], deliverable: String(t.deliverable || '').trim() ? t.deliverable : `Outcome of ${t.title}`, criteria: 'Deliverable exists and is verified', minutes: m, priority: PRIO[pr] ? pr : 'MEDIUM', mandatory: t.mandatory !== false, promptKey: promptFor(cat), chapterKey: chapterFor(cat), ai: CONTENT.has(cat) }));
  });
  if (!drafts.length && !problems.length) problems.push('The JSON contained no tasks.');
  return { drafts, problems };
}

// ---------------------------------------------------------------- stuck coach and coach line
export const BLOCKERS = { TIME: 'Not enough time', CLARITY: "I don't know what to do", MOTIVATION: 'No motivation / energy', COMPLEXITY: 'The task feels too big', MISSING_INFO: 'Missing information', EXTERNAL: 'Waiting on someone else' };
export const classifyBlocker = t => { const l = t.toLowerCase(); return /\b(time|busy|teaching|class|lecture|admin|duty|exam)\b/.test(l) ? 'TIME' : /\b(waiting|supervisor|hospital|approval|reply|permission)\b/.test(l) ? 'EXTERNAL' : /\b(missing|don't have|dont have|can't find|cannot find|lost|data)\b/.test(l) ? 'MISSING_INFO' : /\b(big|huge|overwhelm|too much|complex|difficult|hard)\b/.test(l) ? 'COMPLEXITY' : /\b(tired|motivat|lazy|bored|energy|procrastinat|don't feel|dont feel)\b/.test(l) ? 'MOTIVATION' : 'CLARITY'; };
export function microMission(b, task) {
  const t = task ?? 'your thesis', m = (title, steps, minutes, next) => ({ title, steps, minutes, next });
  return {
    TIME: m('Five-minute thesis touch', ['Open the thesis folder.', "Read the main mission's first step.", 'Do only that step for 5 minutes.'], 5, 'Tomorrow, block 20 minutes before your first class.'),
    CLARITY: m('Write one sentence', [`Open the mission "${t}".`, 'Read its purpose aloud.', 'Write one sentence of what the finished deliverable will say.'], 10, "Use that sentence as input to the mission's AI prompt."),
    MOTIVATION: m('Tiny start', ['Set a 5-minute timer.', `Open the thesis folder and one file related to "${t}".`, 'Write one research objective or one line of notes.'], 5, 'If it felt fine, continue for one more 10-minute block.'),
    COMPLEXITY: m('Shrink the task', [`Open "${t}".`, 'List its smallest three steps on paper.', 'Do the first step only.'], 10, 'Add the other steps to the Research Brain so they get scheduled.'),
    MISSING_INFO: m('Name the missing piece', ['Write exactly what information is missing.', 'Write who or what has it (file, supervisor, hospital).', 'Send one message or search one folder now.'], 10, 'Add the missing item to the Research Brain as a dependency; independent sections continue meanwhile.'),
    EXTERNAL: m('Prepare one question', ['Write one precise question for the person you are waiting on.', 'Send it or add it to the next meeting.', 'Pick an independent section to work on.'], 10, 'Mark the waiting task as Blocked so the plan works around it.'),
  }[b];
}
export const coach = (w, done, total, streak, feas, since) => since != null && since >= 3 ? 'Welcome back. Your progress is all still here. One 10-minute mission is enough to restart today.'
  : w === 0 && done === 0 ? 'Today you move your thesis from zero. Start with the main mission; it is planned to fit your 60 minutes.'
  : total > 0 && done >= total ? "Today's plan is done. Log what you produced in the evening review, then rest."
  : feas === 'AT_RISK' ? 'The plan needs a decision. Open the Deadline Control Center: options are listed, nothing changes without you.'
  : streak >= 3 ? `${streak} research days in a row. Consistency is what finishes theses.`
  : done > 0 ? "Good momentum. One more mission and today's deliverable is in hand." : 'Small, verified steps every day. Your next action is the main mission below.';

// ---------------------------------------------------------------- rewards
const lv = l => l.map(([name, minXp], i) => ({ number: i + 1, name, minXp }));
export const LEVELS = lv([['Research Explorer', 0], ['Knowledge Seeker', 150], ['Research Apprentice', 400], ['Research Warrior', 800], ['Research Strategist', 1400], ['Research Expert', 2200], ['Thesis Master', 3200], ['Doctoral Champion', 4500]]);
export const levelOf = (xp, l = LEVELS) => l.findLast(x => xp >= x.minXp) || l[0];
export const nextLevel = (xp, l = LEVELS) => l.find(x => x.minXp > xp);
export const levelProgress = (xp, l = LEVELS) => { const c = levelOf(xp, l), n = nextLevel(xp, l); return n ? (xp - c.minXp) / (n.minXp - c.minXp) : 1; };
export const xpFor = (minutes, d) => { const b = 10 + Math.floor(minutes / 2); return d === 'EASY' ? b : d === 'HARD' ? Math.floor(b * 3 / 2) : Math.floor(b * 5 / 4); };
export const ACHIEVEMENTS = [
  ['restart', 'Research Journey Restarted', 'Set up PhD Quest and started your sprint.'], ['first_word', 'First Thesis Word', 'Recorded your first verified thesis word.'], ['words_100', 'First 100 Words', '100 verified thesis words.'],
  ['words_1000', 'First 1,000 Words', '1,000 verified thesis words.'], ['words_10000', 'Ten Thousand Words', '10,000 verified thesis words.'], ['first_mission', 'First Mission Complete', 'Completed your first research mission.'],
  ['first_chapter', 'First Chapter Draft', 'A chapter reached Draft completed.'], ['literature', 'Literature Explorer', 'Completed the literature review missions.'], ['methodology', 'Methodology Master', 'Completed the methodology missions.'],
  ['hospital_restart', 'Hospital Validation Restart', 'Logged a new hospital validation visit.'], ['streak_3', 'Three-Day Consistency', 'Researched on three consecutive days.'], ['streak_7', 'Seven-Day Consistency', 'Researched on seven consecutive days.'],
  ['unstuck', 'Back in Motion', 'Used I Am Stuck and finished the small step.'], ['sprint_champion', 'Research Sprint Champion', 'Completed every mandatory sprint mission.'], ['draft_done', 'Thesis Draft Completed', 'Every chapter reached Draft completed or beyond.'], ['submitted', 'Thesis Submitted', 'Marked the thesis as submitted.'],
].map(([key, title, description]) => ({ key, title, description }));
export const earned = s => [['restart', s.onboarded], ['first_word', s.words >= 1], ['words_100', s.words >= 100], ['words_1000', s.words >= 1000], ['words_10000', s.words >= 10000], ['first_mission', s.missions >= 1], ['first_chapter', s.drafted >= 1],
  ['literature', s.litDone > 0 && !s.litOpen], ['methodology', s.methDone > 0 && !s.methOpen], ['hospital_restart', s.visits >= 2], ['streak_3', s.longest >= 3], ['streak_7', s.longest >= 7], ['unstuck', s.stuck >= 1], ['sprint_champion', s.sprintDone > 0 && !s.sprintOpen],
  ['draft_done', s.chapters > 0 && s.drafted === s.chapters], ['submitted', s.submitted]].filter(x => x[1]).map(x => x[0]);
const BOSSES = [['The Literature Labyrinth', ['LITERATURE'], 'Complete the literature review and research gap.'], ['The Methodology Guardian', ['METHODOLOGY', 'ALGORITHM', 'SVM_MODEL'], 'Finalise the methodology chapter.'], ['The Performance Colossus', ['RESULTS', 'COMPARISON'], 'Complete performance and comparative analysis.'],
  ['The First Draft Dragon', [...CONTENT], 'Complete every mandatory thesis-writing mission.'], ['The Correction Hydra', ['SUPERVISOR'], 'Implement supervisor instructions and corrections.']];
export const bosses = tasks => BOSSES.map(([name, cats, description]) => {
  const mine = tasks.filter(t => t.mandatory && cats.includes(t.category)), open = mine.filter(t => OPEN.has(t.status)), total = sum(mine, t => t.estimateMin), left = sum(open, t => Math.max(0, t.estimateMin - (t.spentMin || 0)));
  return { name, description, left: open.length, hp: total ? left / total : 0, defeated: total > 0 && left === 0, none: total === 0 };
});
/** Counts research days in a row. Rest days are neutral and one gap in seven days is forgiven. */
export function streak(active, rest, today) {
  const run = from => {
    let d = from, n = 0, grace = false, since = 0;
    for (;;) {
      if (active.has(d)) { n++; since++; } else if (rest.has(d)) { /* neutral */ }
      else if (!grace || since >= 7) { const b = plus(d, -1); if (active.has(b) || rest.has(b)) { grace = true; since = 0; } else break; } else break;
      d = plus(d, -1); if (n > 3650) break;
    }
    return [n, grace];
  };
  const [current, grace] = run(active.has(today) ? today : plus(today, -1)); let longest = current;
  for (const d of active) if (!active.has(plus(d, 1))) longest = Math.max(longest, run(d)[0]);
  return { current, longest, grace };
}

// ---------------------------------------------------------------- merge (same rules as SyncMerge in the phone app)
export const TABLES = { tasks: 'id', slots: 'id', revisions: 'id', requirements: 'id', chapters: 'id', visits: 'id', events: 'id', focus: 'id', journal: 'date', xp: 'id', achievements: 'key', overrides: 'date', aiOutputs: 'id', workLog: 'id', documents: 'id' };
export const ACADEMY = { lessons: 'lessonId', attempts: 'id', cards: 'cardId', doubts: 'id', viva: 'id', awards: 'key' };
const canon = v => v === undefined ? 'undefined' : JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(y => [y, x[y]])) : x);
export const same = (a, b) => canon(a) === canon(b);
const index = (arr, key) => new Map((Array.isArray(arr) ? arr : []).filter(r => r?.[key] != null).map(r => [String(r[key]), r]));
function fields(target, old, nw) {
  const m = { ...target };
  for (const f of new Set([...Object.keys(old), ...Object.keys(nw)])) if (!same(old[f], nw[f])) { if (f in nw) m[f] = nw[f]; else delete m[f]; }
  return m;
}
const record = (t, s, n) => !n ? t : !t ? n : fields(t, s || {}, n);
function tables(out, target, seen, incoming, keys) {
  for (const [table, key] of Object.entries(keys)) {
    const t = index(target?.[table], key), s = index(seen?.[table], key), n = index(incoming?.[table], key), r = new Map(t);
    for (const id of new Set([...s.keys(), ...n.keys()])) {
      const old = s.get(id), nw = n.get(id);
      if (same(old, nw)) continue;
      if (!nw) r.delete(id); else if (!old) r.set(id, t.has(id) ? { ...t.get(id), ...nw } : nw); else if (t.has(id)) r.set(id, fields(t.get(id), old, nw));
    }
    out[table] = [...r.values()];
  }
  return out;
}
export function merge(target, seen, incoming) {
  const out = tables({ ...target, profile: record(target.profile, seen?.profile, incoming.profile) }, target, seen, incoming, TABLES);
  // Learning progress is only merged when the other side carries it; older files do not.
  const ta = target.academy, ia = incoming.academy, sa = seen?.academy;
  if (ia) out.academy = tables({ ...ta, state: record(ta?.state, sa?.state, ia.state) ?? null }, ta, sa, ia, ACADEMY);
  return out;
}
