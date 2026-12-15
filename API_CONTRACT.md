# Contrat HTTP - TP1

Base : `/api`. Sauf inscription et connexion, envoyer `Authorization: Bearer <token>`.

Le contrat HTTP ne dépend pas du choix de persistance : le backend fourni utilise Mongoose et MongoDB. MongoDB conserve les utilisateurs et métadonnées ; les octets des fichiers audio restent sur le disque du serveur.

| Méthode | Route | Requête | Réponse principale |
|---|---|---|---|
| GET | `/health` | - | `{ "status": "ok" }` |
| GET | `/catalogue` | Public, aucun paramètre ni corps | `200` : objet JSON des préréglages WAM |
| POST | `/auth/register` | `{name,email,password}` | `201 {token,user}` |
| POST | `/auth/login` | `{email,password}` | `200 {token,user}` |
| GET | `/users/me` | JWT | `200 User` |
| PUT | `/users/me` | `{name}` + JWT | `200 User` |
| GET | `/tracks?page=1&limit=5` | JWT | `Page<Track>` (les métadonnées dont le fichier audio a disparu sont supprimées avant la réponse) |
| POST | `/tracks` | multipart : `audio`, `title` | `201 Track` |
| GET | `/tracks/:id/audio` | JWT | flux audio |
| DELETE | `/tracks/:id` | JWT | `204` (bonus ; supprime aussi les métadonnées si le fichier audio est déjà absent) |

`Page<Track>` contient `items`, `page`, `limit`, `total` et `pages`. Formats acceptés : MP3, WAV, OGG et M4A, 25 Mo maximum.
La liste ne renvoie que les pistes dont le fichier existe sur le serveur; elle supprime aussi les métadonnées des fichiers manquants avant de calculer la pagination.

Erreurs courantes : `400` validation, `401` authentification, `404` ressource, `409` email déjà utilisé. `DELETE /tracks/:id` renvoie `404` si la piste n’existe pas ou n’appartient pas à l’utilisateur. `GET /catalogue` renvoie `502 { "message": "..." }` si la source WAM distante est indisponible ou renvoie des données invalides.
