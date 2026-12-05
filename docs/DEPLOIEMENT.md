# Guide de déploiement — School Manager Pro

## 1. Choisir le mode d'installation

| Situation | Solution |
|---|---|
| Un seul ordinateur dans l'école (réseau local) | `start.bat` (Windows) ou `./start.sh` ; les autres postes ouvrent `http://adresse-du-serveur:3000` |
| Serveur Linux (VPS, machine dédiée) | Node.js 20+ + pm2 ou systemd, derrière Caddy/nginx pour le HTTPS |
| Hébergement conteneurisé | `docker compose up -d` (définir `JWT_SECRET` dans `.env`) |

Prérequis : Node.js 20 ou plus et PostgreSQL 18. Le déploiement Docker Compose démarre PostgreSQL et l’application ; renseignez `PGPASSWORD` et `JWT_SECRET` dans `.env`.

## 2. Première installation

```
cp .env.example .env        # puis éditer : JWT_SECRET (obligatoire), ADMIN_PASSWORD (conseillé)
npm install
npm run build               # construit l'interface (client/dist)
npm run db:init             # crée la base, les rôles, le compte admin
npm run check               # vérifie tout
npm run start:prod
```

Le compte `admin` est créé avec `ADMIN_PASSWORD` ou un mot de passe aléatoire **affiché une seule fois** : notez-le, puis changez-le dans « Mon compte ».

## 3. Lancement permanent

**pm2** : `npm i -g pm2 && pm2 start server/index.js --name school-manager --env production && pm2 save && pm2 startup`

**systemd** (`/etc/systemd/system/school-manager.service`) :
```
[Unit]
Description=School Manager Pro
After=network.target
[Service]
WorkingDirectory=/opt/school-manager
EnvironmentFile=/opt/school-manager/.env
ExecStart=/usr/bin/node server/index.js
Restart=always
User=schoolmgr
[Install]
WantedBy=multi-user.target
```
Le serveur gère l'arrêt propre (SIGTERM) : requêtes terminées puis base fermée.

## 4. HTTPS (obligatoire dès que l'application sort du réseau local)

Les mots de passe circulent à chaque connexion : ne publiez jamais sans HTTPS. Avec **Caddy** (certificat automatique), fichier `Caddyfile` :
```
ecole.exemple.org {
  reverse_proxy localhost:3000
}
```
Puis mettre `TRUST_PROXY=1` dans `.env`. Avec nginx : `proxy_pass http://127.0.0.1:3000;` + `client_max_body_size 500m;` (import de sauvegardes) + en-têtes `X-Forwarded-For`.

## 5. Sauvegardes — à ne pas négliger

- Automatiques : toutes les 24 h (réglable dans **Sauvegardes**), 14 conservées.
- Les sauvegardes PostgreSQL natives sont à réaliser avec `pg_dump`/`pg_restore` et à copier régulièrement hors du serveur. Les routes de sauvegarde intégrées restent désactivées jusqu’à la livraison de leur implémentation PostgreSQL.
- Les photos et documents sont dans `uploads/` : à copier avec les sauvegardes.
- Copiez aussi `.env` (ou `database/.secret`) : sans lui, les sessions sont invalidées (sans perte de données).
- Restauration : page **Sauvegardes** → Restaurer (une copie de sécurité est créée avant). En cas de disque perdu : réinstaller, `npm run db:init`, puis importer le fichier `.db` via « Restaurer une sauvegarde ».

## 6. Mise à jour

1. Faire une sauvegarde manuelle. 2. Remplacer les fichiers (sauf `.env`, `database/`, `backups/`, `uploads/`). 3. `npm install && npm run build && npm run db:init` (le schéma est additif et idempotent). 4. Redémarrer. 5. `npm run test:acceptance` sur une copie de la base si vous modifiez le code.

## 7. Liste de contrôle de sécurité

- [ ] `JWT_SECRET` long et unique (jamais celui de l'exemple)
- [ ] Mot de passe `admin` changé ; un compte par personne ; comptes inutiles désactivés
- [ ] HTTPS actif, port 3000 non exposé directement à Internet
- [ ] Sauvegardes copiées hors du serveur et restauration testée au moins une fois
- [ ] Système et Node.js à jour ; accès physique/SSH au serveur restreint
- [ ] Journal d'audit consulté régulièrement (page **Journal d'audit**, lecture seule)

## 8. Capacité

Les performances doivent être mesurées sur PostgreSQL 18 dans l’environnement cible ; aucun benchmark historique ne doit être considéré comme représentatif sans test de charge.

## 9. Dépannage

| Symptôme | Piste |
|---|---|
| `npm run check` signale un problème | lire la ligne `KO`/`⚠` correspondante |
| Page blanche après mise à jour | vider le cache du navigateur ; relancer `npm run build` |
| « Trop de tentatives » à la connexion | attendre 15 minutes (protection contre les essais de mots de passe) |
| Sessions déconnectées après redémarrage | `JWT_SECRET` modifié ou `database/.secret` supprimé |
| Mot de passe administrateur perdu | restaurer une sauvegarde, ou créer un administrateur : `node -e "..."` sur demande (aucune réinitialisation sans accès au serveur, par conception) |
