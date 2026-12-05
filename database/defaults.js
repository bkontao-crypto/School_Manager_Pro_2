// Données de référence : permissions, profils par défaut et matrice de droits (PROPOSITION D-G, moindre privilège, à valider par le commanditaire).
// Catalogue : module × action (R voir, C créer, U modifier, D supprimer/annuler, V valider, E exporter, P imprimer, M administrer).
// Les anciens codes (students.read, students.write, finance.cancel…) restent ceux que vérifient les routes ; ils sont DÉDUITS de la matrice.
const ACTIONS = { R: 'read', C: 'create', U: 'update', D: 'delete', V: 'validate', E: 'export', P: 'print', M: 'manage' };
const MODULES = ['students', 'enrollments', 'parents', 'classes', 'levels', 'school_years', 'settings', 'teachers', 'staff', 'subjects', 'timetable', 'attendance', 'justifications', 'discipline',
  'exams', 'grades', 'bulletins', 'deliberations', 'finance', 'fees', 'payments', 'receipts', 'expenses', 'cash', 'budgets', 'accounting', 'stock', 'purchases', 'equipment', 'maintenance',
  'transport', 'messaging', 'notifications', 'announcements', 'lms_courses', 'lms_assignments', 'lms_quizzes', 'hr', 'leaves', 'payroll', 'library', 'canteen', 'tickets', 'meetings',
  'reports', 'dashboards', 'ai', 'users', 'profiles', 'audit', 'backup'];
const catalogue = MODULES.flatMap((m) => Object.values(ACTIONS).map((a) => `${m}.${a}`));
const LEGACY = ['students.read', 'students.write', 'classes.read', 'finance.read', 'finance.write', 'student.finance', 'reports.read', 'users.manage', 'audit.read', 'dashboard.read', 'classes.write', 'teachers.read', 'teachers.write', 'grades.read', 'grades.write', 'bulletins.generate', 'attendance.read', 'attendance.write', 'discipline.read', 'discipline.write', 'parents.read', 'parents.write', 'finance.cancel', 'backup.manage'];
const PERMS = [...new Set([...LEGACY, ...catalogue])];

// scope : all = toutes les données ; teacher = classes de l'enseignant ; parent = enfants du parent ; self = l'élève lui-même (users.student_id) ; none = aucune donnée élève
const PROFILES = [
  { name: 'administrateur', scope: 'all', label: "Administrateur de l'établissement" },
  { name: 'directeur', scope: 'all', label: 'Directeur' },
  { name: 'directeur_etudes', scope: 'all', label: 'Directeur des études' },
  { name: 'surveillant_general', scope: 'all', label: 'Surveillant général' },
  { name: 'enseignant', scope: 'teacher', label: 'Enseignant' },
  { name: 'professeur_principal', scope: 'teacher', label: 'Professeur principal' },
  { name: 'comptable', scope: 'all', label: 'Comptable' },
  { name: 'caissier', scope: 'all', label: 'Caissier' },
  { name: 'secrétaire', scope: 'all', label: 'Secrétaire' },
  { name: 'econome', scope: 'all', label: 'Économe / gestionnaire de stock' },
  { name: 'bibliothecaire', scope: 'all', label: 'Bibliothécaire' },
  { name: 'infirmier', scope: 'all', label: 'Infirmier' },
  { name: 'responsable_transport', scope: 'all', label: 'Responsable transport' },
  { name: 'responsable_rh', scope: 'all', label: 'Responsable RH' },
  { name: 'responsable_cantine', scope: 'all', label: 'Responsable cantine' },
  { name: 'parent', scope: 'parent', label: 'Parent / tuteur' },
  { name: 'eleve', scope: 'self', label: 'Élève' },
  { name: 'auditeur', scope: 'all', label: 'Auditeur (lecture seule)' },
  { name: 'informaticien', scope: 'all', label: 'Support informatique' },
];
const ROLES = PROFILES.map((p) => p.name);

// Matrice : profil -> { module: lettres d'actions }. '*' = tous les modules.
const G = {
  directeur: { '*': 'REP', students: 'RCUEP', enrollments: 'RCUVEP', parents: 'RCUE', classes: 'RCUVEP', levels: 'RCU', school_years: 'RCU', settings: 'RU', teachers: 'RCUE', staff: 'RE', subjects: 'RCU', timetable: 'RCUVP', attendance: 'RE', justifications: 'RV', discipline: 'RCUVE', exams: 'RCUV', grades: 'RV', bulletins: 'RVEP', deliberations: 'RCUV', finance: 'RE', fees: 'RCUV', payments: 'RDE', expenses: 'RV', budgets: 'RCUV', reports: 'RE', dashboards: 'R', ai: 'R', audit: 'R', users: '', profiles: '', backup: '' },
  directeur_etudes: { students: 'REP', enrollments: 'RCUV', parents: 'R', classes: 'RCUVEP', levels: 'RCU', school_years: 'RCU', teachers: 'RE', subjects: 'RCU', timetable: 'RCUVP', attendance: 'RE', justifications: 'RV', discipline: 'RCUV', exams: 'RCUV', grades: 'RUVE', bulletins: 'RVEP', deliberations: 'RCUV', lms_courses: 'R', lms_assignments: 'R', lms_quizzes: 'R', messaging: 'RC', notifications: 'R', announcements: 'RCU', reports: 'RE', dashboards: 'R', meetings: 'RCU' },
  surveillant_general: { students: 'R', classes: 'R', parents: 'R', attendance: 'RCUE', justifications: 'RCUV', discipline: 'RCUVE', timetable: 'R', messaging: 'RC', notifications: 'R', announcements: 'R', dashboards: 'R', reports: 'R', meetings: 'RCU' },
  enseignant: { students: 'R', classes: 'R', subjects: 'R', timetable: 'R', attendance: 'RCU', justifications: 'R', discipline: 'RC', exams: 'R', grades: 'RCU', bulletins: 'RP', lms_courses: 'RCU', lms_assignments: 'RCU', lms_quizzes: 'RCU', messaging: 'RC', notifications: 'R', announcements: 'R', library: 'R' },
  professeur_principal: { students: 'R', classes: 'R', parents: 'R', subjects: 'R', timetable: 'R', attendance: 'RCUE', justifications: 'RV', discipline: 'RCU', exams: 'R', grades: 'RCUVE', bulletins: 'RVEP', deliberations: 'RC', lms_courses: 'RCU', lms_assignments: 'RCU', lms_quizzes: 'RCU', messaging: 'RC', notifications: 'R', announcements: 'R', meetings: 'RCU', library: 'R' },
  comptable: { students: 'R', classes: 'R', parents: 'R', finance: 'RCUE', fees: 'RCUE', payments: 'RCUEP', receipts: 'RP', expenses: 'RCUE', cash: 'RCUE', budgets: 'RCUE', accounting: 'RCUE', reports: 'RE', dashboards: 'R', messaging: 'RC', notifications: 'R' },
  caissier: { students: 'R', parents: 'R', finance: 'R', fees: 'R', payments: 'RCP', receipts: 'RP', cash: 'RC', notifications: 'R' },
  'secrétaire': { students: 'RCUEP', enrollments: 'RCUP', parents: 'RCUE', classes: 'RCUP', levels: 'R', school_years: 'R', teachers: 'R', subjects: 'R', timetable: 'RP', attendance: 'R', justifications: 'RC', grades: 'R', bulletins: 'RP', announcements: 'RC', messaging: 'RC', notifications: 'R', reports: 'R', dashboards: 'R', meetings: 'RCU', tickets: 'RCU' },
  econome: { stock: 'RCUDE', purchases: 'RCUE', equipment: 'RCUDE', maintenance: 'RCU', expenses: 'RC', transport: 'R', canteen: 'R', reports: 'R', notifications: 'R', messaging: 'RC' },
  bibliothecaire: { library: 'RCUDEP', students: 'R', classes: 'R', teachers: 'R', notifications: 'R', messaging: 'RC' },
  infirmier: { students: 'R', classes: 'R', parents: 'R', attendance: 'R', justifications: 'RC', notifications: 'R', messaging: 'RC' },
  responsable_transport: { transport: 'RCUDE', students: 'R', parents: 'R', maintenance: 'RC', equipment: 'R', notifications: 'R', messaging: 'RC' },
  responsable_rh: { hr: 'RCUDE', leaves: 'RCUV', payroll: 'RCUVEP', staff: 'RCUE', teachers: 'RCUE', reports: 'R', notifications: 'R', messaging: 'RC' },
  responsable_cantine: { canteen: 'RCUDE', students: 'R', stock: 'R', notifications: 'R', messaging: 'RC' },
  parent: { students: 'R', grades: 'R', attendance: 'R', discipline: 'R', bulletins: 'R', payments: 'R', receipts: 'R', lms_courses: 'R', messaging: 'RC', notifications: 'R', announcements: 'R', meetings: 'R' },
  eleve: { students: 'R', grades: 'R', attendance: 'R', bulletins: 'R', notifications: 'R' },
  auditeur: { '*': 'RE', users: '', profiles: '', backup: '' },
  informaticien: { settings: 'RUM', users: 'R', profiles: 'R', backup: 'RM', audit: 'R', notifications: 'R', messaging: 'RC', tickets: 'RCUV' },
};
const expand = (spec) => {
  const out = new Set(); const star = spec['*'] || '';
  for (const m of MODULES) for (const l of (m in spec ? spec[m] : star)) if (ACTIONS[l]) out.add(`${m}.${ACTIONS[l]}`);
  return out;
};
// Déduit les anciens codes vérifiés par les routes.
const legacyFrom = (s, name) => {
  const out = new Set(), h = (c) => s.has(c), w = (m) => h(`${m}.create`) || h(`${m}.update`);
  for (const m of ['students', 'classes', 'teachers', 'grades', 'attendance', 'discipline', 'parents']) { if (h(`${m}.read`)) out.add(`${m}.read`); if (w(m)) out.add(`${m}.write`); }
  if (h('finance.read')) out.add('finance.read'); if (w('finance') || w('payments')) out.add('finance.write');
  if (h('payments.delete')) out.add('finance.cancel');
  if (h('payments.read') && name !== 'parent') out.add('student.finance'); if (name === 'parent') out.add('student.finance');
  if (h('reports.read')) out.add('reports.read'); if (h('dashboards.read')) out.add('dashboard.read');
  if (h('users.manage') || h('users.create')) out.add('users.manage'); if (h('audit.read')) out.add('audit.read');
  if (h('backup.manage')) out.add('backup.manage'); if (h('bulletins.print') || h('bulletins.read') && name === 'enseignant') out.add('bulletins.generate');
  return out;
};
const ROLE_PERMS = {};
for (const p of PROFILES) {
  if (p.name === 'administrateur') { ROLE_PERMS[p.name] = PERMS; continue; }
  const s = expand(G[p.name]); ROLE_PERMS[p.name] = [...new Set([...s, ...legacyFrom(s, p.name)])];
}
const METHODS = ['espèces', 'virement', 'mobile money', 'chèque', 'autre'];
module.exports = { PERMS, ROLES, PROFILES, METHODS, ROLE_PERMS, MODULES, ACTIONS, LEGACY };
