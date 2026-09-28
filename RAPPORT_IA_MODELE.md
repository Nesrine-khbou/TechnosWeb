# Rapport d'usage de l'IA - TP1

## Mission 1 — Inscription, connexion et profil

### Objectif
Compléter la partie utilisateur du frontend Angular afin de gérer l’inscription, la connexion, l’état d’authentification, la récupération du profil et la mise à jour du nom. Le but est de sécuriser les accès, centraliser les appels HTTP dans le service d’authentification et respecter le contrat API du TP.

### Prompt principal
“Compléter ou réécrire la partie utilisateur du frontend : formulaires réactifs, validations, appels vers `/api/auth/register` et `/api/auth/login`, sauvegarde du JWT dans le navigateur, mise à jour du Signal `currentUser`, redirection, déconnexion, chargement de `/api/users/me`, modification de nom, gestion des 401 avec retour vers `/login`, sans appeler directement `HttpClient` dans les composants.”

### Plan proposé par l’agent
1. Vérifier les fichiers de base Angular déjà présents.
2. Confirmer le contrat backend et les endpoints attendus.
3. Implémenter la couche d’authentification dans `AuthService`.
4. Ajouter la logique de gestion des erreurs API et de redirection 401 côté intercepteur.
5. Mettre à jour les composants formulaire et profil.
6. Valider par compilation et test unitaire ciblé.

### Fichiers effectivement modifiés
- [frontend-starter/src/app/shared/services/auth.service.ts](frontend-starter/src/app/shared/services/auth.service.ts)
- [frontend-starter/src/app/shared/interceptors/auth.interceptor.ts](frontend-starter/src/app/shared/interceptors/auth.interceptor.ts)
- [frontend-starter/src/app/components/login-page/login-page.ts](frontend-starter/src/app/components/login-page/login-page.ts)
- [frontend-starter/src/app/components/register-page/register-page.ts](frontend-starter/src/app/components/register-page/register-page.ts)
- [frontend-starter/src/app/components/profile-page/profile-page.ts](frontend-starter/src/app/components/profile-page/profile-page.ts)
- [frontend-starter/src/app/components/app/app.ts](frontend-starter/src/app/components/app/app.ts)
- [frontend-starter/src/app/components/app/app.html](frontend-starter/src/app/components/app/app.html)
- [frontend-starter/src/app/shared/utils/auth-error.ts](frontend-starter/src/app/shared/utils/auth-error.ts)
- [frontend-starter/src/app/shared/utils/auth-error.spec.ts](frontend-starter/src/app/shared/utils/auth-error.spec.ts)

### Ce qui a été mis en place
- Formulaires réactifs pour login, inscription et profil.
- Validation de base côté frontend : email valide, mot de passe requis, nom requis, longueur minimale de 8 pour l’inscription.
- Appels via `AuthService`, sans `HttpClient` dans les composants.
- Stockage du JWT dans `localStorage` sans affichage dans les logs.
- Mise à jour des `Signal`s `token` et `currentUser` après login/register.
- Redirection vers `/tracks` ou `/profile` après succès.
- Bouton de déconnexion avec nettoyage local.
- Chargement automatique du profil sur la page profil via `GET /api/users/me`.
- Mise à jour du nom via `PUT /api/users/me`.
- Gestion centralisée des erreurs d’API avec messages lisibles.
- Intercepteur HTTP avec détection de 401 et redirection vers `/login` si le token est invalide ou expiré.

### Vérifications réalisées par le binôme
Commande exécutée :
`cd "c:\Users\LENOVO\Desktop\neeeees\M1\web\TechnosWeb_M1_INFO_2026_2027\frontend-starter" && npm run build && npx vitest run src/app/shared/utils/auth-error.spec.ts`

Résultat observé :
- build Angular : OK
- 1 fichier de test exécuté
- 2 tests passés
- aucune erreur bloquante détectée

### Erreurs ou propositions rejetées
- Ne pas afficher le JWT dans la console ni dans les messages d’erreur.
- Ne pas appeler directement `HttpClient` dans les composants, car cela casse la séparation service/composant.
- Ne pas stocker le token uniquement en mémoire, sans persistance navigateur.
- Ne pas laisser un `401` silencieux sans redirection vers `/login`.

### Preuve de fonctionnement
La compilation du frontend a réussi, et le test unitaire dédié aux messages d’erreur API a validé le comportement attendu. L’application est donc correctement rassemblée et la logique d’authentification est intégrée selon le contrat du TP.

### Ce que chacun sait maintenant expliquer sans l’agent
- La différence entre un `Signal` Angular et le `localStorage`.
- Le rôle du `AuthService` comme point d’entrée unique pour les requêtes d’authentification.
- L’intérêt de l’intercepteur HTTP pour ajouter le JWT et rediriger sur 401.
- La séparation entre interface utilisateur, service métier et API.
- La logique de session utilisateur sur un frontend Angular : persistance du token + état réactif + redirection.
