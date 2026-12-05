
export default function Backups() {
  return (
    <div className="mx-auto max-w-3xl space-y-4 rounded-xl border bg-white p-6">
      <h1 className="text-xl font-semibold">
        Sauvegarde et restauration PostgreSQL
      </h1>

      <p className="text-sm text-amber-800">
        Les sauvegardes intégrées sont temporairement désactivées
        pendant la migration vers PostgreSQL 18. Aucun fichier
        de base hérité ne peut être importé ou restauré depuis cette interface.
      </p>

      <p className="text-sm text-slate-600">
        En attendant la livraison du service de sauvegarde PostgreSQL,
        l’administrateur doit planifier des sauvegardes natives avec
        pg_dump et tester régulièrement leur restauration avec pg_restore.
        Conservez les fichiers de sauvegarde en dehors du serveur de production.
      </p>
    </div>
  );
}
