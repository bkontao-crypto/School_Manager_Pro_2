# Note sur les tests de résistance (Phase 19)

Un test de charge complet nécessite un environnement dédié (PostgreSQL réel + plusieurs clients).

## Commande existante
```bash
npm run db:seed:large 5000   # génère 5000 élèves (sur base de test !)
```

## Script de fumée simple (à exécuter manuellement)
```bash
# Après démarrage du serveur
for i in {1..50}; do curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/api/health; done
```

## Recommandations
- Utiliser un outil comme `k6`, `artillery` ou `autocannon` pour un vrai test de charge.
- Surveiller les connexions PostgreSQL (`max_connections`).
- Vérifier le comportement sous 50-100 utilisateurs simultanés avant le pilote distant.
