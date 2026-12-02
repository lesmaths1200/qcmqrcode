# QCM QR

Quiz collectif pour la classe : chaque élève tourne sa pancarte QR (0° = A, 90° = B, 180° = C, 270° = D),
l'enseignant photographie la classe, l'application lit les QR codes et leur orientation.
Cahier des charges complet : voir `docs/cahier_des_charges.md`.

**État : étape 1 (orientation) validée sur iPhone avec 4 pancartes ; étape 2 et V2-06 (scan en direct) implémentées et testées sur images/caméra simulées — pas encore validées en classe réelle.**
Voir `docs/RAPPORT_VALIDATION.md`.

## Fonctions
- Classes : prénoms collés (un par ligne), numéro stable par élève (jamais réattribué), conservés **uniquement dans le navigateur** (IndexedDB).
- Pancartes numérotées à imprimer (QR = `QRQC:n`, sans nom) + liste de correspondance n° ↔ prénom pour l'enseignant.
- Quiz : titre, nombre de questions libre, corrigé A/B/C/D.
- Collecte par question : photo, caméra en direct, **ou téléphone comme caméra déportée** (le PC affiche un QR code d'appairage ; liaison pair-à-pair PeerJS, seuls les numéros et orientations sont transmis ; validation possible depuis le téléphone) (stabilisation sur 3 lectures identiques parmi 5, validation en un geste ou automatique).
- Vérification : élèves non lus, orientation incertaine, doublons (bloquent la validation), QR inconnus et reflets en miroir (ignorés), correction manuelle, absent.
- Classement avec ex æquo, détail par question, masquage des prénoms, plein écran, export CSV (Excel), sauvegarde/restauration JSON.
- Application installable (PWA) et utilisable hors ligne après la première visite.

Pas encore : contenu riche des questions (images, LaTeX), podium, export .xlsx (voir `docs/cahier_des_charges.md`).

## Utiliser
Page web statique (GitHub Pages) : https://lesmaths1200.github.io/qcmqrcode/

En local : `python3 -m http.server 8000` puis http://localhost:8000 (la caméra exige HTTPS ou localhost).

## Liaison PC ↔ téléphone
Utilise PeerJS (WebRTC). Le service public de mise en relation `0.peerjs.com` ne sert qu'à établir la connexion (adresses réseau) ; les échanges passent ensuite directement entre les appareils. Pour s'en passer, héberger un `peer` serveur et enregistrer ses paramètres dans `localStorage["qcmqr-peer"]` (ex. `{"host":"…","port":443,"path":"/","secure":true}`). Peut être bloquée par certains réseaux d'établissement : le mode photo / direct sur un seul appareil reste disponible.

## Confidentialité
Traitement 100 % local, aucune photo envoyée. Les QR ne contiennent qu'un numéro ; aucun prénom dans ce dépôt.

## Tests automatiques
```
cd tests && npm install && npm test   # logique : scores, rangs, ex æquo, stabilisation…
```

## Bibliothèques copiées dans `vendor/` (fonctionnement hors ligne)
- PeerJS 1.5.5 (liaison PC ↔ téléphone, licence MIT)
- jsPDF (PDF des pancartes, licence MIT)
- zxing-wasm 3.1.8 (lecture QR, licence MIT/Apache-2.0)
- qrcode-generator (génération QR, licence MIT)
