// The learning rules of the Academy: mastery, grading, spaced revision, rewards, search and the
// arithmetic of the Knowledge Lab. The lessons themselves are not here: each user brings their own pack.
import { plus, between, levelOf, epochDay } from './rules.js';
const sum = (a, f) => a.reduce((x, y) => x + f(y), 0);
export const PASS = .7;
export const MODES = { SIMPLE: ['Simple', 0], ENGINEERING: ['Engineering', 1], DOCTORAL: ['Doctoral', 2] };
export const MASTERY = { NOT_STARTED: 'Not started', INTRODUCED: 'Introduced', LEARNING: 'Learning', NEEDS_PRACTICE: 'Needs practice', UNDERSTOOD: 'Understood', MASTERED: 'Demonstrated mastery', REVISION_DUE: 'Revision due' };
export const DOUBT = { UNRESOLVED: 'Unresolved', PARTIAL: 'Partially understood', REVISE: 'Needs revision', UNDERSTOOD: 'Understood' };
export const EVIDENCE = {
  VERIFIED: ['Verified', 'Checked against the original code, data or result file.'], REPORTED: ['Reported in your documents', 'Written in one of your documents, but not re-checked against code or data.'], CONFIRMED: ['Confirmed by you', 'Stated by you; no file was checked.'],
  THEORY: ['Standard theory', 'Textbook or published theory, not a finding of your research.'], PROPOSED: ['Proposed', 'A suggestion or future step, not something you have done.'], UNVERIFIED: ['Not yet verified', 'No supporting file was found.'],
};
export const NOT_VERIFIED = 'Not yet verified from your research files.';
export const AREAS = { CONCEPTUAL: 'Concepts', TECHNICAL: 'Technical', MATHEMATICAL: 'Mathematics', IMPLEMENTATION: 'My implementation', RESULTS: 'Results', VIVA: 'Viva readiness' };
export const DONE = new Set(['UNDERSTOOD', 'MASTERED']);

/** A loaded lesson pack with lookups. Lessons are ordered by chapter, then by their place in the file. */
export class Academy {
  constructor(pack) {
    const c = pack.content, arr = k => c[k] || [];
    this.pack = pack; this.chapters = [...arr('chapters')].sort((a, b) => a.id - b.id);
    this.lessons = arr('lessons').map(l => ({ blocks: [], ...l })).sort((a, b) => a.chapter - b.chapter);
    this.questions = arr('questions').map(q => ({ options: [], correct: [], wrong: {}, points: [], unit: '', tolerance: 0, level: 1, ...q }));
    this.evidence = new Map(arr('evidence').map(e => [e.id, { status: 'VERIFIED', ...e }]));
    this.results = arr('results').map(r => ({ confusion: [], ...r })); this.implementation = arr('implementation').map(p => ({ status: 'VERIFIED', ...p }));
    this.glossary = [...arr('glossary')].sort((a, b) => { const x = a.term.toLowerCase(), y = b.term.toLowerCase(); return x < y ? -1 : x > y ? 1 : 0; });
    this.answers = arr('answers'); this.viva = arr('viva').map(v => ({ status: 'VERIFIED', ...v })).sort((a, b) => a.level - b.level);
    this.cards = arr('cards'); this.timeline = [...arr('timeline')].sort((a, b) => a.order - b.order); this.open = arr('open');
    this.byId = new Map(this.lessons.map(l => [l.id, l])); this.byQ = new Map(); this.questions.forEach(q => this.byQ.set(q.lesson, [...(this.byQ.get(q.lesson) || []), q]));
  }
  lesson(id) { return this.byId.get(id); }
  questionsFor(id) { return this.byQ.get(id) || []; }
  lessonsOf(ch) { return this.lessons.filter(l => l.chapter === ch); }
  chapter(id) { return this.chapters.find(c => c.id === id); }
  next(id) { return this.lessons[this.lessons.findIndex(l => l.id === id) + 1]; }
}
export function checkPack(p) {
  if (p?.format !== 'phdquest-academy' || !Array.isArray(p.content?.lessons) || !Array.isArray(p.content.chapters)) throw new Error('This is not an Academy lesson pack.');
  const c = p.content, ls = new Set(c.lessons.map(l => l.id)), ch = new Set(c.chapters.map(x => x.id)), bad = [];
  c.lessons.forEach(l => { if (!l.explain || !l.confused || !Array.isArray(l.keyPoints) || !Array.isArray(l.summary)) bad.push(`lesson ${l.id} is incomplete`); if (!ch.has(l.chapter)) bad.push(`lesson ${l.id} has no chapter`); });
  (c.questions || []).forEach(q => { if (!ls.has(q.lesson)) bad.push(`question ${q.id} has no lesson`); if (!AREAS[q.area]) bad.push(`question ${q.id} has an unknown area`); });
  if (bad.length) throw new Error(`The pack has ${bad.length} problem(s): ${bad[0]}`);
  return p;
}

export function lessonScore(questions, attempts) {
  if (!questions.length) return 0;
  const latest = new Map(attempts.map(a => [a.questionId, a.score]));
  return sum(questions, q => latest.get(q.id) || 0) / questions.length;
}
export function masteryOf(started, questions, attempts, today) {
  if (!attempts.length) return started ? 'INTRODUCED' : 'NOT_STARTED';
  const tried = new Set(attempts.map(a => a.questionId)), s = lessonScore(questions, attempts);
  if (s < PASS) return questions.every(q => tried.has(q.id)) ? 'NEEDS_PRACTICE' : 'LEARNING';
  const good = [...new Set(attempts.filter(a => a.score >= PASS).map(a => a.date))].sort();
  if (good.length && between(good.at(-1), today) >= 14) return 'REVISION_DUE';
  return s >= .9 && good.length >= 2 ? 'MASTERED' : 'UNDERSTOOD';
}
export const grade = {
  choice(q, picked) { const r = new Set(q.correct), p = [...new Set(picked)]; if (q.type === 'CHOICE') return p.length === r.size && p.every(x => r.has(x)) ? 1 : 0; const ok = p.filter(x => r.has(x)).length; return Math.max(0, ok - (p.length - ok)) / r.size; },
  number(q, t) { const s = t.trim().replaceAll(',', '').replace(/%$/, '').trim(); if (!s || q.number == null || !isFinite(+s)) return 0; return Math.abs(+s - q.number) <= q.tolerance + 1e-9 ? 1 : 0; },
  order(o) { return o.every((x, i) => x === i) ? 1 : o.slice(1).filter((x, i) => x === o[i] + 1).length / o.length * .5; },
  match(q, pairs) { return q.options.filter((_, i) => pairs[i] === i).length / q.options.length; },
  self(t, n) { return n ? t / n * .9 : 0; },
};
export function spacing(s, r, today) {
  const box = s?.box ?? 0, to = r === 'AGAIN' ? 0 : r === 'HARD' ? box : s ? Math.min(box + 1, 4) : 1;
  return { box: to, due: plus(today, r === 'AGAIN' ? 1 : [1, 3, 7, 14, 30][to]), reps: (s?.reps ?? 0) + 1, lapses: (s?.lapses ?? 0) + (r === 'AGAIN' ? 1 : 0) };
}
export const ALEVELS = [['Research Explorer', 0], ['Curious Learner', 100], ['Signal Reader', 250], ['Model Builder', 450], ['Algorithm Analyst', 700], ['System Integrator', 1000], ['Evidence Examiner', 1350], ['Thesis Strategist', 1750], ['Viva Challenger', 2200], ['Research Defender', 2700]].map(([name, minXp], i) => ({ number: i + 1, name, minXp }));
export const alevel = xp => levelOf(xp, ALEVELS);
const cut = s => s.slice(0, 60);
export const award = {
  question: (q, s) => s >= PASS ? { key: 'q:' + q.id, amount: 4 + 2 * Math.min(3, Math.max(1, q.level)), reason: 'Answered correctly: ' + cut(q.q) } : null,
  understood: l => ({ key: 'lesson:' + l.id, amount: 20, reason: 'Understood: ' + l.title }), mastered: l => ({ key: 'master:' + l.id, amount: 30, reason: 'Demonstrated mastery: ' + l.title }),
  explained: l => ({ key: 'explain:' + l.id, amount: 10, reason: 'Explained in your own words: ' + l.title }), viva: q => ({ key: 'viva:' + q.id, amount: 10 + 3 * q.level, reason: 'Viva answer practised: ' + cut(q.q) }),
  doubt: id => ({ key: 'doubt:' + id, amount: 8, reason: 'Doubt resolved' }), revision: d => ({ key: 'rev:' + d, amount: 5, reason: 'Revision session on ' + d }),
};
const BADGES = [['first', 'First Concept Understood', 'Reach Understood in one lesson.'], ['doubts', 'Doubt Clearer', 'Resolve five doubts.'], ['recall', 'Steady Reviser', 'Revise on five different days.'], ['viva', 'Ready to Defend', 'Practise ten viva questions with most points covered.'], ['all', 'Research Defender', 'Reach Understood in every lesson.']].map(([key, title, how]) => ({ key, title, how }));
export const badgesOf = kit => kit?.badges || BADGES;
export const earnedBadges = (kit, a, understood, doubts, revDays, viva) => badgesOf(kit).filter(b => b.chapter ? a.lessonsOf(b.chapter).length > 0 && a.lessonsOf(b.chapter).every(l => understood.has(l.id))
  : { first: understood.size > 0, doubts: doubts >= 5, recall: revDays >= 5, viva: viva >= 10, all: a.lessons.every(l => understood.has(l.id)) }[b.key]).map(b => b.key);

export function mission(a, minutes, due, mastery, current, doubts, day) {
  const out = []; let left = minutes; const open = l => !DONE.has(mastery[l.id] || 'NOT_STARTED');
  if (due > 0) { const m = Math.min(left, Math.min(5, Math.max(1, Math.round(due * .5)))); out.push({ kind: 'revise', title: `Revise ${due} due card${due === 1 ? '' : 's'}`, minutes: m, route: 'academy/cards' }); left -= m; }
  const cur = a.lesson(current), l = cur && open(cur) ? cur : a.lessons.find(x => ['NEEDS_PRACTICE', 'REVISION_DUE'].includes(mastery[x.id])) || a.lessons.find(open);
  if (l && left >= 3) { const m = Math.min(l.minutes, left); out.push({ kind: 'lesson', title: (m < l.minutes ? 'Part of: ' : '') + l.title, minutes: m, route: 'academy/lesson/' + l.id }); left -= m; }
  if (doubts > 0 && left >= 2) { out.push({ kind: 'doubt', title: 'Clear one open doubt', minutes: 2, route: 'academy/doubts' }); left -= 2; }
  if (left >= 3 && a.viva.length) out.push({ kind: 'viva', title: 'Answer one viva question', minutes: 3, route: 'academy/viva/' + a.viva[day % a.viva.length].level });
  return out;
}

/** Everything the Academy screens show, computed from the lessons and the stored answers. */
export function academyView(a, data, today) {
  const st = { id: 1, mode: 'SIMPLE', dailyMinutes: 15, countInBudget: true, pendingSeconds: 0, currentLesson: '', reminderOn: true, reminderTime: '20:00', revisionOn: false, revisionTime: '08:30', wordingAsked: false, ...data?.state };
  const lessons = new Map((data?.lessons || []).map(l => [l.lessonId, l])), cards = new Map((data?.cards || []).map(c => [c.cardId, c]));
  const byTime = (x, y) => x.at - y.at || x.id - y.id, attempts = [...(data?.attempts || [])].sort(byTime), viva = [...(data?.viva || [])].sort(byTime), awards = data?.awards || [];
  const by = Map.groupBy ? Map.groupBy(attempts, x => x.lessonId) : attempts.reduce((m, x) => m.set(x.lessonId, [...(m.get(x.lessonId) || []), x]), new Map());
  const mastery = Object.fromEntries(a.lessons.map(l => [l.id, masteryOf(lessons.has(l.id), a.questionsFor(l.id), by.get(l.id) || [], today)]));
  const understood = new Set(a.lessons.filter(l => DONE.has(mastery[l.id])).map(l => l.id)), xp = sum(awards, w => w.amount);
  const doubts = [...(data?.doubts || [])].sort((x, y) => y.updatedAt - x.updatedAt), openDoubts = doubts.filter(d => d.status !== 'UNDERSTOOD');
  const due = [...a.cards.filter(c => cards.has(c.id) && cards.get(c.id).due <= today), ...a.cards.filter(c => !cards.has(c.id) && lessons.has(c.lesson)).slice(0, 5)].map(c => c.id);
  const cur = a.lesson(st.currentLesson);
  const current = cur && !understood.has(cur.id) ? cur : a.lessons.find(l => ['NEEDS_PRACTICE', 'REVISION_DUE'].includes(mastery[l.id])) || a.lessons.find(l => !understood.has(l.id));
  const ratio = v => v.total ? v.ticked / v.total : 0;
  const area = k => {
    const qs = a.questions.filter(q => q.area === k), q = qs.length ? lessonScore(qs, attempts.filter(x => x.area === k)) : null;
    if (k !== 'VIVA' || !a.viva.length) return q;
    const latest = new Map(viva.map(v => [v.vivaId, ratio(v)])), arena = sum(a.viva, v => latest.get(v.id) || 0) / a.viva.length;
    return q == null ? arena : (q + arena) / 2;
  };
  return { a, state: st, mode: MODES[st.mode] ? st.mode : 'SIMPLE', lessons, cards, attempts, viva, awards, doubts, openDoubts, mastery, understood, xp, due, current, area, ratio,
    badges: new Set(awards.filter(w => w.key.startsWith('badge:')).map(w => w.key.slice(6))), finished: a.lessons.filter(l => lessons.get(l.id)?.finishedAt != null).length,
    mission: mission(a, st.dailyMinutes, due.length, mastery, st.currentLesson, openDoubts.length, epochDay(today)),
    chapterProgress: c => { const l = a.lessonsOf(c); return l.length ? l.filter(x => understood.has(x.id)).length / l.length : 0; } };
}

// ---------------------------------------------------------------- offline search (Okapi BM25)
const STOP = new Set('a an and are as at be been but by can could did do does for from had has have how i if in into is it its me my of on or our should so than that the their then there these this to was we were what when where which who why will with would you your about explain tell please mean means between used use using'.split(' '));
export class Search {
  constructor(a, kit) {
    const same = kit?.synonyms || {};
    this.tokens = s => (s.toLowerCase().match(/[a-z0-9][a-z0-9.\-]*/g) || []).map(w => w.replace(/^[.\-]+|[.\-]+$/g, '')).filter(w => w.length > 1 && !STOP.has(w)).map(w => same[w] ?? (w.length > 4 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));
    this.docs = [];
    const add = (kind, title, text, status, route, evidence, extra = '') => { const t = new Map(), put = (s, n) => this.tokens(s).forEach(w => t.set(w, (t.get(w) || 0) + n)); put(title, 3); put(extra, 2); put(text, 1); this.docs.push({ kind, title, text, status, route, evidence: evidence || [], terms: t, len: [...t.values()].reduce((x, y) => x + y, 0) }); };
    const to = (l, d) => l ? 'academy/lesson/' + l : d;
    a.answers.forEach(x => add('Checked answer', x.q, x.a, x.status, to(x.lesson, ''), x.evidence, x.tags || ''));
    a.glossary.forEach(x => add('Glossary', x.term, [x.short, x.more, x.inMyWork].filter(Boolean).join('\n'), 'THEORY', to(x.lesson, 'academy/glossary'), x.evidence, x.term));
    a.results.forEach(x => add('Result', x.system, `${x.dataset}. ${x.protocol}.\n${x.metrics.join('; ')}\n${x.meaning}`, x.status, 'academy/results', x.evidence));
    a.lessons.forEach(l => add('Lesson', l.title, l.explain.engineering, l.path === 'A' ? 'THEORY' : 'VERIFIED', to(l.id), [...new Set(l.blocks.flatMap(b => b.evidence || []))], l.objective + ' ' + l.summary.join(' ')));
    a.implementation.forEach(x => add('My implementation', x.name, `${x.what}\nInput: ${x.input}\nOutput: ${x.output}\nFiles: ${x.files}`, x.status, to(x.lesson, 'academy/implementation'), x.evidence));
    this.avg = this.docs.length ? sum(this.docs, d => d.len) / this.docs.length : 1; this.df = new Map(); this.docs.forEach(d => { for (const k of d.terms.keys()) this.df.set(k, (this.df.get(k) || 0) + 1); });
  }
  search(query, limit = 5) {
    const q = [...new Set(this.tokens(query))]; if (!q.length) return [];
    const idf = t => { const n = this.df.get(t) || 0; return Math.log(1 + (this.docs.length - n + .5) / (n + .5)); }, total = sum(q, idf);
    return this.docs.map(d => {
      let s = 0, cover = 0; q.forEach(t => { const f = d.terms.get(t); if (f) { s += idf(t) * f * 2.2 / (f + 1.2 * (.25 + .75 * d.len / this.avg)); cover += idf(t); } });
      return cover / total < .34 ? null : { ...d, score: s * (.5 + cover / total) * (d.kind === 'Checked answer' ? 1.25 : 1) };
    }).filter(Boolean).sort((x, y) => y.score - x.score).slice(0, limit);
  }
}
export function mentorPrompt(kit, question, lesson, mode, hits, selected = '') {
  const level = { SIMPLE: 'simple words and an everyday example, no equations.', ENGINEERING: kit?.mentorEngineer || 'an engineer who is new to this topic.', DOCTORAL: 'a PhD viva, with the equations, assumptions and limitations.' }[mode];
  return [kit?.mentorIntro || 'Act as a patient engineering PhD mentor. I am preparing to defend my thesis.', '', `My question: ${question.trim() || 'Please explain this lesson to me again in a different way.'}`,
    ...(lesson ? ['', `I am studying the lesson "${lesson.title}". Its objective: ${lesson.objective}`] : []), ...(selected.trim() ? ['', 'The part I did not follow:', `"${selected.trim().slice(0, 700)}"`] : []),
    ...(hits.length ? ['', 'Facts from my own checked notes:', ...hits.slice(0, 3).map(h => `- [${EVIDENCE[h.status][0]}] ${h.title}: ${h.text.replaceAll('\n', ' ').slice(0, 420)}`)] : []), '', `Please answer at this level: ${level}`,
    'Rules: use only my facts above for anything about my own results. Do not invent numbers, papers or claims about my work. If something is missing, say that it is missing. Separate general theory from my findings. End with one question that checks my understanding.'].join('\n').trim();
}

// ---------------------------------------------------------------- Knowledge Lab arithmetic. Educational simulations only.
export function metrics(tn, fp, fn, tp) {
  const d = (a, b) => b ? a / b : 0, sens = d(tp, tp + fn), prec = d(tp, tp + fp);
  return { accuracy: d(tp + tn, tn + fp + fn + tp), sens, spec: d(tn, tn + fp), precision: prec, f1: d(2 * prec * sens, prec + sens), mcc: d(tp * tn - fp * fn, Math.sqrt((tp + fp) * (tp + fn) * (tn + fp) * (tn + fn))) };
}
export const height = (x, y) => Math.exp(-((x - .75) ** 2 + (y - .7) ** 2) / .03) + .7 * Math.exp(-((x - .25) ** 2 + (y - .3) ** 2) / .06);
export const social = (r, f = .5, l = 1.5) => f * Math.exp(-r / l) - Math.exp(-r);
export class Swarm {
  constructor(n, iterations, seed) {
    let s = seed * 7919 + n; const rnd = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    this.iterations = iterations; this.t = 0; this.x = Array.from({ length: n }, () => [rnd(), rnd()]); this.best = [...this.top()];
  }
  top() { return this.x.reduce((a, b) => height(...b) > height(...a) ? b : a); }
  get c() { return 1 - this.t * (1 - 1e-5) / this.iterations; }
  get finished() { return this.t >= this.iterations - 1; }
  get value() { return height(...this.best); }
  step() {
    if (this.finished) return; this.t++; const c = this.c, clamp = v => Math.min(1, Math.max(0, v));
    this.x = this.x.map((a, i) => {
      const s = [0, 0];
      this.x.forEach((b, j) => { if (i === j) return; const dx = b[0] - a[0], dy = b[1] - a[1], r = Math.hypot(dx, dy), w = c * .5 * social(2 + r % 2) / (r + 1e-12); s[0] += w * dx; s[1] += w * dy; });
      return [clamp(c * s[0] + this.best[0]), clamp(c * s[1] + this.best[1])];
    });
    const t = this.top(); if (height(...t) > this.value) this.best = [...t];
  }
}
export const beatTimes = (bpm, early, n = 7, at = 4) => Array.from({ length: n }, (_, i) => i * 60 / bpm - (i === at ? early * 60 / bpm : 0));
export function gaps(times, i) { const d = times.slice(1).map((t, k) => t - times[k]), l = d.slice(Math.max(0, i - 10), i); return { pre: d[i - 1], post: d[i], local: sum(l, x => x) / l.length }; }
export const wave = (t, beats) => sum(beats, b => { const u = t - b, g = (a, m, s) => a * Math.exp(-(((u - m) / s) ** 2) / 2); return g(.12, -.17, .025) + g(-.12, -.03, .01) + g(1, 0, .011) + g(-.22, .032, .011) + g(.28, .24, .045); });
/** p holds the constants of the user's own formula; it comes from their private file. */
export function linkFitness(p, power, window, delivered, medianMs, p95Ms) {
  const radio = d => p.base + 10 ** (d / 10) / p.eff, time = window * 1000 + p95Ms, energy = radio(power) * medianMs / (window * p.rate), clamp = v => Math.min(1, Math.max(0, v));
  const ref = radio(p.refPower) / (p.refWindow * p.rate) * 1000;
  return { time, energy, fitness: delivered * (.5 * (1 - clamp((time - p.tMin) / (p.tMax - p.tMin))) + .5 * (1 - clamp(energy / ref))) };
}
