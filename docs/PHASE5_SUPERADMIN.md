# Phase 5 — Superadmin : fonctions ajoutées en v0.69.0

Statut global : **Développé** (code écrit, vérifié avec une base simulée ; SQL non exécuté sur PostgreSQL). Voir `ROADMAP_SUIVI.md`.

## Routes ajoutées (toutes protégées par la session Superadmin)
| Méthode et chemin | Fonction |
|---|---|
| `PATCH /packs/:id` | Modifier un pack (champs fournis seulement) ; sans effet sur les licences existantes |
| `POST /packs/:id/duplicate` | Dupliquer un pack (`code` obligatoire, `name` facultatif) |
| `POST /packs/:id/archive` | Archiver (`archived` non faux) ou réactiver (`archived:false`) |
| `POST /tenants/:id/trial` | Démarrer une période d'essai (`days`) |
| `POST /tenants/:id/quotas` | Définir les quotas `users`, `students`, `classes`, `schools` (`null` = illimité) |
| `GET /tenants/:id/usage` | Consommation réelle comparée aux quotas |
| `GET /tenants/:id/history` | Historique des modifications de la licence (200 dernières) |
| `POST /tenants/:id/support-access` | Autorisation de support : `reason` (≥ 10 caractères), `scope`, `minutes` (5 à 120) ; journalisée |
| `GET /stats` | Licences par statut, échéances à 30 jours, assistance, incidents, packs actifs |
| `GET/POST /announcements`, `POST /announcements/:id/archive` | Annonces générales de la plateforme |
| `GET/POST /support-requests`, `PATCH /support-requests/:id` | Demandes d'assistance |
| `GET/POST /incidents`, `PATCH /incidents/:id` | Incidents techniques |
| `GET /audit` | Journal filtrable : `actor`, `target`, `action`, `from`, `to`, `before_id`, `limit` |

`POST /tenants/:id/status` accepte aussi `attente_renouvellement`.

## Quotas
Appliqués par `server/middleware/quota.js` sur `POST /students`, `POST /classes` et `POST /users`, **uniquement en mode multi-client** (`MULTI_TENANT=1`). Refus : HTTP 409, code `quota_atteint`. Les élèves comptés sont ceux dont le statut n'est ni archivé, ni transféré, ni abandonné, ni diplômé.

## Migration 004 (additive)
Élargit la contrainte de statut des licences (`essai`, `attente_renouvellement`), ajoute le code de licence (généré pour l'existant), la description et la durée des packs, et les tables `platform_announcements`, `platform_support_requests`, `platform_incidents`, `platform_support_access`. Aucune suppression. **À exécuter d'abord sur une copie** (art. 68) : sauvegarder, appliquer, vérifier.

## Ce qui reste à faire
Écrans Superadmin pour ces modules, affichage des annonces côté établissement, double authentification Superadmin (art. 53), et tests sur PostgreSQL (`DATABASE_URL` défini, puis `npm test`).
