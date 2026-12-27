---
sidebar_position: 3
title: "Paquets Cog"
description: "Documentation Verum : paquets Cog."
locale: "fr"
canonicalId: "tooling/cog-packages"
canonicalSha256: "c1f8985cd603dcea"
slug: "/fr/docs/tooling/cog-packages"
---

# Paquets Cog {#cog-packages}

Un **cog** est l’unité de distribution de paquets de Verum. La CLI de gestion des paquets publie
les archives sources et les métadonnées vers un registre HTTP configuré. Les archives compilées `.vbca`
disposent d’un [flux de précompilation](/fr/docs/reference/cli-commands#verum-cog-precompile) distinct.

Le registre de référence implémente l’authentification par jeton bearer, l’admission d’archives
et des enregistrements de versions immuables. Les opérateurs peuvent utiliser le stockage sur système de fichiers par défaut ou choisir PostgreSQL.
Pour vérifier votre cog localement, exécutez `verum package publish --dry-run`.

Un interpréteur macOS compilé avec une archive de bibliothèque standard plus ancienne peut lier son
port TCP et accepter des connexions sans renvoyer de réponse HTTP. Avant de
téléverser un paquet vers une instance auto-hébergée, envoyez un
`GET /api/v1/cogs/publish` non authentifié. Une route de publication fonctionnelle renvoie
`405 Method Not Allowed` avec `Allow: POST`. Cela permet de vérifier la route HTTP.
Pour un contrôle de persistance, publiez sur un registre de test, redémarrez-le avec le même
stockage et récupérez la version par nom et numéro de version.

Pour PostgreSQL, appliquez les deux migrations de schéma du registre dans l’ordre, accordez à son rôle
d’exécution `SELECT` et `INSERT` sur `public.verum_publications`, et définissez
`VERUM_REGISTRY_STORAGE=postgres`. La migration de projection refuse une table
héritée déjà peuplée ; elle n’invente pas de métadonnées de version manquantes.

L’adaptateur stocke l’enregistrement complet ainsi que son nom, sa version et sa projection d’index
en une seule insertion. Une nouvelle tentative identique doit correspondre aux octets et à la projection d’origine ;
un contenu différent aux mêmes coordonnées renvoie un conflit. Les vérifications au niveau PostgreSQL
testent les écritures concurrentes, l’annulation (`rollback`) et la récupération après un redémarrage brutal.
L’adaptateur Verum reconstruit et le flux complet HTTP de publication jusqu’à l’installation
nécessitent encore une validation de bout en bout. Voir la
[configuration du registre et les commandes de test](https://github.com/verum-lang/registry/blob/main/README.md).

## Démarrage rapide {#quick-start}

Analysez et inspectez des versions sémantiques de paquets avec `core.base.semver.SemVer`,
correspondant aux chaînes de version déclarées dans `Verum.toml` :

```verum
mount core.base.semver.{SemVer};

fn main() {
    let v = SemVer.parse(&"1.4.2").unwrap();
    assert_eq(v.major, 1);
    assert_eq(v.minor, 4);
    assert_eq(v.patch, 2);
    print(f"cog-packages ok: {v}");
}
```

## Configurer un registre {#configure-a-registry}

Définissez explicitement l’URL de base du registre dans le fichier `Verum.toml` du projet :

```toml
[registry]
index = "https://registry.example.com"
```

Remplacez l’URL d’exemple par l’adresse de votre registre. Malgré le nom du champ,
il s’agit de l’URL de base : les opérations sur les paquets y ajoutent `/api/v1` puis leur point de terminaison.
N’incluez pas `/api/v1` dans `index`.

`verum package publish`, `search` et `install` utilisent ce paramètre. Un manifeste
de projet invalide provoque une erreur au lieu de sélectionner silencieusement un autre registre.
Sans paramètre explicite, les opérations appuyées sur un manifeste et celles hors projet utilisent la
même base par défaut, `https://vcogs.io`. Configurez une URL lorsque vous utilisez un registre
auto-hébergé. La sélection d’une adresse par défaut n’établit pas la disponibilité du service.

Le [registre local de cogs](/fr/docs/tooling/cog-registry) est un catalogue distinct de
manifestes de vérification, doté de ses propres commandes `verum cog-registry`.

## Publication {#publishing}

Exécutez ces commandes depuis le projet cog :

```bash
verum package publish --dry-run
verum package publish
```

Un essai à blanc (`--dry-run`) valide le manifeste et les dépendances de publication, crée
l’archive source, calcule son condensat SHA-256 et vérifie les métadonnées de publication
ainsi que les limites de taille. Il ne téléverse rien et ne nécessite pas de jeton d’authentification.
Il supprime l’archive temporaire après validation.

La création de l’archive vérifie l’achèvement du flux tar, du flux gzip et du
vidage final de sortie. Une erreur à l’une de ces étapes fait échouer la commande avant le
téléversement, y compris lors d’un essai à blanc.

Un téléversement réel lit `VERUM_REGISTRY_TOKEN` ou le fichier d’identifiants
(`<config_dir>/verum/credentials`, en recherchant une ligne `token = "..."`) et
envoie une requête authentifiée par jeton bearer. Fournissez le jeton via votre
shell ou la configuration des secrets CI. La CLI ne possède pas de sous-commande `login`.

La publication depuis une copie de travail Git contenant des modifications non validées est refusée, sauf
si `--allow-dirty` est fourni. Un essai à blanc autorise une arborescence modifiée. La compilation, les tests,
l’analyse statique et la compatibilité avec une version antérieure sont des vérifications distinctes ; la
commande de publication ne les exécute pas.

Le client n’accepte le succès que lorsque le registre renvoie un reçu JSON dont le
nom, la version et la somme de contrôle de l’archive correspondent à la requête. Les redirections de publication sont
refusées. Un reçu concordant accuse réception de ces octets et coordonnées ; il ne
certifie pas l’exactitude des sources ni ne prouve un stockage durable.

### Admission et versions immuables {#admission-and-immutable-releases}

L’implémentation de référence pour la publication vérifie le condensat de l’archive, l’intégralité des flux gzip
et tar, les limites de ressources, la sûreté des chemins relatifs et la concordance entre le
`Verum.toml` racine et les métadonnées sources soumises avant d’écrire une version.
Les chemins de l’archive doivent rester distincts après mise en minuscules ASCII. Par exemple,
`Verum.toml` et `verum.toml` ne peuvent pas coexister dans une même archive. Un fichier régulier
et un répertoire ne peuvent pas occuper le même chemin, y compris lorsqu’une entrée enfant
implique son répertoire parent. Le registre refuse également les liens, les flux incomplets
et les métadonnées discordantes.

Un enregistrement immuable unique stocke l’archive exacte, les métadonnées complètes, l’éditeur et
l’autorité authentifiés ainsi qu’un horodatage serveur. Un reçu de succès suit la synchronisation du fichier
et du répertoire. Une nouvelle tentative identique par le même éditeur et la même
autorité conserve l’enregistrement et l’horodatage d’origine, y compris après rotation des identifiants
ou redémarrage. Une seconde publication valide avec des métadonnées, des octets d’archive,
un éditeur ou une autorité différents pour le même nom et la même version produit un conflit.
Les enregistrements stockés illisibles ou corrompus produisent une erreur ; ils ne sont jamais traités comme des
versions absentes.

### Archive source {#source-archive}

La commande de paquet crée une archive tar compressée par gzip contenant :

```text
Verum.toml
src/               # fichiers du répertoire source, le cas échéant
README.md          # première variante de README disponible, le cas échéant
LICENSE            # première variante de LICENSE disponible, le cas échéant
```

L’entrée du manifeste est toujours `Verum.toml`, y compris pour les projets utilisant
l’ancien nom de fichier en minuscules. Les liens symboliques et les fichiers non réguliers
dans `src/` ou parmi les entrées racine archivées sont refusés. Le bytecode compilé, la
documentation d’API générée et les certificats de preuve ne sont pas produits par cette commande.

Les métadonnées de publication transportent l’identité, les champs descriptifs, les dépendances,
les fonctionnalités et la somme de contrôle SHA-256 des octets exacts de l’archive. Les limites client par défaut
sont de 256 Kio pour les métadonnées sérialisées et de 64 Mio pour les données de l’archive.

La publication de sources n’accepte aucune revendication de signature, preuve, profil, IPFS ou artefact dérivé.
La commande de paquet découvre encore automatiquement les clés de signature existantes ;
si une clé produit une signature, la publication et son essai à blanc échouent avec une
erreur de revendications non prises en charge (`unsupported-claims`). La publication signée nécessite une intégration ultérieure.

## Dépendances {#dependencies}

Les entrées de `[dependencies]` peuvent utiliser une exigence de version ou une déclaration détaillée :

```toml
[dependencies]
codec = "^1.4"
transport = { version = "2.0", features = ["tls"], optional = true, default-features = false }
```

Les métadonnées de publication projettent la table normale `[dependencies]` ; les tables de dépendances
de développement et de construction restent dans le manifeste archivé. Leur validation à la publication
et leur prise en charge côté consommateur ne sont pas encore intégrées. La publication préserve
`features`, `optional` et `default-features`, y compris les
listes explicitement vides et les valeurs `false`. `default_features` est également accepté dans
le manifeste. Une dépendance publiée détaillée doit contenir une exigence de version explicite et
valide ; un `"*"` explicite est autorisé, mais une version manquante est une
erreur.

Vérifiez une
[contrainte de publication](/fr/docs/reference/verum-toml#version-requirements) avec
[`parse_cargo`](/fr/docs/stdlib/base#version-requirements). La grammaire étendue de
`parse` accepte des expressions supplémentaires. L’analyse seule ne résout ni
n’installe la dépendance.

Des sources locales et Git peuvent être déclarées pour le développement :

```toml
[dependencies]
utils = { path = "../utils" }
parser = { git = "https://example.com/team/parser.git", rev = "release-branch" }
```

Le format de publication de sources ne peut pas représenter `path`, `git`, `branch`, `tag`
ou `rev`. La publication refuse toute dépendance contenant l’un d’entre eux, même lorsqu’elle
fournit également une version. Remplacez explicitement les sources de développement par des dépendances de registre
avant de publier ; il n’existe pas de réécriture automatique de chemin vers version.

Les champs inconnus dans une dépendance détaillée provoquent des erreurs lors du chargement du manifeste. Des champs
tels que `ipfs`, `registry`, `package` et `workspace` ne sont pas acceptés par le
schéma de dépendances de la CLI.

Préserver les déclarations de fonctionnalités dans les métadonnées de publication n’établit pas
une activation complète des fonctionnalités chez le consommateur. Les dépendances optionnelles, les fonctionnalités
par défaut et l’unification transitive des fonctionnalités nécessitent encore une intégration de bout en bout.
Voir la [référence du manifeste](/fr/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)
pour le schéma de projet.

## Recherche et installation {#search-and-install}

```bash
verum package search codec --limit 10
verum package install codec --version 1.4.2
```

Utilisez une version exacte avec `--version`. Bien que l’argument soit analysé comme une
exigence de version, cette commande transmet le texte fourni au point de terminaison de version ;
elle ne sélectionne pas une version correspondante dans un intervalle. L’omission du drapeau
utilise le point de terminaison de dernière version du registre.

L’installation récupère les métadonnées et l’archive depuis le registre configuré,
vérifie la somme de contrôle de l’archive et contrôle la signature si les métadonnées en incluent une.
Elle met ensuite à jour les dépendances du projet et le fichier de verrouillage. Le cache d’archives se trouve sous
le répertoire de cache du système d’exploitation, dans `verum/cogs`.

L’installation d’un paquet demandé n’établit pas une fermeture de dépendances transitives
résolue et vérifiée. Exécutez la compilation et les tests du projet après avoir modifié
ses dépendances ; un téléchargement réussi ne vaut pas validation de la construction.

## Modèle de confiance {#trust-model}

La comparaison de la somme de contrôle établit la concordance avec les métadonnées récupérées. Elle
n’authentifie pas indépendamment l’éditeur. La vérification de signature, lorsque les
métadonnées incluent une signature, est distincte du choix des clés d’éditeur auxquelles faire
confiance. Aucune option de paquet n’exige un éditeur de confiance ou un
niveau de vérification spécifié.

Avant de télécharger une archive, l’installation demande un rapport de vulnérabilités
au registre configuré pour le cog et la version sélectionnés. Une réponse HTTP
en échec, une défaillance de transport, un rapport mal formé ou un rapport nommant un autre
cog ou une autre version arrête l’installation. Ces échecs surviennent avant le téléchargement ou la
mise en cache d’une archive et avant toute modification du manifeste ou du fichier de verrouillage du projet.

Un rapport valide contenant des avis produit des avertissements et l’installation
se poursuit. « No known vulnerabilities » n’est affiché que pour une réponse réussie
avec un rapport valide, concordant et vide. Il décrit le rapport du registre ; il
n’établit pas que le paquet est sûr.

Voir [`check_vulnerabilities`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/client.rs)
pour la validation du rapport et
[`install_from_registry`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)
pour la séquence d’installation.

## Gestion des dépendances {#dependency-management}

```bash
verum deps add codec --version 1.4.2
verum deps remove codec
verum deps update
verum deps list --tree
verum tree --duplicates --depth 3
```

`deps add` accepte `--version` (qui vaut `"*"` par défaut s’il est omis) ainsi que
`--dev` ou `--build` pour sélectionner `[dev_dependencies]` ou `[build_dependencies]`
au lieu de `[dependencies]`. `deps remove` supprime uniquement dans la table
sélectionnée lorsque `--dev` ou `--build` est indiqué, ou dans les trois tables
si aucun des deux drapeaux n’est fourni. `deps list` affiche `[dependencies]` et
`[dev_dependencies]` (et non `[build_dependencies]`). `deps update` opère sur
`[dependencies]` et accepte facultativement un nom de paquet. Ces commandes n’exposent
aucun drapeau `--require-verification`.

`deps update` exige une réponse réussie d’index de versions. Les échecs réseau et HTTP,
les réponses mal formées et l’absence de versions non retirées correspondantes sont
des erreurs, et non l’indication que les dépendances sont à jour. Les lectures du registre et la
résolution s’achèvent avant que la commande n’écrive le manifeste ou le fichier de verrouillage ; un échec
à ce stade laisse les deux fichiers inchangés.

Le client demande `GET /api/v1/cogs/{name}/index`, en conservant tout préfixe de chemin
de base configuré et en encodant le nom du cog comme un seul segment de chemin. Il exige
un code HTTP `200`, une identité de paquet concordante, des versions exactes et sommes de contrôle SHA-256 valides,
ainsi que des champs complets de fonctionnalités et de retrait (`yank`). Les versions ou clés JSON dupliquées, les réponses
partielles et les redirections sont des erreurs. La réponse complète est limitée à 1 Mio
et 1024 versions ; dépasser l’une ou l’autre limite échoue au lieu de renvoyer un ensemble de versions
tronqué.

Le serveur de référence ne fournit pas encore le point de terminaison d’index de versions requis par
`deps update`. Publier une version immuable n’établit pas à lui seul
que les mises à jour de dépendances sont disponibles.

## Publication d’espace de travail {#workspace-publishing}

```bash
verum workspace list
verum workspace add path/to/member
verum workspace remove member-name
verum workspace exec -- verum package publish --dry-run
```

Exécutez ces commandes depuis la racine de l’espace de travail. Elles sélectionnent `Verum.toml` en premier,
avec l’ancien `verum.toml` en repli lorsque le fichier canonique est absent. Un
manifeste canonique invalide est une erreur, même s’il existe aussi un ancien fichier valide.
`workspace add` valide le membre avant d’ajouter son chemin ; `workspace remove`
accepte un chemin de membre ou un nom de paquet. Les deux persistent les changements d’appartenance dans le
manifeste d’espace de travail sélectionné.

`workspace exec` exécute la commande fournie séquentiellement dans le répertoire de chaque membre
déclaré. Un manifeste de membre manquant ou invalide, une commande qui ne peut pas démarrer ou
un code de sortie enfant non nul fait échouer la commande globale. Les autres membres sont tout de même
tentés, si bien qu’un appel en échec peut avoir achevé son travail dans certains membres.

Chaque appel à `package publish` applique ses propres vérifications de manifeste et de dépendances.
Il ne réécrit pas les dépendances des membres et ne fournit pas de publication
atomique multi-paquets.

## Références d’implémentation {#implementation-references}

La répartition de l’exécutable se trouve dans
[`PackageCommands` et `WorkspaceCommands`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/main.rs).
Le [gestionnaire de paquets](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)
gère la création d’archives et l’installation ;
la [projection des dépendances de publication](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_dependencies.rs),
l’[encodage des requêtes](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication.rs)
et la [vérification des reçus](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_receipt.rs)
définissent la frontière d’admission côté client.

## Voir aussi {#see-also}

- [Système de construction](/fr/docs/tooling/build-system)
- [Référence du manifeste](/fr/docs/reference/verum-toml)
- [API de la bibliothèque Cog](/fr/docs/stdlib/cog)
- [Bytecode VBC](/fr/docs/architecture/vbc-bytecode)
