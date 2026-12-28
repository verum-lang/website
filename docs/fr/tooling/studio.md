---
sidebar_position: 4
title: Verum Studio
description: "Un espace de travail graphique dans le navigateur pour l'édition Verum en local et sur nœud distant, le débogage VBC interactif, Proof Infoview, la promotion CBGR, les points de contrôle et la collaboration supervisée avec des agents."
locale: "fr"
canonicalId: "tooling/studio"
canonicalSha256: "87516fbf362d7ece"
slug: "/fr/docs/tooling/studio"
---

# Verum Studio {#verum-studio}

Verum Studio ouvre un espace de travail dans votre navigateur. Modifiez du code source
Verum, exécutez un script, vérifiez un module ou vérifiez un théorème ou un contrat de
fonction fini tout en gardant la source et les résultats visibles simultanément. Pour une
visite visuelle avec des captures côte à côte des thèmes sombre et clair, consultez
l'**[aperçu de Verum Studio](/fr/studio)**.

<StudioShot view="workspace" hydrate="visible" locale="fr" />

## Tour d’horizon de Studio en 5 minutes {#five-minute-studio-tour}

Vous découvrez Verum Studio ? Suivez ces cinq étapes pour passer du lancement au débogage en direct et à l’inspection des preuves :

1. **Lancer :** exécutez `verum studio ./my-project` (ou le binaire autonome `verum-studio --workspace ./my-project`) et ouvrez l’URL munie d’un jeton `http://127.0.0.1:<port>/#<token>` affichée dans votre terminal.
2. **Éditer et vérifier :** ouvrez n’importe quel fichier `.vr` dans l’arborescence de l’espace de travail ; les diagnostics, les types au survol et la complétion s’exécutent sur l’index partagé du compilateur et du LSP.
3. **Exécuter ou déboguer le VBC :** déclenchez l’exécution pour afficher stdout/stderr en continu dans le panneau de sortie, ou posez un point d’arrêt dans la marge et démarrez le débogueur VBC interactif pour inspecter les cadres et les variables locales.
4. **Inspecter les preuves et CBGR :** placez le curseur sur un `theorem`, un contrat `requires`/`ensures` ou une référence pour consulter côte à côte les obligations dans Proof Infoview et les indications de promotion de niveau CBGR.
5. **Créer un point de contrôle et relire :** capturez un point de contrôle de l’espace de travail avant les refactorisations majeures ou les modifications relues d’agents, puis comparez ou restaurez directement depuis le panneau des points de contrôle.

## Démarrer un espace de travail {#start-a-workspace}

Compilez l'hôte Studio autonome et le worker de preuve source depuis le dépôt Verum :

```bash
cargo build --release -p verum_workbench -p verum_source_proof
mkdir -p experiments
target/release/verum-studio --workspace ./experiments \
  --verum /path/to/verum \
  --proof ./target/release/verum-source-replay
```

Ouvrez l'URL affichée par le processus. L'URL contient l'identifiant d'accès de
session ; gardez-la confidentielle. Les ressources de l'éditeur sont intégrées, de sorte que
l'édition et l'exécution locale ne nécessitent ni CDN ni service Node.js actif. Pour héberger
Studio sur un nœud distant de développement, de compilation ou GPU, passez `--host` et `--port`
(voir [Hébergement local et sur nœud distant](#local-and-remote-node-hosting) ci-dessous).

Sans jeton, Studio affiche une page de connexion. L'espace de travail ne s'ouvre qu'une fois
que le serveur a accepté l'identifiant ; Échap ne permet pas de contourner cette étape. Le
jeton est stocké dans l'onglet actif du navigateur et vérifié à chaque requête API. Un accès
de session refusé verrouille à nouveau l'espace de travail tout en préservant votre
brouillon dans l'éditeur.

Les builds CLI contenant Studio fournissent également `verum studio [WORKSPACE]`, avec
`verum playground` comme alias. Utilisez `--codex` ou `--agy` pour sélectionner l'exécutable
du fournisseur local et `--proof` pour sélectionner le worker de preuve source. Studio
recherche les noms d'exécutables par défaut dans `PATH`.

### Hébergement local et sur nœud distant {#local-and-remote-node-hosting}

`verum studio [WORKSPACE]` (alias `verum playground`) et le binaire autonome
`verum-studio` prennent tous deux en charge les sessions locales mono-hôte ainsi que
l'hébergement sur des serveurs distants de développement, de compilation ou GPU :

| Option CLI | Variable d'environnement | Défaut | Rôle |
| --- | --- | --- | --- |
| `--host <IP_OR_HOST>` | `VERUM_STUDIO_HOST` | `127.0.0.1` | Adresse IP d'interface ou nom d'hôte à lier (`127.0.0.1`, `::1`, `0.0.0.0`, `::`, ou une adresse IP LAN / WireGuard / Tailscale précise). |
| `--port <PORT>` | — | `0` | Port TCP d'écoute explicite pour les nœuds distants, proxys inverses ou conteneurs (`0` sélectionne un port disponible). |
| `--public-origin <ORIGIN>` (répétable) | `VERUM_STUDIO_PUBLIC_ORIGIN` (séparé par des virgules) | *(aucune)* | Épingle les en-têtes `Host` et `Origin` autorisés derrière un proxy inverse HTTPS (par ex. `https://studio.node1.example.com`). |
| `--token <TOKEN>` | `VERUM_STUDIO_TOKEN` | *(généré)* | Jeton de session prépartagé facultatif (`>= 24` caractères imprimables sans espaces). Lorsqu'il est omis, Studio génère un jeton CSPRNG frais de 256 bits au démarrage. |

Par défaut, Studio écoute sur `127.0.0.1` avec une protection stricte contre le
DNS-rebinding et accepte aussi bien `127.0.0.1:<port>` que `localhost:<port>`, ce qui
fonctionne directement via une redirection de ports SSH.

**1. Redirection de ports SSH (écoute de bouclage par défaut) :**

```bash
# Sur le nœud distant
verum studio /srv/project --port 7788

# Sur votre machine locale
ssh -L 7788:127.0.0.1:7788 user@remote-node
```

Ouvrez l'URL affichée `http://127.0.0.1:7788/...` (ou `http://localhost:7788/...`) dans
votre navigateur local.

**2. Liaison directe sur une interface WireGuard ou Tailscale :**

```bash
verum studio /srv/project \
  --host 100.64.0.12 \
  --port 7788
```

Lorsqu'il est lié à une adresse IP non-loopback spécifique sans `--public-origin`, Studio
épingle `Host` à cette interface et exige que les en-têtes `Origin` du navigateur
correspondent au même hôte et au même port.

**3. Proxy inverse HTTPS (nginx, Caddy, Traefik, Tailscale Serve) :**

```bash
verum studio /srv/project \
  --host 127.0.0.1 \
  --port 7788 \
  --public-origin https://studio.node1.example.com \
  --token "$VERUM_STUDIO_TOKEN"
```

Studio épingle `Host` et `Origin` aux origines publiques déclarées et envoie
automatiquement `X-Accel-Buffering: no` sur son flux Server-Sent Events (`GET /events`)
afin que les proxys inverses délivrent les mises à jour en direct sans mise en tampon.

**4. Liaison sur interface générique (`0.0.0.0` ou `::`) pour conteneurs ou nœuds distants :**

```bash
verum studio /srv/project \
  --host 0.0.0.0 \
  --port 7788 \
  --token "$VERUM_STUDIO_TOKEN"
```

En cas de liaison sur une adresse générique sans `--public-origin`, Studio
accepte tout en-tête `Host` syntaxiquement valide à condition que l'en-tête
`Origin` du navigateur corresponde exactement au même hôte et au même port.
Ajoutez `--public-origin` dès que vous souhaitez restreindre `Host` et `Origin`
à des points d'accès publics précis. Au démarrage, Studio affiche l'URL d'accès
avec jeton (`http://<bind>/#<token>`, ou `<public-origin>/#<token>` accompagné
de `Listening on: http://<bind>`) ainsi qu'un rappel de sécurité transport en
mode distant.

:::caution{title="Limites de sécurité et d'exécution"}
L'authentification par jeton Bearer à temps constant est obligatoire sur chaque requête
`/api` et `/events`, et les requêtes CSRF inter-origines sont rejetées. Studio parle en
HTTP brut sur son socket d'écoute : terminez toujours le chiffrement du transport via un
proxy inverse HTTPS, WireGuard, Tailscale ou un tunnel SSH lorsque vous exposez Studio
au-delà du bouclage local. Les programmes soumis s'exécutent avec les permissions du
compte système de l'hôte distant — n'ouvrez et n'exécutez que du code auquel vous faites
confiance. Les budgets externes de temps réel et de sortie sont des limites de ressources,
et non un bac à sable du système d'exploitation. L'édition collaborative multi-utilisateur
n'est pas prise en charge.
:::

## Organiser votre espace de travail {#arrange-your-workspace}

Les flèches dans les en-têtes de panneaux replient l'Explorateur et le Collaborateur en
rails étroits affichant l'état des fichiers et des agents, et les Résultats en une bande de
résumé. Sélectionnez un rail ou la flèche des Résultats pour le restaurer. Faites glisser un
séparateur pour redimensionner un panneau ; lorsque le séparateur a le focus, utilisez les
touches fléchées, Début ou Fin, ou Entrée pour le replier. Les tailles des panneaux et les
prérences de repliement sont enregistrées dans ce navigateur. L'en-tête donne accès à la
palette de commandes, aux boutons d'affichage des panneaux, au changement de thème et aux
Paramètres. Survolez une icône d'action ou donnez-lui le focus au clavier pour voir son
libellé. Le bouton de thème fait défiler directement Système, Clair et Sombre ; Système suit
la préférence de votre système d'exploitation.

Studio préserve l'espace de l'éditeur à mesure que la fenêtre se rétrécit. L'expansion d'un
panneau latéral lui donne la priorité lorsque les deux panneaux latéraux ne peuvent pas
tenir ensemble. Sur les petits écrans, utilisez la navigation inférieure pour changer de
volet. Dans les fenêtres peu hautes, l'expansion des Résultats utilise la zone centrale ;
son repliement ramène à l'éditeur. Les barres de défilement restent discrètes au repos et
apparaissent lors de l'interaction.

L'éditeur prend en charge une **barre multi-onglets** permettant de garder ouverts
simultanément plusieurs fichiers de l'espace de travail, ainsi que des contrôles de
**taille de police** et de **ligatures de programmation** dans **Paramètres** (enregistrés
par navigateur aux côtés de la disposition des panneaux et des choix de thème).

## Commandes clavier {#keyboard-commands}

<StudioShot view="commands" hydrate="visible" locale="fr" />

Ouvrez la **Palette de commandes** avec Command/Ctrl + Maj + P ou son icône d'en-tête.
Recherchez par nom de commande traduit ou par identifiant de commande stable, utilisez
Haut/Bas pour sélectionner et Entrée pour exécuter. Échap ferme la palette et restaure le
focus. Les commandes indisponibles restent visibles mais ne peuvent pas être exécutées. Les
commandes de la palette et les boutons de la barre d'outils utilisent les mêmes actions et
les mêmes vérifications de disponibilité.

| Action | Raccourci par défaut |
| --- | --- |
| Palette de commandes | Command/Ctrl + Maj + P |
| Raccourcis clavier | F1 |
| Paramètres | Command/Ctrl + Virgule |
| Rechercher un fichier du projet | Command/Ctrl + P |
| Afficher/masquer l'Explorateur | Command/Ctrl + B |
| Afficher/masquer le Collaborateur | Command/Ctrl + Maj + B |
| Afficher/masquer les Résultats | Command/Ctrl + J |
| Donner le focus à l'éditeur / collaborateur / résultats | Alt + 1 / 2 / 3 |
| Enregistrer le fichier source | Command/Ctrl + S |
| Exécuter le code source, avec le focus sur l'éditeur | Command/Ctrl + Entrée |
| Vérifier le module, avec le focus sur l'éditeur | Command/Ctrl + Maj + Entrée |
| Vérifier une déclaration, avec le focus sur l'éditeur | Alt + Maj + Entrée |
| Rechercher dans le code source | Command/Ctrl + F |
| Recherche dans l'espace de travail | Command/Ctrl + Maj + F |
| Aller à la ligne | Alt + G |
| Aller à la définition | F12 |
| Aperçu de la définition | Alt + F12 |
| Aller à l'implémentation | Alt + Maj + F12 |
| Rechercher toutes les références | Maj + F12 |
| Symboles du document / Symboles de l'espace de travail | Command/Ctrl + Maj + O / Alt + Maj + O |
| Hiérarchie des appels | Alt + Maj + H |
| Afficher le type et la documentation | Command/Ctrl + Maj + Espace |
| Naviguer en arrière / en avant | Ctrl + F12 / Ctrl + Maj + F12 |
| Diagnostic suivant / précédent dans l'éditeur | F8 / Maj + F8 |
| Renommer un symbole dans tous les fichiers | F2 |
| Formater le document | Alt + Maj + F |
| Demander la complétion | Ctrl + Espace |
| Activer/désactiver un point d'arrêt | F9 |
| Débogueur : continuer / pas principal / pas détaillé / sortir / arrêter | F5 / F10 / F11 / Maj + F11 / Maj + F5 |
| Ouvrir Proof Infoview et la carte thermique CBGR | Alt + Maj + P |
| Inspecter l'analyse d'échappement CBGR | Alt + Maj + E |
| Promouvoir une référence CBGR sûre (`&T` → `&checked T`) | Alt + Maj + C |
| Envoyer un message à l'agent, avec le focus sur le compositeur | Command/Ctrl + Entrée |

**Afficher le type et la documentation** ouvre la même info-bulle LSP que celle utilisée par
la souris, y compris les signatures formatées et la documentation. Appuyez sur Échap pour la
fermer. Déplacer le curseur ou modifier le document ferme la fenêtre contextuelle clavier.
La commande est également disponible dans la palette et peut être réaffectée.

**Formater le document** utilise l'opération de formatage LSP Verum partagée et l'exécutable
Verum configuré. Elle modifie le tampon courant sans l'enregistrer et crée une seule étape
d'annulation. Si le document change pendant le formatage, Studio rejette le résultat
obsolète. Les plages invalides, les modifications qui se chevauchent et les modifications
qui coupent un caractère Unicode sont rejetés avant toute application. Le formateur
maintient les commentaires attachés aux mêmes jetons de code et préserve l'orthographe des
littéraux. Le tri des importations est ignoré dans les fichiers contenant des commentaires
ou des jetons multilignes. Un échec du formateur signale sa cause et laisse le tampon
inchangé.

Ouvrez **Paramètres → Raccourcis clavier** ou appuyez sur F1 pour rechercher, modifier ou
réinitialiser les affectations. Saisissez une combinaison telle que `Mod+Shift+K` ou `F6`,
puis appuyez sur Entrée dans ce champ ou sélectionnez son icône Appliquer. `Mod` suit la
plateforme : Command sur macOS et Ctrl ailleurs. `Ctrl` et `Meta` sélectionnent des
modificateurs explicites ; `Alt` et `Shift` peuvent qualifier une touche. La ponctuation
utilise des noms de touches physiques tels que `Slash` ou `Comma`. Les affectations suivent
les positions des touches selon les dispositions de clavier. Une affectation vide désactive
le raccourci ; la réinitialisation rétablit sa valeur par défaut. Les combinaisons Studio
d'origine restent réservées après réaffectation afin de ne pas déclencher de manière
inattendue une action du navigateur telle qu'Enregistrer la page.

Les affectations Studio en conflit dans des contextes qui se chevauchent sont rejetées.
L'éditeur et le compositeur d'agent peuvent partager un raccourci car leurs contextes de
saisie sont distincts. Les commandes centrales de l'éditeur, y compris annuler, rétablir,
rechercher et la complétion, participent à ce registre ; leurs affectations précédentes
cessent d'être distribuées après réaffectation. La sélection de texte native, le déplacement
du curseur et les autres raccourcis d'édition de l'éditeur continuent de fonctionner. Les
affectations personnalisées ont priorité sur ces valeurs par défaut de l'éditeur. Les
réservations du navigateur et du système d'exploitation peuvent néanmoins empêcher certaines
combinaisons d'atteindre la page.

Les préférences sont stockées dans ce navigateur. Les info-bulles et les indications de
raccourcis d'accessibilité reflètent les affectations actives. Les boîtes de dialogue et la
composition par méthode de saisie suspendent la distribution des raccourcis de l'espace de
travail. Tab permet de se déplacer entre les contrôles ; utilisez les flèches dans
l'arborescence des fichiers, les onglets de résultats et les séparateurs ayant le focus.
Échap suivi de Tab vous permet de quitter l'éditeur sans insérer d'indentation. Les
contrôles locaux d'arborescence et de palette respectent également la composition par
méthode de saisie et les modificateurs de touche exacts. Maintenir Entrée enfoncé n'ouvre
pas de fichiers de manière répétée et n'exécute pas de commandes de la palette en boucle ;
la navigation par flèches peut se répéter. Dans l'arborescence, Alt + Entrée ouvre la
révision d'un fichier modifié et ne fait rien pour un fichier inchangé.

## Naviguer dans un projet et examiner les modifications {#navigate-a-project-and-review-changes}

La navigation dans les sources conserve les emplacements de fichiers et les sélections pour
cette session. Utilisez les icônes Précédent/Suivant ou leurs commandes clavier pour revenir
des définitions, des diagnostics et des liens d'architecture. Les modifications réindexent
les emplacements dans le tampon courant. L'annulation d'un changement de fichier préserve le
brouillon et la destination dans l'historique. Si un fichier enregistré a été modifié en
externe, Studio ouvre la source courante et signale qu'il n'a pas restauré la sélection
obsolète. Ces commandes peuvent être réaffectées dans **Paramètres → Raccourcis clavier**.

L'Explorateur charge les répertoires lorsque vous les développez et prend en charge la
gestion des fichiers de l'espace de travail (**création**, **renommage** et
**suppression** de fichiers et dossiers, avec confirmation et validation de sûreté des
chemins). Les sous-arbres fermés ne nécessitent pas de parcours récursif initial. L'expansion des dossiers est mémorisée par
espace de travail. Utilisez les touches fléchées pour naviguer, Gauche/Droite pour replier
ou développer, Entrée pour ouvrir un fichier, et Début/Fin pour atteindre la première ou la
dernière entrée visible. Saisir un préfixe de nom de fichier déplace le focus dans
l'arborescence visible. **Replier les dossiers** rétablit la vue racine.

Le filtre de fichiers recherche des chemins dans tout le projet, y compris dans les dossiers
fermés. Après Command/Ctrl + P, tapez un chemin et appuyez sur Entrée pour ouvrir le premier
fichier correspondant. Bas/Haut déplace le focus vers la première/dernière entrée visible de
l'arborescence pour poursuivre la navigation au clavier. Les résultats conservent leur
hiérarchie de dossiers. La recherche s'arrête après 200 correspondances ou 50 000 entrées
visitées et signale la troncature ; affinez la requête pour restreindre le résultat. Un même
répertoire peut contenir au plus 10 000 entrées exposées. Les chemins cachés, les liens
symboliques, `target`, `node_modules` et `llvm` sont exclus de la navigation.

**Modifications** filtre l'arborescence sur les modifications Git, y compris les fichiers
supprimés et non suivis. Les compteurs des dossiers résument les descendants modifiés. Les
badges à deux caractères conservent séparément l'état de l'index Git et celui de l'arbre de
travail : `M` signifie modifié, `A` ajouté, `D` supprimé, `R` renommé et `??` non suivi ; un
point signifie inchangé de ce côté. Les états de conflit restent visibles. Le pied de page
distingue une branche Git, un espace de travail sans Git et une inspection Git indisponible.

Sélectionnez un badge de modification ou appuyez sur Alt + Entrée sur un fichier modifié
pour l'examiner. **Indexé (Staged)** compare l'index avec HEAD ; **Arbre de travail**
compare les fichiers enregistrés avec l'index. Un fichier non suivi affiche l'intégralité de
son texte enregistré. Les brouillons non enregistrés de l'éditeur ont un point distinct et
ne font partie d'aucune des deux comparaisons Git. Depuis la vue des modifications, Studio
prend directement en charge l'**indexation** (`workspace.git_stage`), la **désindexation**
(`workspace.git_unstage`) et le **commit** (`workspace.git_commit`) des modifications
examinées ; les opérations destructrices de réinitialisation et d'abandon restent en
dehors de Studio. L'état est actualisé automatiquement via les événements en direct de
l'espace de travail tant que la page est visible ; **Actualiser les fichiers** demande une
mise à jour immédiate. L'actualisation préserve les lignes de fichiers existantes, le
focus clavier et les boutons de révision des modifications. Si un fichier ayant le focus
disparaît, le focus se déplace vers un parent survivant ou une ligne voisine ; une
arborescence vide ramène le focus au filtre de fichiers. L'état Git et les correctifs
décrivent le moment de leur lecture, et non un instantané atomique du dépôt.

### Points de contrôle et recherche dans l'espace de travail {#checkpoints-and-workspace-search}

**Recherche dans l'espace de travail** (`Command/Ctrl + Maj + F`) ouvre un panneau
ancrable permettant de rechercher dans les fichiers enregistrés de l'espace de travail
avec correspondance par expression régulière, mot entier, respect de la casse et filtres
d'inclusion/exclusion de chemins. Sélectionner une occurrence saute directement au fichier
et à la ligne correspondants.

Les **points de contrôle** capturent l'état des fichiers de l'espace de travail sous
`.verum-studio/checkpoints/` afin que vous puissiez expérimenter en toute sécurité avant
des éditions ou refactorisations d'envergure :

- `checkpoint.create` capture un instantané nommé des fichiers suivis de l'espace de travail.
- `checkpoint.list` parcourt les points de contrôle conservés avec leurs horodatages et nombres de fichiers.
- `checkpoint.diff` affiche un aperçu de diff unifié en direct entre un point de contrôle et l'espace de travail courant.
- `checkpoint.restore` ramène les fichiers à l'état du point de contrôle et recharge proprement les onglets ouverts concernés.

Les modifications multi-fichiers (telles que le renommage inter-fichiers `F2` et les lots
d'édition d'agent vérifiés) créent automatiquement un point de contrôle préalable avant
d'écrire les modifications sur disque.

Studio maintient également un observateur de système de fichiers relié au serveur de
langage (`didChangeWatchedFiles`) et pousse en direct vers les onglets connectés les
diagnostics, événements de surveillance, mises à jour Git et notifications de débogage/test
sur un flux Server-Sent Events authentifié (`GET /events`).

Les outils d'agent révisés `verum_files` et `verum_changes` utilisent ces mêmes services de
répertoire, de recherche de chemin et de Git. La découverte sur le système de fichiers
n'établit ni l'analyse du compilateur ni la couverture de preuve. Les propositions de code
source Verum conservent leur capacité restreinte au code source et leur vérification de
révision.

L'ouverture, le rechargement ou la création d'un document vérifie que le brouillon courant
n'a pas changé pendant qu'une lecture ou une confirmation était en attente. Si vous
continuez à taper, Studio conserve ce brouillon et annonce que la transition doit être
réessayée. L'enregistrement d'un brouillon préserve également les modifications effectuées
pendant que la requête d'enregistrement est en cours.

## Examiner le lint du projet {#review-project-lint}

<StudioShot view="diagnostics" hydrate="visible" locale="fr" />

Ouvrez **Résultats → Diagnostics** et sélectionnez **Lint du projet**. Studio analyse les
sources Verum enregistrées dans l'espace de travail et applique la configuration de lint de
chaque paquet. Recherchez par chemin de fichier, règle, message ou suggestion. Choisissez
une gravité pour affiner les résultats. L'onglet indique le nombre de correspondances et le
total lorsqu'un filtre est actif. Le résumé indique également combien de correspondances
sont affichées à l'écran et combien de fichiers ont été acceptés par l'analyseur syntaxique.
Sélectionnez un résultat pour ouvrir son emplacement dans le code source.

Utilisez des guillemets doubles pour rechercher une expression exacte dans un même champ.
Vous pouvez combiner une expression avec des mots séparés. Par exemple,
`main.vr "unused import"` correspond au chemin et à l'expression dans le même résultat. La
correspondance ignore la casse. Un guillemet ouvrant regroupe le reste du texte pendant que
vous tapez.

Appuyez sur **Entrée** dans le champ de recherche du projet pour ouvrir le premier résultat
affiché. **Maj + Entrée** ouvre le dernier résultat affiché. Choisissez **Afficher plus de
résultats** pour inclure le groupe suivant dans la navigation au clavier.

Utilisez **Copier les diagnostics visibles** à côté des filtres du projet pour copier les
résultats affichés dans l'ordre. **Afficher plus de résultats** ajoute les correspondances
suivantes au rapport. Chaque entrée inclut la gravité, la règle, le chemin relatif à
l'espace de travail et le message, ainsi que la ligne et la colonne en base 1 et **Action
suggérée** lorsqu'elle est disponible. Le rapport exclut les charges utiles de modification,
les hachages source et les modifications non enregistrées. Actualisez l'inspection après
avoir modifié les sources enregistrées.

Développez **Fichiers qui n'ont pas pu être analysés** pour ouvrir tout fichier concerné,
même lorsque ses résultats sont filtrés ou sur une page ultérieure. Si un fichier n'a pas pu
être analysé et que le rapport ne comporte aucun diagnostic d'analyseur syntaxique pour lui,
Studio compte une erreur pour ce fichier. Les règles qui parcourent le texte peuvent tout de
même signaler d'autres résultats.

**Action suggérée** affiche le conseil du linter sous le message. Lorsque le linter fournit
également des modifications, choisissez **Examiner la modification suggérée** pour inspecter
le texte exact que la règle modifierait. **Appliquer à l'éditeur** crée une seule
modification annulable. Enregistrez le fichier lorsque la modification est prête. Si la
source a changé après l'inspection, actualisez le rapport avant d'appliquer la modification.

La palette de commandes expose **Inspecter le projet avec le linter**. Les agents utilisent
`verum_lint` et les clients en ligne de commande utilisent `verum lint --inspect`. Chaque
rapport inclut le SHA-256 de la source et les plages de modification UTF-16 pour chaque
fichier concerné. Dans le rapport JSON, le champ optionnel `finding.suggestion` contient du
texte brut. Un résultat peut comporter une suggestion sans modifications applicables
automatiquement. Le serveur de langage inclut la suggestion sur une ligne distincte du
message de diagnostic.

### Exécuteur de tests natif {#native-test-runner}

Studio intègre un **Exécuteur de tests natif** dans le panneau Résultats pour découvrir et
exécuter les suites `@test` dans tout l'espace de travail sans quitter l'éditeur. Filtrez
les tests par nom ou par module, inspectez les statuts réussi/échoué/ignoré et les
diagnostics d'échec par test, et sautez directement vers les assertions en échec. Les
agents invoquent ce même exécuteur via `verum_test`.

## Choisir une langue d'interface {#choose-an-interface-language}

Ouvrez **Paramètres** pour choisir l'anglais ou le russe et inspecter le chemin de l'espace
de travail, l'adresse du serveur et l'état de la connexion. Studio suit initialement une
langue de navigateur prise en charge et mémorise un choix explicite. Le basculement met à
jour l'interface, les libellés d'accessibilité et la recherche dans l'éditeur sans recharger
l'espace de travail ni écarter les brouillons, l'historique d'annulation ou les opérations
actives. Le code source, les diagnostics du compilateur, les rapports de preuve et les
réponses d'agent conservent leur texte d'origine.

## Inspecter une compilation de la bibliothèque standard {#inspect-a-standard-library-build}

Dans **Paramètres → Rapport de la bibliothèque standard**, choisissez un journal de
compilation local comportant une seule ligne `[stdlib-unavailable]` ou un fichier JSON
contenant le rapport issu de cette ligne. Le navigateur lit le fichier sélectionné
localement. Les totaux décrivent la compilation qui a produit le rapport. Une liste vide
laisse le comportement à l'exécution non testé.

Filtrez par n'importe quelle partie d'un nom de module, de fonction ou d'opération. La
recherche ignore la casse des lettres. Les groupes correspondants se développent et le
décompte filtré apparaît séparément des totaux de compilation. Chaque entrée indique le
décalage en octets dans le source du module utilisé pour cette compilation. **Effacer le
filtre** rétablit les groupes précédents. Le choix d'un autre rapport courant efface la
recherche.

Pour comparer des compilations, choisissez le fichier plus ancien sous **Rapport précédent
(optionnel)**. Studio indique quelles opérations sont apparues, lesquelles ont disparu et
lesquelles subsistent. Il regroupe les appels répétés par module, fonction et opération. Le
déplacement d'un appel vers un autre décalage en octets laisse son compteur inchangé.

La comparaison couvre les deux rapports complets. Le champ de recherche filtre uniquement le
rapport courant. Choisissez **Supprimer le rapport précédent** pour revenir à une seule
compilation. Un appel peut disparaître lorsqu'un module quitte la compilation ; utilisez
donc un test d'exécution distinct pour confirmer qu'une fonctionnalité opère correctement.

## Explorer un script {#explore-a-script}

L'expérience de départ est un script Verum complet :

```verum
#!/usr/bin/env verum
let answer = 6 * 7;
print(answer);
```

Choisissez **Exécuter** pour l'exécuter via l'entrée de script stdin du CLI. Le résultat est
`42`. Le tampon soumis est exécuté même s'il n'a pas été enregistré. Le mode script utilise
la même implémentation du langage et de la bibliothèque standard que le CLI ; Studio ne
traduit pas les expériences dans un autre langage.

Ouvrez **Options d'exécution** pour sélectionner le **Mode source**, le budget de temps réel
et les permissions de script. **Déclarations source** préserve la syntaxe de module et
reconnaît un en-tête de script. **Entrée de script** autorise explicitement les instructions
de premier niveau dans le document courant. Ce choix s'applique ensemble à l'analyse dans
l'éditeur, à Exécuter et à Vérifier ; il ne modifie pas la façon dont les fichiers importés
sont analysés. La sélection dure le temps de l'onglet actif du navigateur. Utilisez
l'en-tête de script lorsque l'intention doit accompagner le fichier. Les opérations de
preuve exigent **Déclarations source**.

**Valeurs par défaut source / CLI** préserve la politique de métadonnées d'en-tête du CLI ;
sans politique explicite, l'exécution peut être sans restriction. **Refuser toutes les
autorisations** passe `--deny-all`, effaçant toutes les autorisations, y compris celles des
métadonnées d'en-tête. **Accorder toutes les autorisations** passe `--allow-all`. Ce sont
des contrôles de politique de l'interpréteur, et non une isolation par le système
d'exploitation : la couverture dépend de l'opération d'exécution et ne confine pas chaque
chemin FFI ou d'exécution imbriqué. N'exécutez que du code de confiance.

**Inspecter le plan d'exécution** affiche le hachage source, l'exécutable, le budget et le
mode sélectionné sans démarrer de processus. La modification de la source ou des paramètres
d'exécution invalide le plan affiché. Chaque exécution conserve le même contrat dans son
reçu ; un reçu plus ancien sans mode de permission enregistré est affiché comme **Non
enregistré**. Les vérifications de module et de preuve rejettent les substitutions de
permission de script plutôt que de les ignorer silencieusement. Les outils d'agent utilisent
le même planificateur et lanceur : `verum_plan` inspecte une requête, tandis que l'exécution
suit toujours le flux de révision humaine existant.

**Vérifier le module** exécute `verum check` sur un instantané source. Utilisez-le pour une
source de module, telle que :

```verum
fn main() {
    print(42);
}
```

L'en-tête de script sélectionne l'analyse syntaxique de script pour le CLI, le LSP et
Studio. Les instructions de premier niveau nues exigent **Entrée de script** dans Studio.
Changer de mode invalide l'analyse et les plans même lorsque les octets sources restent
inchangés. Les reçus enregistrent le mode : un mode différent, ou un reçu plus ancien sans
mode enregistré, ne peut pas être présenté comme preuve pour le document courant.

Studio sérialise ses propres enregistrements et compare la révision sur disque avec la
révision que vous avez ouverte avant de remplacer un fichier. Une modification externe
détectée refuse l'enregistrement et laisse votre brouillon disponible pour révision. Il
s'agit d'une détection de conflit optimiste : un processus d'écriture indépendant peut
toujours entrer en concurrence lors du remplacement sur le système de fichiers. Évitez les
écritures simultanées pendant l'application des modifications. L'éditeur ouvre et enregistre
également les fichiers texte UTF-8 ordinaires du projet jusqu'à 512 Kio. Exécuter, Vérifier
et Prouver s'appliquent aux sources `.vr` ; le texte de support utilise l'édition en texte
brut sans diagnostics Verum. Les chemins cachés, la traversée vers les parents, le contenu
binaire et les liens symboliques sont refusés.

## Débogueur VBC interactif {#interactive-vbc-debugger}

Studio inclut un **débogueur interactif VBC de Niveau 0** intégré permettant d'exécuter
des programmes Verum pas à pas directement depuis l'éditeur :

- **Points d'arrêt** : cliquez dans la marge de l'éditeur ou appuyez sur **F9** pour activer ou désactiver des points d'arrêt sur les lignes exécutables.
- **Contrôle d'exécution** : démarrez ou continuez avec **F5**, effectuez un pas principal avec **F10**, un pas détaillé avec **F11**, sortez de la fonction avec **Maj + F11**, arrêtez avec **Maj + F5** ou mettez en pause une session en cours (`debug.pause`).
- **Pile d'appels, variables et registres** : inspectez les cadres de pile actifs, les liaisons locales et les registres VBC à chaque arrêt. Les références CBGR s'affichent avec des **pastilles de référence CBGR** en ligne indiquant le niveau (`&T`, `&checked T`, `&unsafe T`), le genre de référence, la génération, l'époque, les capacités et l'état de vivacité.
- **Console et évaluateur d'expressions** : observez en direct les sorties `stdout` et `stderr` capturées à côté de l'**évaluateur d'expressions** (`debug.evaluate`) permettant d'interroger les valeurs dans le cadre actif.
- **Compteurs de télémétrie CBGR** : suivez en direct le nombre de vérifications CBGR, la répartition par niveau et le nombre d'échecs dans la barre de télémétrie du débogueur pendant l'exécution.

## Inspecter les diagnostics d'exécution {#inspect-runtime-diagnostics}

Choisissez **Exécuter avec les diagnostics d'exécution** dans la palette de commandes, ou
activez **Enregistrer les diagnostics d'exécution** dans les Options d'exécution. La
commande peut avoir sa propre affectation dans les Raccourcis clavier. L'outil d'agent
révisé `verum_run` accepte la même option `runtime_diagnostics: true` et renvoie le même
reçu. Utilisez un exécutable Verum qui prend en charge `--runtime-report`.

**Mesures de répartition de méthodes** enregistre les répartitions VBC (Verum Bytecode)
`CallM` exécutées dans cet interpréteur. Chaque ligne identifie l'instance de module,
l'appelant, la position bytecode, le sélecteur de méthode et le résultat, avec un compteur
d'appels et un temps total/maximal de gestionnaire en nanosecondes. Les lignes sont triées
par temps total de gestionnaire. Il s'agit du temps passé à l'intérieur du gestionnaire de
répartition de méthode : un appel qui entre dans le cadre d'une autre fonction n'inclut pas
l'exécution ultérieure de cette fonction. Les appels synchrones imbriqués peuvent se
chevaucher ; additionner toutes les lignes ne donne donc pas le temps total du programme. La
capture bornée conserve jusqu'à 64 lignes distinctes de site/résultat et signale
explicitement les appels abandonnés. Les appels résolus statiquement et les autres
instructions ne sont pas comptés comme `CallM`.

L'opération conserve un rapport borné des erreurs CBGR (références générationnelles à
capacités) renvoyées par le répartiteur de table de cet interpréteur. Inspectez le type
d'échec, le registre ou l'adresse opaque, les valeurs de génération ou d'époque lorsqu'elles
sont disponibles, la fonction et l'emplacement bytecode. Les compteurs restent des chaînes
décimales afin que les lecteurs JSON ne les arrondissent pas. Le rapport indique si les
vérifications CBGR étaient activées au démarrage de la capture. Au plus 256 observations de
répartition sont conservées ; une capture pleine signale explicitement les observations
abandonnées. Un même échec peut apparaître à plusieurs frontières d'appel.

**File de tâches** affiche un instantané d'au plus 64 tâches coopératives récentes, y
compris des tâches dont les descripteurs ont été abandonnés. Chaque ligne conserve son
identifiant de tâche, son état courant dans l'ordonnanceur et la fonction d'entrée réelle
lorsqu'un cadre a été saisi. Les tâches en échec affichent la même erreur d'interpréteur
enregistrée que celle reçue par un appelant en attente. Le texte d'erreur est limité à 2048
octets UTF-8 ; la troncature et les tâches plus anciennes omises sont explicites. Une tâche
terminée peut renvoyer une valeur d'erreur applicative. L'achèvement n'établit pas la
correction.

L'instantané est collecté lorsque l'exécution CLI se termine ; il ne s'agit pas de
télémétrie en direct issue d'un serveur actif. Les travaux de nursery et les threads de
travail natifs sont hors de cette capture. Un exécutable plus ancien peut omettre
entièrement les observations de tâches ; l'absence ne signifie pas que zéro tâche s'est
exécutée. La capture ne modifie pas l'ordonnancement, ne propage pas un échec détaché au
parent et ne raccourcit pas la durée de vie des descripteurs de tâches.

Le rapport JSON sérialisé dispose d'une limite partagée de **1 Mio**. L'échappement JSON
compte dans cette limite. Si nécessaire, l'exportation supprime des observations entières et
signale des compteurs distincts pour les enregistrements CBGR, sites de méthode et résultats
de tâches omis. Ceux-ci s'ajoutent aux compteurs d'appels abandonnés et de tâches plus
anciennes de la capture. Les erreurs et mesures conservées ne sont pas réécrites pour tenir
dans la limite. L'identité de la source et de l'exécution reste intacte. Les enregistrements
CBGR et de méthodes conservent leur préfixe d'origine ; les enregistrements de tâches
conservent les entrées les plus récentes. Des sections vides accompagnées d'omissions
n'établissent pas qu'aucun échec ne s'est produit.

L'enveloppe `verum.runtime-report/2` exige une comptabilisation `export_loss`, y compris
pour les compteurs nuls. Studio lit également les rapports de version 1, dont la
comptabilisation d'exportation absente n'établit pas de garantie de budget en octets. Les
consommateurs qui ne comprennent que la version 1 doivent rejeter la version 2 plutôt que
d'ignorer silencieusement ses métadonnées de perte.

Le rapport doit correspondre à la fois à l'identifiant d'opération et au hachage source
soumis. Les rapports manquants, mal formés ou discordants restent indisponibles. Ils ne
peuvent pas se transformer en une capture vide réussie. Ce sont des enregistrements de
diagnostic issus d'un processus local de confiance, et non des certificats inviolables pour
des programmes hostiles.

**Révéler la ligne source** ouvre le fichier enregistré de l'espace de travail lorsqu'une
entrée exacte de carte source l'identifie. Studio vérifie la révision de la source avant de
sélectionner la ligne et tient compte de l'en-tête de script synthétique du CLI. Pour les
dépendances et le bytecode mis en cache sans carte source correspondante, le rapport affiche
les emplacements bytecode.

Cette capture ne trace pas les durées de vie d'allocation, les vérifications de référence
réussies, d'autres instances d'interpréteur ou l'exécution native/AOT. Une capture CBGR vide
sans omissions de capture ni d'exportation signifie qu'aucune erreur CBGR couverte n'a été
observée ; elle ne constitue pas une preuve de sûreté mémoire.

## Inspecter les preuves {#inspect-proof-evidence}

<StudioShot view="proof" hydrate="visible" locale="fr" />

Ouvrez l'exemple d'identité. Dans **Options d'exécution**, sélectionnez **Théorème logique**
sous **Portée de la preuve**, sélectionnez `identity` sous **Déclaration de preuve**, puis
choisissez **Vérifier une déclaration** :

```verum
theorem identity(A: Type, x: A): A proof = x;
```

Le worker source vérifie cette déclaration à l'aide du
[profil logique `verum-source-pi-id/1`](./native-proof-replay.md) explicite. Le sélecteur de
déclaration provient de l'analyse courante du compilateur. Il propose des théorèmes
logiques, des lemmes et des corollaires pour la portée logique, ainsi que des fonctions
dotées de postconditions pour la portée finie. Les axiomes et les noms ambigus en double ne
sont pas proposés. La découverte n'implique pas qu'une déclaration soit prise en charge ou
prouvée ; le vérificateur sélectionné la contrôle indépendamment.

Studio mémorise la portée de la preuve et la sélection séparément pour chaque document au
sein de la session connectée. Une cible unique non ambiguë est sélectionnée dès la première
utilisation. La modification du source invalide les actions de preuve jusqu'à l'arrivée
d'une nouvelle analyse. La suppression ou le renommage d'une déclaration sélectionnée impose
de choisir une cible actuelle ; Studio ne lui substitue pas une autre déclaration. Le
verrouillage de la session efface les sélections.

Remplacer le terme de preuve `x` par `A` produit un rejet. Il s'agit d'un jugement de preuve
logique ; cela n'établit ni correspondance avec l'implémentation à l'exécution ni utilité
empirique.

Pour vérifier le corps d'une fonction ordinaire et ses contrats, sélectionnez **Contrat de
fonction fini** puis sélectionnez la fonction. Le
[profil de source fini](./native-proof-replay.md#finite-source-function-contracts) vérifie
les fonctions booléennes et à variantes sans champs, y compris les appels gardés vers des
assistants sous contrat. Un résultat réussi répertorie les contrats de fonction vérifiés et
les obligations d'appel avec leurs propriétaires et appelés. Développez **Rapport complet du
vérificateur** pour inspecter les plages source exactes et le paquet de preuve.

Pour un contrat fini, activez **Check for admissible inputs** afin de prouver séparément qu’il existe des arguments satisfaisant `requires`. Si le domaine est vide, Studio signale un échec de cette vérification même si l’implication est valide. Relancez la vérification pour confirmer un résultat enregistré.

Utilisez **Révéler l'emplacement de la preuve** à côté d'une déclaration, d'une obligation
ou d'un diagnostic localisé pour sélectionner son emplacement exact dans la source. Les
obligations d'appel révèlent le site d'appel ; les contrats de fonction révèlent leur
déclaration. La navigation peut rouvrir le fichier enregistré. Studio vérifie les hachages
de la source et de la plage, préserve les frontières de caractères Unicode et contrôle à
nouveau la révision de l'éditeur avant de déplacer la sélection.

Chaque résultat enregistre le profil sélectionné, la déclaration et la révision source.
Modifier le tampon marque un résultat plus ancien comme appartenant à une autre révision.
Studio valide la réponse du worker par rapport à cette requête, aux identités actuelles de
l'élaborateur source et du vérificateur natif, ainsi qu'à une preuve native complète et
cohérente. Les plages de déclaration et de dépendance doivent correspondre au hachage de la
source capturée ; les plages d'appel doivent se situer à l'intérieur de leur déclaration
propriétaire capturée et désigner un appelé capturé. Un code de sortie nul ou un champ
d'état `verified` seul ne suffit pas. Un succès conservé dépourvu de cette liaison, y
compris une preuve issue d'une autre version du vérificateur, devient non concluant lors de
sa restauration. Le worker configuré et le stockage local des preuves restent de confiance ;
ces contrôles de cohérence ne sont ni des signatures numériques ni une preuve indépendante
de l'implémentation du worker.

Les constructions source non prises en charge restent distinctes des contrats rejetés. Un
plantage du worker, un rapport discordant ou manquant est non concluant ; l'épuisement d'une
limite de ressources n'est pas un théorème rejeté. Les artefacts de preuve disposent du
budget de sortie du worker source, distinct du texte de processus ordinaire, afin que les
paquets complets vérifiés ne soient pas tronqués à la limite du flux de console. Studio décode
les rapports du worker (`SourceReport::decode_for`) et les reçus persistés de tâches de preuve
(`decode_bounded_json` avec `RECEIPT_JSON_NESTING_LIMIT` et les budgets structurels d'`AdmissionLimits`)
via une vérification itérative bornée d'enveloppe JSON sur des piles ordinaires, si bien que
les rapports de preuve profonds dépassant 128 conteneurs JSON sont validés proprement en direct
comme lors des rechargements après redémarrage.

### Proof Infoview et carte thermique CBGR {#proof-infoview-and-cbgr-heatmap}

Aux côtés du rejeu lié aux sources, Studio fournit deux panneaux de méthodes formelles en
direct pilotés par l'analyse du compilateur :

- **Proof Infoview interactif** (**Alt + Maj + P**) : suit le curseur dans les théorèmes,
  lemmes et fonctions sous contrat afin d'afficher les buts de preuve ouverts, les
  hypothèses et des suggestions de tactiques indépendantes du solveur. Un **REPL d'essai
  de tactiques** en ligne vous permet de tester des tactiques candidates sur le but
  courant sans modifier le tampon, tandis que des bannières d'honnêteté signalent tout
  avertissement d'**axiome transitif** ou de **dépendance non prouvée** (`admit` / `sorry`
  / appelés non vérifiés) affectant la déclaration.
- **Analyse d'échappement et carte thermique des références CBGR** (**Alt + Maj + E** pour l'analyse d'échappement ; **Alt + Maj + P** pour le Proof Infoview et la carte thermique CBGR) : superpose directement les
  niveaux d'analyse d'échappement dans l'éditeur afin que vous puissiez distinguer d'un
  coup d'œil les références par défaut `&T` (Niveau 0), les références `&checked T`
  prouvées par le compilateur (Niveau 1) et les références `&unsafe T` (Niveau 2). Pour
  les références prouvées sûres à l'échappement par le compilateur, appuyez sur
  **Alt + Maj + C** (ou utilisez l'action de code en ligne) pour une promotion sûre en un
  clic de `&T` vers `&checked T`.

## Travailler avec un agent {#work-with-an-agent}

Dans Collaborateur, choisissez un fournisseur, puis **Connecter**. Codex utilise un CLI
Codex local avec app-server v2 et des outils dynamiques. Antigravity utilise un CLI `agy`
local qui prend en charge l'Agent Client Protocol (ACP) via `agy acp`. La connexion vérifie
le protocole et la session enregistrée du fournisseur. **Se connecter** utilise le propre
flux de compte du fournisseur, ChatGPT pour Codex ou Google pour Antigravity. Studio
conserve un profil distinct pour chaque fournisseur dans le répertoire local de données
d'application du système d'exploitation sous `VerumStudio`. Les conditions d'accès au compte
et les limites d'abonnement s'appliquent.

Antigravity reçoit le texte que vous envoyez et utilise le modèle par défaut du compte. Il
s'exécute dans un répertoire de travail privé. Studio vérifie les restrictions d'outils du
profil avant de transmettre une invite. Un `/` initial invoque la syntaxe de commande du
CLI, c'est pourquoi Studio rejette cette saisie dans une conversation textuelle.

Choisissez un rôle avant d'envoyer le premier message. Un **Auteur** Codex reçoit le tampon
d'éditeur sélectionné, y compris les modifications non enregistrées, ainsi que sa révision
enregistrée. Il peut proposer un remplacement de source ou demander une exécution, une
vérification ou une preuve Verum. Examinez la proposition exacte avant de l'accepter. Un
remplacement requiert la révision attendue sur disque.

Pour `verum_run`, `verum_check` et `verum_proof`, l'hôte construit le plan à partir de la
requête exacte en attente d'approbation dans le tour actif de l'auteur. Développez
**Inspecter la source exacte** pour lire le texte soumis. Vérifiez son chemin et son
SHA-256, l'exécutable, le mode d'analyse et la limite de temps. Les exécutions affichent
également le mode de permission de script et le réglage des diagnostics d'exécution. Les
vérifications de preuve affichent la déclaration et le profil de preuve. L'aperçu laisse la
requête en attente. En cas d'échec, **Refuser** est la seule action disponible. Lorsque
l'opération se termine, la réponse de son outil inclut le reçu complet et ne signale un
succès que pour l'état `succeeded`. Lisez le rapport du vérificateur pour obtenir un
jugement de preuve. Le reçu enregistre la connexion, la conversation et le tour, ainsi que
le `review_id` émis par l'hôte pour la requête approuvée. Sélectionnez **Ouvrir le reçu
d'opération** sur la requête terminée pour voir son reçu dans **Résultats**. Joindre
l'opération à un dossier de preuve inclut ces identifiants tels qu'ils ont été enregistrés.
Pour les anciens reçus d'agent sans identifiant de révision, le tour est l'identifiant le
plus spécifique disponible.

Utilisez un **Réviseur** Codex pour une évaluation fraîche. Indiquez-lui la question, le
comportement attendu et les identifiants d'exécution qu'il doit inspecter. Studio envoie le
chemin sélectionné et la révision enregistrée avec la tâche. Le réviseur peut inspecter le
code enregistré, les modifications Git, les diagnostics du compilateur, les définitions et
les reçus d'opération conservés. L'hôte restreint ce rôle à des lectures révisées tout au
long de la conversation. Pour lancer une révision indépendante pendant que l'auteur
travaille, choisissez **Nouvelle conversation**, sélectionnez **Réviseur** et envoyez la
question de révision. Utilisez le sélecteur **Conversation** ou la commande clavier
**Changer de conversation** pour passer de l'une à l'autre. Chaque conversation conserve son
propre brouillon, sa transcription et son historique d'événements. Une demande de révision
en arrière-plan apparaît dans le panneau Collaborateur. Basculez vers sa conversation pour
l'inspecter et l'approuver. **Arrêter** interrompt le tour sélectionné. Ces conversations
appartiennent à l'onglet actif du navigateur et à la session du fournisseur.

Utilisez **Transférer le message…** sur une réponse d'agent terminée pour la partager avec
une autre conversation. Choisissez le destinataire et examinez le texte exact. Studio
identifie l'expéditeur et le destinataire par leur connexion de fournisseur et leur
identifiant de conversation, sélectionne la réponse par son numéro de séquence d'événement
et vérifie le SHA-256 de son texte UTF-8. **Envoyer dans la boîte de réception** stocke le
message approuvé dans la boîte aux lettres du projet. Ouvrez **Messages partagés** pour lire
le texte remis. **Projet entier** permet à l'opérateur de retrouver un transfert après la
fin de sa session fournisseur d'origine. La remise laisse à l'opérateur la décision
d'enclencher le tour suivant du destinataire.

Un auteur Codex peut proposer un transfert avec `verum_handoff`. L'opérateur examine le même
message avant sa remise. Un auteur ou un réviseur Codex peut demander `verum_inbox` pour
lire sa propre boîte aux lettres. Pour une conversation Antigravity, ouvrez **Messages
partagés** et insérez la citation reçue dans le brouillon avant de l'envoyer.

Développez **Ordre des actions** dans Collaborateur pour inspecter la conversation
sélectionnée. L'hôte suit chaque identifiant de révision à travers les appels entrelacés. Il
vérifie que l'approbation précède l'envoi et que le résultat appartient au même outil, au
même tour et à la même révision. Le refus d'une requête y met fin avant son envoi. Une
séquence **vérifiée** peut inclure un appel en échec ou un refus avant envoi. L'hôte
conserve jusqu'à 128 étapes par conversation. **Incomplet** identifie une décision en
attente, un appel non terminé, des étapes omises ou une exécution terminée à laquelle il
manque son reçu ou son identifiant de révision. **Violation** identifie la première
observation conflictuelle.

Les auteurs et réviseurs Codex peuvent demander `verum_action_sequence` sans arguments pour
inspecter leur propre conversation. L'instantané renvoyé exclut cette lecture en cours et
nomme son identifiant de révision dans `inspecting_review`. Le panneau de l'opérateur inclut
la lecture dans l'ordre des actions de la conversation.

Depuis la vue d'architecture, choisissez **Inspecter les preuves du document** ou le bouton
de preuve à côté d'une déclaration. Le dossier affiche la révision exacte de la source, la
portée de l'analyse du compilateur, le nombre de diagnostics du document et les contrats ou
champs de la déclaration sélectionnée. Développez **Preuves lisibles par machine** pour
inspecter le dossier complet, ou utilisez **Copier le dossier** pour le transmettre à un
réviseur.

L'outil révisé `verum_evidence` accepte un chemin d'espace de travail et
`expected_source_hash`. Utilisez l'identifiant de déclaration et la révision du projet issus
de `verum_analyze` pour figer la même sélection. Un `operation_id` optionnel attache une
opération conservée à son document d'entrée exact. Pour l'attacher à une déclaration
particulière, le rapport du vérificateur doit également identifier cette déclaration par son
nom, sa plage d'octets UTF-8 et son condensat. La révision du projet d'une exécution n'est
pas enregistrée. Le dossier indique séparément la révision du projet du
compilateur. Utilisez **Inspecter les preuves de l'opération** dans Résultats lorsque
l'éditeur correspond à l'entrée de l'opération.

Par exemple, demandez au réviseur d'inspecter une exécution avec `verum_receipt`. Fournissez
l'identifiant d'exécution exact et, lors de l'évaluation d'une source spécifique, son
`expected_source_hash`. Un hachage discordant est refusé. Une exécution de script réussie
établit un résultat observé pour cette invocation. Pour un théorème, inspectez la
déclaration, le profil de preuve et le résultat du vérificateur. Pour une affirmation
concernant l'exécution native, inspectez les preuves supplémentaires reliant le modèle à
cette implémentation.

### Barrière de vérification synchrone et panoplie d'outils d'agent {#synchronous-verify-gate-and-agent-toolset}

Avant qu'un lot d'édition proposé par un agent ne soit présenté pour acceptation, Studio
exécute une **barrière de vérification synchrone** sur la révision candidate et signale
directement sur la proposition les violations de politique et d'architecture :

- **Vérifications d'honnêteté des règles d'architecture (`ARH-001`..`ARH-009`)** et
  **contrôles d'anti-motifs ATS-V (`ATS-V-AP-043`)** protégeant contre les contrats
  vacuitaires, les fuites silencieuses d'axiomes ou d'`admit` et les ruptures de
  frontières architecturales.
- **Vérifications de régression CBGR (`CBGR-REG-001`, `CBGR-REG-002`)** détectant les
  rétrogradations involontaires de références du Niveau 1 vers le Niveau 0 ou
  l'introduction de `unsafe` non contrôlés.
- **Vérifications d'escalade de capacités (`CAP-ESC-001`)** signalant les nouvelles
  capacités de contexte `using` qui élargissent l'autorité d'une déclaration.

En complément de `verum_files`, `verum_changes`, `verum_lint`, `verum_plan`, `verum_run`,
`verum_check`, `verum_proof`, `verum_analyze`, `verum_project`, `verum_format`,
`verum_evidence`, `verum_receipt`, `verum_handoff`, `verum_inbox` et
`verum_action_sequence`, Studio expose les outils d'agent révisés suivants :

| Outil | Rôle |
| --- | --- |
| `verum_test` | Exécute l'Exécuteur de tests natif de l'espace de travail avec filtres facultatifs par nom ou module et renvoie des diagnostics structurés de réussite/échec. |
| `verum_grep` | Recherche dans les fichiers enregistrés de l'espace de travail avec filtres par expression régulière, mot entier, casse et chemin. |
| `verum_cbgr` | Inspecte les niveaux d'analyse d'échappement CBGR et les candidats à une promotion sûre `&T` → `&checked T` pour un fichier. |
| `verum_proof_view` | Interroge l'état de but de Proof Infoview, les hypothèses, les suggestions de tactiques et les avertissements d'axiomes transitifs ou de dépendances non prouvées à une position du curseur. |
| `verum_verify_proposal` | Exécute la barrière de vérification synchrone (`ARH-001`..`009`, `CBGR-REG-001/002`, `CAP-ESC-001`, `ATS-V-AP-043`) sur un lot d'édition candidat avant revue. |
| `verum_explain` | Consulte les explications structurées et les recommandations de remédiation pour les codes de diagnostic du compilateur, du linter et de la vérification. |

Les clients locaux utilisent les protocoles documentés des fournisseurs.
[Authentification et outils de Codex app-server](https://learn.chatgpt.com/docs/app-server)
· [Antigravity CLI et ACP](https://antigravity.google/docs/cli/acp). L'intégration
d'abonnement Claude n'est pas fournie : la
[documentation du SDK Claude Agent](https://code.claude.com/docs/en/agent-sdk/overview)
exige l'approbation d'Anthropic pour les produits tiers proposant la connexion par
abonnement Claude. Studio ne substitue pas un flux par clé API à cette exigence.

## Garder une expérience inspectable {#keep-an-experiment-inspectable}

Studio conserve chaque source soumise et chaque reçu d'exécution sous `.verum-studio/runs/`
dans l'espace de travail. Un reçu enregistre l'opération, le hachage source, le chemin de
l'exécutable, le budget de temps, la sortie, les informations de sortie de processus et le
rapport de preuve lorsqu'il est disponible. Les résultats récents sont restaurés après un
redémarrage ; une exécution interrompue par un arrêt est non concluante.

Cela lie le résultat à la source d'entrée, et non à une copie figée de toutes les
dépendances du projet, du binaire du compilateur ou du système d'exploitation. Les fichiers
importés peuvent changer indépendamment. Conservez ces artefacts séparément lorsqu'une
affirmation reproductible à l'échelle du projet entier les requiert.

Au plus deux opérations s'exécutent simultanément. Chaque flux de sortie est borné ; la
limite externe de temps réel est configurable jusqu'à cinq minutes. L'annulation termine le
processus enfant ; sous Unix, elle termine également son groupe de processus. Le worker de
preuve applique en plus ses propres limites d'admission et de processus. Ces bornes ne
prouvent pas que chaque opération arithmétique interne soit interruptible ou imputée à un
budget de travail sémantique.

## Inspecter l'analyse du langage et la structure du projet {#inspect-language-analysis-and-project-structure}

<StudioShot view="architecture" hydrate="visible" locale="fr" />

Studio exécute le même service LSP que celui utilisé par `verum lsp` sur un worker d'analyse
dédié doté de **files prioritaires rapide/lente** : les requêtes interactives (survol,
complétion, aide à la signature, navigation et jetons sémantiques) restent réactives sur
la voie rapide tandis que les vérifications complètes de l'espace de travail et la
vérification formelle s'exécutent sur la voie lente, et un observateur de système de
fichiers propage les modifications externes via `didChangeWatchedFiles`. Les diagnostics
portent sur le tampon courant, y compris les modifications non enregistrées.

Dans l'éditeur, le serveur de langage pilote la **coloration par jetons sémantiques**
(distinguant visuellement les symboles `&checked`, `&unsafe`, `deprecated` et `async`), le
**pliage de code LSP**, l'**aide à la signature** avec suivi en direct de
`activeParameter`, les **indications intégrées (Inlay Hints)** (types inférés et noms de
paramètres), la **hiérarchie des appels** (**Alt + Maj + H**), la **hiérarchie des
types**, **Aller à la définition de type**, **Aller à l'implémentation** (**Alt + Shift + F12** ; **Alt + F12**
ouvre **Peek Definition**), les **symboles du document et de l'espace de travail** (**Command/Ctrl + Maj + O** /
**Alt + Maj + O**), ainsi que **Rechercher toutes les références** (**Maj + F12**).
Sélectionnez l'indicateur d'analyse dans la barre d'état de l'éditeur pour
ouvrir **Diagnostics**. Les diagnostics provenant d'une déclaration importée affichent le
fichier de dépendance et sa propre plage source. Ils ne soulignent pas de texte dans le
fichier importateur. En sélectionner un ouvre la dépendance et vérifie son hachage source
ainsi que la révision du projet avant de sélectionner la plage ; des sources modifiées
exigent une nouvelle analyse.

Dans **Fichier courant**, recherchez par code de diagnostic, message ou chemin. La recherche
inclut les notes du compilateur et les emplacements associés. Saisissez plusieurs mots pour
exiger chacun d'eux, dans n'importe quel ordre. Comme dans le lint du projet, les guillemets
doubles gardent une expression groupée. Par exemple, `E400 "type mismatch"` exige à la fois
le code et l'expression. Choisissez une gravité pour affiner davantage les résultats. Le
compteur de l'onglet indique les résultats correspondants et le total, dépendances
comprises.

Dans le champ de recherche des diagnostics, appuyez sur **Entrée** pour ouvrir la première
correspondance affichée ou sur **Maj + Entrée** pour ouvrir la dernière. Les deux raccourcis
peuvent ouvrir une dépendance. La recherche reste en place lorsque vous revenez à la liste.

**F8** et **Maj + F8** naviguent entre les résultats correspondants dans le fichier ouvert.
Lorsque la seule correspondance est déjà sélectionnée, l'une ou l'autre touche ouvre son
info-bulle. Sélectionnez un résultat de dépendance dans la liste pour ouvrir sa source.
Utilisez **Réinitialiser les filtres** ou appuyez sur **Échap** dans les contrôles de filtre
pour afficher à nouveau tous les résultats. **Lint du projet** conserve ses propres réglages
de recherche et de gravité. Pendant que cette vue est ouverte, **F8** et **Maj + F8**
parcourent tous les diagnostics du fichier courant. Revenez à **Fichier courant** pour
réutiliser ses filtres.

Sélectionnez un diagnostic pour accéder à sa plage source. Développez **Détails du
compilateur** à côté d'un résultat pour lire les notes du compilateur et l'action suggérée.
L'éditeur affiche les mêmes détails dans son info-bulle de diagnostic. Pour les erreurs à
l'intérieur d'une fonction, la note nomme la déclaration englobante lorsque le compilateur
parvient à la localiser. L'outil d'analyse de l'agent reçoit ces notes et suggestions avec
le diagnostic.

Une opération enregistrée peut comporter des messages dans **Diagnostics / erreur
standard**. Studio propose une recherche explicative pour chacun des huit premiers codes
distincts dans les lignes d'erreur et d'avertissement formatées. Sélectionnez un code pour
lire son explication. Une fois l'opération terminée, sélectionnez un emplacement tel que
`src/main.vr:2:19` pour ouvrir la ligne et la colonne correspondantes. Studio répertorie
jusqu'à huit emplacements distincts dans les fichiers Verum de l'espace de travail. Pour
**Vérifier**, le nom de fichier temporaire est mis en correspondance avec le fichier que
vous avez vérifié. Pour **Vérifier** comme pour **Exécuter**, le fichier d'entrée doit
toujours correspondre à la source enregistrée, y compris les modifications non enregistrées.
Si le compilateur marque une expression avec des accents circonflexes et que la ligne source
entière correspond, Studio sélectionne cette expression. Par exemple, lorsqu'un diagnostic
souligne les deux chiffres de `42`, le lien sélectionne les deux chiffres. Si le
soulignement est absent ou ambigu, le lien place le curseur à la colonne signalée. Un
emplacement dans une dépendance renvoie au tampon ouvert ou à la version sur
disque.

Un programme peut également afficher du texte dans ce format. Studio préserve la sortie
d'origine et l'état de l'opération. L'ouverture d'un emplacement ou d'une explication laisse
la source inchangée.

Choisissez **Correction rapide / Actions de code** à côté d'un résultat dans le fichier
ouvert pour demander des actions uniquement pour ce résultat. L'éditeur conserve sa
sélection. Pour un résultat dans une dépendance, ouvrez d'abord la dépendance.

Lorsque le compilateur fournit une modification de texte, **Détails du compilateur** affiche
son titre. Vous pouvez rechercher le titre dans le filtre des diagnostics. Sélectionnez un
titre dans le fichier ouvert pour prévisualiser la modification. Studio demande au service
de langage une action actuelle et vérifie que son fichier, sa plage et son remplacement
correspondent toujours. Si l'action a changé ou si plusieurs actions correspondent,
sélectionnez à nouveau le résultat courant.

Par exemple, le compilateur peut proposer de corriger un champ mal orthographié lorsqu'il
existe une seule correspondance proche parmi les champs visibles. Pour un initialiseur
abrégé, vérifiez que l'aperçu conserve la variable d'origine à droite des deux-points.

Pour un contexte inconnu dans une liste `using`, **F8** sélectionne le nom. Appuyez sur
**Ctrl + .** (**Cmd + .** sur macOS) pour demander des actions de code pour la sélection.
Studio envoie les diagnostics situés à cette sélection au service de langage. Des
refactorisations peuvent également apparaître dans la liste.

Choisissez une modification de texte pour examiner ses emplacements, le texte supprimé et le
texte inséré. **F2** ouvre un aperçu unifié de diff multi-fichiers après la saisie d'un
nouveau nom de symbole. Pour les modifications sur un seul fichier, **Appliquer à
l'éditeur** met à jour le tampon courant afin que vous puissiez enregistrer lorsque vous
êtes prêt ; **Annuler** laisse le tampon intact.

Le renommage multi-fichiers `F2` et les refactorisations inter-fichiers utilisent une
application atomique par comparaison et échange (`workspace.apply_edits`) : Studio vérifie
la révision attendue de chaque fichier cible, crée automatiquement un point de contrôle
préalable sous `.verum-studio/checkpoints/`, applique toutes les modifications ensemble et
revient proprement en arrière en cas de discordance de révision afin qu'aucun renommage
partiel n'atterrisse sur disque. Si vous avez modifié un tampon cible pendant l'attente,
redemandez l'action.

Dans **Diagnostics**, sélectionnez **Fichier courant** et choisissez **Copier les
diagnostics visibles** à côté des filtres pour copier un rapport dans l'ordre d'affichage.
Pour recueillir uniquement les erreurs d'une dépendance, sélectionnez **Erreur** et
saisissez son chemin dans la zone de recherche. Vous pouvez aussi donner le focus au bouton
de copie et appuyer sur **Entrée**. La copie est disponible tant que l'analyse courante
comporte au moins un résultat correspondant. Cette vue inclut les diagnostics des
dépendances. Pour les sources enregistrées dans l'ensemble de l'espace de travail, voir
[Examiner le lint du projet](#review-project-lint).

Utilisez **Copier le diagnostic** à côté d'un résultat dans **Fichier courant** pour
préparer un rapport de bogue. Le texte inclut la gravité, le code lorsqu'il est disponible,
le fichier ainsi que la ligne et la colonne en base 1. Il inclut le message complet, les
notes, les actions suggérées et les emplacements associés, même lorsque **Détails du
compilateur** est replié. Les emplacements de fichiers utilisent des chemins relatifs à
l'espace de travail. Si Studio ne parvient pas à résoudre un chemin dans l'espace de
travail, il conserve la ligne et la colonne et omet le chemin.

Studio vérifie que l'analyse est à jour avant de copier. Si votre navigateur bloque le
presse-papiers, autorisez l'accès au presse-papiers et réessayez. Relisez le rapport avant
de le partager. Studio ne joint pas le tampon de l'éditeur, mais les messages du compilateur
peuvent citer votre code source.

Lorsqu'une écriture invaliderait un témoin dépendant, le diagnostic principal sélectionne la
cible d'écriture ou le nom de la méthode mutatrice. Son emplacement associé sélectionne la
projection de champ antérieure qui a établi le type du témoin. Les deux plages suivent les
modifications apportées au tampon courant.

La complétion et le survol utilisent le serveur de langage, et **F12** accède à une
définition. La navigation vers un autre fichier préserve le flux de révision existant pour
les modifications non enregistrées.

**Structure** projette les déclarations, les exigences de contexte, les préconditions et les
postconditions à partir de l'AST analysé par le serveur de langage. Sélectionnez une
déclaration ou une clause pour revenir à sa plage source exacte. Les cartes de théorème,
lemme et corollaire fournissent une action de preuve logique ; les fonctions dotées de
postconditions fournissent une action de contrat fini. Ces actions utilisent le même modèle
de déclaration courant que le sélecteur de preuve. L'inspecteur de projet combine
l'inventaire des fichiers de l'espace de travail avec les instantanés de documents analysés.
Chaque instantané porte sa version de document, son hachage source et son hachage de
génération du projet. Les dépendances fermées peuvent être marquées comme **Source
indexée** : leurs déclarations sont disponibles pour les importations, tandis que leurs
corps n'ont pas reçu la vérification de tampon ouvert. Les autres fichiers sont marqués
comme non analysés. Les révisions source invalides ou en attente n'affichent pas une
structure plus ancienne comme étant à jour.

Ouvrez **Fichiers du projet** sous **Architecture des sources** pour parcourir les sources
de l'espace de travail par ordre de chemin. **Charger plus de fichiers source** ajoute la
page suivante et garde les fichiers précédents disponibles. L'outil d'agent `verum_project`
utilise le même inventaire. Passez `workspace.next` comme `after` pour continuer. Un curseur
nul marque la dernière page.

**Structure** affiche également les déclarations
[`@arch_module`](../architecture-types/index.md) sur leur module ou élément propriétaire.
**Architecture déclarée** signifie que l'attribut a été interprété par le même analyseur du
noyau utilisé par le compilateur. Cela ne signifie pas que les contraintes déclarées aient
été vérifiées ni que le module soit prouvé. Les arguments explicites, tels que `foundation`,
`stratum` et `lifecycle`, conservent leur orthographe source. Sélectionnez une valeur
d'argument ou le nom de l'attribut pour accéder à sa plage exacte dans la révision capturée.

Développez **Interprétation du noyau et valeurs par défaut** pour inspecter la forme
canonique, y compris les valeurs fournies par l'analyseur. Ces valeurs par défaut sont
distinctes des arguments explicites de la source. Une **Déclaration d'architecture
invalide** conserve ses arguments et signale l'erreur d'interprétation sans présenter de
forme canonique. Si le fichier ne peut pas être analysé, les déclarations d'architecture
sont indisponibles ; une annotation absente n'établit pas la correction architecturale.

Les demandes d'analyse et de preuves des agents reçoivent ces mêmes états de déclaration,
arguments et plages source dans l'instantané lié à la révision. Les diagnostics du
compilateur, les exécutions et les résultats de preuve restent des preuves distinctes ; une
annotation de cycle de vie ne peut pas se substituer à une vérification de preuve réussie.

Le service partagé résout les importations par chemin de module par rapport aux sources
capturées du projet et aux dépendances de chemin locales, en utilisant le registre des
modules du compilateur et la préparation des déclarations. **Structure** affiche les
liaisons d'importation résolues et les types de déclaration inférés ; les définitions
importées mènent à leur source déclarante, y compris à travers les alias et les
réexportations. Les modifications de dépendances qui changent une interface exportée
revérifient les consommateurs concernés, tandis que les modifications limitées au corps
réutilisent les vérifications en cache des consommateurs grâce aux empreintes d'interface
insensibles aux positions et rafraîchissent les plages de définition sur place. Utilisez
le contrôle d'actualisation du projet après des modifications externes ; revenir sur le
focus actualise également l'analyse source courante.

Ouvrez **Architecture des sources** sur un fichier de projet enregistré pour inspecter le
module sélectionné. **Importé par** répertorie les modules qui en importent des liaisons, y
compris les fichiers fermés dans l'éditeur. **Importe depuis** regroupe les noms résolus du
module sélectionné par fournisseur. Développez un module pour voir le `mount` d'origine et
ses noms locaux. Sélectionnez la directive mount pour visiter sa plage source, ou un nom
doté d'une définition dans l'espace de travail pour visiter sa déclaration.

**Dépendants d'importation indirects** répertorie les modules atteignables via deux
importations résolues ou plus, triés par distance la plus courte. Développez un module pour
inspecter l'une des chaînes les plus courtes et sélectionnez une directive mount pour
visiter sa source. La vue utilise les mêmes arêtes de résolveur liées à la révision exposées
aux outils d'agent ; elle ne déduit pas de liens par correspondance textuelle ou conventions
de nommage. Les cycles ne répètent pas les modules. Il s'agit d'une accessibilité
d'importation, et non d'une preuve qu'une modification change le comportement. Des
importations non résolues et des sources hors de l'index peuvent masquer des chemins
supplémentaires.

La ligne de couverture montre les modules inspectés par rapport aux sources indexées, aux
importations non résolues et aux sources qui n'ont pas pu être inspectées. Développez-la
pour voir les lacunes d'analyse syntaxique ou d'enregistrement de module ainsi que les
échecs du résolveur, y compris pour les fichiers fermés. Filtrez la liste et révélez des
entrées supplémentaires sans afficher tout l'index d'un coup. Sélectionnez une source ou une
directive mount pour visiter son emplacement. Une liste vide d'arêtes résolues n'établit pas
l'isolation lorsque la couverture est incomplète. Le module sélectionné affiche également
ses propres échecs et les messages de son résolveur. La configuration détermine quelles
importations sont actives. Les relations décrivent la résolution de noms pour la révision du
projet affichée. Pour établir si un chemin s'exécute ou si un contrat tient, lancez
l'exécution ou la preuve correspondante. Les outils d'agent reçoivent les mêmes relations
dans `import_topology` depuis `verum_project`. La topologie identifie sa portée comme
`indexed-source-mounts`, porte la révision du projet et attache l'identité source capturée à
chaque relation ou échec. Studio refuse de combiner ces résultats avec une révision de
projet ou un hachage source différent. Les versions d'éditeur sont actualisées même lorsque
les octets source restent inchangés. Ce sont des relations d'importation ; elles n'affirment
ni flux de données, ni ordre d'exécution, ni couverture de preuve.

Un manifeste de projet sélectionne l'agencement du projet : `src/` est la racine des sources
lorsque ce répertoire existe. Sans manifeste, le répertoire de l'espace de travail est la
racine des sources ; un sous-répertoire `src/` imbriqué reste un espace de noms de module
ordinaire et ne masque pas les scripts placés à côté.

Une nouvelle entrée non enregistrée peut tout de même utiliser les importations du projet,
les types et la navigation vers les définitions, y compris lorsque son chemin se trouve en
dehors de `src/` mais à l'intérieur de l'espace de travail. Son identité de module et son
tampon d'éditeur sont capturés ensemble. Les entrées hors de l'agencement des sources
participent via leurs sessions de document sans exiger de fichier sur disque. Un
propriétaire de module en conflit est diagnostiqué plutôt que choisi selon l'ordre des
fichiers. Les mêmes règles s'appliquent au mode source déclaré et au mode script explicite.

`verum studio` utilise les métadonnées de la bibliothèque standard intégrées au compilateur
de la version. Le serveur autonome accepte
`--stdlib-metadata /path/to/runtime.core_metadata` issu de la version correspondante.
L'éditeur, la vue Structure et les outils d'agent révisés partagent la même identité de
métadonnées et la même analyse de types. Les types de déclarations exportées conservent leur
module déclarant à travers les importations renommées, y compris les références imbriquées
et les arguments génériques. L'orthographe privée d'importation d'une bibliothèque ne crée
pas un nouveau type public. Les réexportations publiques préservent le propriétaire de la
déclaration source plutôt que le module d'archive contenant un descripteur copié ; des
déclarations sans rapport portant le même nom n'établissent pas d'identité. Les symboles de
bibliothèque sans texte source affichent leurs types et leur module déclarant sans cible de
navigation. Dans **Diagnostics**, la portée de l'analyse identifie les fichiers source et
les informations de bibliothèque utilisés pour la révision courante. Lorsque Studio a
utilisé des métadonnées de version, développez la portée pour voir sa version de schéma et
son condensat SHA-256. Modifier le document efface la portée précédente jusqu'à ce que
l'analyse se termine.

Les cogs binaires installés et l'ensemencement de protocoles génériques uniquement depuis
les sources restent en dehors de ce chemin d'éditeur. La compilation complète du projet et
l'acceptation des preuves nécessitent toujours l'opération CLI correspondante. Les requêtes
d'analyse disposent d'un budget partagé de 30 secondes, temps d'attente en file inclus. Les
requêtes expirées ou abandonnées signalent une annulation coopérative à l'analyse du
compilateur ; les requêtes expirées en file d'attente sont ignorées. Les points de contrôle
du compilateur interrompent le travail arrêté sans publier de verdict réussi ni conserver
d'information de typage partielle. Il s'agit d'une annulation coopérative, et non d'une
garantie d'exécution en temps réel. L'ouverture d'une autre source enregistrée inchangée
réutilise l'analyse valide des documents déjà ouverts. Les modifications sans rapport
réutilisent également les vérifications terminées lorsque leurs entrées de module observées
correspondent toujours ; les modifications limitées au corps dans une dépendance
réutilisent les vérifications en cache des consommateurs grâce aux empreintes d'interface
insensibles aux positions et rafraîchissent les plages de définition sans revérifier le
typage des consommateurs inchangés, tandis que les changements d'interface déclenchent la
revérification des dépendants concernés. Une analyse ayant expiré n'est pas une
vérification réussie. La vue des
déclarations et des contextes est une projection source destinée à explorer Architecture as
Type ; elle ne constitue pas une preuve de correspondance d'implémentation à l'exécution.
Voir [portée de l'analyse LSP](./lsp.md#diagnostics) pour les limites de capture source et
la couverture des dépendances. L'analyse en direct et le planificateur d'opérations
partagent le mode source sélectionné. Les demandes d'agent acceptent `source_mode: "source"`
ou `source_mode: "script"`, avec `source` par défaut ; le dossier de preuves exige le même
mode dans son analyse et dans l'opération conservée.

Les outils d'agent révisés `verum_analyze` et `verum_project` utilisent ce même service et
ce même format d'instantané. L'analyse peut inspecter la source soumise sans l'écrire sur
disque ; omettre la source analyse le fichier enregistré. L'inspection du langage ne peut
pas exécuter de commandes LSP arbitraires ni contourner les restrictions de chemin de
l'espace de travail. L'outil révisé `verum_format` renvoie des modifications liées à la
révision via le même formateur sans écrire de fichiers ; l'application d'une proposition
reste une révision distincte.

Le transport MCP, un graphe d'architecture inter-modules complet, l'importation d'artefacts
de cas natifs et la reprise durable de conversation ne sont pas intégrés à Studio. Les
outils en ligne de commande existants restent des capacités distinctes.
