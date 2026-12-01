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
