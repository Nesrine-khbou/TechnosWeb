# HANDOFF — état du projet

> À lire en début de session : « Lis HANDOFF.md et CLAUDE.md ». Dernière mise à jour : 2026-10-03.

## Lancer le projet

Deux terminaux, le backend doit rester ouvert :

```bash
# Terminal 1
cd backend && npm start        # attendre « Connecté à MongoDB Atlas »

# Terminal 2
cd frontend-starter && npm start   # http://localhost:4200
```

- Compte de test : `demo@example.com` / `Demo1234!`.
- `backend/.env` contient l'URI de **mon propre** cluster Atlas (`Cluster0`, Project 0). Ne jamais le copier ailleurs.
- Si `ECONNREFUSED` : le backend n'est pas lancé ou a planté. Si `IP that isn't whitelisted` : vérifier Network Access dans Atlas.

## Règles

- Ne pas modifier `backend/` (sauf demande explicite) ; respecter `API_CONTRACT.md`.
- Angular 22 : standalone, `inject()`, Signals, Reactive Forms, `@if` / `@for`.
- Vérifier avec `npm run build` et `npx vitest run src/app/shared/utils/` dans `frontend-starter/`.

## État d'avancement

### TP1 — Authentification et profil
| Élément | État |
|---|---|
| Mission 1 (inscription, connexion, JWT, `currentUser`, déconnexion, profil, 401) | ✅ fait (commit `mission1`) |
| Afficher/masquer le mot de passe, indicateur de force | ✅ fait |
| Retour visuel sur l'enregistrement du profil | ✅ fait |
| Mission 0 : schéma annoté du flux « Se connecter » | ✅ `EXPLICATIONS_TP1_TP2.md` |
| Capture Network d'une requête d'authentification | ✅ `captures/tp1-network-login-*.png` (idéalement : version avec le détail Méthode/Statut) |
| Explication Signal vs `localStorage` | ✅ `EXPLICATIONS_TP1_TP2.md` |

### TP2 — Bibliothèque, upload, lecture
| Élément | État |
|---|---|
| Mission 2 : pagination serveur avec Signals | ✅ fait |
| Mission 3 : validation, états d'envoi, cards, lecteur, révocation ObjectURL | ✅ fait |
| Suppression avec confirmation | ✅ fait |
| Barre de progression de l'upload | ✅ fait |
| Vitesse de lecture (3 niveaux), précédent/suivant | ✅ fait (bonus perso) |
| Captures de l'application (cards, upload, suppression, lecteur, pagination) | ✅ `captures/tp2-*.png` |
| Capture Network de l'upload (réponse `POST /api/tracks`) | ✅ `captures/tp2-network-upload-reponse.png` |
| Capture de la lecture audio authentifiée (`Authorization: Bearer`, token masqué) | ✅ `captures/tp2-network-audio-authentifie.png` |
| Explication Blob / ObjectURL + 5 questions mémoire/buffering/streaming | ✅ `EXPLICATIONS_TP1_TP2.md` |
| AVANCÉ : Paginator Angular Material | ⬜ facultatif |

## Fichiers clés modifiés

- `frontend-starter/src/app/components/tracks-page/` : bibliothèque, upload, lecteur, suppression.
- `frontend-starter/src/app/shared/services/track.service.ts` : `list`, `upload` (avec progression), `audio`, `remove`.
- `frontend-starter/src/app/shared/utils/audio-file.ts` : validation et formatage des fichiers audio.
- `frontend-starter/src/app/shared/utils/password-strength.ts` : force du mot de passe.
- `frontend-starter/src/app/components/login-page/`, `register-page/`, `profile-page/`.

## Décisions

- Mot de passe oublié / changement de mot de passe : abandonné (backend à modifier).
- Rien n'est encore commité depuis le commit `mission1`.
