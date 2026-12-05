# Décisions d'architecture — Phase 0, étape 4

Statut : **VALIDÉES par l'utilisateur le 26/10/2026 (D1 à D5)** (étape 4 de la feuille de route : « confirmer par écrit »).
**Environnement de l'utilisateur (26/10/2026) : PostgreSQL 18 et Node.js, ni GitHub ni Render, usage en localhost pour le moment.**

Chaque décision reprend la recommandation de l'étude (sections 3.3 à 3.5). Répondez « validé » ou indiquez la variante choisie ; la Phase 1 ne démarre qu'après.

| N° | Décision | Choix proposé | Alternative écartée pour la phase 1 | Validation |
|---|---|---|---|---|
| D1 | Isolation des données entre clients | **Une base SQLite par client** (fichier séparé, ouverte selon l'organisation portée par le jeton) ; une base « plateforme » distincte pour clients, licences, historique, audit global | Colonne `org_id` partout (risque de fuite), PostgreSQL par schéma (phase 4 si l'offre en ligne décolle) | ✔ option 2 (PostgreSQL 18) ; ✔ (26/10/2026) isolation « un schéma par client » à confirmer |
| D2 | Format de la licence en installation locale | **Fichier signé Ed25519** (clé publique embarquée, clé privée chez l'administrateur principal) + horloge monotone (statut « vérification requise » si l'horloge recule) ; interface « fournisseur de licence » à deux implémentations (fichier local, serveur) | Licence non signée stockée en base | ✔ validé le 26/10/2026 |
| D3 | Heure d'expiration | Dates stockées en **UTC** (ISO), affichées dans le fuseau de l'école ; une licence de N jours commencée le 04/10/2026 expire le **03/11/2026 à 23 h 59 min 59 s (heure locale)** | Expiration à l'heure exacte de début | ✔ validé le 26/10/2026 |
| D4 | Prolongation / renouvellement | Prolongation d'une licence active : expiration actuelle + durée. Renouvellement d'une licence expirée : à partir de la date du renouvellement, avec l'option « sans interruption contractuelle » | — | ✔ validé le 26/10/2026 |
| D5 | Migrations de schéma | `schema.sql` **gelé** (état v1.0) ; tout changement = fichier `database/migrations/NNN_nom.js`, transaction, somme de contrôle, instantané automatique avant migration (livré dans cette étape) | Modifier `schema.sql` | ✔ mis en place |

Points techniques déjà identifiés pour la Phase 1 (hors décisions) :
- Une restauration de sauvegarde ancienne (v1.0) doit rejouer les migrations à la volée (aujourd'hui, elles s'appliquent au prochain démarrage via `init.js`) : à traiter en semaine 7 (isolation et mode local).
- Les rôles `parent` et `enseignant` sont codés en dur dans `scopeSql`, `canAccessStudent` et `App.tsx` : à convertir module par module (voir `CARTOGRAPHIE_ROUTES.md`).

## D1 — décision de l'utilisateur (26/10/2026)

**Option 2 retenue : la Phase 1 se construit directement sur PostgreSQL 18.** Le portage est détaillé dans `PORTAGE_POSTGRESQL.md` (Phase 0 bis). Reste à valider : l'isolation par client sous PostgreSQL (un schéma par client, option C de l'étude) à la place d'« une base SQLite par client ».


## Validation du 26/10/2026

D2 (licence signée Ed25519 + horloge monotone), D3 (dates UTC, expiration à 23 h 59 min 59 s heure locale), D4 (prolongation / renouvellement) et l'isolation « un schéma PostgreSQL par client » sont validés (réponse « Validé »). La Phase 1 peut s'appuyer sur ces choix ; le fournisseur de licence, la base « plateforme » (clients, licences) et la création d'un schéma par client (`db.ensureSchema()`) sont à construire en Phase 1.
