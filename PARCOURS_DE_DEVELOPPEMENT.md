# Parcours de développement

Guitar Practice Cloud a commencé comme un projet de TP. Il a ensuite évolué
pour proposer un catalogue de sons et un studio musical.

## Les grandes étapes

### Début : les bases de l’application

Les premiers travaux ont ajouté l’inscription, la connexion, le profil et une
bibliothèque pour téléverser et écouter des pistes audio. Le frontend a été
relié au serveur et à MongoDB Atlas.

### Octobre : le catalogue d’instruments

Un catalogue WAM a été ajouté. Les instruments et effets sont visibles en 2D
et en 3D, et leurs commandes peuvent agir sur le son. Le navigateur récupère
les données du catalogue par l’API du projet.

### Novembre : le son et le studio

Les plugins audio, le clavier MIDI et les commandes des instruments ont été
intégrés. Une page Studio permet de placer les objets et de les relier pour
créer une chaîne sonore.

### Décembre : les outils du Studio

Le Studio a reçu l’enregistrement audio, la visualisation du son et un
métronome. Des améliorations ont aussi rendu le son plus fiable dans Safari.

### Déploiement

Le frontend est préparé pour GitHub Pages. L’API doit être hébergée séparément
et reliée à MongoDB Atlas. Sur l’offre gratuite Render, les fichiers audio
peuvent disparaître lors d’un redémarrage; l’API nettoie alors leurs entrées
de la bibliothèque.

## Problèmes rencontrés

- Au début, le serveur ne se connectait pas toujours à MongoDB Atlas. Il a
  fallu vérifier sa configuration et l’accès réseau.
- L’ajout du catalogue a d’abord masqué la bibliothèque audio. La navigation
  vers cette bibliothèque a été rétablie.
- Les données du catalogue viennent d’un dépôt distant. Le backend a été
  utilisé pour les récupérer et renvoyer des erreurs claires en cas de panne.
- Safari pouvait mettre le son en pause sans arrêter le lecteur. Le projet
  réactive maintenant le son après une action de l’utilisateur.
- Sur un hébergement gratuit, les fichiers audio ne sont pas forcément
  conservés. L’application retire de la liste les pistes dont le fichier a
  disparu.

## Résultat

Le projet réunit une bibliothèque audio, un catalogue sonore en 2D/3D et un
studio pour essayer instruments, effets et pistes. Il met en pratique les
principales étapes d’une application web complète.
