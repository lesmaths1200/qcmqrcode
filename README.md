# QCM - QR code

Quiz collectif pour la classe : chaque élève tourne sa pancarte QR (0° = A, 90° = B, 180° = C, 270° = D),
l'enseignant photographie la classe, l'application lit les QR codes et leur orientation.
Cahier des charges complet : voir `docs/cahier_des_charges.md`.

**État : étape 1 (orientation) validée sur iPhone avec 4 pancartes ; étape 2 et V2-06 (scan en direct) implémentées et testées sur images/caméra simulées — pas encore validées en classe réelle.**
Voir `docs/RAPPORT_VALIDATION.md`.

## Fonctions
- Classes : prénoms collés (un par ligne), numéro stable par élève (jamais réattribué), conservés **uniquement dans le navigateur** (IndexedDB).
- Pancartes numérotées à imprimer (QR = `QRQC:n`, sans nom) + liste de correspondance n° ↔ prénom pour l'enseignant.
- Quiz : titre, nombre de questions libre, corrigé A/B/C/D.
- Collecte par question : photo, caméra en direct, **ou téléphone comme caméra déportée** (le PC affiche un QR code d'appairage ; seuls les numéros et orientations sont transmis ; validation possible depuis le téléphone) (stabilisation sur 3 lectures identiques parmi 5 ; validation en un geste ou **automatique par défaut** : quand tous les élèves non absents sont lus, attente minimale de 6 s après l'affichage de la question, réponses stables 2 s, puis compte à rebours annulable de 3 s).
- Vérification : élèves non lus, orientation incertaine, doublons (bloquent la validation), QR inconnus et reflets en miroir (ignorés), correction manuelle, absent.
- Classement avec ex æquo, détail par question, masquage des prénoms, plein écran, export CSV (Excel), sauvegarde/restauration JSON.
- Application installable (PWA) et utilisable hors ligne après la première visite.

Pas encore : contenu riche des questions (images, LaTeX), podium, export .xlsx (voir `docs/cahier_des_charges.md`).

## Utiliser
Page web statique (GitHub Pages) : https://lesmaths1200.github.io/qcmqrcode/

En local : `python3 -m http.server 8000` puis http://localhost:8000 (la caméra exige HTTPS ou localhost).

## Liaison PC ↔ téléphone
Relais MQTT en WebSocket sécurisé (échec constaté du pair-à-pair WebRTC en 5G et sur Wi-Fi). Le PC se connecte en même temps à `mqtt.eclipseprojects.io:443`, `broker.emqx.io:8084` et `broker.hivemq.com:8884` (un relais instable ou bloqué ne gêne pas) ; le téléphone essaie les relais l'un après l'autre jusqu'à ce que le PC réponde. Seuls des numéros de pancartes, des angles et des commandes transitent, sous un identifiant de session aléatoire (~80 bits) ; ni photo, ni prénom. Pour un relais privé : `localStorage["qcmqr-relay"] = ["wss://mon-relais/mqtt"]`.

## Confidentialité
Traitement 100 % local, aucune photo envoyée. Les QR ne contiennent qu'un numéro ; aucun prénom dans ce dépôt.

## Tests automatiques
```
cd tests && npm install && npm test   # logique : scores, rangs, ex æquo, stabilisation…
```

## Bibliothèques copiées dans `vendor/` (fonctionnement hors ligne)
- MQTT.js 5.17 (liaison PC ↔ téléphone, licence MIT)
- jsPDF (PDF des pancartes, licence MIT)
- zxing-wasm 3.1.8 (lecture QR, licence MIT/Apache-2.0)
- qrcode-generator (génération QR, licence MIT)


## Mode « question sur écran » (v18)

- **Contenu des questions** (page du quiz → « Contenu des questions (écran) ») : énoncé, image, réponses A–D, avec aperçu en direct. Formules LaTeX `$x^2$` / `$$\frac{a}{b}$$` (KaTeX, embarqué dans `vendor/katex`, aucun service externe), `**gras**`, `*italique*`.
- **Projection** (dans la session) : « Afficher la question » (plein écran dans la page, Échap pour fermer) ou « Fenêtre de projection » (fenêtre séparée à glisser sur le vidéoprojecteur, synchronisée via BroadcastChannel).
- À la validation d'une question, la bonne réponse est surlignée à l'écran ; la question suivante n'est projetée que sur « ▶ Projeter la question N ».
- Le contenu reste dans le navigateur (IndexedDB, inclus dans la sauvegarde JSON), jamais dans le dépôt. Tout le texte est échappé ; seules les images `data:image/…` sont acceptées.

## Import / export des questions (v19)

Page « Contenu des questions » → « Importer / exporter » : export JSON (complet, images incluses) ou texte (`Q1: …`, `A) …` à `D) …`, `R: C`) ; import par fichier ou par collage, en ajoutant à la suite ou en remplaçant. Le texte collé peut venir d'une génération par IA.
