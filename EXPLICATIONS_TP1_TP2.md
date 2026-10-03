# Explications — TP1 et TP2

# TP1 — Authentification et profil

## Le flux de connexion

Quand on clique sur « Se connecter » :

```text
Page de connexion
   │  vérifie le formulaire (email valide, mot de passe rempli)
   ▼
AuthService
   │  envoie POST /api/auth/login avec l'email et le mot de passe
   ▼
Intercepteur HTTP
   │  ajoute le token dans la requête s'il en existe déjà un
   ▼
Backend Express
   │  cherche l'utilisateur dans MongoDB
   │  compare le mot de passe avec le hash (bcrypt)
   │    ✗ mauvais → 401 « Identifiants incorrects »
   │    ✓ bon     → 200 + un token JWT + les infos de l'utilisateur
   ▼
AuthService
   │  garde le token dans le localStorage
   │  met à jour les Signals token et currentUser
   ▼
Page de connexion
      redirige vers /tracks
      (ou affiche le message d'erreur)
```

Ensuite, pour chaque requête vers une route protégée, l'intercepteur ajoute automatiquement le header `Authorization: Bearer <token>`. Si le serveur répond 401 (token expiré ou invalide), on est déconnecté et renvoyé vers la page de connexion.

Le composant ne fait jamais d'appel HTTP lui-même : il passe toujours par le service.

## Signal ou localStorage ?

Un **Signal** est une valeur gardée en mémoire par Angular. Quand elle change, l'interface se met à jour toute seule : par exemple, le menu affiche « Déconnexion » dès que `currentUser` est rempli. Mais si on recharge la page, il est perdu.

Le **localStorage** est un petit espace de stockage du navigateur. Il garde le token même après un rechargement ou la fermeture de l'onglet. Par contre, il n'est pas réactif : le modifier ne met pas l'interface à jour.

On utilise donc les deux ensemble : le localStorage pour rester connecté, et les Signals pour que l'affichage suive. Au démarrage de l'application, le Signal du token est rempli à partir du localStorage.

## Routes du backend utilisées

| Route | Accès | À quoi elle sert |
|---|---|---|
| `POST /api/auth/register` | publique | créer un compte |
| `POST /api/auth/login` | publique | se connecter |
| `GET /api/users/me` | avec token | charger le profil |
| `PUT /api/users/me` | avec token | modifier le nom |
| `GET /api/tracks?page=&limit=` | avec token | liste paginée des morceaux |
| `POST /api/tracks` | avec token | envoyer un morceau |
| `GET /api/tracks/:id/audio` | avec token | écouter un morceau |
| `DELETE /api/tracks/:id` | avec token | supprimer un morceau |

## Où se fait la mise à jour du profil ?

- **Côté front :** dans `profile-page.ts`, la méthode `save()` vérifie le nom puis appelle `update()` dans `auth.service.ts`. Le service envoie `PUT /api/users/me` et met à jour le Signal `currentUser`, ce qui change le nom affiché.
- **Côté back :** dans `backend/src/app.js`, la route `PUT /api/users/me` vérifie le token, récupère l'id de l'utilisateur à l'intérieur, puis modifie son nom dans MongoDB et renvoie l'utilisateur mis à jour.

## Ce que j'ai ajouté en plus

- un bouton pour afficher ou masquer le mot de passe ;
- un indicateur de force du mot de passe à l'inscription (faible / moyen / fort) ;
- sur le profil, un message de confirmation après l'enregistrement, et le bouton est grisé tant que le nom n'a pas changé.

---

# TP2 — Bibliothèque, upload et lecture audio

## La pagination

La page demande au serveur une seule page à la fois : `GET /api/tracks?page=1&limit=5`. Le serveur renvoie les 5 morceaux de cette page, le nombre total de morceaux et le nombre de pages.

À chaque clic sur « Précédent » ou « Suivant », une nouvelle requête est envoyée avec le bon numéro de page. On ne télécharge jamais toute la liste pour la découper dans Angular. Les boutons sont désactivés sur la première et la dernière page.

## Le trajet d'un upload et d'une lecture

Le sujet demande où se trouve chaque étape :

| Étape | Où |
|---|---|
| Choix du fichier | `tracks-page.ts`, méthode `choose()` |
| Construction du `FormData` (`audio` + `title`) | `track.service.ts`, méthode `upload()` |
| Envoi HTTP | `track.service.ts`, `upload()` → `POST /api/tracks` |
| Récupération du `Blob` | `track.service.ts`, méthode `audio()` |
| Création de l'`ObjectURL` | `tracks-page.ts`, méthode `play()` |
| Affectation au lecteur `<audio>` | `tracks-page.html` |
| Révocation de l'ancienne URL | `tracks-page.ts`, méthode `revokeAudioUrl()` |
| Ajout du JWT | `auth.interceptor.ts` |

**Envoi :** le composant donne le fichier au service, le service le met dans un `FormData` et l'envoie avec `HttpClient`. L'intercepteur ajoute le token. Le backend enregistre le fichier sur le disque et ses informations dans MongoDB, puis répond 201.

**Lecture :** au clic sur ▶, le service demande le fichier au serveur avec le token. Le serveur vérifie que le morceau appartient bien à l'utilisateur, puis envoie le fichier. Angular le reçoit sous forme de `Blob`, crée une adresse temporaire avec `URL.createObjectURL()`, et la donne au lecteur `<audio>`.

## Pourquoi un Blob et une ObjectURL ?

La route audio est protégée : il faut envoyer le token dans le header `Authorization`.

Si on mettait directement `<audio src="/api/tracks/123/audio">`, c'est le navigateur qui ferait la requête tout seul, sans passer par Angular. L'intercepteur ne la verrait pas, le token ne serait pas envoyé, et le serveur répondrait 401.

On télécharge donc le fichier avec `HttpClient`, qui passe par l'intercepteur. On obtient un Blob, c'est-à-dire le fichier en mémoire. Comme `<audio>` a besoin d'une adresse et pas d'un objet, `URL.createObjectURL()` crée une adresse locale (`blob:…`) qui pointe vers ce fichier en mémoire.

## Validation dans le navigateur ou sur le serveur ?

Le serveur vérifie déjà que le fichier est présent, que c'est un format audio accepté (MP3, WAV, OGG, M4A) et qu'il fait moins de 25 Mo.

J'ai ajouté les mêmes vérifications dans Angular, avant l'envoi. C'est plus agréable : on voit l'erreur tout de suite, sans attendre l'envoi d'un gros fichier.

Mais ça ne remplace pas la vérification du serveur. Le code du navigateur peut être contourné (avec les outils de développement ou un outil comme curl), alors que celui du serveur ne peut pas l'être. La vraie protection reste donc côté serveur.

## Questions sur la mémoire, le buffering et le streaming

**1. Le backend envoie-t-il le fichier entier en mémoire ou progressivement depuis le disque ?**
Progressivement. Le backend utilise `res.sendFile()`, qui lit le fichier sur le disque et l'envoie petit à petit. Le fichier n'est jamais chargé en entier dans la mémoire du serveur.

**2. Avec `HttpClient` et `responseType: "blob"`, quand le composant reçoit-il le fichier ?**
Une fois que le fichier est entièrement téléchargé. Avant ça, le composant n'a rien, donc la lecture ne peut pas commencer pendant le téléchargement.

**3. Avec 100 morceaux, les 100 fichiers sont-ils chargés dès l'affichage de la liste ?**
Non. La liste ne contient que les informations des morceaux (titre, taille, date…), et seulement 5 par page. Le fichier audio n'est téléchargé que quand on clique sur ▶, et un seul à la fois. On le voit dans l'onglet Network : la requête `audio` (environ 3,6 Mo) n'apparaît qu'après le clic.

**4. Quelle différence avec 100 éléments `<audio>` utilisant directement une URL HTTP ?**
Le navigateur gérerait lui-même le téléchargement : il pourrait commencer la lecture avant la fin (buffering) et permettre d'avancer dans le morceau sans tout télécharger. Mais il pourrait aussi précharger une partie des 100 fichiers dès l'affichage. Et surtout, ces requêtes n'auraient pas le token, donc le serveur les refuserait. Il faudrait une autre façon de s'authentifier.

**5. Pourquoi faut-il révoquer l'URL créée par `URL.createObjectURL` ?**
Tant que l'adresse existe, le navigateur garde le fichier en mémoire, même si on ne l'écoute plus. Sans la révoquer, chaque morceau écouté resterait en mémoire et elle se remplirait. Dans l'application, l'ancienne adresse est révoquée avant chaque nouveau morceau et quand on quitte la page.

**En résumé :**
- **téléchargement complet (Blob)** : on attend d'avoir tout le fichier avant de le lire, c'est notre cas ;
- **buffering** : le navigateur télécharge un peu en avance et commence à lire sans attendre la fin ;
- **streaming côté serveur** : le serveur envoie le fichier morceau par morceau, ce qui rend le buffering possible.

## Ce que j'ai ajouté en plus

- la suppression d'un morceau, avec une confirmation ;
- une barre de progression pendant l'envoi ;
- le choix de la vitesse de lecture (0.75×, 1×, 1.25×) ;
- les boutons morceau précédent / suivant, qui changent de page si besoin ;
- l'affichage des morceaux en cards avec le format, la taille et la date.

---

## Captures

- Connexion réussie et refusée (Network) : [captures/tp1-network-login-reussi-et-refuse.png](captures/tp1-network-login-reussi-et-refuse.png)
- Upload (Network) : [captures/tp2-network-upload-reponse.png](captures/tp2-network-upload-reponse.png)
- Lecture audio avec le token (Network) : [captures/tp2-network-audio-authentifie.png](captures/tp2-network-audio-authentifie.png)
- Captures de l'application : dossier [captures/](captures/)
