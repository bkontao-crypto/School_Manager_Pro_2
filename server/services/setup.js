// Assistant de configuration guidée d'un établissement (Phase 7, Art. 58-59) : 18 étapes, chacune validée puis appliquée dans UNE transaction.
// Les règles de notation/absence/passage sont enregistrées dans `settings` (clés « cfg.* ») ; leur utilisation dans les calculs relève de la Phase 11.
const crypto = require('crypto'), { hashPassword } = require('./auth');
const bad = (m) => Object.assign(new Error(m), { status: 400 });
const str = (v, n, max = 120) => { const s = String(v ?? '').trim(); if (n && !s) throw bad(`${n} requis`); if (s.length > max) throw bad(`${n || 'Valeur'} trop long (${max} caractères)`); return s; };
const num = (v, n, { min = -Infinity, max = Infinity, int = false } = {}) => { const x = Number(v); if (v === '' || v === null || v === undefined || !Number.isFinite(x) || x < min || x > max || (int && !Number.isInteger(x))) throw bad(`${n} invalide (${min} à ${max})`); return x; };
const arr = (v, n, max = 500) => { if (!Array.isArray(v) || !v.length) throw bad(`${n} : liste non vide requise`); if (v.length > max) throw bad(`${n} : ${max} éléments au plus`); return v; };
const cfg = (t, k, v) => t.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', 'cfg.' + k, JSON.stringify(v));
const getCfg = async (t, k) => { const r = await t.get('SELECT value FROM settings WHERE key=?', 'cfg.' + k); return r ? JSON.parse(r.value) : undefined; };
const currentYear = async (t) => { const y = await t.get('SELECT id,period_mode FROM school_years WHERE is_current=1'); if (!y) throw bad("Aucune année scolaire en cours : terminez d'abord l'étape « Année scolaire »"); return y; };

// required : étape indispensable avant la clôture
const STEPS = [
  { code: 'identite', label: "Identité de l'établissement", required: true, run: async (t, d) => {
    const v = { school_name: str(d.school_name, "Nom de l'établissement"), address: str(d.address, null, 200), phone: str(d.phone, null, 50), director_name: str(d.director_name, null, 100) };
    for (const [k, x] of Object.entries(v)) await t.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, x); return v; } },
  { code: 'annee', label: 'Année scolaire', required: true, run: async (t, d) => {
    const label = str(d.label, 'Libellé'); if (!/^\d{4}-\d{4}$/.test(label)) throw bad('Libellé attendu : AAAA-AAAA'); const [a, b] = label.split('-').map(Number); if (b !== a + 1) throw bad("L'année doit couvrir deux années consécutives (ex. 2026-2027)");
    const sd = d.start_date || null, ed = d.end_date || null; if (sd && ed && sd >= ed) throw bad('La date de début doit précéder la date de fin');
    const mode = d.period_mode || 'trimestre'; if (!['trimestre', 'semestre'].includes(mode)) throw bad('Mode de période invalide');
    let y = await t.get('SELECT id FROM school_years WHERE label=?', label);
    if (y) await t.run('UPDATE school_years SET start_date=?,end_date=?,period_mode=? WHERE id=?', sd, ed, mode, y.id); else y = { id: await t.insert('INSERT INTO school_years(label,start_date,end_date,period_mode) VALUES(?,?,?,?)', label, sd, ed, mode) };
    await t.run('UPDATE school_years SET is_current=0'); await t.run('UPDATE school_years SET is_current=1 WHERE id=?', y.id); return { year_id: y.id, label, period_mode: mode }; } },
  { code: 'periodes', label: 'Découpage en périodes', required: false, run: async (t, d) => {
    const y = await currentYear(t); const mode = d.period_mode; if (!['trimestre', 'semestre'].includes(mode)) throw bad('Mode de période invalide');
    await t.run('UPDATE school_years SET period_mode=? WHERE id=?', mode, y.id); return { period_mode: mode }; } },
  { code: 'niveaux', label: 'Niveaux', required: true, run: async (t, d) => {
    const lv = arr(d.levels, 'Niveaux', 40).map((x) => str(x, 'Niveau', 40)); if (new Set(lv.map((x) => x.toLowerCase())).size !== lv.length) throw bad('Niveaux en double');
    await cfg(t, 'levels', lv); return { levels: lv }; } },
  { code: 'classes', label: 'Classes', required: true, run: async (t, d) => {
    const y = await currentYear(t), levels = (await getCfg(t, 'levels')) || null; let created = 0, skipped = 0;
    for (const c of arr(d.classes, 'Classes', 300)) {
      const name = str(c.name, 'Nom de classe', 60), level = str(c.level, 'Niveau', 40), cap = c.capacity === undefined ? 40 : num(c.capacity, 'Effectif maximal', { min: 1, max: 500, int: true });
      if (levels && !levels.includes(level)) throw bad(`Niveau « ${level} » absent de la liste des niveaux`);
      if (await t.get('SELECT 1 AS x FROM classes WHERE school_year_id=? AND name=?', y.id, name)) { skipped++; continue; }
      await t.insert('INSERT INTO classes(school_year_id,name,level,series,room,capacity) VALUES(?,?,?,?,?,?)', y.id, name, level, c.series ? str(c.series, null, 40) : null, c.room ? str(c.room, null, 40) : null, cap); created++;
    } return { created, skipped }; } },
  { code: 'matieres', label: 'Matières', required: true, run: async (t, d) => {
    let created = 0, skipped = 0;
    for (const s of arr(d.subjects, 'Matières', 200)) {
      const code = str(s.code, 'Code matière', 20).toUpperCase(), name = str(s.name, 'Nom de matière', 80), coef = s.coefficient === undefined ? 1 : num(s.coefficient, 'Coefficient', { min: 0.01, max: 100 });
      if (await t.get('SELECT 1 AS x FROM subjects WHERE code=?', code)) { skipped++; continue; }
      await t.insert('INSERT INTO subjects(code,name,coefficient,level) VALUES(?,?,?,?)', code, name, coef, s.level ? str(s.level, null, 40) : null); created++;
    } return { created, skipped }; } },
  { code: 'affectations', label: 'Matières par classe et coefficients', required: false, run: async (t, d) => {
    const y = await currentYear(t); let created = 0, updated = 0;
    for (const a of arr(d.assignments, 'Affectations', 2000)) {
      const cl = await t.get('SELECT id FROM classes WHERE school_year_id=? AND name=?', y.id, str(a.class_name, 'Classe')), su = await t.get('SELECT id FROM subjects WHERE code=?', str(a.subject_code, 'Matière').toUpperCase());
      if (!cl) throw bad(`Classe inconnue : ${a.class_name}`); if (!su) throw bad(`Matière inconnue : ${a.subject_code}`);
      const coef = a.coefficient === undefined || a.coefficient === null ? null : num(a.coefficient, 'Coefficient', { min: 0.01, max: 100 });
      const ex = await t.get('SELECT id FROM class_subjects WHERE class_id=? AND subject_id=?', cl.id, su.id);
      if (ex) { await t.run('UPDATE class_subjects SET coefficient=? WHERE id=?', coef, ex.id); updated++; } else { await t.insert('INSERT INTO class_subjects(class_id,subject_id,coefficient) VALUES(?,?,?)', cl.id, su.id, coef); created++; }
    } return { created, updated }; } },
  { code: 'notation', label: 'Système de notation (Art. 59)', required: true, run: async (t, d) => {
    const scale = num(d.scale ?? 20, 'Barème', { min: 1, max: 1000 }), pass = num(d.pass_mark ?? scale / 2, 'Moyenne de passage', { min: 0.01, max: scale }), dec = num(d.decimals ?? 2, 'Décimales', { min: 0, max: 3, int: true });
    const mentions = arr(d.mentions ?? [{ min: 0, label: 'Insuffisant' }], 'Mentions', 12).map((m) => ({ min: num(m.min, 'Seuil de mention', { min: 0, max: scale }), label: str(m.label, 'Libellé de mention', 40) })).sort((a, b) => b.min - a.min);
    if (mentions[mentions.length - 1].min !== 0) throw bad('Une mention doit commencer à 0 (toutes les notes doivent être couvertes)'); if (new Set(mentions.map((m) => m.min)).size !== mentions.length) throw bad('Seuils de mention en double');
    const v = { scale, pass_mark: pass, decimals: dec, mentions }; await cfg(t, 'grading', v); return v; } },
  { code: 'absences', label: "Règles d'absence et de retard", required: false, run: async (t, d) => {
    const v = { alert_after_absences: num(d.alert_after_absences ?? 3, "Seuil d'alerte (absences)", { min: 1, max: 100, int: true }), lates_per_absence: num(d.lates_per_absence ?? 3, 'Retards pour une absence', { min: 1, max: 20, int: true }) };
    await cfg(t, 'attendance', v); return v; } },
  { code: 'passage', label: 'Règles de passage et de redoublement', required: false, run: async (t, d) => {
    const g = await getCfg(t, 'grading'), scale = g ? g.scale : 20;
    const v = { min_average: num(d.min_average ?? scale / 2, 'Moyenne minimale de passage', { min: 0, max: scale }), max_repeats: num(d.max_repeats ?? 2, 'Redoublements maximum', { min: 0, max: 5, int: true }) };
    await cfg(t, 'promotion', v); return v; } },
  { code: 'frais', label: 'Frais de scolarité types', required: false, run: async (t, d) => {
    const v = arr(d.fees, 'Frais', 100).map((f) => ({ label: str(f.label, 'Libellé du frais', 80), amount: num(f.amount, 'Montant', { min: 0, max: 1e10 }), level: f.level ? str(f.level, null, 40) : null }));
    await cfg(t, 'fees', v); return { fees: v.length }; } },
  { code: 'paiements', label: 'Moyens de paiement', required: false, run: async (t, d) => {
    let created = 0; for (const m of arr(d.methods, 'Moyens de paiement', 30)) { const n = str(m, 'Moyen', 40).toLowerCase(); created += (await t.run('INSERT INTO payment_methods(name) VALUES(?) ON CONFLICT DO NOTHING', n)).changes; } return { created }; } },
  { code: 'enseignants', label: 'Enseignants', required: false, run: async (t, d) => {
    let created = 0, skipped = 0;
    for (const e of arr(d.teachers, 'Enseignants', 500)) {
      const ln = str(e.last_name, 'Nom'), fn = str(e.first_name, 'Prénom'); if (!['M', 'F'].includes(e.sex)) throw bad('Sexe M ou F requis');
      let mat = e.matricule ? str(e.matricule, null, 30) : null; if (mat && await t.get('SELECT 1 AS x FROM teachers WHERE matricule=?', mat)) { skipped++; continue; }
      if (!mat) { await t.get("SELECT pg_advisory_xact_lock(hashtext('smp:teacher-matricule')) AS l"); mat = `ENS-${new Date().getFullYear()}-${String((await t.get('SELECT COALESCE(MAX(id),0)+1 n FROM teachers')).n).padStart(4, '0')}`; }
      await t.insert('INSERT INTO teachers(matricule,last_name,first_name,sex,phone,email) VALUES(?,?,?,?,?,?)', mat, ln, fn, e.sex, e.phone ? str(e.phone, null, 40) : null, e.email ? str(e.email, null, 120) : null); created++;
    } return { created, skipped }; } },
  { code: 'utilisateurs', label: 'Comptes utilisateurs', required: false, run: async (t, d, ctx) => {
    const out = [];
    for (const u of arr(d.users, 'Utilisateurs', 200)) {
      const username = str(u.username, 'Identifiant', 40).toLowerCase(); if (!/^[a-z0-9._-]{3,40}$/.test(username)) throw bad(`Identifiant invalide : ${username}`);
      const role = await t.get('SELECT id,name FROM roles WHERE name=?', str(u.role, 'Profil')); if (!role) throw bad(`Profil inconnu : ${u.role}`); if (role.name === 'administrateur') throw bad("Le profil administrateur ne se crée pas par l'assistant");
      if (await t.get('SELECT 1 AS x FROM users WHERE lower(username)=?', username)) { out.push({ username, status: 'existant' }); continue; }
      const pw = crypto.randomBytes(9).toString('base64url');
      await t.insert('INSERT INTO users(username,password_hash,full_name,role_id) VALUES(?,?,?,?)', username, hashPassword(pw), str(u.full_name, 'Nom complet', 100), role.id);
      out.push({ username, status: 'créé', password_provisoire: pw }); ctx.secret = true;
    } return { users: out }; } },
  { code: 'notifications', label: 'Notifications', required: false, run: async (t, d) => {
    const v = { on_absence: !!(d.on_absence ?? true), on_payment: !!(d.on_payment ?? true), on_bulletin: !!(d.on_bulletin ?? true) }; await cfg(t, 'notifications', v); return v; } },
  { code: 'bulletin', label: 'Modèle de bulletin', required: false, run: async (t, d) => {
    const v = { show_rank: !!(d.show_rank ?? true), show_conduct: !!(d.show_conduct ?? true), footer: str(d.footer, null, 200) }; await cfg(t, 'bulletin', v); return v; } },
  { code: 'calendrier', label: 'Jours et horaires de cours', required: false, run: async (t, d) => {
    const days = arr(d.days ?? [1, 2, 3, 4, 5], 'Jours', 7).map((x) => num(x, 'Jour', { min: 0, max: 6, int: true })); const hm = (x, n) => { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(x || '')) throw bad(`${n} : format HH:MM`); return x; };
    const v = { days: [...new Set(days)].sort(), start: hm(d.start ?? '08:00', 'Début'), end: hm(d.end ?? '17:00', 'Fin') }; if (v.start >= v.end) throw bad("L'heure de début doit précéder la fin"); await cfg(t, 'schedule', v); return v; } },
  { code: 'recapitulatif', label: 'Récapitulatif et clôture', required: false, special: true },
];
const BY = Object.fromEntries(STEPS.map((s, i) => [s.code, { ...s, position: i + 1 }]));

exports.STEPS = STEPS;
exports.list = async (db) => {
  const rows = Object.fromEntries((await db.all('SELECT code,status,updated_at FROM setup_steps')).map((r) => [r.code, r]));
  const done = await db.get("SELECT value FROM settings WHERE key='cfg.setup_completed_at'");
  const steps = STEPS.map((s, i) => ({ position: i + 1, code: s.code, label: s.label, required: s.required, status: s.code === 'recapitulatif' ? (done ? 'termine' : 'a_faire') : rows[s.code]?.status || 'a_faire', updated_at: rows[s.code]?.updated_at || null }));
  const work = steps.filter((s) => s.code !== 'recapitulatif'), ok = work.filter((s) => s.status !== 'a_faire').length;
  return { steps, progress: Math.round((ok / work.length) * 100), completed_at: done ? JSON.parse(done.value) : null, missing_required: work.filter((s) => s.required && s.status !== 'termine').map((s) => s.code) };
};
exports.data = async (db, code) => { const r = await db.get('SELECT data FROM setup_steps WHERE code=?', code); return r && r.data ? JSON.parse(r.data) : null; };
const mark = (t, code, status, data, uid) => t.run('INSERT INTO setup_steps(code,status,data,updated_at,updated_by) VALUES(?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET status=EXCLUDED.status,data=EXCLUDED.data,updated_at=EXCLUDED.updated_at,updated_by=EXCLUDED.updated_by', code, status, data ? JSON.stringify(data) : null, new Date().toISOString().replace('T', ' ').slice(0, 19), uid || null);

// Applique une étape. Les mots de passe provisoires ne sont JAMAIS conservés dans setup_steps.
exports.apply = async (db, code, data, uid) => {
  const s = BY[code]; if (!s || s.special) throw Object.assign(new Error('Étape inconnue'), { status: 404 });
  return db.tx(async (t) => {
    const ctx = {}, result = await s.run(t, data || {}, ctx);
    await mark(t, code, 'termine', ctx.secret ? { users: result.users.map((u) => ({ username: u.username, status: u.status })) } : data, uid);
    return result;
  });
};
exports.skip = async (db, code, uid) => {
  const s = BY[code]; if (!s || s.special) throw Object.assign(new Error('Étape inconnue'), { status: 404 }); if (s.required) throw bad('Étape obligatoire : elle ne peut pas être ignorée');
  await db.tx((t) => mark(t, code, 'ignore', null, uid));
};
exports.complete = async (db, uid) => {
  const l = await exports.list(db); if (l.missing_required.length) throw bad('Étapes obligatoires non terminées : ' + l.missing_required.join(', '));
  const at = new Date().toISOString(); await db.tx((t) => cfg(t, 'setup_completed_at', at)); return { completed_at: at };
};
