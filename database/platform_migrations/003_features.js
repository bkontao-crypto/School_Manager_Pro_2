// Fonctionnalités activables par contrat : copie portée par la licence, valeur par défaut portée par le pack.
exports.up = async (db) => {
  await db.exec(`
ALTER TABLE licences ADD COLUMN IF NOT EXISTS features JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE packs ADD COLUMN IF NOT EXISTS features JSONB NOT NULL DEFAULT '{}'::jsonb;
`);
};
