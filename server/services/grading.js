// Calcul des moyennes et classements : fonctions PURES et paramétrables (aucune base requise).
// Avec la configuration par défaut, le résultat est identique à celui de la version précédente (arrondi à 2 décimales,
// matières sans note ignorées, classement « 1, 2, 2, 4 », seuil de réussite 10, mentions 16/14/12/10).
const DEFAULT_MENTIONS = [{ min: 16, label: 'Très bien' }, { min: 14, label: 'Bien' }, { min: 12, label: 'Assez bien' }, { min: 10, label: 'Passable' }, { min: 0, label: 'Insuffisant' }];
exports.DEFAULTS = { decimals: 2, pass_mark: 10, missing: 'ignore', rank: 'competition', only_validated: false, teacher_self_validate: true, mentions: DEFAULT_MENTIONS };
const bad = (m) => Object.assign(new Error(m), { status: 400 });

// Valide et complète une configuration ; lève une erreur 400 lisible si une valeur est invalide.
exports.normalize = (c = {}) => {
  const o = { ...exports.DEFAULTS, ...(c || {}) };
  if (!Number.isInteger(+o.decimals) || +o.decimals < 0 || +o.decimals > 4) throw bad('Nombre de décimales invalide (0 à 4)');
  if (!(Number.isFinite(+o.pass_mark) && +o.pass_mark >= 0 && +o.pass_mark <= 20)) throw bad('Moyenne de passage invalide (0 à 20)');
  if (!['ignore', 'zero'].includes(o.missing)) throw bad('Politique des notes manquantes invalide (ignore ou zero)');
  if (!['competition', 'dense'].includes(o.rank)) throw bad('Mode de classement invalide (competition ou dense)');
  o.decimals = +o.decimals; o.pass_mark = +o.pass_mark; const B = (v) => v === true || v === 1 || v === '1' || v === 'true'; o.only_validated = B(o.only_validated); o.teacher_self_validate = c && 'teacher_self_validate' in c ? B(c.teacher_self_validate) : true;
  if (!Array.isArray(o.mentions) || !o.mentions.length || o.mentions.length > 8) throw bad('Mentions : 1 à 8 paliers requis');
  const m = o.mentions.map((x) => ({ min: Number(x.min), label: String(x.label ?? '').trim() }));
  if (m.some((x) => !Number.isFinite(x.min) || x.min < 0 || x.min > 20 || !x.label || x.label.length > 30)) throw bad('Mention invalide (seuil 0 à 20, libellé de 30 caractères maximum)');
  if (new Set(m.map((x) => x.min)).size !== m.length) throw bad('Deux mentions ont le même seuil');
  o.mentions = m.sort((a, b) => b.min - a.min);
  if (o.mentions[o.mentions.length - 1].min !== 0) throw bad('La mention la plus basse doit commencer à 0');
  return o;
};
exports.mention = (avg, mentions = DEFAULT_MENTIONS) => (avg == null ? '' : ([...mentions].sort((a, b) => b.min - a.min).find((x) => avg >= x.min)?.label ?? ''));

exports.computeClass = ({ subjects, students, rows, assessed = [] }, cfg) => {
  const C = exports.normalize(cfg), f = 10 ** C.decimals, r = (x) => (x == null ? null : Math.round(x * f) / f), A = new Set(assessed), acc = {};
  for (const x of rows) { const k = x.student_id + '|' + x.subject_id; (acc[k] ??= { n: 0, w: 0 }); acc[k].n += x.coefficient * x.score / x.scale * 20; acc[k].w += x.coefficient; }
  for (const st of students) {
    st.subjects = {}; let n = 0, w = 0;
    for (const sb of subjects) {
      const a = acc[st.id + '|' + sb.id];
      if (a) { const v = a.n / a.w; st.subjects[sb.id] = r(v); n += v * sb.coef; w += sb.coef; }
      else { st.subjects[sb.id] = null; if (C.missing === 'zero' && A.has(sb.id)) { w += sb.coef; } }
    }
    st.average = w ? r(n / w) : null; st.mention = exports.mention(st.average, C.mentions);
  }
  const ranked = students.filter((s) => s.average != null), distinct = [...new Set(ranked.map((s) => s.average))];
  for (const s of students) s.rank = s.average == null ? null : C.rank === 'dense' ? 1 + distinct.filter((v) => v > s.average).length : 1 + ranked.filter((o) => o.average > s.average).length;
  const av = ranked.map((s) => s.average);
  const stats = { ranked: ranked.length, size: students.length, class_average: av.length ? r(av.reduce((a, b) => a + b, 0) / av.length) : null, best: av.length ? Math.max(...av) : null, worst: av.length ? Math.min(...av) : null, success_rate: av.length ? Math.round(10000 * av.filter((v) => v >= C.pass_mark).length / av.length) / 100 : null };
  const sub_stats = {};
  for (const sb of subjects) { const v = students.map((s) => s.subjects[sb.id]).filter((x) => x != null); sub_stats[sb.id] = v.length ? { average: r(v.reduce((a, b) => a + b, 0) / v.length), best: Math.max(...v), worst: Math.min(...v) } : null; }
  return { subjects, students, stats, subject_stats: sub_stats, config: C };
};
