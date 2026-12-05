// Phase 15 : règles pures du LMS (sans base ni réseau).
const assert = require('assert'), L = require('../server/services/lms-calc');
let ok = 0, ko = 0; const T = (n, f) => { try { f(); ok++; console.log('  OK  ' + n); } catch (e) { ko++; console.log('  KO  ' + n + ' — ' + (e.message || e)); } };
const st = (f) => { try { f(); return null; } catch (e) { return e.status || e.message; } };

T('instants : normalisés en UTC (Z, décalage, sans fuseau), invalides refusés, vide = null', () => {
  assert.strictEqual(L.instant('2026-11-05T10:30'), '2026-11-05 10:30:00'); assert.strictEqual(L.instant('2026-11-05 10:30:15'), '2026-11-05 10:30:15'); assert.strictEqual(L.instant('2026-11-05T10:30:00Z'), '2026-11-05 10:30:00');
  assert.strictEqual(L.instant('2026-11-05T10:30:00+02:00'), '2026-11-05 08:30:00'); assert.strictEqual(L.instant('2026-11-05T23:30:00-0300'), '2026-11-06 02:30:00'); assert.strictEqual(L.instant(''), null); assert.strictEqual(L.instant(null), null);
  for (const v of ['demain', '2026-13-45 10:00', '2026-11-05', '05/11/2026']) assert.strictEqual(st(() => L.instant(v)), 400);
  assert.strictEqual(L.addMinutes('2026-11-05 10:50:00', 20), '2026-11-05 11:10:00');
});
T('publication ciblée : brouillon jamais visible, fenêtre respectée, audience « élèves » limitée aux cibles', () => {
  const it = (o) => ({ status: 'publié', available_from: null, available_until: null, audience: 'classe', ...o }), now = '2026-11-05 12:00:00';
  assert.ok(L.itemVisible(it({}), [], 7, now)); assert.ok(!L.itemVisible(it({ status: 'brouillon' }), [], 7, now));
  assert.ok(!L.itemVisible(it({ available_from: '2026-11-06 00:00:00' }), [], 7, now)); assert.ok(L.itemVisible(it({ available_from: '2026-11-05 12:00:00' }), [], 7, now), 'début inclus');
  assert.ok(!L.itemVisible(it({ available_until: '2026-11-05 12:00:00' }), [], 7, now), 'fin exclue'); assert.ok(L.itemVisible(it({ available_until: '2026-11-05 12:00:01' }), [], 7, now));
  assert.ok(L.itemVisible(it({ audience: 'élèves' }), [7, 8], 7, now)); assert.ok(!L.itemVisible(it({ audience: 'élèves' }), [8], 7, now)); assert.ok(!L.itemVisible(it({ audience: 'élèves' }), undefined, 7, now));
  assert.ok(L.activityVisible({ status: 'clos', audience: 'classe' }, [], 1) && !L.activityVisible({ status: 'brouillon', audience: 'classe' }, [], 1) && !L.activityVisible({ status: 'publié', audience: 'élèves' }, [2], 1));
});
T('audience : « classe » sans cible ; « élèves » exige des identifiants valides, dédoublonnés, au plus 500', () => {
  assert.deepStrictEqual(L.cleanAudience(undefined, [1]), { audience: 'classe', ids: [] }); assert.deepStrictEqual(L.cleanAudience('élèves', ['3', 3, 4]), { audience: 'élèves', ids: [3, 4] });
  for (const [a, i] of [['tous', []], ['élèves', []], ['élèves', ['x']], ['élèves', [0]], ['élèves', Array.from({ length: 501 }, (_, k) => k + 1)]]) assert.strictEqual(st(() => L.cleanAudience(a, i)), 400);
});
T('liens : http/https seulement', () => { assert.strictEqual(L.cleanUrl('https://exemple.org/a?b=1'), 'https://exemple.org/a?b=1'); assert.strictEqual(L.cleanUrl(''), null); for (const u of ['javascript:alert(1)', 'ftp://x.org', 'pas un lien', 'data:text/html,x']) assert.strictEqual(st(() => L.cleanUrl(u)), 400); });
T('remise de devoir : à l\'heure, en retard autorisé / refusé, corrigée figée, remplacement interdit, devoir non publié', () => {
  const a = (o) => ({ status: 'publié', due_at: '2026-11-10 18:00:00', allow_late: 0, allow_resubmit: 1, ...o });
  assert.deepStrictEqual(L.canSubmit(a(), null, '2026-11-10 18:00:00'), { ok: true, late: false }, 'à l\'instant limite = à l\'heure'); assert.deepStrictEqual(L.canSubmit(a(), null, '2026-11-10 18:00:01'), { ok: false, reason: 'La date limite est dépassée' });
  assert.deepStrictEqual(L.canSubmit(a({ allow_late: 1 }), null, '2026-11-11 08:00:00'), { ok: true, late: true }); assert.match(L.canSubmit(a(), { graded_at: 'x' }, '2026-11-09 00:00:00').reason, /corrigée/);
  assert.match(L.canSubmit(a({ allow_resubmit: 0 }), { graded_at: null }, '2026-11-09 00:00:00').reason, /remplacement/); assert.ok(L.canSubmit(a(), { graded_at: null }, '2026-11-09 00:00:00').ok); assert.ok(!L.canSubmit(a({ status: 'brouillon' }), null, '2026-11-09 00:00:00').ok); assert.ok(!L.canSubmit(a({ status: 'clos' }), null, '2026-11-09 00:00:00').ok);
});
T('note de devoir : 0 à max, arrondie au centième', () => { assert.strictEqual(L.cleanScore('14.256', 20), 14.26); assert.strictEqual(L.cleanScore(0, 20), 0); assert.strictEqual(L.cleanScore(20, 20), 20); for (const v of [-1, 20.01, 'abc', '', null]) assert.strictEqual(st(() => L.cleanScore(v, 20)), 400); });
T('questions : validation par type, bonnes réponses, propositions distinctes', () => {
  assert.deepStrictEqual(L.cleanQuestion({ kind: 'unique', text: ' 2+2 ? ', options: ['3', '4'], answer: 1 }, 0), { kind: 'unique', text: '2+2 ?', points: 1, options: ['3', '4'], answer: 1 });
  assert.deepStrictEqual(L.cleanQuestion({ kind: 'multiple', text: 'Pairs', options: ['1', '2', '4'], answer: [2, 1], points: 2 }, 0).answer, [1, 2]); assert.strictEqual(L.cleanQuestion({ kind: 'vrai_faux', text: 'V ?', answer: false }, 0).answer, false);
  assert.deepStrictEqual(L.cleanQuestion({ kind: 'courte', text: 'Capitale', answer: ['Bamako', ' Bamako ', 'bamako'] }, 0).answer, ['Bamako', 'bamako']);
  for (const q of [{ kind: 'qcm', text: 'x', answer: 1 }, { kind: 'unique', text: '', options: ['a', 'b'], answer: 0 }, { kind: 'unique', text: 'x', options: ['a'], answer: 0 }, { kind: 'unique', text: 'x', options: ['a', 'A'], answer: 0 }, { kind: 'unique', text: 'x', options: ['a', 'b'], answer: 2 }, { kind: 'unique', text: 'x', options: ['a', 'b'], answer: [0, 1] }, { kind: 'multiple', text: 'x', options: ['a', 'b'], answer: [] }, { kind: 'vrai_faux', text: 'x', answer: 'oui' }, { kind: 'courte', text: 'x', answer: [] }, { kind: 'vrai_faux', text: 'x', answer: true, points: 0 }, { kind: 'vrai_faux', text: 'x', answer: true, points: 101 }]) assert.strictEqual(st(() => L.cleanQuestion(q, 0)), 400, JSON.stringify(q));
  assert.strictEqual(st(() => L.cleanQuestions([])), 400); assert.strictEqual(st(() => L.cleanQuestions('x')), 400);
});
T('la forme publique ne contient JAMAIS la réponse', () => { const q = { id: 5, position: 1, kind: 'unique', text: 'T', points: 2, options: ['a', 'b'], answer: 1 }; const p = L.publicQuestion(q); assert.ok(!('answer' in p) && !JSON.stringify(p).includes('"answer"')); assert.deepStrictEqual(p.options, ['a', 'b']); assert.strictEqual(L.publicQuestion({ ...q, kind: 'courte', options: null }).options, undefined); });
T('correction : unique, vrai/faux, courte (accents, casse, espaces), sans réponse', () => {
  const U = { id: 1, kind: 'unique', points: 2, answer: 1 }, V = { id: 2, kind: 'vrai_faux', points: 1, answer: true }, C = { id: 3, kind: 'courte', points: 3, answer: ['Côte d\'Ivoire', 'Cote d Ivoire'] };
  assert.deepStrictEqual(L.gradeAnswer(U, 1), { points: 2, state: 'correcte' }); assert.deepStrictEqual(L.gradeAnswer(U, 0), { points: 0, state: 'incorrecte' }); assert.deepStrictEqual(L.gradeAnswer(U, undefined), { points: 0, state: 'sans réponse' });
  assert.strictEqual(L.gradeAnswer(V, true).points, 1); assert.strictEqual(L.gradeAnswer(V, false).points, 0); assert.strictEqual(L.gradeAnswer(V, 'true').points, 0);
  assert.strictEqual(L.gradeAnswer(C, "  COTE d'ivoire ").points, 3); assert.strictEqual(L.gradeAnswer(C, 'cote   d ivoire').points, 3); assert.strictEqual(L.gradeAnswer(C, 'Mali').points, 0); assert.strictEqual(L.gradeAnswer(C, '').state, 'sans réponse');
});
T('correction « choix multiple » : crédit partiel, mauvaises cochées pénalisées, plancher 0, doublons ignorés, type invalide', () => {
  const M = { id: 1, kind: 'multiple', points: 4, answer: [0, 2, 3] };
  assert.strictEqual(L.gradeAnswer(M, [0, 2, 3]).points, 4); assert.deepStrictEqual(L.gradeAnswer(M, [0, 2]), { points: 2.67, state: 'partielle' }); assert.strictEqual(L.gradeAnswer(M, [0, 2, 3, 1]).points, 2.67 + 0 > 0 ? 2.67 : 0, '3 bonnes - 1 mauvaise = 2/3 des points');
  assert.strictEqual(L.gradeAnswer(M, [1]).points, 0); assert.strictEqual(L.gradeAnswer(M, [0, 1, 4]).points, 0, 'plancher à 0'); assert.strictEqual(L.gradeAnswer(M, [0, 0, 2, 3, 3]).points, 4); assert.strictEqual(L.gradeAnswer(M, 'x').state, 'incorrecte'); assert.strictEqual(L.gradeAnswer(M, []).points, 0);
});
T('tentative complète : total, maximum, détail ; réponses inconnues ignorées ; réponses mal formées sans effet', () => {
  const qs = [{ id: 1, kind: 'unique', points: 2, answer: 1 }, { id: 2, kind: 'vrai_faux', points: 1, answer: true }, { id: 3, kind: 'courte', points: 2, answer: ['x'] }];
  const g = L.gradeAttempt(qs, { 1: 1, 2: false, 99: 'piège' }); assert.deepStrictEqual([g.score, g.max], [2, 5]); assert.deepStrictEqual(g.detail.map((d) => d.state), ['correcte', 'incorrecte', 'sans réponse']);
  for (const a of [null, [], 'x', 5]) assert.strictEqual(L.gradeAttempt(qs, a).score, 0); assert.deepStrictEqual(L.cleanAnswers({ 1: 1, 99: 5 }, qs), { 1: 1 }); assert.strictEqual(st(() => L.cleanAnswers([], qs)), 400); assert.strictEqual(st(() => L.cleanAnswers({ 1: 'x'.repeat(3000) }, qs)), 400);
});
T('état du quiz et départ d\'une tentative : brouillon, pas ouvert, ouvert, fermé ; tentative en cours ; plafond de tentatives', () => {
  const q = (o) => ({ status: 'publié', open_at: '2026-11-05 08:00:00', close_at: '2026-11-05 18:00:00', max_attempts: 2, ...o });
  assert.deepStrictEqual(['2026-11-05 07:59:59', '2026-11-05 08:00:00', '2026-11-05 17:59:59', '2026-11-05 18:00:00'].map((n) => L.quizState(q(), n)), ['pas ouvert', 'ouvert', 'ouvert', 'fermé']);
  assert.strictEqual(L.quizState(q({ status: 'brouillon' }), '2026-11-05 10:00:00'), 'brouillon'); assert.strictEqual(L.quizState(q({ status: 'clos' }), '2026-11-05 10:00:00'), 'fermé'); assert.strictEqual(L.quizState(q({ open_at: null, close_at: null }), '2030-01-01 00:00:00'), 'ouvert');
  const now = '2026-11-05 10:00:00'; assert.ok(L.canStartAttempt(q(), [], now).ok); assert.ok(L.canStartAttempt(q(), [{ submitted_at: 'x' }], now).ok);
  assert.deepStrictEqual(L.canStartAttempt(q(), [{ submitted_at: 'x' }, { submitted_at: 'y' }], now).ok, false); assert.strictEqual(L.canStartAttempt(q(), [{ submitted_at: null }], now).resume, true); assert.match(L.canStartAttempt(q(), [], '2026-11-05 07:00:00').reason, /pas encore ouvert/); assert.ok(!L.canStartAttempt(q({ status: 'brouillon' }), [], now).ok);
});
T('échéance d\'une tentative : la plus proche entre durée limitée et clôture ; tolérance de 30 s ; sans limite = jamais en retard', () => {
  const q = { time_limit_min: 30, close_at: '2026-11-05 10:20:00' };
  assert.strictEqual(L.attemptDeadline(q, '2026-11-05 10:00:00'), '2026-11-05 10:20:00', 'la clôture arrive avant'); assert.strictEqual(L.attemptDeadline({ ...q, close_at: '2026-11-05 12:00:00' }, '2026-11-05 10:00:00'), '2026-11-05 10:30:00');
  assert.strictEqual(L.attemptDeadline({ time_limit_min: null, close_at: null }, 'x'), null); assert.strictEqual(L.attemptDeadline({ time_limit_min: 10, close_at: null }, '2026-11-05 10:00:00'), '2026-11-05 10:10:00');
  const t = { deadline_at: '2026-11-05 10:30:00' }; assert.strictEqual(L.attemptTiming(t, '2026-11-05 10:30:30').late, false); assert.strictEqual(L.attemptTiming(t, '2026-11-05 10:30:31').late, true); assert.strictEqual(L.attemptTiming({ deadline_at: null }, '2099-01-01 00:00:00').late, false);
});
T('note retenue : meilleure ou dernière tentative terminée ; en cours ignorée ; aucune = null', () => {
  const t = [{ attempt_no: 1, submitted_at: 'a', score: 6, max_score: 10 }, { attempt_no: 2, submitted_at: 'b', score: 4, max_score: 10 }, { attempt_no: 3, submitted_at: null, score: null, max_score: 10 }];
  assert.deepStrictEqual(L.retained(t, 'meilleure'), { attempt_no: 1, score: 6, max: 10 }); assert.deepStrictEqual(L.retained(t, 'dernière'), { attempt_no: 2, score: 4, max: 10 }); assert.strictEqual(L.retained([t[2]], 'meilleure'), null); assert.strictEqual(L.retained([], 'meilleure'), null);
});
T('résultats visibles : immédiat, après clôture, jamais', () => { const q = (s) => ({ show_results: s, status: 'publié', open_at: null, close_at: '2026-11-05 18:00:00' }); assert.ok(L.resultsVisible(q('immédiat'), '2026-11-05 10:00:00')); assert.ok(!L.resultsVisible(q('après clôture'), '2026-11-05 10:00:00')); assert.ok(L.resultsVisible(q('après clôture'), '2026-11-05 18:00:00')); assert.ok(!L.resultsVisible(q('jamais'), '2099-01-01 00:00:00')); });
T('progression : contenus lus, devoirs rendus / corrigés / en retard, quiz tentés, pourcentage global ; cours vide = null', () => {
  const p = L.courseProgress({ items: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }], done: [1, 2, 99], assignments: [{ id: 10 }, { id: 11 }], submissions: [{ assignment_id: 10, graded_at: 'x', late: 1 }], quizzes: [{ id: 20 }], attempts: [{ quiz_id: 20, submitted_at: 't' }, { quiz_id: 21, submitted_at: 't' }] });
  assert.deepStrictEqual(p.items, { done: 2, total: 4, pct: 50 }); assert.deepStrictEqual(p.assignments, { submitted: 1, graded: 1, late: 1, total: 2, pct: 50 }); assert.deepStrictEqual(p.quizzes, { attempted: 1, total: 1, pct: 100 }); assert.strictEqual(p.overall_pct, 57);
  const e = L.courseProgress({ items: [], done: [], assignments: [], submissions: [], quizzes: [], attempts: [{ quiz_id: 1, submitted_at: null }] }); assert.strictEqual(e.overall_pct, null); assert.strictEqual(e.items.pct, null);
  assert.strictEqual(L.courseProgress({ items: [{ id: 1 }], done: [], assignments: [], submissions: [], quizzes: [{ id: 1 }], attempts: [{ quiz_id: 1, submitted_at: null }] }).quizzes.attempted, 0, 'tentative non rendue ≠ terminée');
});
console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
