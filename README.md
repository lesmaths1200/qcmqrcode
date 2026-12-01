# QCM QR

Quiz collectif pour la classe : chaque élève tourne sa pancarte QR (0° = A, 90° = B, 180° = C, 270° = D),
l'enseignant photographie la classe, l'application lit les QR codes et leur orientation.
Cahier des charges complet : voir `docs/cahier_des_charges.md`.

**État : étape 1 (preuve de concept de l'orientation) — voir `docs/RAPPORT_VALIDATION.md`.**
Seules les pancartes (QR = numéro `QRQC:n`, sans nom) et l'analyse de photo existent ; les classes, quiz et classements viendront ensuite.

## Utiliser
Page web statique (GitHub Pages) : https://lesmaths1200.github.io/qcmqrcode/

En local : `python3 -m http.server 8000` puis http://localhost:8000 (la caméra exige HTTPS ou localhost).

## Confidentialité
Traitement 100 % local, aucune photo envoyée. Les QR ne contiennent qu'un numéro ; aucun prénom dans ce dépôt.

## Tests automatiques
```
cd tests && npm install && npm test
```

## Bibliothèques copiées dans `vendor/` (fonctionnement hors ligne)
- zxing-wasm 3.1.8 (lecture QR, licence MIT/Apache-2.0)
- qrcode-generator (génération QR, licence MIT)
