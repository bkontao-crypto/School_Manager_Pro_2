# Messagerie, pièces jointes et fonctionnalités par contrat

## Ce que fait la messagerie
- Discussions directes et groupes, avec le style d'une messagerie mobile : bulles, coches (✓ envoyé, ✓✓ délivré, ✓✓ bleues = **vu**), « en ligne » / « vu à 14:05 », « écrit… », réponse à un message, infos « vu par » (groupes), médias / documents / liens d'une discussion.
- Pièces jointes : **photos** (JPEG, PNG, GIF, WebP, 10 Mo), **documents** (PDF, Word, Excel, PowerPoint, OpenDocument, texte, CSV, zip, 20 Mo), **vidéos** (MP4, MOV, WebM, option du contrat), **liens** (cliquables, http et https seulement).
- Le type réel est contrôlé sur le contenu du fichier (un exécutable renommé en .jpg est refusé) ; HTML, SVG et exécutables sont toujours refusés.

## Fonctionnalités par contrat (réservé au superadmin)
Choisies à la **création du client** et modifiables ensuite ; effet immédiat (la licence est relue à chaque requête).

| Clé | Défaut | Effet |
|---|---|---|
| `messaging_attachments` | `true` | photos, documents, liens |
| `messaging_video` | `false` | pièces jointes vidéo (exige `messaging_attachments`) |
| `messaging_video_max_mb` | `50` | taille maximale d'une vidéo, de 1 à 200 Mo |

Création du client avec la vidéo :
```
POST /api/superadmin/tenants
{ "slug": "ecole1", "name": "École 1", "features": { "messaging_video": true, "messaging_video_max_mb": 100 } }
```
Modification d'un contrat existant :
```
POST /api/superadmin/tenants/:id/features
{ "features": { "messaging_video": false } }
```
Un pack peut aussi porter des `features` (copiées sur la licence à l'attribution du pack, sans effacer les autres choix). Installation à un seul établissement (sans superadmin) : tout est actif ; `FEATURE_MESSAGING_VIDEO=0` désactive la vidéo, `FEATURE_MESSAGING_ATTACHMENTS=0` désactive les pièces jointes.
Quand une fonction est désactivée, le client masque le bouton et le serveur refuse (403, codes `video_desactivee` ou `pieces_jointes_desactivees`).

## Déploiement
- Le WebSocket est servi sur `/ws`. Derrière nginx :
  ```
  location /ws { proxy_pass http://127.0.0.1:3000; proxy_http_version 1.1; proxy_set_header Upgrade $http_upgrade; proxy_set_header Connection "upgrade"; proxy_read_timeout 3600s; }
  client_max_body_size 210m;   # sinon les vidéos et gros documents sont refusés par nginx
  ```
- Les fichiers sont dans `uploads/messaging/<client>/<année-mois>/` (volume Docker `school-uploads`). **Ils ne sont pas inclus dans les sauvegardes de la base** : sauvegardez ce volume séparément.
- Les liens d'affichage des pièces jointes sont signés et valables 1 h ; les fichiers envoyés mais jamais joints à un message sont supprimés après 24 h.
- Tickets WebSocket et présence en ligne sont en mémoire : un seul processus serveur.
