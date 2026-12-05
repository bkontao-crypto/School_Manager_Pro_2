# School Manager Pro 1.0

Système de gestion scolaire complet : élèves, classes, inscriptions et réinscriptions, enseignants, matières, notes et moyennes, bulletins PDF, présence, discipline, parents/tuteurs, frais, paiements et reçus, dettes, rapports, exports PDF/Excel/CSV, journal d'audit, sauvegarde et restauration, notifications, rôles et permissions.

**Technologies** : React + TypeScript + Tailwind (client), Node.js + Express (API REST), PostgreSQL 18 (base principale ; accès asynchrones via `database/pg.js`).

## Démarrage rapide

**Windows** : double-cliquez sur `start.bat` (installe, construit l'interface et démarre).
**Linux / macOS** : `./start.sh`.
Puis ouvrez http://localhost:3000. Le mot de passe du compte `admin` s'affiche **une seule fois** à la première initialisation (ou définissez `ADMIN_PASSWORD` dans `.env`). Changez-le ensuite via « Mon compte ».

Démonstration (100 élèves, 15 enseignants, 50 parents, notes, absences, paiements) : `npm run db:seed`.
Test de charge : `npm run db:seed:large 5000` (sur une base de test !).

## Commandes

| Commande | Rôle |
|---|---|
| `npm run build` | installe et construit l'interface web (`client/dist`) |
| `npm run start:prod` | démarre le serveur en production (API + interface sur un seul port) |
| `npm run check` | vérifie l'installation avant mise en production |
| `npm run db:init` / `db:seed` | crée la base / ajoute les données de démonstration |
| `npm run test:acceptance` | recette complète (71 vérifications) sur un serveur démarré |

Développement du client : `cd client && npm install && npm run dev` (http://localhost:5173, proxy vers l'API sur le port 3000).

## Organisation

```
client/      interface React (pages, composants, services)
server/      routes (API), services (calculs, PDF, Excel, sauvegarde…), middleware
database/    schéma SQL, initialisation, jeux de données
tests/       recette complète
scripts/     vérification d'installation
docs/        guide de déploiement
uploads/     photos et documents      backups/   sauvegardes
```

## Rôles

Administrateur (tout), Directeur (statistiques, élèves, enseignants, notes, bulletins, finances, rapports), Enseignant (ses classes, ses notes, la présence), Comptable (paiements, frais, dettes, reçus, rapports financiers), Secrétaire (inscriptions, élèves, parents), Parent (uniquement ses enfants). Les permissions sont modifiables par l'administrateur.

## Performances mesurées

Base de 10 000 élèves, 320 000 notes, 210 000 présences : listes, recherches et fiches en moins de 40 ms ; tableau de bord en 0,8 s au premier chargement puis 0,2 s (cache invalidé à chaque écriture) ; bulletins d'une classe de 40 élèves en 80 ms ; export PDF de 5 000 élèves en 0,2 s.

## Tests réalisés avant livraison

- Typage strict TypeScript du client : 0 erreur.
- Recette `npm run test:acceptance` : 71/71 (création, modification, archivage, inscription, changement de classe, enseignant, affectation, notes et calculs vérifiés à la main, bulletins, présence, discipline, paiement, dettes, reçus, exports, parent à plusieurs enfants, permissions, connexion/déconnexion, audit, sauvegarde/restauration, sécurité).
- Navigateur réel (Chromium) sur la version de production : 232 contrôles de débordement (17 pages × 8 largeurs de 320 à 1920 px), 15 formulaires à 320 et 375 px, 21 parcours utilisateur (administrateur, parent, enseignant), menu mobile.
- Non vérifiable dans l'environnement de développement : les graphiques Recharts et la commande `vite build` (paquets non installables) — à valider lors de votre premier `npm run build`.

Voir `docs/DEPLOIEMENT.md` pour la mise en production.
