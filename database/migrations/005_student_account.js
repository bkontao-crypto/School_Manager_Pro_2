// Compte élève : un utilisateur peut être rattaché à un élève ; périmètre « self » (ses propres données seulement).
exports.up = async (db) => {
  await db.exec(`ALTER TABLE users ADD COLUMN IF NOT EXISTS student_id INTEGER REFERENCES students(id);
CREATE UNIQUE INDEX IF NOT EXISTS ux_users_student ON users(student_id) WHERE student_id IS NOT NULL;
ALTER TABLE roles DROP CONSTRAINT IF EXISTS roles_scope_check;
ALTER TABLE roles ADD CONSTRAINT roles_scope_check CHECK(scope IN('all','teacher','parent','none','self'));
UPDATE roles SET scope='self' WHERE name='eleve';
INSERT INTO role_permissions(role_id,permission_id) SELECT r.id,p.id FROM roles r,permissions p WHERE r.name='eleve' AND p.code IN('students.read','grades.read','attendance.read','bulletins.read') ON CONFLICT DO NOTHING;`);
};
