// Phase 15 — règles pures du LMS (visibilité et publication ciblée, remises, quiz, correction, progression). Sans base, sans horloge implicite.
// Tous les instants : texte UTC « AAAA-MM-JJ HH:MM:SS » (comparables comme des chaînes).
const E = (status, message) => Object.assign(new Error(message), { status });
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
exports.norm = norm;

// Instant saisi (ISO avec ou sans fuseau, ou déjà normalisé) -> « AAAA-MM-JJ HH:MM:SS » UTC ; sans fuseau, la valeur est lue comme UTC.
exports.instant = (v, label = 'Date') => {
  if (v == null || v === '') return null;
  const s = String(v).trim(), m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/.exec(s);
  if (!m) throw E(400, `${label} invalide (AAAA-MM-JJ HH:MM)`);
  const d = new Date(`${m[1]}T${m[2]}:${m[3] || '00'}${m[4] ? (m[4] === 'Z' ? 'Z' : m[4].length === 5 ? m[4].slice(0, 3) + ':' + m[4].slice(3) : m[4]) : 'Z'}`);
  if (isNaN(d)) throw E(400, `${label} invalide`);
  return d.toISOString().slice(0, 19).replace('T', ' ');
};
exports.nowStr = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
exports.addMinutes = (s, min) => exports.nowStr(Date.parse(s.replace(' ', 'T') + 'Z') + min * 60000);

// ---- publication ciblée : un contenu est visible pour un élève s'il est publié, dans sa fenêtre, et que l'élève est dans l'audience.
//   audience 'classe' = toute la classe du cours ; 'élèves' = uniquement les élèves ciblés (`targets` : identifiants).
exports.inWindow = (from, until, now) => (!from || from <= now) && (!until || now < until);
exports.targeted = (audience, targets, studentId) => audience === 'classe' || (targets || []).includes(studentId);
exports.itemVisible = (item, targets, studentId, now) => item.status === 'publié' && exports.inWindow(item.available_from, item.available_until, now) && exports.targeted(item.audience, targets, studentId);
// devoirs et quiz : « publié » ou « clos » restent visibles (consultation) ; un brouillon jamais.
exports.activityVisible = (a, targets, studentId) => a.status !== 'brouillon' && exports.targeted(a.audience, targets, studentId);
exports.cleanAudience = (audience, ids) => {
  const a = audience ?? 'classe'; if (!['classe', 'élèves'].includes(a)) throw E(400, 'Audience inconnue (classe ou élèves)');
  if (a === 'classe') return { audience: a, ids: [] };
  if (!Array.isArray(ids) || !ids.length) throw E(400, 'Précisez au moins un élève pour une publication ciblée');
  const set = [...new Set(ids.map(Number))]; if (set.length > 500 || set.some((x) => !Number.isInteger(x) || x <= 0)) throw E(400, 'Liste d\'élèves invalide');
  return { audience: a, ids: set };
};
exports.cleanUrl = (u) => { if (u == null || u === '') return null; try { const x = new URL(String(u)); if (!['http:', 'https:'].includes(x.protocol)) throw 0; return x.toString(); } catch { throw E(400, 'Lien invalide (http ou https uniquement)'); } };

// ---- devoirs
// Remise à `now` : à l'heure, en retard (si autorisé) ou refusée. Une remise corrigée n'est plus modifiable ; le remplacement peut être interdit.
exports.canSubmit = (a, existing, now) => {
  if (a.status !== 'publié') return { ok: false, reason: 'Ce devoir n\'accepte pas de remise' };
  if (existing && existing.graded_at) return { ok: false, reason: 'Votre remise a déjà été corrigée' };
  if (existing && !a.allow_resubmit) return { ok: false, reason: 'Le remplacement de la remise n\'est pas autorisé' };
  if (now <= a.due_at) return { ok: true, late: false };
  return a.allow_late ? { ok: true, late: true } : { ok: false, reason: 'La date limite est dépassée' };
};
exports.cleanScore = (score, max) => { const n = Number(score); if (score === '' || score == null || !Number.isFinite(n) || n < 0 || n > max) throw E(400, `Note invalide (0 à ${max})`); return Math.round(n * 100) / 100; };

// ---- quiz : question -> forme stockée ; forme publique (sans réponse) ; correction
exports.cleanQuestion = (q, i) => {
  const at = `Question ${i + 1} : `, kind = q && q.kind, text = String(q?.text ?? '').trim(), points = q.points == null ? 1 : Number(q.points);
  if (!['unique', 'multiple', 'vrai_faux', 'courte'].includes(kind)) throw E(400, at + 'type inconnu');
  if (!text || text.length > 1000) throw E(400, at + 'énoncé de 1 à 1000 caractères');
  if (!(points > 0 && points <= 100)) throw E(400, at + 'points invalides (0 à 100)');
  let options = null, answer;
  if (kind === 'unique' || kind === 'multiple') {
    options = (q.options || []).map((o) => String(o ?? '').trim()); if (options.length < 2 || options.length > 10 || options.some((o) => !o || o.length > 300) || new Set(options.map(norm)).size !== options.length) throw E(400, at + '2 à 10 propositions distinctes');
    const ans = kind === 'unique' ? [q.answer] : q.answer; if (!Array.isArray(ans) || !ans.length || ans.some((x) => !Number.isInteger(x) || x < 0 || x >= options.length) || new Set(ans).size !== ans.length) throw E(400, at + 'réponse(s) correcte(s) invalide(s)');
    if (kind === 'unique' && ans.length !== 1) throw E(400, at + 'une seule bonne réponse');
    answer = kind === 'unique' ? ans[0] : [...ans].sort((a, b) => a - b);
  } else if (kind === 'vrai_faux') { if (typeof q.answer !== 'boolean') throw E(400, at + 'réponse vrai/faux attendue'); answer = q.answer; }
  else { const list = (Array.isArray(q.answer) ? q.answer : [q.answer]).map((x) => String(x ?? '').trim()).filter(Boolean); if (!list.length || list.length > 10 || list.some((x) => x.length > 200)) throw E(400, at + '1 à 10 réponses acceptées'); answer = [...new Set(list)]; }
  return { kind, text, points: Math.round(points * 100) / 100, options, answer };
};
exports.cleanQuestions = (list) => { if (!Array.isArray(list) || !list.length || list.length > 100) throw E(400, 'Un quiz compte de 1 à 100 questions'); return list.map(exports.cleanQuestion); };
// Ce que voit l'élève : jamais la réponse correcte.
exports.publicQuestion = (q) => ({ id: q.id, position: q.position, kind: q.kind, text: q.text, points: q.points, options: q.options ?? undefined });

const eqSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
// Points obtenus pour une réponse. unique / vrai_faux : tout ou rien ; multiple : (bonnes cochées − mauvaises cochées) / nb de bonnes, plancher 0 ; courte : égalité sans accents ni casse avec une réponse acceptée.
exports.gradeAnswer = (q, given) => {
  if (given === undefined || given === null || given === '') return { points: 0, state: 'sans réponse' };
  let ratio = 0;
  if (q.kind === 'unique') ratio = given === q.answer ? 1 : 0;
  else if (q.kind === 'vrai_faux') ratio = given === q.answer ? 1 : 0;
  else if (q.kind === 'multiple') { if (!Array.isArray(given)) return { points: 0, state: 'incorrecte' }; const g = [...new Set(given.filter(Number.isInteger))], good = g.filter((x) => q.answer.includes(x)).length, bad = g.length - good; ratio = Math.max(0, (good - bad) / q.answer.length); }
  else ratio = q.answer.some((a) => norm(a) === norm(given)) ? 1 : 0;
  const points = Math.round(q.points * ratio * 100) / 100;
  return { points, state: ratio === 1 ? 'correcte' : ratio > 0 ? 'partielle' : 'incorrecte' };
};
// answers : { [questionId]: réponse }. Les réponses à des questions inconnues sont ignorées.
exports.gradeAttempt = (questions, answers) => {
  const a = answers && typeof answers === 'object' && !Array.isArray(answers) ? answers : {}, detail = questions.map((q) => ({ question_id: q.id, max: q.points, ...exports.gradeAnswer(q, a[q.id]) }));
  return { score: Math.round(detail.reduce((s, d) => s + d.points, 0) * 100) / 100, max: Math.round(questions.reduce((s, q) => s + q.points, 0) * 100) / 100, detail };
};
exports.cleanAnswers = (answers, questions) => {
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) throw E(400, 'Réponses attendues sous forme d\'objet');
  const ids = new Set(questions.map((q) => String(q.id))), out = {}; for (const [k, v] of Object.entries(answers)) { if (!ids.has(k)) continue; if (JSON.stringify(v).length > 2000) throw E(400, 'Réponse trop longue'); out[k] = v; } return out;
};

// ---- fenêtre et tentatives
exports.quizState = (qz, now) => (qz.status === 'brouillon' ? 'brouillon' : qz.status === 'clos' || (qz.close_at && now >= qz.close_at) ? 'fermé' : qz.open_at && now < qz.open_at ? 'pas ouvert' : 'ouvert');
exports.canStartAttempt = (qz, attempts, now) => {
  const st = exports.quizState(qz, now); if (st !== 'ouvert') return { ok: false, reason: st === 'pas ouvert' ? 'Le quiz n\'est pas encore ouvert' : 'Le quiz n\'est pas ouvert' };
  if (attempts.some((t) => !t.submitted_at)) return { ok: false, reason: 'Une tentative est déjà en cours', resume: true };
  if (attempts.length >= qz.max_attempts) return { ok: false, reason: `Nombre maximal de tentatives atteint (${qz.max_attempts})` };
  return { ok: true };
};
// Échéance d'une tentative : durée limitée et/ou clôture du quiz, la plus proche.
exports.attemptDeadline = (qz, startedAt) => { const a = qz.time_limit_min ? exports.addMinutes(startedAt, qz.time_limit_min) : null, b = qz.close_at || null; return a && b ? (a < b ? a : b) : a || b; };
// Remise d'une tentative : tolérance de 30 s (latence réseau) ; au-delà, la tentative est rendue « en retard » et notée à 0 (règle du quiz chronométré).
exports.attemptTiming = (attempt, now, graceSec = 30) => { if (!attempt.deadline_at) return { late: false }; const limit = exports.nowStr(Date.parse(attempt.deadline_at.replace(' ', 'T') + 'Z') + graceSec * 1000); return { late: now > limit }; };
// Note retenue d'un élève : meilleure ou dernière tentative terminée (tentatives en retard comptées pour 0).
exports.retained = (attempts, scoring) => { const done = attempts.filter((t) => t.submitted_at).sort((a, b) => a.attempt_no - b.attempt_no); if (!done.length) return null; const pick = scoring === 'dernière' ? done[done.length - 1] : done.reduce((m, t) => (t.score > m.score ? t : m)); return { attempt_no: pick.attempt_no, score: pick.score, max: pick.max_score }; };
// Résultat visible par l'élève selon le réglage du quiz.
exports.resultsVisible = (qz, now) => qz.show_results === 'immédiat' || (qz.show_results === 'après clôture' && exports.quizState(qz, now) === 'fermé');

// ---- progression d'un élève dans un cours : activités terminées / activités proposées (contenus, devoirs, quiz visibles pour lui).
exports.courseProgress = ({ items, done, assignments, submissions, quizzes, attempts }) => {
  const doneSet = new Set(done), sub = new Set(submissions.map((s) => s.assignment_id)), att = new Set(attempts.filter((t) => t.submitted_at).map((t) => t.quiz_id));
  const iDone = items.filter((i) => doneSet.has(i.id)).length, aDone = assignments.filter((a) => sub.has(a.id)).length, qDone = quizzes.filter((q) => att.has(q.id)).length, total = items.length + assignments.length + quizzes.length;
  const pct = (n, d) => (d ? Math.round((n / d) * 100) : null);
  return { items: { done: iDone, total: items.length, pct: pct(iDone, items.length) }, assignments: { submitted: aDone, graded: submissions.filter((s) => s.graded_at).length, late: submissions.filter((s) => s.late).length, total: assignments.length, pct: pct(aDone, assignments.length) },
    quizzes: { attempted: qDone, total: quizzes.length, pct: pct(qDone, quizzes.length) }, overall_pct: pct(iDone + aDone + qDone, total) };
};
