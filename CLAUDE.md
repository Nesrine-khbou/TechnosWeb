# Guitar Practice Cloud — instructions racine

Les règles de code sont dans `frontend-starter/CLAUDE.md` (→ `AGENTS.md`, `best-practices.md`) et `backend/CLAUDE.md`. Elles restent prioritaires.

## Consignes de l'étudiante

- Répondre en français, avec des explications simples et détaillées.
- **Ne pas modifier `backend/`** sauf demande explicite.
- Ne jamais écrire l'URI MongoDB, un mot de passe ou un JWT dans un fichier versionné, un log ou une réponse.
- Après chaque changement : `npm run build` (et `npx vitest run src/app/shared/utils/`) dans `frontend-starter/`.
- **Après chaque changement ou action notable (pas seulement en fin de session), mettre à jour tout de suite « Historique des sessions » ci-dessous et `HANDOFF.md`, pour qu'ils soient toujours à jour.**

## Historique des sessions

### 2026-12-15

**Récupération du travail de Nesrine (`git pull --ff-only`)**
- 4 commits intégrés sans conflit (`8dab07c` synthé Pro54 dans le catalogue, `8a2c41c` résolution de conflit, `102f841` visualiseur audio, `1e728ec` « add pybass ») : voir l'entrée 2026-11-30 plus bas.
- Aucune nouvelle dépendance npm ; le backend récupère maintenant le catalogue depuis le fork `Nesrine-khbou/3d_wam_editor` → **redémarrer le backend** pour en profiter.
- Vérifications : `tsc` OK, build OK, 36 tests Vitest utils OK, 4 tests backend OK.

**Son et chaîne d'effets dans la page Studio**
- Principe (pedalboard) : piste de la bibliothèque + instruments → bus des sources → effets **de gauche à droite** (centre de l'objet) → volume → sortie. Chaque effet traite le son déjà transformé par le précédent ; déplacer un effet change l'ordre.
- `shared/utils/studio-chain.ts` + spec (4 tests) : `signalChain` (sources / effets triés), `cablePath`, `chainCables` (prise « Entrée » au bord gauche, « Sortie » au bord droit).
- `shared/services/studio-audio.service.ts` (fourni par la page Studio) : allumage au clic, une boîte audio par objet (effet : entrée → plugin/wet + dry → sortie, éteint ou en chargement = son inchangé ; instrument : plugin → gain on/off → bus), recâblage à chaque changement d'ordre, réglages par objet, notes MIDI envoyées à tous les instruments allumés, `AnalyserNode` en sortie.
- `StudioItem.enabled` (on/off) ajouté et sauvegardé ; ancien `localStorage` relu avec `enabled: true` par défaut.
- Composants : `studio-console` (Allumer/Éteindre, piste d'entrée avec le lecteur de Nesrine, volume, visualiseur de Nesrine sur la sortie, clavier si instruments) et `studio-inspector` (on/off, position dans la chaîne, curseurs du plugin, valeurs par défaut).
- Table : câbles SVG (tirets violets animés quand le son est allumé), voyant par objet (chargement / prêt / erreur / éteint), numéro de l'effet dans la chaîne, objet éteint grisé. Synchronisation audio seulement sur ajout/retrait/on-off/ordre (pas à chaque pixel).
- Bug trouvé dans `audio-player` (Nesrine, non modifié) : `[src]="src() || null"` donne l'adresse « null » sans piste → erreur « Lecture du média impossible ». Contourné dans la console (lecteur affiché seulement avec une piste) ; à corriger chez elle avec `[attr.src]`.
- Vérifications : `tsc` OK, build OK, 40 tests OK. Test Chrome (compte démo, Big Muff + KVerb + Synth 101) : 3 plugins prêts, 4 câbles animés ; Big Muff éteint/rallumé et Drive au minimum changent le niveau de sortie (0,082 → 0,038) ; KVerb glissé à gauche → ordre « 1 KVerb, 2 Big Muff » ; note du Synth 101 à travers les effets (0,027) ; aucune erreur console.
- Question de l'étudiante : enregistrer le son (catalogue et studio) → pas encore possible ; proposition faite (voir HANDOFF).

**Studio « allumé mais muet » dans Safari (capture de l'étudiante)**
- Cause probable : Safari met l'`AudioContext` en pause (état `interrupted`, propre à Safari, ou `suspended`) ; le lecteur avance mais rien ne sort. `WamAudioService.audioContext()` ne relançait que l'état `suspended`, et rien ne relançait le son après l'allumage.
- Corrections : `audioContext()` relance tout état ≠ `running` ; `StudioAudioService.wake()` (reprise au geste) appelé sur ▶ du lecteur (événement `play`), sur les notes du clavier et sur les on/off ; signal `paused` (écoute de `statechange`) → avertissement jaune « Le navigateur a mis le son en pause » + bouton « Réactiver le son » dans la console.
- Vérifié dans Chrome en simulant la pause (`suspend()`) : avertissement affiché, ▶ et « Réactiver le son » remettent le contexte en `running` et le niveau de sortie remonte. **Non vérifié dans Safari lui-même** (pas pilotable depuis ici) : à confirmer par l'étudiante.
- **Confirmé par l'étudiante : « ça marche »** (Safari).

**Enregistrement du son dans le Studio**
- Capte la sortie finale (après le volume : piste + effets + notes jouées), en stéréo, via un `AudioWorklet` chargé depuis un Blob (`gpc-recorder`, une fois par contexte), relié à la sortie et à un gain nul vers les haut-parleurs pour que le navigateur le fasse tourner.
- Format **WAV PCM 16 bits** (accepté par le backend, aucun changement serveur) : `shared/utils/wav.ts` + spec (6 tests : en-tête, entrelacement, écrêtage, assemblage des morceaux, limite, durée).
- Limite : 2 min (≈ 23 Mo à 48 kHz stéréo, sous les 25 Mo de l'API), arrêt automatique ; compteur « 0:03 / 2:00 » et voyant rouge clignotant.
- Console : ● Enregistrer (lance aussi la piste choisie si elle est en pause), ■ Arrêter, écoute avec le lecteur de Nesrine, titre modifiable, **Télécharger (.wav)**, **Ajouter à la bibliothèque** (`TrackService.upload` + progression, validation `validateAudioFile`), Supprimer. Après ajout, la liste des pistes d'entrée est rechargée : l'enregistrement peut repasser dans d'autres effets.
- Icônes `record`, `stop`, `download` (pleines pour record/stop).
- Vérifications : `tsc` OK, build OK, 46 tests OK. Test Chrome : 3,5 s enregistrées → WAV valide (RIFF/WAVE, 2 canaux, 48 kHz, 0,63 Mo, niveau 0,078) ; envoi → piste `audio/wav` présente dans l'API et proposée en entrée ; pistes de test supprimées ensuite (une première piste « Studio 15/12/2026 12:31 », créée par une erreur du script de test, a été supprimée via l'API).

**Enregistrement aussi dans le catalogue (code partagé avec le Studio)**
- L'enregistrement est sorti du moteur du studio en deux pièces réutilisables :
  - `shared/services/audio-recorder.ts` (`AudioRecorder`) : enregistre n'importe quel nœud audio (AudioWorklet `gpc-recorder` + WAV), signaux `recording` / `seconds` / `limit`, `start(source)` → WAV, `stop()`.
  - `components/recording-panel/` : ● Enregistrer / ■ Arrêter, compteur, écoute, titre, Télécharger (.wav), Ajouter à la bibliothèque, Supprimer ; entrées `source`, `namePrefix`, `disabledHint` ; sorties `started`, `saved` ; s'arrête seul si `source` devient `null` (son coupé).
- Studio : `studio-console` utilise le panneau (`source` = `engine.analyser()`, préfixe « Studio ») ; code d'enregistrement retiré de `studio-audio.service.ts` et de la console.
- Catalogue (fichiers de Nesrine, ajouts minimes) : `<app-recording-panel>` dans `wam-studio.html` sous « Signal de sortie », `source` = son `analyser()` (sortie entendue), préfixe = nom de l'objet ; `onRecordingStarted()` lance la piste pour un effet (`startPlayback()`).
- Vérifications : `tsc` OK, build OK, 46 tests OK. Chrome : catalogue Big Muff (piste lancée par l'enregistrement, WAV 3,3 s), Synth 101 joué pendant l'enregistrement (WAV 1,5 s, niveau 0,16), envoi bibliothèque OK ; studio inchangé (WAV 3,2 s, envoi, piste reproposée en entrée). Pistes de test supprimées : la bibliothèque démo garde ses 5 pistes (une piste oubliée par une erreur du script de test a été supprimée via l'API).
- Erreur « Lecture du média impossible » toujours visible dans le catalogue : bug existant du lecteur de Nesrine (`[src]="src() || null"`), sans lien avec l'enregistrement.

**Régler le son directement sur les objets de la table du Studio (comme dans le catalogue)**
- Demande : « gérer le son du studio directement dans le plateau, jouer avec le son sur les éléments choisis ».
- `shared/services/wam-control-host.ts` : classe abstraite `WamControlHost` (parameters, positions, setPosition, press, release). `WamSessionService` (catalogue) l'étend, sans changement de comportement.
- Directive `appWamControl` : nouvelle entrée `appWamControlHost` (sinon l'hôte injecté, sinon `WamSessionService`) ; `stopPropagation` sur toucher / molette / flèches pour que régler un bouton ne déplace pas l'objet de la table.
- `wam-pad` : entrée `host` → boutons touchables + styles (halo violet, bouton qui tourne, curseurs qui glissent).
- `StudioPageComponent.controlHost(id)` (un hôte par objet, mis en cache) : réglages lus dans `engine.states()`, `setPosition` → `engine.setParameter`, toucher → sélection de l'objet + allumage du studio s'il est éteint + `engine.pressItem(id)`.
- `StudioAudioService.pressItem/releaseItem` : instrument → note Do4 rejouée toutes les 450 ms tant que le doigt est posé (seulement sur cet instrument), effet → lance la piste de la console si elle est en pause ; si le plugin charge encore, le son démarre dès qu'il est prêt.
- Règle sur la table : toucher un **bouton** = régler le son ; attraper l'objet **ailleurs** = le déplacer (texte d'aide de la barre d'outils mis à jour).
- Vérifications : `tsc` OK, build OK, 46 tests OK. Chrome (souris réelle, studio éteint au départ) : Synth 101 « filterFreq » touché → studio allumé, note tenue (0,017), glissé → 0,119 et bouton tourné, relâché → 0, objet immobile ; Big Muff « Drive » touché → piste lancée, glissé → Drive 1 → −3 ; objet attrapé hors des boutons → déplacé ; catalogue toujours OK (0,29).

**Plateau du Studio muet (retour de l'étudiante : « je n'entends pas le son, comme la dernière fois »)**
- Causes trouvées : (1) aucune piste choisie au départ dans la console → toucher un effet ne faisait aucun son, sans message ; (2) studio éteint → la piste n'était lancée qu'après le chargement du plugin, donc hors du geste : Safari refuse alors `play()` (Chrome l'accepte). Le test automatique ne le voyait pas car Chrome était lancé avec `--autoplay-policy=no-user-gesture-required`.
- Corrections : `pressItem(id, kind)` lance la piste **pendant le geste** pour un effet (sans attendre le plugin ; pendant le chargement le son passe sans effet) ; `releaseItem()` réveille aussi le son (`wake`) ; la console choisit d'office la 1re piste de la bibliothèque ; signal `missingTrack` → message « Choisissez une piste » si aucune piste.
- Vérifications : `tsc` OK, build OK, 46 tests OK ; test Chrome **sans** l'option d'autoplay : Synth 101 (0,25 tenu, 0 relâché), Big Muff avec piste choisie toute seule (Drive 1 → −3), cas « studio éteint + effet touché » → piste lancée immédiatement (niveau 0,034 après chargement), catalogue OK. **Safari non pilotable d'ici** (« Autoriser l'automatisation à distance » désactivé) : à confirmer par l'étudiante.

**Studio allumé mais muet dans Safari, alors que l'enregistrement contient le son**
- Constat de l'étudiante : son inaudible pendant l'enregistrement, mais l'enregistrement réécouté contient bien le son. Le graphe audio fonctionne (l'enregistreur est branché au même endroit que les haut-parleurs) : c'est la liaison sortie → haut-parleurs de Safari qui est perdue. Aucun code ne coupe cette sortie (vérifié).
- Cause probable : `AudioContext` de Safari resté sur une ancienne sortie audio (changement d'écouteurs/haut-parleurs ou longue session).
- **Résolu en rouvrant l'application** (confirmé par l'étudiante). Aucun changement de code. Si cela revient souvent : faire passer la sortie du studio par une balise `<audio>` (`MediaStreamAudioDestinationNode`), chemin qui marche déjà pour l'écoute de l'enregistrement.

**Métronome dans le Studio** (idée choisie parmi les propositions ; l'accordeur écarté faute de pouvoir le vérifier sans guitare)
- `shared/utils/metronome.ts` + spec (7 tests) : `clampBpm` (40–220), `beatDuration`, `isAccent` (1er temps), `tapTempo` / `recentTaps` (« Taper le tempo », série remise à zéro après 2 s, 8 tapes max).
- `shared/services/metronome.ts` (`Metronome`) : clics programmés **à l'avance sur l'horloge audio** (`currentTime`, 0,12 s d'avance, vérification toutes les 25 ms) au lieu d'un `setInterval` qui dérive ; clic carré court (1 760 Hz accentué / 1 100 Hz) ; signaux `running` et `beat` (voyant allumé quand le clic est réellement joué) ; nouveau tempo appliqué au clic suivant ; reprise sans rattrapage après l'arrière-plan.
- `StudioAudioService.metronomeTarget(inRecording)` : sortie du studio (après effets et volume, donc dans l'enregistrement) ou directement les haut-parleurs ; les clics ne passent jamais dans les effets.
- `components/studio-metronome/` dans la console (3e bloc à côté de « Entrée » et « Sortie ») : BPM −/+ et curseur, voyants (1er temps jaune), Démarrer/Arrêter (allume le studio si besoin), Taper le tempo, mesure 2/3/4/6 temps, volume du clic, interrupteur « Entendu dans l'enregistrement » (décoché par défaut). S'arrête quand le studio s'éteint. Icône `metronome`.
- Vérifications : `tsc` OK, build OK, 53 tests OK. Chrome (sans option d'autoplay) : Démarrer allume le studio ; 120 BPM → écarts entre clics 0,5000 s exactement (min = max) ; accent tous les 4 temps puis tous les 3 ; voyants 0–3 vus ; 4 tapes à ~400 ms → 147 BPM (délai du script) ; WAV case décochée 0,011 (piste seule) / cochée 0,085 (piste + clics) ; Arrêter et Éteindre le studio arrêtent le métronome ; aucune erreur. Capture relue.

**Écoute de l'enregistrement : le métronome se met aussi en pause**
- Demande : pendant l'écoute de l'enregistrement, musique **et** métronome en pause, pour n'entendre que l'enregistrement.
- `recording-panel` : nouvelle sortie `listening` (vrai pendant l'écoute), émise à côté de la pause/reprise des balises `<audio>` existante (catalogue inchangé).
- `studio-console` : signal `listening` → entrée `hold` de `app-studio-metronome` ; le métronome s'arrête pendant l'écoute et repart à la fin s'il tournait ; Démarrer/Arrêter pendant l'écoute annule la reprise automatique.
- Vérifications : `tsc` OK, build OK, 53 tests OK. Chrome : écoute → musique en pause (2,9 s) + métronome arrêté (0 clic) ; pause de l'écoute → musique reprise à 2,9 s + métronome reparti ; fin de l'écoute → idem ; métronome arrêté à la main pendant l'écoute → ne repart pas ; aucune erreur.

**Commit et push** : métronome du Studio + pause pendant l'écoute de l'enregistrement (confirmé par l'étudiante : « ça marche »), après `git fetch` (rien de nouveau chez Nesrine) et vérification des secrets.

**Catalogue muet dans Safari (capture de l'étudiante : piste en lecture, formes d'onde, aucun son)**
- Cause : le correctif Safari du 15/12 (reprise du son au geste) n'existait que dans le Studio. Dans le catalogue, si Safari met l'`AudioContext` en pause (« interrupted » : autre onglet, fenêtre cachée…), rien ne le relance : la piste avance mais on n'entend rien.
- Correction centrale dans `WamAudioService` : à la création du contexte, écoute (phase de capture, sur `document`) de `pointerdown`, `pointerup`, `keydown`, `touchend` et `play` → `resume()` si le contexte n'est pas `running`. Vaut pour toute l'appli (catalogue et studio).
- Vérifications : `tsc` OK, build OK, 46 tests OK ; Chrome (sans option d'autoplay), catalogue Big Muff avec piste : pause simulée (`suspend`) → un simple clic dans la page remet le contexte en `running` ; même chose avec ⏸/▶ du lecteur ; aucune erreur. **Confirmé par l'étudiante dans Safari : « ça marche ».** Commité et poussé (après `git fetch` : rien de nouveau chez Nesrine ; aucun secret). Si le son reste muet alors que le contexte tourne : rouvrir l'application (sortie audio perdue, voir plus haut).

**Commit et push** : boutons des objets réglables sur la table du Studio + correctif « plateau muet » (piste choisie d'office, lancée pendant le geste), après `git fetch` (rien de nouveau chez Nesrine) et vérification des secrets.

**Commit et push** : chaîne d'effets du Studio, correctif Safari, enregistrement (studio + catalogue) et écoute exclusive, après `git fetch` (rien de nouveau chez Nesrine), vérification des secrets, build et tests.

**Un seul son à la fois : musique ou écoute de l'enregistrement**
- Demande : arrêter l'enregistrement laisse la musique continuer, mais écouter l'enregistrement doit couper/mettre en pause la musique.
- `recording-panel` (studio et catalogue, aucun fichier de Nesrine modifié) : effet sur `playing()` du lecteur d'écoute → met en pause les autres `<audio>/<video>` en lecture de la page et les mémorise ; à la pause / fin / suppression de l'écoute, les relance là où ils étaient. Écouteur `play` (phase de capture) sur le document : relancer la musique pendant l'écoute met l'écoute en pause (sans double reprise).
- Vérifié dans Chrome (studio et catalogue Big Muff) : après ■ la musique continue ; ▶ enregistrement → musique en pause (4,0 s) ; pause de l'écoute → musique reprend à 4,0 s ; ▶ musique pendant l'écoute → écoute en pause ; fin de l'enregistrement → musique relancée seule. Build OK, 46 tests OK.

### 2026-11-30

**Catalogue basé sur le fork Nesrine et ajout de Pro54**
- La source distante du catalogue est passée de `Jempasam/3d_wam_editor` à `Nesrine-khbou/3d_wam_editor` ; l’endpoint public reste `GET /api/catalogue`.
- Le JSON du fork ne contient pas encore Pro54 : son export `Pro54Example` (`src/examples/pro54.ts`) est intégré comme descripteur statique local et inséré en première position.
- Le descripteur conserve la scène (matériaux, graphe de nœuds, coordonnées et extension clavier) ; Pro54 reste le premier élément et est classé comme instrument grâce à son entrée MIDI.
- `midi_input_control` est prioritaire sur `input_control` pour classer les instruments hybrides comme Pro54.
- Retour de l’étudiante : la représentation 3D n’était pas correcte. Correction du renderer : vraies formes arrondies, matériaux PBR (métal, rugosité, alpha et faces), textures de texte adaptées aux dimensions, affichage 7 segments et caméra moins plongeante avec cadrage élargi.
- Vérification visuelle sur l’instance locale : l’instrument complet tient dans le cadre ; on distingue le châssis arrondi, les panneaux, les commandes et le clavier. Pro54 reste premier dans la liste.
- Vérifications après correction : `npm run build` OK, `npx vitest run src/app/shared/utils/` OK (30 tests). Une instance déjà présente occupait le port 4200 ; l’aperçu final a été validé sur le port 4301.
### 2026-12-01

**Commit et push de la page Studio**
- Les travaux du 17/11 jusqu'à la refonte avaient déjà été commités par l'étudiante (`77346fb` son des objets, `cb5249b` interface). Restait la page Studio (table de studio + ombres Safari).
- Avant le commit : `git fetch` (rien de nouveau chez Nesrine), aucun secret dans le diff, espace manquante corrigée dans `icon.ts` (`desk:`), build + tests relancés.
- Travail interrompu à la demande de l'étudiante (aucun fichier créé) : **son et chaîne d'effets dans le studio** — idée retenue : signal de gauche à droite sur la table (piste de la bibliothèque et/ou instruments → effets triés par position x → sortie), câbles dessinés, interrupteur on/off par effet, panneau « Inspecteur » avec les réglages de l'objet sélectionné.

**Visualisation sonore dans le studio sonore**
- Ajout d'une forme d'onde temps réel, sobre et assortie au thème sombre/violet, dans le panneau du studio sonore quand un plugin est actif.
- Le signal est mesuré à la sortie commune du graphe audio (instruments et effets, son direct et traité) via `AnalyserNode` ; l'animation Canvas tourne hors de la détection Angular et est arrêtée à la destruction du composant.
- Amélioration de lisibilité : zone plus haute, échelle adaptative pour les signaux faibles, remplissage translucide et repères de grille subtils.
- Vérifications après amélioration : `npm run build` OK, 36 tests Vitest utils OK ; dans Chrome, la forme d'onde du Pro54 varie sur environ 115 px d'une zone de 140 px quand Do3 est tenue.
- Retour utilisateur : réduire la sensibilité de l'échelle, resserrer légèrement sa largeur et harmoniser le lecteur. Gain visuel plafonné à ×3, cible d'amplitude 0,45, seuil de silence relevé ; largeur du visualiseur ramenée à 94 % (plein écran mobile).
- Remplacement des contrôles audio natifs par `components/audio-player/` (lecture/pause, progression, horodatage, volume et sourdine), réutilisé dans le studio sonore et la bibliothèque.
- Vérifications finales : build OK, 36 tests Vitest utils OK ; Chrome avec Pro54 Do3 tenu : signal sur ~67 px d'une zone de 140 px, largeur du visualiseur ~468 px (94 %).
- Ajout d'un bouton Bypass pour les effets : bascule douce entre le signal traité et le signal original, avec état visible ; les instruments MIDI n'ont pas de signal d'entrée original à bypasser. Build + 36 tests OK ; dans Chrome, l'état du bouton et son `aria-pressed` changent correctement. Comparaison sonore non vérifiée faute de piste chargée sur la session non connectée.
- Retour de l'étudiante : le choix du son original doit rester clairement cliquable et les deux versions doivent être visibles en même temps. Remplacement du bouton unique par deux contrôles indépendants et deux visualiseurs branchés avant/après plugin ; colonnes côte à côte sur grand écran, empilées sur mobile ; un seul chemin audible à la fois. Les deux formes d'onde utilisent la même échelle pour ne pas masquer les différences de niveau. Chaque bouton démarre la piste si elle est en pause et change de signal sans la resynchroniser. Build OK, 36 tests utils OK ; Chrome confirme les deux cartes et le changement de sélection dans les deux sens. Écoute A/B avec une piste non vérifiée faute de connexion et de piste chargée.
- Retour : l'interface sonore est trop violette et les formes d'onde restent trop sensibles. Couleurs bleues pour le signal original, les curseurs et le lecteur ; violet traité désaturé et plus discret. Échelle adaptative réduite (cible 0,32, gain max ×2), échelle commune A/B ramenée à ×1, halo atténué. Build OK, 36 tests utils OK ; palette et disposition vérifiées dans Chrome. Amplitude réelle non mesurée faute de piste chargée.

### 2026-11-17

**Objets du catalogue touchables (2D et 3D) qui produisent le son**
- Demande : « toucher un bouton de l'objet doit produire le son, sinon à quoi sert la 3D ».
- Première version (fin de la session du 19/10, non documentée alors) : boutons 2D/3D réglables par glissement, mais seulement après « Activer le son », et sans produire de son par eux-mêmes → l'étudiante a constaté que « ça ne marchait pas ».
- Correction :
  - `WamSessionService` (fourni par `CataloguePageComponent`) : réglages du plugin actif + signal `held` (bouton de l'objet maintenu).
  - Directive `appWamControl` (2D) et `WamSceneInteraction.press/release` (3D) : boutons ayant un `Target` touchables dès le départ ; glissement haut/bas (molette, flèches, Entrée/Espace en 2D) ; boutons qui tournent selon la valeur (trait sombre sur les boutons 3D).
  - `wam-studio` réagit à `held` : charge le plugin si besoin ; effet → lance la piste (1re de la bibliothèque si aucune, `autoplay`) ; instrument → note Do4 rejouée toutes les 450 ms tant que le bouton est tenu (marimba / Synth 101 sans sustain s'éteignent sinon), coupée au relâchement.
  - 3D : `import '@babylonjs/core/Culling/ray'` obligatoire pour `scene.pick()` ; curseur via `scene.defaultCursor` (Babylon écrase `canvas.style.cursor`).
- Vérifications : `tsc` OK, build OK, 28 tests Vitest OK. Test Chrome headless avec souris réelle, sans cliquer « Activer le son » : Big Muff 2D (piste lancée, Drive ↑ → niveau 0,008 → 0,28), Synth 101 3D (0,37 tenu, 0,72 en tournant, 0 relâché), Marimba 2D (0,025).

**Interface plus professionnelle (toutes les pages)**
- Composant `components/icon/` (icônes SVG en trait) : remplace tous les émojis (œil du mot de passe, 🗑, ▶, 🎛️, 🔊…).
- `styles.css` : variantes de boutons (`btn-secondary`, `btn-ghost`, `btn-danger`, `icon-button`, `btn-sm`), `select` stylé, bouton « Choisir un fichier » stylé, interrupteur `label.toggle`, badges (`badge-effect/instrument/success/neutral`), bandeau `.hero` plus compact.
- En-tête : bug corrigé (logo au-dessus du nom à cause de `header > div { display: grid }` dans `app.css`) ; nom « Guitar Practice Cloud » + logo note de musique ; page active soulignée (`routerLinkActive` + `aria-current`) ; titre d'onglet mis à jour.
- Catalogue : compteurs « 28 effets / 13 instruments », filtre Tous / Effets / Instruments, badge de type dans la liste, noms courts sous les boutons (« Drive » au lieu de « /BigMuff/Drive »), message d'aide avec icône.
- Studio : pastille d'état (Son actif / Chargement / Son coupé), icônes de sections, interrupteur « Effet activé », boutons secondaires.
- Bibliothèque : couleurs vertes remplacées par le thème terre cuite, cartes épurées (nom de fichier seulement s'il diffère du titre, date sur une ligne), boutons icônes lecture/suppression, pagination avec chevrons, état vide.
- Connexion / inscription : sous-titres.
- Vérifications : build OK, 28 tests OK, captures desktop + mobile (390 px) relues, test du son au toucher relancé (identique).
- Retour de l'étudiante : « je ne vois pas de grands changements » → refonte complète ci-dessous.

**Refonte complète : thème « studio sombre » (choix de l'étudiante parmi 3 propositions)**
- `styles.css` réécrit : palette sombre (`--bg #0b0d12`, surfaces `#12151c`/`#181c25`/`#20252f`, accent violet `#8b5cf6`), police Inter (Google Fonts dans `index.html`). Les anciens noms de variables (`--ink`, `--paper`, `--line`, `--accent-pale`, `--navy`…) sont redirigés vers la nouvelle palette.
- Coquille : barre latérale à gauche (`.shell`, `.sidebar`) avec logo dégradé, liens à icônes, page active marquée, utilisateur connecté (avatar à initiales, nom, email) + Déconnexion en bas ; en dessous de 900 px elle devient une barre du haut (`grid-template-rows: auto 1fr`, sinon la barre s'étirait).
- `AppComponent` charge le profil au démarrage si un token existe (pour afficher le nom).
- Grands bandeaux `.hero` remplacés par des en-têtes de page (`.page-header`, surtitre, sous-titre, pastilles de statistiques).
- Catalogue : liste d'objets défilante avec filtre, scène 2D sur fond sombre (halo + trame de points), boutons de l'objet en surbrillance violette, sélecteur 2D/3D à icônes ; fond de la scène 3D Babylon passé en sombre (`clearColor`).
- Studio et clavier : panneaux sombres, touches actives violettes lumineuses.
- Bibliothèque : pistes en liste façon playlist (ligne en cours surlignée), zone de dépôt de fichier en pointillés.
- Connexion / inscription : carte centrée avec logo ; Profil : avatar, badge « Membre depuis », formulaire.
- Vérifications : `tsc` OK, build OK, 28 tests OK, captures desktop + mobile relues, test du son au toucher identique (Big Muff 0,27, Synth 101 3D 0,41 → 0,69, Marimba 0,03).
- L'étudiante valide la refonte : « on garde comme ça ».

**Nouvelle page Studio (`/studio`) : table de studio** — consigne : ne rien changer à l'existant
- Lien « Studio » dans la barre latérale sous Catalogue ; route publique chargée à la demande.
- Étagère « Matériel » à gauche : objets du catalogue (recherche, filtre Tous/Effets/Instruments), glisser-déposer vers la table ou bouton « + ».
- Table en bois sombre (repère fixe 1600 × 1000 unités, affichée en % ; ratio 16/10) : déplacer à la souris, grille magnétique (25 unités, activable), barre d'outils de l'objet sélectionné (taille 50 %–200 %, pivoter ±15°, premier plan, retirer), « Vider la table » (confirmation), clavier (flèches, Maj+flèches, R / Maj+R, +/−, Suppr).
- Disposition sauvegardée dans le navigateur (`localStorage`, clé `gpc_studio_layout`, lecture tolérante aux données abîmées).
- Nouveaux fichiers : `components/studio-page/`, `components/wam-pad/` (dessin 2D d'un objet, copie du rendu du catalogue avec identifiants SVG uniques par objet, sinon plusieurs objets mélangent leurs dégradés), `shared/utils/wam-draw.ts` (fonctions de dessin copiées), `shared/utils/studio-layout.ts` + spec (6 tests), `shared/services/studio-layout.service.ts`. Fichiers existants touchés : seulement `routes.ts`, `app.html` (lien) et `icon.ts` (icônes desk, rotate). Catalogue non modifié.
- Vérifications : `tsc` OK, build OK, 34 tests OK ; test Chrome : « + », glisser-déposer, déplacement souris, taille ×1,5, rotation 15°, premier plan, flèches, disposition retrouvée après rechargement.
- Ombres des objets : `filter: drop-shadow` laissait des traînées violettes dans **Safari** (capture de l'étudiante) → remplacé par un `box-shadow` en 4 couches douces sur `app-wam-pad` (contour violet net quand l'objet est sélectionné). Icônes de rotation dessinées (`rotate-ccw`, `rotate-cw`).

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

**Sujet libre : studio sonore dans le catalogue (objets WAM qui jouent du son)**
- Chaque préréglage a un `wam_url` = vrai plugin Web Audio Module (39/40 en ligne, Clarinet 404). Le modèle de Nesrine garde maintenant `wam_url`.
- Nouveau composant `wam-studio` sous l'objet : bouton « Activer le son » (le plugin n'est téléchargé qu'au clic), « Couper le son ».
  - Effets (prise INPUT) : choix d'une piste de la bibliothèque (`TrackService.list` + `audio`), lecteur `<audio>`, case « Effet activé » pour comparer avec le son original (graphe dry/wet).
  - Instruments (prise MIDI IN) : composant `midi-keyboard` (17 touches, octave −/+, souris/tactile + touches physiques A W S E D… via `event.code`, lettres adaptées AZERTY via `navigator.keyboard`).
  - Réglages : curseurs reliés aux `Target` des boutons de l'objet (ex. Big Muff → Input/Tone/Drive), sinon tous les paramètres ; volume ; « Valeurs par défaut ».
- `WamAudioService` (un seul AudioContext, `initializeWamHost` de `@webaudiomodules/sdk@0.0.12` ajouté aux dépendances, `import()` dynamique HTTPS).
- Utilitaires testés : `shared/utils/midi.ts`, `shared/utils/wam-plugin.ts` (+ specs) → 26 tests OK. Build OK, `tsc` OK.
- Test réel dans Chrome headless (backend + compte démo) : Big Muff avec une piste → niveau 0.0096 avec effet / 0.0012 sans ; Drive modifie le son ; Synth 101 et Marimba jouent (souris et touche S) ; Clarinet affiche une erreur claire.
- Fichiers de Nesrine touchés (minimes) : `wam-catalogue.model.ts` (`wam_url`), `catalogue-page.ts/.html` (balise `<app-wam-studio>`). Pas de changement d'API ni de backend.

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
