# Pilote local — School Manager Pro (Phase 19)

**Objectif** : valider le fonctionnement complet sur une installation locale avant tout déploiement distant.

## Prérequis
- Node.js 20+
- PostgreSQL 16 ou 18
- Navigateur moderne (Chrome/Edge recommandé pour la PWA)

## Étapes du pilote

### 1. Installation propre
```bash
cp .env.example .env
# Éditer .env : JWT_SECRET, PGPASSWORD, ADMIN_PASSWORD, FEATURE_* si besoin
npm install
cd client && npm install && npm run build && cd ..
npm run db:init
npm run check
npm run start:prod
```

### 2. Connexion et configuration
- Se connecter avec le compte `admin` (mot de passe affiché une seule fois).
- Changer le mot de passe immédiatement.
- Lancer l’assistant de configuration (`/api/setup` ou interface si présente).
- Vérifier la bannière personnalisable dans Paramètres.

### 3. Parcours fonctionnels minimaux à valider
- Création d’une année scolaire, niveaux, classes.
- Import ou création d’élèves + parents.
- Affectation d’enseignants et matières.
- Saisie de notes + génération de bulletin (vérifier QR).
- Présences / absences.
- Paiement + reçu numéroté.
- Messagerie interne (si activée).
- Tableau de bord Centre de pilotage.
- Écran Superadmin (`#/superadmin`) si multi-tenant.

### 4. Sauvegarde / restauration
- Créer une sauvegarde via l’interface ou `POST /api/backups`.
- Télécharger le fichier.
- Tester une restauration sur une base de test (voir `docs/PROCEDURE_SAUVEGARDE.md`).

### 5. PWA et hors ligne
- Installer l’application depuis le navigateur.
- Couper le réseau et vérifier que la coquille s’affiche.
- Reconnecter et vérifier la reprise.

### 6. Sécurité de base
- Vérifier les en-têtes (DevTools → Network).
- Tenter un accès non autorisé entre clients (si multi-tenant).
- Vérifier que les mots de passe ne sont jamais en clair.

## Critères de réussite du pilote
- [ ] Installation sans erreur.
- [ ] Parcours élève → notes → bulletin OK.
- [ ] Paiement + reçu OK.
- [ ] Sauvegarde créée et téléchargeable.
- [ ] PWA installable.
- [ ] Aucun secret dans les journaux ou l’archive livrée.

## Après le pilote
- Documenter les anomalies rencontrées.
- Décider des ajustements avant déploiement distant (autorisation expresse requise).
