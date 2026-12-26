---
sidebar_position: 13
title: "Modules"
description: "Documentation Verum : Modules."
locale: "fr"
canonicalId: "language/modules"
canonicalSha256: "d338e9cce382e97a"
slug: "/fr/docs/language/modules"
---

# Modules {#modules}

Par défaut, les chemins de modules de Verum suivent la structure des
répertoires : chaque fichier `.vr` est un module ; chaque répertoire contenant
`mod.vr` est un module ; les importations sont explicites avec `mount`.

## Fichier = module {#file-module}

```
src/
├── main.vr           // module `my_cog.main` (point d’entrée de l’application)
├── lib.vr            // module `my_cog.lib`
├── util.vr           // module `my_cog.util`
├── http/
│   ├── mod.vr        // module `my_cog.http`
│   ├── client.vr     // module `my_cog.http.client`
│   └── server.vr     // module `my_cog.http.server`
```

Le nom du cog dans le manifeste fournit le préfixe d’espace de noms. Les
traits d’union deviennent des traits de soulignement. Un fichier contribue par
son nom sans extension, sauf s’il s’appelle `mod.vr`, auquel cas le répertoire
englobant fournit le chemin du module. La fonction d’entrée est vérifiée dans
le module de son propre fichier, avec les mêmes règles de visibilité que ses
frères. [Parcourez un exemple à deux fichiers](/fr/docs/getting-started/project-structure#mounting-modules).

Définissez `my_cog.http` dans `src/http.vr` ou dans `src/http/mod.vr`. Si les deux fichiers définissent ce module, `verum check` et `verum run` signalent l’erreur `E_MODULE_PATH_COLLISION` et s’arrêtent. Conservez une seule définition ou déplacez l’autre vers un chemin de module distinct.

Une déclaration `module` explicite et pleinement qualifiée fournit l’espace
de noms déclaré du fichier. Le fichier d’entrée utilise cette identité de
manière cohérente pour les importations et la cohérence des protocoles. Elle
ne peut pas remplacer une autre source chargée sous la même identité de module
déclarée.

La vérification de types des sources utilise les mêmes règles pour la
bibliothèque standard et le code du projet. Placer un fichier sous `core/`, y
compris un répertoire avec `mod.vr`, ne supprime pas les erreurs de type et
n’accepte pas les méthodes et champs non résolus. Les dépendances doivent être
résolues vers leurs déclarations avant que leurs utilisations puissent être
vérifiées. Une vérification réussie d’un seul fichier source n’établit pas
qu’une archive complète de bibliothèque a été compilée et validée.

## `mount` — importation {#mount-import}

Un `mount` nommé sélectionne des déclarations depuis un module. Dans un cog
nommé `my-project`, `mount my_project.model.{read};` rend la fonction `read` du
modèle disponible à l’appelant. Importer une fonction préserve également les
types figurant dans sa signature. Ces types sont résolus dans le fichier qui
déclare la fonction, y compris via les propres `mount` de ce fichier. Un type
homonyme dans l’appelant ne peut pas se substituer au type de retour.

Les modules utilisateur reçoivent un `mount core.prelude.*;` implicite et
privé. Cela fournit des noms tels que `Result` à la fois dans le fichier
d’entrée et dans les modules importés du projet sans les réexporter. Pour
désactiver le montage implicite pour un fichier, placez `@no_implicit_prelude`
directement sur son en-tête de module :

```verum
@no_implicit_prelude
module example;

fn answer() -> Int { 42 }
```

Les `mount` explicites s’appliquent toujours dans ce module. Pour les autres
éléments de bibliothèque, montez la déclaration depuis le module qui la possède.
Un motif global tel que `mount core.*;` demande les exportations de toute la
racine et peut accroître sensiblement le travail de compilation.

Le vérificateur packagé peut également résoudre certaines constantes publiques
d’archive en dehors du prélude. Par exemple, `fn main() { print(WAL_MAGIC_LE); }`
passe la vérification sans `mount`. Utilisez un `mount` nommé lorsqu’une
dépendance doit être explicite. Consulter uniquement la liste des `mount` d’un
fichier peut laisser échapper ces noms ambiants.

## Visibilité {#visibility}

Les constantes associées définies dans les sources conservent leur type
déclarant et leur visibilité à travers les importations et les liaisons
renommées. Importer un type n’expose pas ses constantes privées. Une valeur
locale qui partage un nom de type a la priorité ; l’accès aux membres utilise
alors cette valeur plutôt que le constructeur de type.

Chaque [champ d’un enregistrement](/fr/docs/language/types#field-visibility) a sa
propre visibilité. Les alias de types et de modules et les valeurs renvoyées par une
fabrique conservent les droits d’accès aux champs. Un chemin relatif dans
`pub(in path)` part du module où le champ est déclaré.

Les modificateurs de visibilité s’appliquent aux déclarations individuelles.
`public` et `pub` sont des graphies équivalentes ; une déclaration sans
marqueur est privée. La grammaire accepte aussi des formes publiques
restreintes : `internal`, `protected` et `private` explicite.

Le vérificateur d’accès aux modules actuel applique ces règles lorsqu’un
élément exporté l’atteint :

| Modificateur | Règle dans le vérificateur d’accès aux modules |
|--------------|-----------------------------------------------|
| (aucun) ou `private` | Module de définition uniquement. |
| `pub(super)` | Module parent immédiat uniquement ; n’accorde pas l’accès aux frères ni aux ancêtres plus éloignés. |
| `pub(in path)` | Le module nommé et son sous-arbre. |
| `pub(cog)` | Modules du même cog. |
| `public` ou `pub` | Tout module. |
| `internal` | Module de définition uniquement dans l’implémentation actuelle. |
| `protected` | Module de définition uniquement dans l’implémentation actuelle. |

**Limitation d’implémentation :** `internal` est analysé comme un modificateur
distinct, et non comme un alias de `pub(cog)`. Bien qu’il exprime une
visibilité voulue au sein du cog, le vérificateur de modules ne lui accorde pas
le même accès que `pub(cog)`. De même, `protected` n’accorde pas l’accès aux
sous-modules ni aux types d’implémentation via cette vérification. Voir
[l’analyseur de visibilité](https://github.com/verum-lang/verum/blob/main/crates/verum_fast_parser/src/decl.rs),
[le modèle de déclaration](https://github.com/verum-lang/verum/blob/main/crates/verum_ast/src/decl.rs)
et [`VisibilityChecker`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/visibility.rs).

:::caution{title="La visibilité des importations n’est pas uniforme selon les chemins du compilateur"}

L’extraction ordinaire des exportations source préserve les déclarations
restreintes et leurs politiques d’accès. Les importations nommées et les
importations directes par joker appliquent ces politiques au module
importateur : un assistant `public(cog)` est disponible au sein de son cog et
reste inaccessible depuis un autre cog. Importer une fonction publique ne place
pas les fonctions privées de son module dans la portée des noms nus de
l’appelant.

Les bibliothèques compilées conservent également la portée déclarée des types
nominaux et des alias de type. Un frère sous `core` peut nommer un type
`public(in core)` par son chemin qualifié ou le monter sous un alias local. Un
module en dehors de `core` reçoit une erreur de visibilité ou d’importation
pour l’une ou l’autre graphie.

Le compilateur utilise cette extraction préservant les déclarations pour les
dépendances source de cogs et l’enregistrement de modules inter-fichiers. Un
chemin distinct de chargement de fichiers de projet place des déclarations
autrement non publiques dans sa table d’exportation en tant que publiques. Par
conséquent, accepter une importation via un chemin n’établit pas que les
assistants privés restent masqués sur tous les chemins de compilation. Ce sont
des limitations actuelles d’implémentation.

Les frontières concernées sont
[`extract_exports_with_policy`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/exports.rs),
[le chargement des dépendances et des fichiers de projet](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/loading.rs)
et [l’enregistrement inter-fichiers](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/cross_file.rs).

Il existe également un mécanisme de repli distinct pour la résolution de noms
dans le [générateur de code](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/mod.rs) :
une recherche qualifiée qui échoue peut lier un nom nu à la place. Un
avertissement `[mount-fallback]` identifie cette voie. Un appel réussi par ce
biais ne prouve pas que le chemin de module écrit ou sa visibilité ont été
respectés.

:::

## Cohérence des protocoles {#protocol-coherence}

Pour tout `implement P for T`, au moins l’un de `P` ou `T` doit être défini
dans le cog qui fournit l’implémentation. C’est la **règle de l’orphelin**.
Sans elle, deux cogs pourraient tous deux fournir un `implement Display for
ThirdPartyType`, et les utilisateurs en aval seraient face à une ambiguïté
quant à l’instance à appeler.

Le `CoherenceChecker` de Verum vérifie quatre garanties à la compilation selon
`[protocols].coherence` (`strict` par défaut, avec `lenient` et `unchecked`
disponibles) :

1. **Orphelin** — la règle de colocalisation `P`/`T` ci-dessus. Actuellement,
   une implémentation orpheline sans chevauchement émet un avertissement
   `[coherence]` plutôt que de faire échouer la compilation.
2. **Détection de chevauchement** — deux blocs `implement` pouvant s’appliquer
   au même type concret sans `@specialize` sont rejetés avec `error<E405>` en
   mode `strict` par défaut (et rétrogradés en avertissements en mode
   `lenient`).
3. **Vérification de spécialisation** — un `implement<T: A> P for List<T>` et un
   `implement<T: A + B> P for List<T>` plus spécifique forment une hiérarchie
   bien fondée ; les diamants sont signalés.
4. **Détection de conflits inter-cogs** — lorsque deux cogs de dépendance
   fournissent tous deux des implémentations, l’éditeur de liens signale le
   conflit plutôt que d’en choisir une silencieusement.

Si vous devez étendre un type étranger avec un protocole étranger, enveloppez
le type dans un newtype :

```verum
mount third_party.some.Foreign;
mount third_party.other.Protocol;

type MyWrapper is (Foreign);

implement Protocol for MyWrapper {
    /* ... */
}
```

## Réexportations {#re-exports}

```verum
public mount .self.internal.Tool;    // intègre `Tool` à l’API de ce module
public mount .self.util.*;            // réexporte tout ce qui est public depuis `util`
```

Les réexportations vous permettent de bâtir une API publique plate à partir
d’une structure interne plus profonde.

Une réexportation conserve l’identité de type nominale d’origine, y compris ses
paramètres génériques. En compilation source VBC, un montage d’espace de noms
ou un alias d’espace de noms peut qualifier un type exposé via cette API
publique. Renommer l’importation ne modifie pas le type et ne rend pas une
déclaration privée publique. Un type exporté manquant ou ambigu est rejeté
même si un autre module déclare le même nom court. Les métadonnées de
bibliothèque préservent le module déclarant canonique à travers les
importations nommées, les importations par joker et les chaînes de
réexportation. Le rechargement d’une déclaration utilise ces liaisons plutôt
que de résoudre ses noms de types dans l’appelant. Une réexportation explicite
non résolue ne peut pas être remplacée par un type homonyme provenant d’une
seconde importation par joker. Les limitations de visibilité propres au
chargeur mentionnées ci-dessus continuent de s’appliquer.

Un glob — qu’il soit monté ou réexporté — transporte les types, protocoles,
constantes et fonctions libres publics de la cible :

* `mount core.prelude.*` puis `range(0, 5)` — fonctionne ;
* `mount core.base.iterator.*` puis `range(0, 5)` — fonctionne ;
* `mount core.text.format.*` puis `println_empty()` — fonctionne.

Les limitations de visibilité propres au chargeur documentées ci-dessus
continuent de s’appliquer.

## Utiliser un nom sans l’importer {#using-a-name-without-mounting-it}

Un chemin pleinement qualifié est une expression ; un nom peut donc être utilisé
une fois sans même l’introduire dans la portée :

```verum
print(core.hash.crypto.sha256.OUTPUT_SIZE);   // 32
```

Il s’agit de la même résolution que celle effectuée par `mount`, exécutée pour
cette unique occurrence : le module est chargé et l’élément résolu exactement
comme le ferait un `mount`, mais le nom court n’est **pas** conservé en
liaison par la suite. Écrire `core.a.b.NAME` une fois ne rend pas `NAME`
visible à la ligne suivante — pour cela, utilisez `mount`.

Préférez un `mount` lorsqu’un nom est utilisé plus d’une fois ; la forme
qualifiée se justifie lorsqu’une référence isolée imposerait autrement une
importation qui donnerait l’illusion d’une dépendance que le fichier n’a pas
réellement.

Les deux graphies chargent les mêmes modules et compilent dans le même temps ;
le choix relève donc uniquement de la lisibilité.

```verum
mount core.base.iterator.*;

fn main() {
    let r = range(0, 5);      // une fonction libre, dans la portée grâce au glob
    let e: Range<Int> = r;    // un type, de même
}
```

Les méthodes inhérentes (`List.push`) ne sont pas des noms au niveau du module
et ne sont jamais introduites par un `mount` — elles sont atteintes via leur
récepteur.

## Éléments de niveau module {#module-level-items}

Les éléments suivants sont valides au niveau de la portée d’un module :

- `type T is ...` — définitions de types.
- `fn ...` — fonctions.
- `const X: T = v;` — constantes.
- `static X: T = v;` — statiques (nécessitent `unsafe` pour `mut`).
- `implement ...` — implémentations de protocoles.
- `module M { ... }` — sous-modules en ligne.
- `extern "C" { ... }` — déclarations FFI.
- `context ...` — définitions de contextes.
- `mount ...` — importations.
- `public mount ...` — réexportations.

## Modules cycliques {#cyclic-modules}

Un `mount` cyclique est autorisé — le compilateur résout les cycles par un
raisonnement sur l’ordre des déclarations et une élaboration différée. La
limite pratique est que les définitions de **types** cycliques exigent une
indirection (`Heap<T>` ou `Shared<T>`) pour rompre le cycle de taille infinie :

```verum
type Tree is
    | Leaf
    | Node { left: Heap<Tree>, right: Heap<Tree>, value: Int };
```

Lorsqu’un cycle ne peut pas être résolu, le diagnostic inclut une liste classée
de **stratégies de rupture** tirées du graphe réel des dépendances :

| Stratégie           | Ce que le compilateur vous suggère de faire |
|---------------------|---------------------------------------------|
| `ExtractInterface`  | Extraire un protocole partagé dans un nouveau module dont dépendent les deux côtés. |
| `InvertDependency`  | Passer un rappel ou un fournisseur en paramètre plutôt que d’importer directement. |
| `LazyInit`          | Différer l’initialisation vers un assistant de première utilisation. |
| `MergeModules`      | Fusionner deux modules fortement couplés en un seul. |
| `MoveItems`         | Déplacer les éléments problématiques pour rompre l’arête. |
| `RuntimeDependency` | Accepter le cycle avec une répartition dynamique (dyn / `@injectable`). |

Les stratégies sont classées de 1 à 4 selon la complexité de refactorisation
(`MoveItems` vaut 1 ; `LazyInit` et `MergeModules` valent 2 ; `ExtractInterface`
et `InvertDependency` valent 3 ; `RuntimeDependency` vaut 4) afin que vous
puissiez choisir l’option la moins coûteuse qui convienne.

## Modules conditionnels {#conditional-modules}

Les modules peuvent être conditionnés par des attributs `@cfg` ; le chargeur
ignore les modules conditionnés dont le prédicat s’évalue à faux et ne les
analyse pas du tout, maintenant ainsi le graphe de dépendances minimal.

```verum
@cfg(feature = "gpu")
module gpu_backend;

@cfg(target_os = "linux")
module linux_specific;

@cfg(all(feature = "async", not(runtime = "embedded")))
module async_runtime;
```

Utilisez ceci pour les moteurs optionnels, le code spécifique à une plateforme
et les implémentations spécifiques à un niveau d’exécution sans bruit de type
`IFDEF`.

## Profils de langage {#language-profiles}

Chaque cog choisit un **profil** qui contraint les fonctionnalités du langage
et les paramètres de vérification par défaut qui s’appliquent. Le profil est
déclaré sous `[language]` dans `Verum.toml` (le nom historique en minuscules
`verum.toml` est également accepté) et se propage à chaque module du cog.

| Profil        | `unsafe` | Vérification par défaut | Cible typique |
|---------------|----------|-------------------------|---------------|
| `application` | interdit par défaut | vérifications à l’exécution + raffinements | services, outils CLI, applications |
| `systems`     | autorisé | vérifications à l’exécution + raffinements | allocateurs, pilotes, moteurs |
| `research`    | interdit par défaut | vérification formelle activée | types dépendants, code riche en preuves (`cubical`, `hott`) |

Les cibles bare-metal et sans moteur d’exécution se configurent séparément via
les paramètres de cible et d’exécution ainsi que des attributs de compilation
conditionnelle tels que `@cfg(runtime = "embedded")`, plutôt que comme une
quatrième valeur de profil `[language]`.

## Chargement incrémental et parallèle {#incremental-and-parallel-loading}

Le chargeur de modules met en cache les sources analysées ; l’analyse du
compilateur suit séparément les dépendances de modules et les empreintes
d’éléments. La compilation de la bibliothèque standard peut vérifier les modules
source indépendants avec un pool borné de travailleurs, sélectionné par
`verum stdlib precompile --threads N`. Chaque source sélectionnée doit réussir
avant l’émission de l’archive, et les diagnostics finaux conservent l’ordre
des sources.

Il s’agit d’étapes distinctes : le chargement parallèle n’implique pas
l’exécution parallèle de chaque passe du compilateur ni une accélération fixe.
Voir [compilation incrémentale](/fr/docs/architecture/incremental-compilation)
pour les frontières de cache, les contrôles des travailleurs et le profilage.

## La confidentialité est par élément, non par fichier {#privacy-is-by-item-not-by-file}

`public` marque l’API exportée prévue d’une déclaration. Le module doit
également être résolu et l’élément atteindre sa table d’exportation. Voir les
[limitations de visibilité](#visibility) pour les différences actuelles entre
les importations source et le chargement de fichiers de projet ; un
modificateur seul ne garantit pas que chaque chemin d’accès qualifié applique
la même frontière.

## `cog` — le paquet {#cog-the-package}

Un cog est l’unité de distribution. Les cogs sont décrits dans `Verum.toml`
(le nom historique en minuscules `verum.toml` est également accepté) ; voir
**[Paquets Cog](/fr/docs/tooling/cog-packages)** et
**[Référence verum.toml](/fr/docs/reference/verum-toml)**.

Dans un chemin qualifié, `cog` part de la racine du paquet courant. Par
exemple, `cog.api` désigne son élément `api`. Un `cog` nu dans une expression
de valeur lit la liaison locale de ce nom, de sorte que `&cog` l’emprunte. La
même distinction s’applique à un `super` nu et à un chemin partant du module
parent, tel que `super.api`.

## Noms de modules réservés {#reserved-module-names}

- `core` — la bibliothèque standard intégrée.
- `std` — un alias de `core` à la compilation.
- `meta` — la bibliothèque standard de compilation.
- `intrinsics` — les intrinsèques du compilateur.

Ces noms ne peuvent pas être masqués.

## Avertissements de masquage et d’obsolescence {#shadowing-and-deprecation-warnings}

| Code | Signification |
|------|---------------|
| W001 | `PreludeShadowing` — une déclaration locale masque un élément du prélude portant le même nom |
| W002 | `UnusedImport` — l’importation n’introduit rien d’utilisé |
| W003 | `GlobImportShadowing` — le même nom provient de deux montages par glob |
| W004 | `DeprecatedItem` — l’élément importé est `@deprecated` |
| W005 | `SelfShadowing` — une définition masque une autre définition du même nom dans une portée englobante |
| W006 | `ModuleNameCollision` — un nom de module est déclaré à la fois par un fichier et en ligne |

Chaque code peut être supprimé individuellement avec `@allow(W0NN)` sur le
module ou l’élément concerné.

## Voir aussi {#see-also}

- **[Outillage → paquets cog](/fr/docs/tooling/cog-packages)** — comment les
  modules correspondent à l’unité de distribution.
- **[Référence → verum.toml](/fr/docs/reference/verum-toml)** — déclaration
  de profil, portes de fonctionnalités, syntaxe des dépendances.
- **[Architecture → compilation incrémentale](/fr/docs/architecture/incremental-compilation)**
  — la machinerie de cache et de chargement parallèle.
- **[Recettes → ajouter la vérification](/fr/docs/cookbook/adding-verification)**
  — contrats de raffinement inter-modules.