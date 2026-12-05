// Assistant de configuration guidée : état de chaque étape (Phase 7).
exports.up = async (db) => {
  await db.exec(`CREATE TABLE IF NOT EXISTS setup_steps(code TEXT PRIMARY KEY,status TEXT NOT NULL DEFAULT 'a_faire' CHECK(status IN('a_faire','termine','ignore')),data TEXT,updated_at TEXT,updated_by INTEGER REFERENCES users(id));`);
};
