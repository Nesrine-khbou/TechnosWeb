# Guitar Practice Cloud

Guitar Practice Cloud est une application web créée dans le cadre des TP de
technologies web, puis enrichie avec un catalogue de sons et un studio musical.

## Pourquoi ce projet ?

Le but est de mettre en pratique le développement web complet : interface,
serveur, base de données et comptes utilisateurs. L’application permet aussi
d’explorer des instruments et effets, d’organiser des sons et de conserver des
pistes audio.

## Ce qui rend le projet intéressant

- un catalogue d’instruments et d’effets affichés en 2D et en 3D ;
- des sons jouables avec des plugins audio et des commandes MIDI ;
- un studio où l’on assemble des instruments et des effets ;
- une bibliothèque personnelle pour téléverser et écouter des pistes.

Le [parcours de développement](PARCOURS_DE_DEVELOPPEMENT.md) raconte les
grandes étapes et les problèmes rencontrés depuis le début.

## Prérequis

- Node.js 22 ou plus récent ;
- un compte MongoDB Atlas par binôme ;
- Git et un navigateur récent ;
- un éditeur de code.

Consulter [ATLAS_SETUP.md](ATLAS_SETUP.md) pour créer la base de données.

## Démarrer le backend

```bash
cd backend
cp .env.example .env
```

Renseigner dans `.env` l’URI MongoDB Atlas et le secret JWT. Ne jamais publier
ce fichier ni copier un secret dans le code Angular.

```bash
npm install
npm start
```

Le backend écoute normalement sur `http://localhost:3000`.

## Démarrer le frontend

Dans un autre terminal :

```bash
cd frontend-starter
npm install
npm start
```

Ouvrir `http://localhost:4200`. Le compte de démonstration est
`demo@example.com` / `Demo1234!`.

## Déployer l’application complète gratuitement

L’application a besoin de trois services : GitHub Pages pour Angular, Render
pour l’API Node.js et MongoDB Atlas pour les données.

1. Dans **Settings → Pages**, choisir **GitHub Actions** comme source, puis
   pousser les changements sur `main`. Au premier passage, le workflow Pages
   s’arrêtera avec un message explicite parce que l’API n’est pas encore déployée.
2. Sur Render, créer un **Blueprint** à partir de ce dépôt. Le fichier
   [`render.yaml`](render.yaml) configure l’API sur le plan gratuit; Render
   demandera `MONGODB_URI` et générera `JWT_SECRET`. Saisir l’URI Atlas dans le
   tableau de bord Render, jamais dans un fichier versionné. La commande de
   démarrage utilise les variables Render directement, sans lire `backend/.env`.
3. Autoriser la connexion du service Render à la base dans **MongoDB Atlas →
   Network Access**. Utiliser un utilisateur de base dédié et limité à cette
   base. Les adresses sortantes d’un hébergement gratuit peuvent varier; éviter
   d’ouvrir l’accès à toutes les adresses si une plage plus restreinte est
   disponible.
4. Vérifier `https://<nom-du-service>.onrender.com/api/health` : la réponse
   attendue est `{"status":"ok"}`.
5. Dans les paramètres GitHub du dépôt, sous **Settings → Secrets and variables
   → Actions → Variables**, créer `API_BASE_URL` avec l’URL Render seule, par
   exemple `https://gpc-api.onrender.com` (sans `/api` ni barre finale). Depuis
   **Actions**, relancer le workflow Pages avec **Run workflow**.
6. Le site sera alors publié à `https://nesrine-khbou.github.io/TechnosWeb/`.

**Limites du plan gratuit Render :** l’API s’endort après 15 minutes sans
requête et le premier réveil peut prendre environ une minute. Son disque est
éphémère : les fichiers audio téléversés sont perdus après un redémarrage, une
mise en veille ou un redéploiement. Pour garder les audios durablement, il
faudra ensuite un stockage persistant ou un service de stockage d’objets payant.

## Documents de travail

- [SUJET_ETUDIANT_TP1.md](SUJET_ETUDIANT_TP1.md), [SUJET_ETUDIANT_TP2.md](SUJET_ETUDIANT_TP2.md) et [SUJET_ETUDIANT_TP3.md](SUJET_ETUDIANT_TP3.md) : missions des trois séances ;
- [API_CONTRACT.md](API_CONTRACT.md) : endpoints, authentification et formats échangés ;
- [PARCOURS_DE_DEVELOPPEMENT.md](PARCOURS_DE_DEVELOPPEMENT.md) : histoire du projet, en étapes simples ;
- [RAPPORT_IA_MODELE.md](RAPPORT_IA_MODELE.md) : modèle de compte rendu.
- [CONSEILS_POUR_UTIISER_ASSISTANT_AI.md](CONSEILS_POUR_UTIISER_ASSISTANT_AI.md) : utiliser correctement un assistant IA, quel que soit l’outil choisi.

Le backend contient également ses propres consignes pour les assistants :
[`backend/AGENTS.md`](backend/AGENTS.md), [`backend/CLAUDE.md`](backend/CLAUDE.md),
[`backend/GEMINI.md`](backend/GEMINI.md) et
[`backend/best-practices.md`](backend/best-practices.md). Elles couvrent
Node.js, Express, Mongoose, MongoDB, l’authentification, Multer, les uploads,
les logs et les tests.

Les fichiers audio présents dans `frontend-starter/fichiers-audio-de-test/` sont
des fixtures fournies pour les essais. Aucun fichier uploadé, dossier de
dépendances (`node_modules`), fichier `.env` ou identifiant local n’est inclus.
