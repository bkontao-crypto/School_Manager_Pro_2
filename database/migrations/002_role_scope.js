// Périmètre de données d'un profil : all | teacher | parent | none. Remplace les tests codés en dur sur le nom du rôle.
exports.up = async (db) => {
  await db.exec(`ALTER TABLE roles ADD COLUMN IF NOT EXISTS scope TEXT NOT NULL DEFAULT 'all' CHECK(scope IN('all','teacher','parent','none'));
ALTER TABLE roles ADD COLUMN IF NOT EXISTS label TEXT;
UPDATE roles SET scope='parent' WHERE name='parent';
UPDATE roles SET scope='teacher' WHERE name='enseignant';`);
};
