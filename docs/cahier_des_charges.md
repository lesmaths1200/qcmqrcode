# QR Quiz Classe --- Analyse du besoin et cahier des charges

**Version :** 1.2 — contenu riche des questions et réponses ajouté\
**Date :** 30 novembre 2026\
**Statut :** Document de cadrage destiné à une équipe de développement
ou à un agent de programmation (Claude Code, Codex, Cursor, etc.).

------------------------------------------------------------------------

## 1. Résumé du projet

QR Quiz Classe est une application de quiz collectif destinée aux
enseignants. Chaque élève dispose d'une pancarte imprimée portant un QR
code individuel. Pour répondre à une question à choix multiple, l'élève
tourne sa pancarte selon l'orientation correspondant à sa réponse :

  Orientation de la pancarte                         Réponse
  -------------------------------------------------- ---------
  0° --- QR code dans son orientation de référence   A
  90° --- rotation horaire                           B
  180°                                               C
  270° --- rotation antihoraire                      D

L'enseignant prend une photographie de la salle après chaque question.
L'application doit détecter tous les QR codes visibles, identifier les
élèves et déduire leur réponse de l'orientation de chaque code.
L'enseignant vérifie les détections, puis valide la collecte.

À la fin du quiz, l'application calcule les scores (un point par bonne
réponse par défaut), affiche un classement décroissant et permet de
sauvegarder ou d'exporter les résultats.

L'application doit fonctionner sur iPhone, iPad et ordinateur, sans
installation obligatoire depuis un magasin d'applications. La solution
privilégiée est une application web responsive installable (PWA).

## 2. Objectifs

### 2.1 Objectifs principaux

-   Récolter rapidement les réponses de toute une classe à partir d'une
    seule photographie par question.
-   Associer chaque réponse à un élève identifié de manière fiable.
-   Réduire le temps de correction et de saisie pour l'enseignant.
-   Afficher immédiatement les résultats et le classement.
-   Conserver l'historique des quiz et permettre l'export des résultats.

### 2.2 Public cible

-   Enseignants du primaire et du secondaire.
-   Classes d'effectifs variables, avec une cible de référence de 20 à
    25 élèves dans une photographie.
-   Utilisation en salle de classe, avec un enseignant qui photographie
    les pancartes depuis l'avant ou un côté de la salle.

### 2.3 Périmètre de la première version

La première version doit permettre de :

1.  créer et gérer une classe ;
2.  ajouter, modifier et supprimer des élèves ;
3.  générer une pancarte individuelle imprimable par élève ;
4.  créer un quiz et saisir son corrigé ;
5.  prendre une photographie ou importer une image ;
6.  détecter plusieurs QR codes dans une même image ;
7.  identifier les élèves et interpréter l'orientation de leur pancarte
    ;
8.  vérifier et corriger manuellement les détections ;
9.  valider les réponses question par question ;
10. calculer et afficher le classement ;
11. sauvegarder les quiz et leurs résultats localement ;
12. exporter les résultats au format CSV.

La V1 constitue le socle fonctionnel. Les améliorations décrites à la
section 11 définissent la V2. La priorité de développement n'est toutefois
pas de construire immédiatement toutes les fonctionnalités : la preuve
de concept de reconnaissance de l'orientation avec une vraie pancarte
physique est un jalon bloquant, avant tout développement conséquent.

La synchronisation entre appareils, les comptes utilisateurs, le partage
entre enseignants et les statistiques avancées ne sont pas requis pour
la V1 ni pour les premières étapes de la V2, sauf décision ultérieure.

## 3. Parcours utilisateur attendu

### 3.1 Préparation de la classe

1.  L'enseignant ouvre l'application.
2.  Il crée une classe et lui donne un nom.
3.  Il saisit les noms et prénoms des élèves, idéalement par
    copier-coller d'une liste.
4.  L'application attribue à chaque élève un identifiant technique
    stable et unique.
5.  L'enseignant ouvre la rubrique « Pancartes ».
6.  Il génère un PDF imprimable contenant une pancarte par élève.

### 3.2 Préparation du quiz

1.  L'enseignant crée un quiz.
2.  Il saisit son titre.
3.  Il indique les bonnes réponses dans l'ordre : A, B, C ou D.
4.  Le nombre de questions est libre (par exemple 5, 10, 15 ou 20).
5.  L'application affiche le numéro de la question en cours.

### 3.3 Collecte des réponses

Pour chaque question :

1.  Les élèves orientent leur pancarte vers l'enseignant.
2.  L'enseignant prend une photographie avec l'appareil ou importe une
    image.
3.  L'application analyse l'image et détecte les QR codes.
4.  Pour chaque QR code, elle extrait l'identifiant élève et calcule
    l'orientation.
5.  Elle associe une réponse A, B, C ou D à chaque élève reconnu.
6.  Elle affiche les résultats de détection à l'enseignant.
7.  L'enseignant peut corriger une réponse, marquer un élève comme
    absent/non détecté ou ignorer un faux positif.
8.  L'enseignant valide la collecte.
9.  Les réponses validées sont enregistrées pour la question en cours.
10. L'application passe à la question suivante.

La validation doit être explicite : aucune photographie analysée ne doit
modifier définitivement les résultats avant confirmation de
l'enseignant.

### 3.4 Fin du quiz

1.  L'application calcule le score de chaque élève.
2.  Elle affiche le classement par ordre décroissant.
3.  Les égalités sont conservées : deux élèves ayant le même score
    partagent le même rang ou sont présentés ex æquo.
4.  L'enseignant peut consulter le détail des réponses.
5.  Il peut archiver le quiz et exporter les résultats.

## 4. Règles métier

### 4.1 Identification des élèves

-   Chaque élève possède un identifiant unique, indépendant de son nom.
-   Le QR code encode cet identifiant, et non les données personnelles
    directement.
-   Le nom de l'élève est résolu localement à partir de l'identifiant.
-   Un identifiant inconnu doit être signalé comme « QR code inconnu ».
-   Un même élève ne peut avoir qu'une réponse validée par question.
-   Si plusieurs détections du même identifiant apparaissent dans une
    photo, l'application signale un doublon et demande une résolution.
    Elle ne choisit pas silencieusement une réponse.

### 4.2 Interprétation de l'orientation

Convention fonctionnelle :

-   0° = A ;
-   90° horaire = B ;
-   180° = C ;
-   270° horaire (ou 90° antihoraire) = D.

L'orientation doit être calculée à partir de la géométrie réelle du QR
code dans l'image, et non de l'orientation EXIF de la photographie ou de
la seule orientation de l'écran.

**Point technique à valider impérativement :** les bibliothèques de
lecture QR ne renvoient pas toutes les coins dans le même ordre.
Certaines normalisent l'orientation lors du décodage. Le développeur
doit vérifier expérimentalement que l'ordre des coins permet de
retrouver l'orientation physique du QR code. Il faut définir et tester
une méthode stable, documentée et indépendante de l'orientation de la
photo.

Si la géométrie du QR code seul ne permet pas une orientation
suffisamment fiable, adopter une pancarte avec un repère visuel
asymétrique clairement visible (par exemple un triangle ou une encoche
imprimée sur un bord) et détecter ce repère relativement au QR code. Ne
pas livrer une reconnaissance d'orientation non validée.

### 4.3 Calcul des scores

-   Barème par défaut : 1 point par bonne réponse.
-   Une réponse non détectée, absente ou non renseignée vaut 0 point.
-   Une réponse incorrecte vaut 0 point.
-   Une réponse corrigée manuellement est celle qui compte.
-   Le score est recalculé à partir des réponses validées et du corrigé.
-   Le nombre de points maximum est égal au nombre de questions.

### 4.4 Gestion des questions et contenu riche

-   Une question peut contenir du texte mis en forme, une ou plusieurs images, des expressions mathématiques et des formules LaTeX.
-   Les contenus peuvent être mélangés dans un même énoncé : par exemple une consigne textuelle, une image de figure géométrique et une équation en LaTeX.
-   Chacune des quatre propositions A, B, C et D peut elle aussi contenir du texte, une image, une formule ou une combinaison de ces éléments.
-   Les formules doivent être rendues en typographie mathématique lisible, en ligne ou en mode affiché (centré), et non présentées uniquement comme du code source.
-   L'enseignant doit pouvoir saisir directement du LaTeX, avec un aperçu du rendu avant d'enregistrer la question.
-   Les images doivent pouvoir être importées depuis la photothèque ou les fichiers, puis prévisualisées, remplacées ou supprimées.
-   Les images et formules doivent rester lisibles sur iPhone, iPad, ordinateur et en mode vidéoprojecteur.
-   L'affichage des questions ne doit pas être déformé par les différences de taille d'écran ; les images doivent être redimensionnées proportionnellement.
-   Le contenu riche doit être conservé dans les quiz archivés et les sauvegardes/exportations.
-   Le système doit sécuriser le rendu du texte enrichi et ne pas exécuter de HTML ou de script fourni dans un énoncé.

-   Le quiz contient au minimum une question.
-   Chaque bonne réponse est obligatoirement A, B, C ou D.
-   Le nombre de questions n'est pas limité à 5 ou 10.
-   L'enseignant peut revenir sur une question avant de terminer le
    quiz.
-   Toute modification d'une réponse validée doit déclencher le recalcul
    des scores.

## 5. Exigences fonctionnelles détaillées

### EF-01 --- Gestion des classes

-   Créer une classe avec un nom.
-   Ajouter des élèves manuellement ou par collage d'une liste.
-   Importer éventuellement un fichier CSV.
-   Modifier le nom d'un élève.
-   Supprimer un élève avec confirmation.
-   Préserver l'identifiant technique d'un élève lors d'une modification
    de son nom.
-   Empêcher les doublons d'élèves dans une même classe ou proposer leur
    résolution.

### EF-02 --- Génération des pancartes

-   Générer un QR code unique par élève.
-   Le contenu du QR code doit être un identifiant opaque, par exemple
    `QRQC:<identifiant>`.
-   Générer un PDF A4 imprimable.
-   Présenter plusieurs pancartes par page, avec découpe facile.
-   Afficher lisiblement le nom de l'élève.
-   Afficher les quatre orientations et leur correspondance A/B/C/D sur
    la pancarte ou sur une fiche explicative.
-   Ajouter un repère d'orientation asymétrique si nécessaire.
-   Conserver le même QR code pour un élève tant que son identifiant
    n'est pas réinitialisé volontairement.

### EF-03 --- Création et gestion du quiz

-   Saisir un titre.
-   Créer, modifier, dupliquer, supprimer et réordonner les questions.
-   Composer l'énoncé avec un éditeur de contenu riche : texte mis en forme, images importées et formules mathématiques.
-   Autoriser la saisie de formules LaTeX en mode en ligne ou affiché, avec aperçu immédiat du rendu.
-   Permettre d'insérer plusieurs images et formules dans un même énoncé.
-   Composer chacune des propositions A, B, C et D avec les mêmes types de contenus que l'énoncé.
-   Prévoir une prévisualisation fidèle de la question telle qu'elle sera présentée pendant le quiz.
-   Définir le corrigé avec une réponse A/B/C/D par question.
-   Afficher le nombre de questions.
-   Démarrer, mettre en pause, reprendre et terminer un quiz.
-   Afficher clairement la question active.
-   Éviter qu'une question déjà validée soit écrasée accidentellement.

### EF-04 --- Contenu multimédia et mathématique des questions

-   Prendre en charge le texte courant et une mise en forme simple (paragraphes, gras, italique, listes et alignement).
-   Prendre en charge l'insertion d'images JPEG, PNG et WebP dans l'énoncé et dans chacune des propositions.
-   Permettre de redimensionner proportionnellement une image et de lui associer un texte alternatif facultatif.
-   Prendre en charge les formules LaTeX, notamment les fractions, puissances, racines, indices, sommes, produits, systèmes, matrices, fonctions, limites, intégrales, vecteurs et symboles usuels.
-   Prendre en charge les formules en ligne et les formules affichées sur une ligne séparée.
-   Fournir un aperçu rendu de chaque formule dans l'éditeur ; signaler une syntaxe LaTeX invalide sans faire disparaître le reste de la question.
-   Permettre de modifier facilement le code LaTeX d'une formule.
-   Utiliser un moteur de rendu mathématique côté client (par exemple KaTeX ou MathJax), sans transformer les formules en simples images.
-   Préserver les contenus multimédias et LaTeX lors de la sauvegarde locale, de l'archivage et de la restauration JSON.
-   Prévoir une gestion raisonnable du poids des images : compression/redimensionnement à l'import avec conservation d'une qualité suffisante pour les schémas et graphiques.
-   Ne pas dépendre d'un service externe pour afficher les formules ou les images déjà enregistrées.

### EF-05 --- Acquisition de l'image

-   Ouvrir la caméra arrière sur les appareils mobiles lorsque le
    navigateur le permet.
-   Autoriser l'import d'une photo depuis la photothèque ou les
    fichiers.
-   Accepter les formats JPEG, PNG et WebP.
-   Afficher un aperçu de la photo avant analyse.
-   Permettre de recommencer la prise de vue.
-   Redimensionner l'image pour limiter la mémoire utilisée, sans
    dégrader excessivement la lisibilité des QR codes.
-   Gérer les erreurs de permission caméra et les formats non pris en
    charge.

### EF-06 --- Détection multi-QR

-   Détecter tous les QR codes lisibles présents dans une photographie.
-   Viser au moins 25 QR codes sur une seule photo.
-   Retourner, pour chaque détection :
    -   les données décodées ;
    -   les quatre coins du QR code dans les coordonnées de l'image ;
    -   l'identifiant élève ;
    -   l'orientation estimée ;
    -   la réponse estimée ;
    -   un niveau de confiance ou un statut de validation.
-   Afficher un cadre autour de chaque QR code détecté.
-   Associer visuellement chaque cadre au nom de l'élève et à la
    réponse.
-   Ne pas attribuer de réponse à un QR code dont l'orientation est
    ambiguë.
-   Ne pas considérer un élève absent de l'image comme ayant répondu.
-   Signaler les QR codes inconnus, les doublons et les détections
    incertaines.

### EF-07 --- Vérification et correction

L'écran de vérification doit présenter une liste exploitable :

  Élève           Détection      Réponse   Action
  --------------- -------------- --------- -----------------
  Alice Martin    Reconnue       A         Modifier
  Bilal Dupont    Reconnue       C         Modifier
  Chloé Bernard   Non détectée   ---       Saisir / absent

L'enseignant doit pouvoir :

-   modifier manuellement la réponse ;
-   marquer un élève comme absent ;
-   marquer un élève comme non détecté ;
-   ignorer un QR code inconnu ;
-   résoudre un doublon ;
-   valider la question après contrôle.

### EF-08 --- Classement et résultats

-   Calculer les scores en temps réel après validation.
-   Trier les élèves par score décroissant.
-   Afficher le rang, le nom et le score.
-   Afficher le détail des réponses par question.
-   Gérer les ex æquo.
-   Prévoir un mode plein écran lisible depuis le fond d'une salle.
-   Prévoir une présentation sobre, sans exposer inutilement les données
    personnelles.
-   Permettre de masquer les noms ou d'afficher des pseudonymes lors de
    la projection.

### EF-09 --- Sauvegarde et export

-   Sauvegarder les classes, élèves, quiz, corrigés et réponses.
-   Conserver les données après fermeture ou rechargement du navigateur.
-   Utiliser IndexedDB plutôt que localStorage pour les données
    structurées et l'historique.
-   Exporter les résultats en CSV UTF-8, avec séparateur compatible avec
    Excel en français (point-virgule).
-   Prévoir un export complet d'un quiz : titre, date, classe, corrigé,
    réponses, scores et rangs.
-   Prévoir une fonction de sauvegarde/restauration des données au
    format JSON.
-   Demander confirmation avant toute suppression définitive.

## 6. Exigences non fonctionnelles

### 6.1 Compatibilité

-   iOS Safari sur iPhone.
-   iPadOS Safari.
-   Navigateurs récents sur Windows et macOS : Chrome, Edge, Firefox et
    Safari.
-   Interface responsive, utilisable en mode portrait et paysage.
-   Application installable comme PWA lorsque le navigateur le permet.

### 6.2 Ergonomie

-   Interface entièrement en français.
-   Boutons suffisamment grands pour un usage tactile.
-   Parcours enseignant simple, avec peu d'étapes.
-   Contraste élevé et textes lisibles.
-   Affichage clair de la question en cours et de l'état de la collecte.
-   Retour explicite en cas de succès ou d'erreur.
-   Aucun enregistrement silencieux ou ambigu.

### 6.3 Performance

Objectifs à mesurer sur un appareil représentatif :

-   Analyse d'une photo contenant jusqu'à 25 QR codes en moins de 5
    secondes sur un appareil récent, si possible.
-   Détection fiable de QR codes de tailles et perspectives variées.
-   Gestion des images haute résolution sans blocage de l'interface.
-   Traitement multi-QR exécuté dans un Web Worker si nécessaire.

Ces valeurs sont des objectifs de recette, pas des performances
garanties avant prototypage.

### 6.4 Fonctionnement hors ligne

-   Après le premier chargement, les fonctions principales doivent
    fonctionner hors ligne.
-   Les bibliothèques JavaScript nécessaires doivent être intégrées
    localement ou mises en cache par le service worker.
-   Les données doivent rester disponibles hors ligne.
-   Les exports doivent fonctionner sans connexion.

### 6.5 Confidentialité et sécurité

-   Les noms et résultats des élèves sont des données personnelles.
-   Par défaut, les photos doivent être analysées localement dans le
    navigateur et ne pas être envoyées à un serveur.
-   Ne pas envoyer les images à un service externe d'intelligence
    artificielle ou de reconnaissance sans consentement et décision
    explicite de l'établissement.
-   Le QR code ne doit pas contenir le nom complet de l'élève.
-   Prévoir l'effacement des données d'une classe ou de l'ensemble de
    l'application.
-   Documenter le stockage local et les limites : les données du
    navigateur peuvent être perdues si l'utilisateur efface les données
    du site ou change d'appareil.
-   Ne pas intégrer d'outil d'analyse publicitaire ou de suivi.
-   Prévoir un mode de projection qui masque les informations non
    nécessaires.

## 7. Choix techniques recommandés

### 7.1 Architecture générale

Application web monopage, développée en TypeScript, avec composants
réutilisables.

Stack recommandée :

-   **Vite** : environnement de développement et build.
-   **TypeScript** : typage et robustesse.
-   **React** : interface utilisateur.
-   **CSS** : interface responsive, sans dépendance graphique
    obligatoire.
-   **IndexedDB** via Dexie.js : stockage local.
-   **PWA / service worker** : installation et fonctionnement hors
    ligne.
-   **PDF** : génération des planches de pancartes (par exemple jsPDF).
-   **CSV** : export des résultats.
-   **Tests** : Vitest et Playwright.

Un framework différent peut être retenu si l'agent de développement
justifie son choix et conserve les exigences fonctionnelles.

### 7.2 Détection des QR codes

Le choix de la bibliothèque de lecture est un point critique. Évaluer
notamment :

-   ZXing / `@zxing/browser` ;
-   OpenCV.js QRCodeDetector, notamment les fonctions de détection
    multiple selon la version ;
-   `BarcodeDetector` lorsque disponible, sans en faire l'unique
    solution car sa prise en charge varie selon les navigateurs.

Le système doit réellement détecter plusieurs QR codes dans une seule
image. Une boucle qui masque simplement le premier code trouvé n'est pas
considérée comme une solution suffisante sans validation de robustesse :
elle peut masquer des zones voisines et manquer des codes.

L'algorithme doit fournir les coins de chaque QR code et permettre le
calcul de son orientation physique. Prévoir un module d'abstraction afin
de pouvoir remplacer la bibliothèque sans réécrire l'application.

### 7.3 Orientation : stratégie à prototyper en premier

Avant de construire toute l'application, réaliser une preuve de concept
indépendante :

1.  Générer un QR code de test.
2.  Le photographier dans les quatre orientations.
3.  Répéter les tests avec rotation de l'appareil, perspective,
    inclinaison et éclairage variable.
4.  Vérifier l'ordre des coins renvoyés par la bibliothèque.
5.  Confirmer que les quatre réponses sont toujours distinguées.
6.  Tester des QR codes de tailles différentes.
7.  Tester plusieurs QR codes sur une même photo.

Si le décodeur renvoie une géométrie normalisée qui ne permet pas de
retrouver la rotation originale, ajouter un repère visuel asymétrique
imprimé autour du QR code. Le repère doit rester identifiable à distance
et après rotation.

**Ne pas supposer que l'orientation renvoyée par une bibliothèque est
l'orientation physique de la pancarte : le démontrer par des tests
automatisés et des photos de référence.**

### 7.4 Modèle de données indicatif

``` ts
type Student = {
  id: string;              // Identifiant technique stable
  name: string;
  classId: string;
};

type SchoolClass = {
  id: string;
  name: string;
  studentIds: string[];
  createdAt: string;
};

type Answer = "A" | "B" | "C" | "D";

// Un contenu est une suite ordonnée de blocs ; le modèle permet de
// mélanger texte, formules et images dans un même énoncé ou une réponse.
type ContentBlock =
  | { type: "text"; value: string; format?: "plain" | "rich" }
  | { type: "latex"; value: string; displayMode: boolean }
  | { type: "image"; id: string; mimeType: string; data: string; alt?: string };

type AnswerOption = {
  label: Answer;
  content: ContentBlock[];
};

type QuizQuestion = {
  id: string;
  index: number;
  prompt: ContentBlock[];
  options: AnswerOption[]; // A, B, C et D
  correctAnswer: Answer;
};

type StudentResponse = {
  studentId: string;
  questionIndex: number;
  answer: Answer | null;
  status: "detected" | "manual" | "absent" | "not_detected";
  confidence?: number;
};

type Quiz = {
  id: string;
  title: string;
  classId: string;
  createdAt: string;
  questions: QuizQuestion[];
  responses: StudentResponse[];
  status: "draft" | "in_progress" | "completed";
};
```

Le modèle définitif peut être adapté, mais doit préserver la séparation
entre classes, élèves, quiz, questions et réponses.

## 8. Écrans à développer

1.  **Accueil** : accès aux classes, quiz récents et paramètres.
2.  **Gestion des classes** : création, import et édition des élèves.
3.  **Pancartes** : génération et impression PDF.
4.  **Création du quiz** : titre, nombre de questions et corrigé.
5.  **Éditeur de questions** : énoncé et propositions avec texte, images et formules LaTeX, aperçu du rendu.
6.  **Question en cours** : énoncé et propositions riches, numéro de question et bouton de prise de photo.
7.  **Analyse** : aperçu de la photo, détections et réponses reconnues.
8.  **Vérification** : liste des élèves, correction manuelle et validation.
9.  **Classement** : scores, rangs et mode vidéoprojecteur.
10. **Historique** : consultation des quiz archivés.
11. **Paramètres et données** : export, restauration et suppression.

## 9. Critères d'acceptation et tests de recette

Le MVP ne peut être considéré comme terminé que si les tests suivants
passent.

### 9.1 Gestion des élèves et pancartes

-   [ ] Créer une classe de 25 élèves.
-   [ ] Importer ou coller une liste de 25 noms.
-   [ ] Générer 25 QR codes distincts.
-   [ ] Vérifier que chaque QR code identifie le bon élève.
-   [ ] Imprimer les pancartes sur une feuille A4.
-   [ ] Vérifier que le nom et le QR code restent lisibles après
    impression.

### 9.2 Orientation

-   [ ] Le même QR code est reconnu en orientation A.
-   [ ] Le même QR code est reconnu en orientation B.
-   [ ] Le même QR code est reconnu en orientation C.
-   [ ] Le même QR code est reconnu en orientation D.
-   [ ] Les quatre orientations restent correctement interprétées
    lorsque la photo est prise en mode portrait ou paysage.
-   [ ] Les tests couvrent des inclinaisons raisonnables, une
    perspective et des conditions d'éclairage variées.
-   [ ] Une orientation incertaine est signalée et non devinée.

### 9.3 Détection collective

-   [ ] Détecter 5 QR codes sur une même photo.
-   [ ] Détecter 15 QR codes sur une même photo.
-   [ ] Détecter 25 QR codes sur une même photo.
-   [ ] Gérer les QR codes partiellement masqués ou trop petits.
-   [ ] Signaler les doublons.
-   [ ] Signaler les identifiants inconnus.
-   [ ] Ne pas attribuer une réponse à un élève non détecté.

### 9.4 Quiz et scores

-   [ ] Créer un quiz de 5 questions.
-   [ ] Créer un quiz de 10 questions.
-   [ ] Créer une question avec texte simple.
-   [ ] Créer une question contenant une image dans l'énoncé.
-   [ ] Créer une question avec une formule LaTeX en ligne et une formule affichée.
-   [ ] Créer une question mêlant texte, image et formule mathématique.
-   [ ] Ajouter une image ou une formule dans une ou plusieurs propositions A à D.
-   [ ] Vérifier le rendu des formules et des images sur iPhone, iPad et ordinateur.
-   [ ] Vérifier que le contenu riche reste présent après fermeture, réouverture, archivage et restauration du quiz.
-   [ ] Collecter et valider une photo par question.
-   [ ] Corriger manuellement une réponse avant validation.
-   [ ] Calculer correctement le score de chaque élève.
-   [ ] Trier le classement par ordre décroissant.
-   [ ] Gérer les égalités.
-   [ ] Afficher le détail des réponses.

### 9.5 Sauvegarde et export

-   [ ] Fermer puis rouvrir l'application : les données persistent.
-   [ ] Archiver un quiz terminé.
-   [ ] Consulter un quiz archivé.
-   [ ] Exporter les résultats CSV et les ouvrir dans Excel.
-   [ ] Exporter puis restaurer une sauvegarde JSON.
-   [ ] Supprimer une classe avec confirmation.

### 9.6 Compatibilité

-   [ ] Tester sur iPhone Safari.
-   [ ] Tester sur iPad Safari.
-   [ ] Tester sur ordinateur.
-   [ ] Tester la prise de photo via le navigateur.
-   [ ] Tester le fonctionnement hors ligne après installation / premier
    chargement.

## 10. Stratégie de développement recommandée

Il est fortement recommandé de développer par étapes et de ne pas
commencer par l'ensemble de l'application.

### Étape 1 --- Preuve de concept technique (priorité absolue)

Développer une page indépendante qui :

-   affiche la caméra ou permet de charger une photographie ;
-   détecte plusieurs QR codes dans une image ;
-   identifie leur contenu ;
-   restitue les quatre coins de chaque code ;
-   calcule les quatre orientations ;
-   dessine les cadres et affiche A/B/C/D ;
-   permet de tester une planche de 5 à 25 QR codes.

Livrable : démonstrateur accompagné d'un jeu de photos de test et d'un
compte rendu des limites constatées.

**Condition de passage :** les quatre orientations sont distinguées de
manière fiable sur les appareils ciblés. Si nécessaire, revoir le design
des pancartes avant de poursuivre.

### Étape 2 --- Gestion des classes et pancartes

-   Créer les classes et élèves.
-   Générer les identifiants stables.
-   Produire le PDF des pancartes.
-   Vérifier la qualité d'impression et de lecture.

### Étape 3 --- Gestion des quiz

-   Créer le quiz et son corrigé.
-   Gérer les questions et leur ordre.
-   Enregistrer les réponses par question.

### Étape 4 --- Scan intégré et vérification

-   Intégrer le démonstrateur multi-QR.
-   Ajouter l'interface de vérification.
-   Ajouter la correction manuelle.
-   Gérer les doublons, absences et erreurs.

### Étape 5 --- Classement, sauvegarde et export

-   Calculer les scores.
-   Créer le classement plein écran.
-   Archiver les quiz.
-   Exporter CSV et JSON.

### Étape 6 --- PWA, tests et stabilisation

-   Installer le service worker.
-   Mettre en cache les dépendances.
-   Tester iOS, iPadOS et ordinateurs.
-   Vérifier les performances et la confidentialité.
-   Documenter l'installation et l'utilisation.

## 11. Améliorations prévues pour la V2

La V2 doit renforcer l'expérience de scan en classe, la lisibilité des
contrôles, la présentation des résultats et la conservation des données.
Les axes ci-dessous sont les améliorations explicitement demandées.

### V2-01 — Scan réellement collectif

Objectif : analyser une seule photographie de la classe et détecter
effectivement l'ensemble des pancartes QR visibles, avec une cible de
20 à 25 élèves sur une image.

Exigences :

- détecter plusieurs QR codes dans une même image sans se limiter au
  premier code trouvé ;
- viser 20 à 25 pancartes simultanément, dans des conditions réalistes
  de classe ;
- extraire pour chaque code son identifiant, sa géométrie et son
  orientation physique ;
- associer chaque détection à un élève de la classe ;
- gérer les pancartes partiellement masquées, inclinées, éloignées ou
  soumises à une perspective raisonnable ;
- signaler les QR codes illisibles, inconnus, dupliqués ou dont
  l'orientation est incertaine ;
- ne jamais inventer une réponse pour un code non reconnu.

La réussite doit être démontrée avec des photographies réelles d'une
classe, et pas uniquement avec des images synthétiques ou des QR codes
alignés sur un écran.

### V2-02 — Correction visuelle sur la photographie

Après l'analyse, afficher la photographie originale ou son aperçu
redimensionné avec une superposition graphique :

- un cadre positionné autour de chaque QR code détecté ;
- le nom ou l'identifiant court de l'élève associé ;
- la réponse détectée (A, B, C ou D) ;
- un état visuel distinct pour les détections fiables, incertaines,
  inconnues ou en doublon ;
- une légende expliquant les couleurs et les statuts.

L'enseignant doit pouvoir sélectionner une détection sur la photo pour
accéder à sa correction. La liste des élèves et les cadres sur la photo
doivent rester synchronisés : sélectionner un élève dans la liste
met en évidence son cadre, et inversement.

La superposition ne doit pas masquer la photo ni empêcher de vérifier
la position réelle des pancartes. Prévoir un zoom et un déplacement de
l'image si nécessaire, notamment sur iPhone et iPad.

### V2-03 — Gestion explicite des erreurs et des élèves non détectés

Après chaque scan, comparer les identifiants détectés à la liste
complète des élèves inscrits dans la classe. Afficher clairement :

- les élèves détectés avec une réponse reconnue ;
- les élèves détectés, mais dont l'orientation est incertaine ;
- les élèves non détectés ;
- les élèves marqués absents par l'enseignant ;
- les QR codes inconnus et les doublons.

L'enseignant doit pouvoir, avant validation :

- saisir ou modifier manuellement la réponse d'un élève ;
- modifier une réponse détectée de manière erronée ;
- marquer un élève comme absent ;
- conserver le statut « non détecté » sans lui attribuer de réponse ;
- résoudre un doublon ou ignorer une détection parasite.

Aucune collecte ne doit être enregistrée définitivement sans validation
explicite de l'enseignant. Toute correction manuelle doit être
identifiable dans le détail des résultats.

### V2-04 — Mode vidéoprojecteur et podium

Créer un mode de présentation plein écran, adapté à une projection en
classe :

- classement trié par score décroissant ;
- podium visuel des trois premiers (1re, 2e et 3e places) ;
- affichage lisible à distance, avec typographie et contrastes adaptés ;
- prise en charge des ex æquo ;
- affichage du titre du quiz et, si utile, de la progression ;
- possibilité de masquer les noms complets et d'utiliser des
  pseudonymes ou prénoms selon le choix de l'enseignant ;
- bouton ou commande simple pour quitter le plein écran et revenir à
  l'interface enseignant.

Le podium doit respecter le classement réel : en cas d'égalité, ne pas
attribuer arbitrairement des places différentes. Le mode projection ne
doit pas afficher les informations personnelles ou les corrections
individuelles qui ne sont pas nécessaires.

### V2-05 — Sauvegarde durable, historique et export Excel

L'application doit permettre de retrouver ultérieurement les résultats
des quiz, y compris après fermeture du navigateur.

Exigences :

- conserver un historique consultable des quiz terminés ;
- permettre de rouvrir un quiz archivé et de consulter son classement,
  le détail des réponses, la classe et la date ;
- utiliser une base de données locale structurée (IndexedDB/Dexie ou
  solution équivalente) plutôt que `localStorage` pour les données
  principales ;
- proposer une sauvegarde complète exportable et restaurable ;
- exporter les résultats dans un format directement exploitable dans
  Excel ;
- privilégier un véritable fichier `.xlsx` avec feuilles et colonnes
  structurées si cela reste raisonnable techniquement ; à défaut,
  fournir un CSV UTF-8 compatible avec Excel en français et expliquer
  clairement cette limite ;
- inclure au minimum le nom du quiz, la date, la classe, les élèves,
  les réponses par question, le corrigé, les scores et les rangs ;
- avertir l'enseignant des limites d'une sauvegarde locale : les données
  ne sont pas automatiquement synchronisées entre appareils et
  peuvent être perdues si les données du navigateur sont effacées.

La sauvegarde durable signifie ici une conservation fiable dans le
navigateur et une possibilité d'export/restauration. Elle ne signifie
pas, à ce stade, une synchronisation cloud automatique. Cette dernière
nécessiterait une décision et des exigences supplémentaires en matière
de comptes, d'hébergement et de protection des données.

### V2-06 — Scan en direct et scores en temps réel

Objectif : permettre à l'enseignant de balayer la classe avec la caméra, sans
prendre de photo, et de voir les réponses puis les scores se mettre à jour
immédiatement.

Exigences :

- analyser le flux vidéo en continu (caméra arrière, `getUserMedia`) avec les
  cadres, numéros/prénoms et réponses affichés en superposition en temps réel ;
- ne retenir une réponse que si elle est lue de façon identique sur plusieurs
  images successives (stabilisation), pour éviter les lectures parasites ;
- ne jamais attribuer de réponse à une orientation incertaine, à un QR code
  inconnu ou à un doublon ;
- proposer une validation en un geste (bouton « Valider ») et, en option
  réglable, une validation automatique après stabilité de la lecture ;
- conserver un récapitulatif rapide des élèves non lus ou incertains avant
  l'enregistrement, avec correction manuelle possible ;
- mettre à jour les scores et le classement dès qu'une question est validée ;
- garder le mode « photo par question » comme solution de repli, si la lecture
  en direct de 20 à 25 pancartes n'est pas assez fiable ou assez rapide sur les
  appareils cibles ;
- mesurer et documenter les performances (images analysées par seconde, taux de
  lecture correcte) sur iPhone et iPad avant de proposer la validation
  automatique.

Critères d'acceptation :

- [ ] La caméra en direct lit les pancartes d'une classe réelle de 20 à 25
      élèves avec les mêmes résultats que la photo.
- [ ] Une réponse n'est enregistrée qu'après stabilité sur plusieurs images.
- [ ] Les scores sont recalculés immédiatement après validation.
- [ ] Le mode photo reste disponible.

### 11.6 Priorité absolue : valider l'orientation avec une vraie pancarte

La reconnaissance de l'orientation physique est le cœur de
l'application. Si elle n'est pas fiable, toutes les fonctionnalités
ultérieures produiront des réponses fausses, même si l'interface et le
calcul des scores fonctionnent parfaitement.

**La priorité numéro un est donc de fabriquer une vraie pancarte
provisoire, de la photographier dans les quatre orientations et de
valider expérimentalement la reconnaissance avant de développer le
reste de l'application.**

Protocole minimal :

1. fabriquer et imprimer une pancarte réelle avec le QR code et, si
   nécessaire, un repère asymétrique ;
2. photographier exactement la même pancarte dans les orientations A,
   B, C et D ;
3. répéter les prises de vue avec un iPhone et/ou un iPad, en portrait
   et paysage ;
4. tester plusieurs distances, inclinaisons, perspectives et
   conditions d'éclairage réalistes ;
5. vérifier que le traitement de l'image ne confond pas la rotation
   physique de la pancarte avec la rotation automatique de la photo ou
   son orientation EXIF ;
6. afficher sur chaque image la réponse calculée et permettre de
   comparer le résultat à l'orientation réellement utilisée ;
7. documenter les erreurs, les limites et le taux de reconnaissance
   correct.

**Jalon bloquant :** ne pas passer au développement complet tant que
les quatre orientations ne sont pas reconnues de façon fiable sur une
pancarte physique. Si le QR code seul ne fournit pas une orientation
exploitable, modifier le design de la pancarte (repère asymétrique
solidaire du QR code, par exemple) puis recommencer les essais.

La détection collective de 20 à 25 pancartes constitue le jalon
technique suivant. Il faut ensuite valider la chaîne complète sur une
photo réelle de classe.

### 11.7 Critères d'acceptation spécifiques à la V2

- [ ] Une photo réelle contenant 20 à 25 pancartes permet de détecter
      les QR codes lisibles en une seule analyse.
- [ ] Chaque détection est associée au bon élève et à la bonne zone de
      l'image.
- [ ] Un cadre visuel et la réponse détectée sont affichés pour chaque
      QR code.
- [ ] Les élèves non détectés sont explicitement listés.
- [ ] L'enseignant peut corriger les réponses avant validation.
- [ ] Les QR codes inconnus, doublons et orientations incertaines sont
      signalés sans réponse devinée.
- [ ] Le mode vidéoprojecteur affiche un classement plein écran et un
      podium des trois premiers, y compris en cas d'ex æquo.
- [ ] Un quiz archivé peut être rouvert après fermeture et réouverture
      de l'application.
- [ ] Les résultats peuvent être exportés dans Excel ou dans un format
      CSV compatible.
- [ ] Une sauvegarde exportée peut être restaurée et les données
      retrouvées.

## 12. Fonctionnalités éventuellement ultérieures (après V2)

Les fonctionnalités suivantes ne font pas partie des engagements V1/V2
actuels et pourront être étudiées dans une version ultérieure :

- comptes enseignants et synchronisation cloud ;
- partage d'une classe entre plusieurs enseignants ;
- synchronisation automatique multi-appareils ;
- barèmes différents selon les questions et questions pondérées ;
- statistiques de progression sur plusieurs quiz ;
- intégration à un système de gestion scolaire ;
- gestion de plusieurs réponses ou d'autres types de vote ;
- mode compétition entre équipes.

## 13. Risques et points de vigilance

  -----------------------------------------------------------------------
  Risque                  Conséquence             Mesure prévue
  ----------------------- ----------------------- -----------------------
  Orientation normalisée  Mauvaise réponse        POC préalable et repère
  par le décodeur         A/B/C/D                 asymétrique si
                                                  nécessaire

  QR codes trop petits    Élèves non détectés     Recommandations
  dans la photo                                   d'impression et
                                                  distance, test sur 25
                                                  élèves

  Perspective et reflets  Détection incertaine    Cadres de contrôle,
                                                  prise de vue guidée et
                                                  correction manuelle

  Détection multiple      Réponses manquantes     Bibliothèque multi-QR
  incomplète                                      validée sur des photos
                                                  réelles

  Deux pancartes d'un     Doublon                 Signalement et
  même élève                                      arbitrage enseignant

  Perte des données       Historique perdu        Export JSON et
  locales                                         avertissement sur le
                                                  stockage local

  Incompatibilité caméra  Prise de photo          Import de photo comme
  iOS                     impossible              solution de repli

  Données personnelles    Atteinte à la           Traitement local, QR
  exposées                confidentialité         opaque, pas d'envoi
                                                  d'image par défaut
  -----------------------------------------------------------------------

## 14. Consignes à l'agent IA chargé du développement

L'agent de programmation doit :

1.  Lire intégralement le présent cahier des charges avant de modifier
    ou créer le projet.
2.  Commencer par la preuve de concept de détection multi-QR et
    d'orientation.
3.  Ne pas prétendre que la détection multi-QR fonctionne tant qu'elle
    n'a pas été testée sur des photographies réelles.
4.  Ne pas confondre l'orientation normalisée du QR décodé avec son
    orientation physique dans la photographie.
5.  Proposer un mécanisme de repère asymétrique si nécessaire et le
    documenter.
6.  Concevoir une architecture modulaire, typée et testable.
7.  Écrire des tests automatisés pour le calcul des scores, les
    identifiants, les rotations et les cas d'erreur.
8.  Fournir un jeu de données et des images de test synthétiques, puis
    demander des photos réelles pour la validation finale.
9.  Ne jamais envoyer les photos de classe à un service externe sans
    décision explicite.
10. Fournir un README avec les commandes d'installation, de
    développement, de test et de build.
11. Signaler clairement les fonctionnalités terminées, partiellement
    terminées et non validées.
12. Ne pas remplacer une fonctionnalité difficile par une simulation
    présentée comme opérationnelle.

### Première tâche à exécuter

**Construire uniquement la preuve de concept de l'orientation physique
d'une vraie pancarte.** Commencer avec une seule pancarte imprimée et
photographiée dans les quatre orientations. Fournir une page de test,
un générateur de pancartes provisoires et un rapport de validation.
Ne passer à la détection collective de 20 à 25 pancartes qu'après
validation de cette première étape. Attendre la validation de ces
jalons techniques avant de développer le reste de l'application.

------------------------------------------------------------------------

## 15. Définition des versions livrées

La V1 est acceptée lorsque l'enseignant peut, sans intervention
technique :

1.  créer une classe ;
2.  imprimer une pancarte QR par élève ;
3.  préparer un quiz de 5 ou 10 questions, avec des énoncés et des propositions pouvant contenir du texte, des images et des formules LaTeX ;
4.  photographier la classe une fois par question ;
5.  vérifier et valider les réponses reconnues ;
6.  obtenir un classement exact ;
7.  archiver le quiz ;
8.  exporter les résultats.

La V2 est acceptée lorsque les critères spécifiques de la section 11.7
sont satisfaits, notamment la détection collective réelle, la
visualisation des cadres, la correction des erreurs, le mode
vidéoprojecteur et la récupération des résultats archivés.

La priorité absolue est la fiabilité de l'identification et de
l'orientation des pancartes. Une interface esthétique ne compense pas
une reconnaissance erronée des réponses.
