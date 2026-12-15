# HANDOFF — état du projet

> À lire en début de session : « Lis HANDOFF.md et CLAUDE.md ». Dernière mise à jour : 2026-12-15 (préparation du déploiement complet gratuit et nettoyage des métadonnées de pistes dont les fichiers ont disparu).

## Lancer le projet

Le catalogue et l’authentification passent par le backend ; lancer les deux applications dans des terminaux séparés.


```bash
# Terminal 1 — API (configuration locale requise)
cd backend && npm start

# Terminal 2 — frontend
cd frontend-starter && npm start   # http://localhost:4200/catalogue
```

- Le catalogue WAM est public. Angular appelle `GET /api/catalogue` et le backend récupère le JSON depuis `Nesrine-khbou/3d_wam_editor` ; le navigateur ne contacte plus GitHub directement.
- Pro54 est en première position : le fork ne l’inclut pas encore dans `src/examples.json`, son descripteur et sa scène issus de `src/examples/pro54.ts` sont intégrés dans `frontend-starter/src/app/shared/data/pro54-preset.ts`.
- Le serveur Angular transmet `/api` au backend local via `frontend-starter/proxy.conf.json`.
- `backend/.env` contient une URI privée. Ne jamais la copier ailleurs.
- Si une requête `/api` retourne `ECONNREFUSED`, vérifier que le backend est lancé.
- `tsconfig.app.json` contient `"rootDir": "./src"` (exigé par TypeScript 6, sinon erreur dans l'onglet Problèmes de VS Code).
- Après un `git pull` du binôme : relancer `npm install` dans `frontend-starter/` (nouvelles dépendances, ex. Babylon.js).
- Compte de test : `demo@example.com` / `Demo1234!`. Si `IP that isn't whitelisted` : vérifier Network Access dans Atlas.

## Déploiement GitHub Pages

- `render.yaml` configure l’API Node sur Render Free (racine `backend`, démarrage direct `node src/server.js`, health check `/api/health`, `MONGODB_URI` à saisir dans Render et `JWT_SECRET` généré).
- Le workflow `.github/workflows/deploy-pages.yml` construit et publie le frontend à chaque push vers `main` ; il exige la variable Actions `API_BASE_URL`, avec l’URL Render sans `/api` ni barre finale. L’URL Pages prévue est `https://nesrine-khbou.github.io/TechnosWeb/`.
- Dans **Settings → Pages**, choisir **GitHub Actions** comme source. Le workflow écrit `404.html` pour que les routes Angular fonctionnent après actualisation.
- Dans Atlas, autoriser l’API Render dans **Network Access** et fournir à Render `MONGODB_URI` dans son tableau de bord, jamais dans Git.
- Render Free s’endort après 15 minutes d’inactivité (réveil pouvant prendre environ une minute) et son disque est éphémère : les audios téléversés disparaissent après une mise en veille, un redémarrage ou un redéploiement. Conserver les audios durablement nécessitera un stockage persistant payant.
- Les noms de pistes peuvent rester dans MongoDB après la disparition des fichiers audio. `GET /api/tracks` vérifie maintenant les fichiers et supprime les métadonnées orphelines avant de renvoyer la liste ; la Bibliothèque ne les affiche donc plus après le redéploiement du backend et son prochain chargement. `DELETE /api/tracks/:id` renvoie aussi `204` si le fichier manque déjà. Tests de régression ajoutés.
- Déploiement pas encore lancé ni vérifié sur GitHub/Render ; après le premier push, le workflow Pages échoue volontairement tant que l’API n’existe pas. Créer le Blueprint Render, saisir l’URI MongoDB privée dans son tableau de bord, vérifier `/api/health`, créer `API_BASE_URL` dans les variables Actions GitHub, puis relancer le workflow Pages manuellement.

## Règles

- Ne pas modifier `backend/` (sauf demande explicite) ; respecter `API_CONTRACT.md`.
- Angular 22 : standalone, `inject()`, Signals, Reactive Forms, `@if` / `@for`.
- Vérifier avec `npm run build` et `npx vitest run src/app/shared/utils/` dans `frontend-starter/`.

## État d'avancement

### Catalogue WAM — interface actuelle
| Élément | État |
|---|---|
| Chargement via `GET /api/catalogue` depuis le fork Nesrine, validation du JSON et Pro54 ajouté en tête | ✅ fait (42 objets) |
| Rendu de la scène Pro54 (578 nœuds : primitives, matériaux, textes, commandes et extension clavier) en 3D | ✅ formes arrondies, matériaux PBR, typographie adaptée et caméra recadrée ; scène complète vérifiée visuellement |
| Classification Pro54 comme instrument malgré la présence des prises MIDI et audio | ✅ fait |
| Recherche et sélection des objets musicaux, thème ardoise/ivoire/terre cuite | ✅ fait |
| Prévisualisation 2D SVG : forme, couleurs, face, modificateur, contour et contrôles | ✅ fait |
| Prévisualisation 3D Babylon.js : pad, textures, caméra, éclairage et contrôles alignés | ✅ fait |
| Prise en charge des types de contrôles demandés (audio et MIDI inclus) | ✅ fait |
| Nettoyage de la scène précédente et affichage des erreurs de chargement/rendu | ✅ fait |
| Après correction : `npm run build` et Vitest utils (30 tests) | ✅ OK ; aperçu 3D contrôlé sur l’instance locale au port 4301. Tests API antérieurs : 4 OK (backend inchangé ici). |

### Sujet libre — Studio sonore (Olesea, 2026-10-19 → 2026-11-17, non commité)
| Élément | État |
|---|---|
| **Toucher un bouton de l'objet (2D ou 3D) produit le son** : plugin chargé au 1er contact, effet → piste lancée (1re de la bibliothèque si aucune), instrument → note Do4 rejouée toutes les 0,45 s tant que le bouton est tenu | ✅ testé (Big Muff 2D, Synth 101 3D, Marimba 2D) |
| Glisser un bouton de l'objet vers le haut/bas (2D et 3D), molette et flèches en 2D ; les boutons 2D/3D tournent avec la valeur ; la caméra 3D tourne toujours hors des boutons | ✅ testé |
| « Activer le son » : chargement du vrai plugin WAM (`wam_url`) au clic (reste possible) | ✅ fait |
| Effets : piste de la bibliothèque → plugin → haut-parleurs, comparaison visible original/traité avec sélection A/B | ✅ build/tests OK ; deux visualiseurs à échelle commune ; sélectionner démarre la piste si besoin ; sélection testée dans Chrome, écoute A/B à vérifier avec une piste connectée |
| Instruments : clavier piano à l'écran + clavier d'ordinateur, octaves | ✅ testé (Synth 101, Marimba) |
| Visualisation temps réel, échelle moins sensible et largeur réduite | ✅ build/tests OK ; cible adaptative 0,32/gain max ×2 ; comparatif A/B à gain commun ×1 ; palette bleue et violette atténuée, Chrome vérifié |
| Lecteur audio personnalisé dans le studio sonore et la bibliothèque | ✅ lecture/pause, progression, temps, volume et sourdine ; contrôles bleus |
| Curseurs reliés aux boutons de l'objet, volume, valeurs par défaut | ✅ fait |
| Plugin indisponible (Clarinet 404) : message d'erreur + Réessayer | ✅ fait |
| Tests : 28 Vitest OK, build OK, `tsc` OK | ✅ fait |
| **Refonte « studio sombre »** : barre latérale, en-têtes de page, palette sombre + accent violet, police Inter, bibliothèque en playlist, connexion centrée, scène 3D sombre | ✅ fait (captures desktop + mobile) |
| Interface plus professionnelle : icônes SVG (fini les émojis), en-tête « Guitar Practice Cloud » corrigé, filtre Effets/Instruments, badges, interrupteurs, bibliothèque harmonisée (terre cuite) | ✅ fait (captures desktop + mobile) |
| Idées suivantes : accordeur (si une guitare est dispo pour vérifier), spectre de fréquences, plusieurs tables sauvegardées, choisir la note jouée au toucher | ⬜ |

### Sujet libre — Page Studio `/studio` (Olesea, 2026-11-17, commitée et poussée le 2026-12-01)
| Élément | État |
|---|---|
| Lien « Studio » dans la barre latérale, page séparée du catalogue | ✅ fait |
| Étagère « Matériel » (recherche, filtre) → glisser-déposer ou « + » vers la table | ✅ testé |
| Table en bois : déplacer, grille magnétique, taille, rotation, premier plan, retirer, vider, clavier | ✅ testé |
| Disposition sauvegardée dans le navigateur (`localStorage`) | ✅ testé (rechargement) |
| Tests : 34 Vitest OK (6 pour `studio-layout`) | ✅ fait |
| **Son et chaîne d'effets** (2026-12-15, commité et poussé) : Allumer le studio, piste d'entrée, effets traversés de gauche à droite, câbles animés, on/off par objet, inspecteur de réglages, clavier pour les instruments, visualiseur de sortie | ✅ testé (Big Muff + KVerb + Synth 101) |
| Safari « allumé mais muet » : reprise automatique du son (▶, clavier, on/off) + avertissement « Réactiver le son » | ✅ confirmé par l'étudiante dans Safari |
| **Enregistrement** de la sortie du studio (2 min max) : écoute, titre, Télécharger (.wav), Ajouter à la bibliothèque | ✅ testé (WAV valide, envoi OK) |
| Enregistrement aussi dans le **catalogue** (même panneau partagé `recording-panel`) | ✅ testé (effet + instrument) |
| Écoute de l'enregistrement : la musique se met en pause et reprend après (et inversement), studio + catalogue | ✅ testé |
| **Boutons des objets réglables sur la table** (comme le catalogue) : toucher un bouton = régler + faire sonner (allume le studio si besoin), attraper ailleurs = déplacer (2026-12-15, commité) | ✅ testé |
| **Correctif plateau muet (Safari)** : 1re piste choisie d'office, piste lancée pendant le geste quand on touche un effet (même studio éteint), message si aucune piste (2026-12-15, commité) | ✅ Chrome, ✅ Safari (après réouverture de l'app) |
| **Reprise du son à chaque geste (Safari)** : `WamAudioService` relance le contexte audio sur clic / touche / ▶ partout (catalogue compris) (2026-12-15, commité) | ✅ Chrome, ✅ Safari |
| **Métronome dans le Studio** : tempo 40–220 (−/+, curseur, Taper le tempo), mesure 2/3/4/6, voyants, volume du clic, clics programmés sur l'horloge audio, option « entendu dans l'enregistrement », pause automatique pendant l'écoute de l'enregistrement (2026-12-15, commité) | ✅ testé |
| Idées suivantes : sauvegarder plusieurs tables, mémoriser les réglages des objets ; signaler à Nesrine le bug `[src]` de `audio-player` | ⬜ |

### TP1 — Authentification et profil
| Élément | État |
|---|---|
| Mission 1 (inscription, connexion, JWT, `currentUser`, déconnexion, profil, 401) | ✅ fait (commit `mission1`) |
| Afficher/masquer le mot de passe, indicateur de force | ✅ fait |
| Retour visuel sur l'enregistrement du profil | ✅ fait |
| Mission 0 : schéma annoté du flux « Se connecter » | ✅ `EXPLICATIONS_TP1_TP2.md` |
| Capture Network d'une requête d'authentification | ✅ `captures/tp1-network-login-*.png` (idéalement : version avec le détail Méthode/Statut) |
| Explication Signal vs `localStorage` | ✅ `EXPLICATIONS_TP1_TP2.md` |

### TP2 — Bibliothèque audio (`/tracks`, lien « Bibliothèque »)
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

- `frontend-starter/src/styles.css` : thème sombre complet (variables de couleur, coquille `.shell`/`.sidebar`, `.page-header`, formulaires, boutons, badges) ; `components/app/` : barre latérale.
- `frontend-starter/src/app/shared/services/studio-audio.service.ts` : moteur audio du Studio (chaîne d'effets) ; `shared/utils/studio-chain.ts` : ordre et câbles ; `components/studio-console/`, `components/studio-inspector/`. Enregistrement : `shared/services/audio-recorder.ts` + `components/recording-panel/` (studio et catalogue), encodage `shared/utils/wav.ts`.
- `frontend-starter/src/app/components/studio-page/` : page Studio (étagère + table) ; `components/wam-pad/` : dessin 2D d'un objet réutilisable ; `shared/services/studio-layout.service.ts` + `shared/utils/studio-layout.ts` : disposition de la table.
- `frontend-starter/src/app/components/icon/` : icônes SVG (`<app-icon name="play" />`) ; `src/styles.css` : boutons, select, interrupteurs, badges partagés.
- `frontend-starter/src/app/components/catalogue-page/` : recherche et prévisualisations 2D/3D du catalogue.
- `frontend-starter/src/app/components/wam-studio/` : studio sonore (plugin, piste, réglages) ; `components/midi-keyboard/` : clavier piano.
- `frontend-starter/src/app/components/audio-visualizer/` : forme d'onde Canvas temps réel, branchée sur l'AnalyserNode en sortie du studio sonore.
- `frontend-starter/src/app/components/audio-player/` : lecteur audio personnalisé réutilisé dans le studio sonore et la bibliothèque.
- `frontend-starter/src/app/shared/services/wam-session.service.ts` : réglages du plugin actif + état « bouton touché » (`held`), partagés entre studio, 2D et 3D (fourni par la page catalogue) ; `shared/directives/wam-control.directive.ts` : boutons 2D touchables ; `wam-scene-renderer.ts` : boutons 3D touchables (`WamSceneInteraction`).
- `frontend-starter/src/app/shared/services/wam-audio.service.ts` : AudioContext + chargement des plugins ; `shared/models/wam-plugin.model.ts` ; `shared/utils/midi.ts` et `wam-plugin.ts` (testés).
- `frontend-starter/src/app/shared/models/wam-catalogue.model.ts` et `shared/services/wam-catalogue.service.ts` : validation et chargement via `/api/catalogue`.
- `frontend-starter/src/app/shared/data/pro54-preset.ts` : descripteur Pro54 exporté du fork (scène détaillée, premier élément du catalogue).
- `frontend-starter/src/app/shared/models/wam-gui-scene.model.ts` : types du graphe de scène Pro54.
- `backend/src/app.js` : proxy serveur vers `Nesrine-khbou/3d_wam_editor`, délai maximal et erreurs HTTP explicites.
- `API_CONTRACT.md` : documentation de `GET /catalogue` et des erreurs `502`.
- `frontend-starter/src/app/shared/services/wam-scene-renderer.ts` : scène Babylon.js, géométries arrondies, matériaux PBR, textes de scène et contrôles 3D ; rendu Pro54 vérifié.
- `frontend-starter/src/app/routes.ts` : route publique `/catalogue` (accueil), route `/tracks` protégée par `authGuard`.
- `frontend-starter/src/app/components/tracks-page/` : bibliothèque, upload, lecteur et suppression (lien « Bibliothèque » dans le menu).
- `frontend-starter/src/app/shared/services/track.service.ts` : ancien service audio (`list`, `upload`, `audio`, `remove`), toujours inutilisé par la page principale.
- `frontend-starter/src/app/shared/utils/audio-file.ts` : validation et formatage des fichiers audio.
- `frontend-starter/src/app/shared/utils/password-strength.ts` : force du mot de passe.
- `frontend-starter/src/app/components/login-page/`, `register-page/`, `profile-page/`.

## Décisions

- Mot de passe oublié / changement de mot de passe : abandonné (backend à modifier).
- TP1/TP2 commités (`7354615`), catalogue WAM du binôme commité (`7962309`), les deux sont intégrés sur `main`.
- Le fork Nesrine est maintenant la source de `GET /api/catalogue`. Pro54 reste une donnée locale tant que le fork ne publie pas son export dans `examples.json`.
- Bibliothèque TP2 remise et **gardée** (2026-10-19, décision de l'étudiante, commitée) : route `/tracks` (connexion requise) + lien « Bibliothèque » dans le menu, à côté du Catalogue. Prévenir Nesrine. À garder : le TP3 en a besoin (suppression, progression de l'upload, tests de `TrackService`). Vérifié dans les sujets : la bibliothèque est demandée (TP1 l.29, tout le TP2, TP3 « sans casser les TP1 et TP2 ») ; le catalogue WAM n'apparaît dans aucun sujet (TP1 à TP3).
