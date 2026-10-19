# Guitar Practice Cloud — instructions racine

Les règles de code sont dans `frontend-starter/CLAUDE.md` (→ `AGENTS.md`, `best-practices.md`) et `backend/CLAUDE.md`. Elles restent prioritaires.

## Consignes de l'étudiante

- Répondre en français, avec des explications simples et détaillées.
- **Ne pas modifier `backend/`** sauf demande explicite.
- Ne jamais écrire l'URI MongoDB, un mot de passe ou un JWT dans un fichier versionné, un log ou une réponse.
- Après chaque changement : `npm run build` (et `npx vitest run src/app/shared/utils/`) dans `frontend-starter/`.
- **Après chaque changement ou action notable (pas seulement en fin de session), mettre à jour tout de suite « Historique des sessions » ci-dessous et `HANDOFF.md`, pour qu'ils soient toujours à jour.**

## Historique des sessions

### 2026-10-19

**Récupération du travail du binôme (Nesrine)**
- `git pull --ff-only` : commit `7962309 add wam catalogue` intégré sans conflit (catalogue WAM 2D/3D, endpoint `GET /api/catalogue`, dépendance `@babylonjs/core`).
- `npm install` relancé pour Babylon.js. Vérifications : build OK, 14 tests Vitest OK, 4 tests backend OK.
- ⚠️ Avec ce commit, `/tracks` redirige vers `/catalogue` : la bibliothèque audio du TP2 n'est plus accessible depuis la navigation (le code est toujours là).
- Suppression du code TP2 envisagée puis écartée : le TP3 (missions 5, 6 et tests) s'appuie sur `tracks-page` et `TrackService`.

**Bibliothèque remise dans l'appli (décision : on la garde, commitée)**
- Les sujets demandent la bibliothèque (TP1, TP2, TP3) ; le catalogue WAM n'est dans aucun sujet.
- `routes.ts` : la route `/tracks` affiche de nouveau `TracksPageComponent` (chargé à la demande, protégé par `authGuard`) au lieu de rediriger vers `/catalogue`.
- `app.html` : lien « Bibliothèque » ajouté dans le menu quand on est connectée. Le catalogue de Nesrine reste la page d'accueil.
- Build OK, 14 tests OK.

**Erreur VS Code dans `tsconfig.app.json` corrigée**
- Message : « The common source directory … The 'rootDir' setting must be explicitly set » — exigence de TypeScript 6 quand `outDir` est défini (fichier d'origine du prof, n'empêchait pas le build).
- Correction : ajout de `"rootDir": "./src"` dans `frontend-starter/tsconfig.app.json`. `tsc --noEmit` sans erreur, build OK, 14 tests OK.

### 2026-10-11

**Catalogue d’objets musicaux WAM (frontend + endpoint backend)**
- Remplacement de la page principale « Backing tracks » par un catalogue public de préréglages WAM ; `/tracks` redirige désormais vers `/catalogue`.
- Chargement et validation du JSON public de `3d_wam_editor` : les 42 propriétés de premier niveau deviennent les préréglages, et leurs descripteurs sont conservés.
- Création d’un aperçu SVG 2D et d’une scène Babylon.js 3D à partir des mêmes données : formes, couleurs, images/textures, modificateurs, contours, positions normalisées et contrôles.
- Rendu prévu pour les contrôles `cursor_control`, `color_control`, `text`, `decoration`, `grow_control`, `3d_joystick_control`, `morph_control`, `hash_control`, `jauge`, ainsi que les entrées/sorties audio et MIDI.
- La route du catalogue est chargée à la demande ; les scènes précédentes sont libérées au changement de préréglage ou de mode. Aucun `wam_url` n’est chargé.
- Refonte visuelle du catalogue : thème ardoise, ivoire et terre cuite, typographie hiérarchisée, recherche et liste de préréglages affinées, cartes et aperçu mieux délimités, interface responsive ; l’apparence des objets reste basée sur leurs propres données.
- Le navigateur appelle désormais `GET /api/catalogue` ; le backend récupère la source GitHub, vérifie sa disponibilité et renvoie des erreurs explicites (`502`) en cas d’échec. Le proxy Angular envoie cette requête au backend.
- Amélioration de l’identité visuelle (marque, métrique du catalogue, contraste, cartes et scène) et affichage du message d’erreur renvoyé par l’API.
- Validation : `npm run build`, tests Vitest du frontend et tests API Node ; vérifier les 42 préréglages en 2D/3D si le backend et la source distante sont disponibles.

### 2026-10-03

**Problème de démarrage résolu**
- Erreurs `ECONNREFUSED` dans `ng serve` : le backend ne démarrait pas.
- Causes successives : (1) `backend/.env` pointait vers le cluster Atlas d'une autre étudiante ; (2) IP non autorisée dans Atlas ; (3) l'URI contenait encore le texte `<db_password>`.
- Correction : cluster personnel `Cluster0` (Olesea's Org → Project 0, utilisateur `oleseapopa007_db_user`), `0.0.0.0/0` ajouté dans Network Access, mot de passe et nom de base `guitar-practice-cloud` placés dans l'URI de `backend/.env`.
- Ancien dossier `TechnosWeb_M1_INFO_2026_2027` supprimé (simple clone du dépôt du prof).

**TP2 — Missions 2 et 3 (frontend uniquement)**
- Pagination serveur avec Signals (`tracks`, `page`, `pages`, `total`, `loading`, `error`), boutons Précédent/Suivant désactivés aux bornes, une requête HTTP par page.
- Validation du fichier avant upload (MP3/WAV/OGG/M4A, 25 Mo) dans `shared/utils/audio-file.ts` + tests.
- Upload : état d'envoi, anti double-clic, erreurs serveur, message de succès, formulaire vidé, retour page 1.
- Cards responsives (titre, nom, format, taille, date), lecteur avec morceau en cours, erreurs audio, `revokeObjectURL` à la destruction.

**Fonctionnalités ajoutées (sans toucher au backend)**
- Suppression d'une piste avec confirmation (`TrackService.remove`, `DELETE /api/tracks/:id`).
- Vitesse de lecture 0.75× / 1× / 1.25× (conservée entre les morceaux).
- Piste précédente / suivante, y compris entre pages, et enchaînement automatique.
- Barre de progression de l'upload (`reportProgress`, `observe: 'events'`).
- TP1 : afficher/masquer le mot de passe (login + inscription), indicateur de force à l'inscription (`shared/utils/password-strength.ts` + tests).
- Profil : bouton Enregistrer grisé si le nom n'a pas changé, état « Enregistrement… », message de succès, minimum 2 caractères.

**Idées abandonnées** : mot de passe oublié / changement de mot de passe (nécessitait de modifier le backend).

**Vérifications** : build OK, 12 tests unitaires OK, API testée avec curl (upload 201, fichier invalide 400, pagination, audio 200 avec JWT / 401 sans, suppression 204 puis 404).
