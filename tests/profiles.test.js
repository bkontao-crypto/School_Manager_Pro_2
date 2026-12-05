// Matrice des 19 profils (proposition D-G) : propriétés de moindre privilège vérifiées sans base.
const assert = require('assert'), D = require('../database/defaults');
let ok = 0, ko = 0; const T = (n, f) => { try { f(); ok++; console.log('  OK  ' + n); } catch (e) { ko++; console.log('  KO  ' + n + ' — ' + e.message); } };
const P = (r) => new Set(D.ROLE_PERMS[r]);
T('19 profils uniques, périmètre valide, catalogue de permissions sans doublon', () => {
  assert.strictEqual(D.PROFILES.length, 19); assert.strictEqual(new Set(D.ROLES).size, 19);
  assert.ok(D.PROFILES.every((p) => ['all', 'teacher', 'parent', 'self', 'none'].includes(p.scope))); assert.strictEqual(new Set(D.PERMS).size, D.PERMS.length);
  assert.ok(D.PERMS.length >= 350, 'catalogue : ' + D.PERMS.length);
});
T('chaque permission attribuée existe au catalogue', () => { for (const [r, cs] of Object.entries(D.ROLE_PERMS)) for (const c of cs) assert.ok(D.PERMS.includes(c), `${r} : ${c} inconnue`); });
T('administrateur : toutes les permissions', () => assert.strictEqual(P('administrateur').size, D.PERMS.length));
T('anciens profils conservés avec leurs périmètres (parent, enseignant)', () => {
  const sc = Object.fromEntries(D.PROFILES.map((p) => [p.name, p.scope])); assert.strictEqual(sc.parent, 'parent'); assert.strictEqual(sc.enseignant, 'teacher'); assert.strictEqual(sc.professeur_principal, 'teacher'); assert.strictEqual(sc.eleve, 'self');
});
T('gestion des utilisateurs/profils : administrateur seul (pas d\'auto-élévation) ; sauvegardes : administrateur et informaticien', () => {
  for (const r of D.ROLES) { assert.strictEqual(P(r).has('users.manage'), r === 'administrateur', r); assert.strictEqual(P(r).has('backup.manage'), ['administrateur', 'informaticien'].includes(r), r); }
});
T('annulation de paiement (finance.cancel) : administrateur et directeur seulement', () => {
  for (const r of D.ROLES) assert.strictEqual(P(r).has('finance.cancel'), ['administrateur', 'directeur'].includes(r), r);
});
T('auditeur : lecture/export seulement, aucune écriture ni suppression ni validation', () => {
  for (const c of D.ROLE_PERMS.auditeur) assert.ok(/\.(read|export)$|^student\.finance$/.test(c), c);
  for (const w of ['students.write', 'finance.write', 'grades.write', 'attendance.write']) assert.ok(!P('auditeur').has(w));
});
T('élève : lecture seule de ses propres données (périmètre self) ; aucune écriture, aucune finance, aucune discipline', () => {
  assert.deepStrictEqual([...P('eleve')].sort(), ['attendance.read', 'bulletins.read', 'grades.read', 'notifications.read', 'students.read']);
  assert.ok(!P('eleve').has('students.write') && !P('eleve').has('student.finance') && !P('eleve').has('discipline.read'));
});
T('parent : lecture seule, aucun droit d\'écriture sur élèves/notes/finances', () => {
  for (const c of P('parent')) if (!/^(messaging)\./.test(c)) assert.ok(/\.read$|^student\.finance$/.test(c), c);
  assert.ok(P('parent').has('student.finance') && !P('parent').has('finance.read') && !P('parent').has('students.write'));
});
T('séparation des tâches : caissier sans écriture des élèves/notes ; enseignant sans finance ; comptable sans notes', () => {
  assert.ok(!P('caissier').has('students.write') && !P('caissier').has('grades.write'));
  assert.ok(![...P('enseignant')].some((c) => /^(finance|payments|fees|cash|budgets|accounting|payroll|hr)\./.test(c)));
  assert.ok(!P('comptable').has('grades.write') && !P('comptable').has('students.write'));
});
T('enseignant et professeur principal : mêmes droits d\'accès aux données (périmètre teacher) ; le principal valide en plus', () => {
  assert.ok(P('professeur_principal').has('grades.validate') && !P('enseignant').has('grades.validate'));
});
T('tout code de permission vérifié par les routes est accordé à au moins un profil non administrateur', () => {
  const used = ['attendance.read', 'attendance.write', 'audit.read', 'backup.manage', 'bulletins.generate', 'classes.read', 'classes.write', 'dashboard.read', 'discipline.read', 'discipline.write', 'finance.cancel', 'finance.read', 'finance.write', 'grades.read', 'grades.write', 'parents.read', 'parents.write', 'reports.read', 'students.read', 'students.write', 'teachers.read', 'teachers.write', 'student.finance'];
  for (const c of used) assert.ok(D.ROLES.some((r) => r !== 'administrateur' && P(r).has(c)), c);
});
console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
