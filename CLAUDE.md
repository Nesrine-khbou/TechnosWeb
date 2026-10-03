# Guitar Practice Cloud — instructions racine

Les règles de code sont dans `frontend-starter/CLAUDE.md` (→ `AGENTS.md`, `best-practices.md`) et `backend/CLAUDE.md`. Elles restent prioritaires.

## Consignes de l'étudiante

- Répondre en français, avec des explications simples et détaillées.
- **Ne pas modifier `backend/`** sauf demande explicite.
- Ne jamais écrire l'URI MongoDB, un mot de passe ou un JWT dans un fichier versionné, un log ou une réponse.
- Après chaque changement : `npm run build` (et `npx vitest run src/app/shared/utils/`) dans `frontend-starter/`.
- **À la fin de chaque session, ajouter une entrée dans « Historique des sessions » ci-dessous et mettre à jour `HANDOFF.md`.**

## Historique des sessions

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
