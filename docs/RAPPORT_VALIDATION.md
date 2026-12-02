# Rapport de validation — étape 1 (orientation)

Date : 1er décembre 2026.

## Résultats obtenus (images synthétiques uniquement)
| Test | Résultat |
|---|---|
| 1 QR généré, rotations 0/90/180/270° et 20/100/200/300° (Node) | orientation physique renvoyée correctement dans tous les cas |
| 25 QR sur une image, rotations aléatoires ±15° (Node et Chrome) | 25/25 détectés, 25/25 réponses correctes, ~20–70 ms |
| Pancarte réelle issue du PDF, 4 tailles × 3 inclinaisons × 4 orientations (48 cas) | 48/48 corrects |

Constat technique : zxing-wasm (ZXing-C++) renvoie `orientation` = rotation réelle du QR dans l'image
(en degrés, sens horaire, après correction par la géométrie des trois repères). Un repère asymétrique
supplémentaire n'est donc **pas nécessaire** dans ces conditions.

## Essais réels (iPhone, pancartes imprimées)
| Essai | Résultat |
|---|---|
| 4 pancartes isolées en A, B, D, C | 4/4 corrects |
| 4 pancartes dans une pièce, toutes en A, paysage | 4/4 corrects |
| 4 pancartes dans une pièce, orientations C, C, A, B, portrait (avec un reflet de pancarte dans un miroir) | 4/4 corrects, reflet non compté |
| Photo d'un écran d'ordinateur (miniature 240×320) | 1/4 lu : pancartes trop petites / écran → non représentatif |

## Étape 2 et V2-06 (tests automatiques)
- 13 tests unitaires (scores, ex æquo, doublons, miroir, CSV, stabilisation) : OK.
- Parcours complet dans Chrome (classe de 5, quiz de 3 questions, photo ×2 + caméra en direct simulée, correction manuelle, absent, classement, rechargement, hors ligne) : OK.
- Validation automatique en direct : déclenchée ~2 s après stabilisation (caméra simulée, 5 pancartes).

## Liaison PC ↔ téléphone
- Essai réel (iPhone, PeerJS/WebRTC) : la caméra du téléphone fonctionne ; la liaison directe échoue en 5G **et** sur le même Wi-Fi (état ICE « checking » puis « disconnected »). WebRTC abandonné.
- Remplacée par un relais MQTT (WebSocket sécurisé). Test automatique avec un relais local : QR d'appairage → lecture → connexion → lectures reçues sur le PC (C, C, C, A, B correct) → validation depuis le téléphone → résultats : OK.
- **Non testé** : les relais publics (inaccessibles depuis l'environnement de développement), un vrai iPhone avec le relais, les réseaux d'établissement.

## Non validé (à faire avec de vraies photos)
- iPhone / iPad en portrait et paysage (orientation EXIF → l'application utilise `imageOrientation: "from-image"`).
- Pancartes imprimées, éclairage de classe, reflets, flou de bougé.
- Distance et perspective réelles ; 20–25 pancartes dans une photo de classe.
- Pancartes tenues à la main par des élèves (inclinaison, doigts qui masquent un coin).

## Protocole conseillé
1. Onglet « Pancartes » : imprimer les n° 1 à 4 (format grand).
2. Onglet « Analyse » : photographier chaque pancarte en A, B, C, D, puis 4 pancartes ensemble.
3. Renseigner la colonne « Réel », ajouter au journal, exporter le CSV et me le transmettre.

Règle de décision : si une orientation est lue **fausse** (et non « incertaine »), le jalon n'est pas validé.
