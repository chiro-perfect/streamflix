# StreamFlix

Prototype front-end de catalogue de films et séries : recherche, filtres, fiches et liste personnelle enregistrée dans le navigateur. Ce projet ne diffuse pas de films ou d'épisodes.

## Déploiement Vercel

1. Importer le dépôt GitHub dans Vercel.
2. Dans **Settings → Environment Variables**, ajouter `TMDB_ACCESS_TOKEN` avec un jeton API TMDB, pour les environnements souhaités.
3. Redéployer après l'ajout ou la modification du jeton.

Le jeton est utilisé uniquement par `api/tmdb.js` côté serveur. Ne pas le mettre dans le JavaScript du navigateur, dans Git ou dans une variable `NEXT_PUBLIC_*`.

Sans cette variable, l'API renvoie `503` et le catalogue affiche un message explicite. Les résultats TMDB sont mis en cache quelques minutes pour limiter les appels.

Les données de catalogue sont fournies par TMDB. StreamFlix n'est ni approuvé ni certifié par TMDB.
