#!/bin/sh
# Démarrage en un clic (Linux / macOS)
cd "$(dirname "$0")" || exit 1
[ -d node_modules ] || npm install || exit 1
[ -f client/dist/index.html ] || npm run build || exit 1
[ -f .env ] || { cp .env.example .env; sed -i.bak "s/^JWT_SECRET=.*/JWT_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")/" .env; rm -f .env.bak; echo "Fichier .env créé avec un secret de session unique."; }
node database/init.pg.js || exit 1
exec npm run start:prod
