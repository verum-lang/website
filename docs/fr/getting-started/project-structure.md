---
sidebar_position: 4
title: "Structure d'un projet"
description: "Anatomie d'un projet Verum — fichiers, modules, visibilité et espaces de travail."
locale: "fr"
canonicalId: "getting-started/project-structure"
canonicalSha256: "1d8e98cf1df28025"
slug: "/fr/docs/getting-started/project-structure"
---

# Structure d'un projet {#project-structure}

Un projet Verum s'appelle un **cog**. Cette page couvre l'organisation des fichiers, le manifeste, le système de modules et la manière dont l'ensemble s'articule.

## Anatomie d'un cog {#anatomy-of-a-cog}

Après `verum new my-project --profile application` :

```
my-project/
├── verum.toml            # manifeste du paquet (accepte aussi Verum.toml)
├── README.md             # généré
├── .gitignore            # généré
├── src/
│   └── main.vr           # point d'entrée
├── tests/
│   └── main_test.vr      # tests d'intégration
├── benches/              # benchmarks de style Criterion
└── examples/             # exemples exécutables
```

À mesure que le projet grandit, vous organisez `src/` en modules — fichiers `.vr` et répertoires contenant `mod.vr` :

```
my-project/src/
├── main.vr
├── lib.vr                # racine de bibliothèque optionnelle
├── config.vr             # module : my_project.config
├── handlers/             # module répertoire : my_project.handlers
│   ├── mod.vr            #   racine du module
│   ├── user.vr           #   sous-module : my_project.handlers.user
│   └── order.vr          #   sous-module : my_project.handlers.order
└── protocols.vr          # module : my_project.protocols
```

Sous-arborescences optionnelles au niveau du projet prises en charge par le système de compilation :

| Répertoire | Rôle |
|---------------|-----------------------------------------------------|
| `tests/` | Tests d'intégration — un fichier par binaire |
| `benches/` | Benchmarks de style Criterion |
| `examples/` | Exemples exécutables avec `verum run --example <name>` |
| `proofs/` | Lots `.verum-cert` exportés (produits par `@verify(certified)`) |
| `target/` | Artefacts de compilation (ignorés par Git). `debug/`, `release/`, ainsi que `target/smt-cache/` — cache de résultats SMT adressé par contenu. |
| `verum.lock` | Fichier de verrouillage des dépendances |

Seuls trois éléments sont requis : `verum.toml`, `src/`, et soit `main.vr` soit `lib.vr` dans `src/`.

## `verum.toml` — le manifeste {#verum-toml-the-manifest}

Le manifeste décrit l'identité du cog et ses dépendances. Le nom de fichier canonique est `verum.toml` (en minuscules — ce que génère `verum new`) ; le compilateur accepte également la casse historique `Verum.toml` pour la rétrocompatibilité, mais les nouveaux projets doivent privilégier les minuscules.

```toml
[cog]
name        = "my-project"
version     = "0.1.0"
description = "Verum URL shortener"
license     = "Apache-2.0 OR MIT"
authors     = ["Alice Smith <alice@example.com>"]
keywords    = []
categories  = []

[language]
profile     = "application"     # application | systems | research

[dependencies]
stdlib       = "0.1"
serde        = "1.4"
http         = { version = "0.8", features = ["tls"] }
my-utils     = { path = "../utils" }
security     = { git = "https://github.com/verum-lang/security-ext", tag = "v0.3" }
optional-dep = { version = "2.0", optional = true }

[dev_dependencies]
test-helpers = { path = "../test-helpers" }
proptest     = "1.0"

[features]
default      = ["tls"]
tls          = []
metrics      = ["dep:optional-dep"]

[verify]
default_strategy       = "formal"   # runtime | static | formal | proof | fast | thorough | reliable | certified | synthesize
solver_timeout_ms      = 10000
enable_telemetry       = true
persist_stats          = true
fail_on_divergence     = true
profile_slow_functions = true

[build]
target       = ""              # "" = hôte
opt_level    = 0               # 0..3
incremental  = false
lto          = false
panic        = "unwind"        # unwind | abort

[profile.release]
tier            = "1"
verification    = "runtime"
opt_level       = 3
debug           = false
overflow_checks = false
lto             = true

[runtime]
cbgr_mode            = "mixed"   # all | mixed | optimized
async_scheduler      = "work_stealing"
async_worker_threads = 0         # 0 = nombre de CPU
futures              = true
nurseries            = true

[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

Cet extrait reflète un `verum.toml` représentatif après `verum new --profile application`, condensé pour la lisibilité. Le schéma complet couvre des sections supplémentaires pour `[codegen]`, `[meta]`, `[protocols]`, `[context]`, `[safety]`, `[test]`, `[debug]`, `[lsp]`, `[registry]` et `[verify.modules]`.

Les neuf noms de `verify_strategy` — `runtime`, `static`, `formal`, `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize` — sont tous acceptés dans `default_strategy`. Consultez la [vérification graduelle](/fr/docs/verification/gradual-verification) pour le rôle de chacun.

Consultez [reference/verum-toml](/fr/docs/reference/verum-toml) pour le schéma complet et chaque champ configurable.

### Profils {#profiles}

`[cog].profile` choisit les paramètres par défaut de vérification et de compilation pour le projet :

| Profil | Stratégie par défaut | Optimisation de compilation | Usage typique |
|----------------|------------------|--------------------|------------------------------|
| `application` | `static` | `balanced` | Services, outils CLI. |
| `systems` | `formal` | `aggressive` | Code système (OS, réseau). |
| `research` | `thorough` | `balanced` | Exploration riche en preuves. |

Remplacez n'importe quel paramètre individuel dans les sections `[verify]` / `[build]`.

## Le système de modules {#the-module-system}

### Fichiers de modules {#module-files}

Le nom du cog dans le manifeste détermine la première partie de chaque chemin de module. Pour un cog nommé `my-project`, le compilateur enregistre `src/main.vr` sous `my_project.main` et `src/model.vr` sous `my_project.model`. Renommer le répertoire de travail laisse les deux chemins intacts. Un fichier imbriqué ajoute un segment par répertoire. Par exemple, `src/handlers/mod.vr` possède `my_project.handlers`.

Un cog imbriqué possède sa propre arborescence source. Lorsque vous compilez ou exécutez un projet, le compilateur part du fichier d'entrée résolu et cesse de collecter les modules frères dès qu'il atteint un répertoire doté de son propre `verum.toml` ou `Verum.toml`. Vous pouvez ainsi conserver un second projet à cet endroit sans ajouter ses fonctions ni son `main` au cog parent.

### Monter des modules {#mounting-modules}

Commencez avec ce manifeste dans un répertoire vide.

```toml
[cog]
name = "my-project"
version = "0.1.0"
```

Dans `src/model.vr`, donnez aux autres modules de ce cog l'accès à la valeur de la mesure.

```verum
module my_project.model;

public type Reading is {
    public(cog) value: Int,
};

public fn read() -> Result<Reading, Text> {
    Result.Ok(Reading { value: 40 })
}
```

Dans `src/main.vr`, montez la fonction. Le type de `reading` provient de sa signature de retour, si bien que l'appelant peut utiliser le champ sans monter `Reading` séparément.

```verum
module my_project.main;
mount my_project.model.{read};

fn main() {
    let reading = read().unwrap();
    print(reading.value + 2);
}
```

Depuis le répertoire contenant le manifeste, exécutez `verum check`, puis `verum run --tier interpret`. Le programme affiche `42`. Supprimez `public(cog)` de la déclaration du champ et vérifiez à nouveau. Le compilateur signale `E202` à l'accès au champ car `value` est désormais privé à `my_project.model`.

### Chemins {#paths}

| Racine | Signification |
|------|---------|
| `cog` | Le module racine du cog courant |
| `self` | Le module courant |
| `super` | Le module parent |

:::note{title="`crate` est également accepté par l'analyseur lexical"}
`crate` produit le même jeton lexical que `cog`, de sorte que `crate.types.User` et `public(crate)` sont acceptés. `cog` est le nom canonique : c'est ainsi que l'unité est nommée, ce que les diagnostics affichent et ce que la grammaire spécifie. Écrivez `cog`.
:::

### Visibilité {#visibility}

La visibilité appartient à chaque déclaration. `public` et `pub` sont équivalents ; une déclaration sans modificateur est privée.

Le contrôleur d'accès des modules applique ces règles lorsqu'un élément lui parvient :

| Modificateur | Accessible depuis |
|----------|-----------------|
| `pub` | N'importe quel module. |
| `pub(cog)` ou `pub(crate)` | Les modules du même cog. |
| `pub(super)` | Le module parent immédiat uniquement. |
| `pub(in net)` | Le module nommé et sa sous-arborescence. |
| `private` ou aucun modificateur | Le module de définition uniquement. |
| `internal` ou `protected` | Le module de définition uniquement dans le contrôleur actuel. |

`internal` est distinct de `pub(cog)`. `protected` n'accorde pas d'accès aux types implémenteurs ni aux sous-modules via cette vérification. L'extraction des exports du source peut rejeter les déclarations restreintes avant de vérifier leur portée ; le chargement de projet et l'accès qualifié présentent également des limitations. Consultez [Modules → visibilité](/fr/docs/language/modules#visibility) avant de compter sur un modificateur pour établir une frontière d'importation.

## Points d'entrée {#entry-points}

Lorsque vous passez un fichier source à `verum run --tier interpret`, l'interpréteur recherche `main` dans le module de ce fichier. Un fichier frère peut fournir des déclarations pour le programme sans devenir son point d'entrée. Pour un module ordinaire sans `main`, la commande signale une erreur. Les scripts exécutables peuvent toujours utiliser des instructions au niveau supérieur.

- **Applications** (`profile = "application"`) : compilent `src/main.vr` en un exécutable. Le point d'entrée est `fn main()`, qui peut être `async`.
- **Bibliothèques** (`profile = "systems"` ou `"research"`) : compilent `src/lib.vr` en un cog distribuable.
- **Les deux** : un projet peut contenir les deux fichiers — `verum build` produit les deux artefacts.

Un `main.vr` minimal :

```verum
fn main() {
    print("Hello, World!");
}
```

Un `lib.vr` minimal :

```verum
pub type UserId is (Int) { self > 0 };

pub fn create_user(name: Text) -> User { ... }
```

## Tests {#tests}

Les tests résident dans `tests/`. Trois styles sont découverts automatiquement :

```verum
// tests/arith.vr

// Test unitaire simple — réussit ssi aucune panique ne survient.
@test
fn addition_commutes() {
    assert(1 + 2 == 2 + 1);
}

// Test basé sur les propriétés — le harnais choisit 100 paires (Int, Int) aléatoires et
// réduit tout échec à un contre-exemple minimal.
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

// Test paramétré en table — se déploie en add[0]..add[2].
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
fn add(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

Chaque fichier est compilé comme un programme indépendant de niveau supérieur ; ils partagent les dépendances du projet mais s'exécutent séparément. Un fichier contenant `fn main()` sans attributs est traité comme un test sur fichier complet (un code de sortie 0 signifie une réussite).

Consultez **[Outillage → Tests](/fr/docs/tooling/testing)** pour le guide complet, ou **[Outillage → Tests basés sur les propriétés](/fr/docs/tooling/property-testing)** pour approfondir le harnais `@property`.

Exécuter les tests :

```bash
verum test
verum test --filter "addition"             # par nom
verum test --tier integration              # uniquement integration/
verum test --tier aot                      # exécuter la suite au Niveau 1
```

## Benchmarks {#benchmarks}

Les benchmarks résident dans `benches/` :

```verum
@bench
fn sort_1000_random() using [Benchmark] {
    // Le contexte est `Benchmark` ; `Bencher` est ce qu'il vous fournit.
    let xs = random_ints(1000);
    let mut b = Benchmark.new("sort_1000_random");
    b.iter(|| xs.clone().sort());
}
```

Exécuter :

```bash
verum bench
verum bench --filter "sort"
verum bench --baseline baseline
```

## Exemples {#examples}

Les exemples exécutables résident dans `examples/` :

```
examples/
├── quickstart.vr       # verum run --example quickstart
└── http_server.vr      # verum run --example http_server
```

Chaque exemple est un programme Verum complet (il possède son propre `fn main`).

## Espaces de travail {#workspaces}

Les espaces de travail multi-cog partagent un fichier de verrouillage et un répertoire cible de compilation :

```
my-workspace/
├── verum.toml                 # racine de l'espace de travail
├── Verum.lock                 # verrouillage partagé
├── target/                    # cible de compilation partagée
├── core/
│   ├── verum.toml
│   └── src/lib.vr
├── api/
│   ├── verum.toml
│   └── src/main.vr
└── cli/
    ├── verum.toml
    └── src/main.vr
```

Manifeste de l'espace de travail :

```toml
# my-workspace/verum.toml
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["experiments/*"]

[workspace.dependencies]
# Versions de dépendances partagées
serde = "1.4"
http  = "0.8"
```

Les manifestes des membres individuels peuvent hériter de ces versions :

```toml
# api/verum.toml
[cog]
name    = "api"
version = "0.1.0"

[dependencies]
core  = { path = "../core" }
serde = { workspace = true }       # hérité de l'espace de travail
http  = { workspace = true }
```

Consultez [tooling/build-system](/fr/docs/tooling/build-system) pour la sémantique de compilation des espaces de travail et [tooling/cog-packages](/fr/docs/tooling/cog-packages) pour la publication.

## Travaux à la compilation — pas de script de build {#compile-time-work-there-is-no-build-script}

Verum n'a **pas de `build.vr`**, et les deux tâches qu'un script de build accomplit habituellement sont prises en charge directement dans le code source ordinaire. Il s'agit d'une différence délibérée par rapport à Cargo : un script de build est un second programme, dans un second langage de conventions, dont le contrôleur de types ne voit pas la sortie. Les deux mécanismes de remplacement ci-dessous sont vérifiés par le même compilateur que le reste du cog.

**Lier une bibliothèque native** est déclaratif — `@ffi` nomme la bibliothèque, `extern` déclare ses symboles, et la ligne d'édition de liens est dérivée de ce que le module utilise réellement :

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Lire une ressource à la compilation** est une fonction `meta`. Elle s'exécute pendant la compilation avec le contexte `BuildAssets`, qui est en lecture seule — `load`, `load_text`, `exists`, `list_dir`, `metadata`, `project_root`, `asset_dirs` — et signale ses erreurs via `CompileDiag`, de sorte qu'une ressource manquante provoque une erreur de compilation localisée sur un span plutôt qu'un message sur stderr :

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{Span};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", Span.call_site());
            ""
        }
    }
}
```

`BuildAssets` ne peut pas écrire et ne peut pas lire en dehors des limites du projet : les chemins contenant `..` sont refusés. Une fonction `meta` qui doit émettre du code retourne un `TokenStream` — consultez [meta/overview](/fr/docs/language/meta/overview).

## Le répertoire `target/` {#the-target-directory}

`target/` contient tous les artefacts de compilation. L'organisation est la suivante :

```
target/
├── debug/              # sortie de `verum build`
│   ├── my-project      # binaire (ou my-project.cog pour les bibliothèques)
│   └── deps/           # fichiers objets par cog
├── release/            # sortie de `verum build --release`
├── doc/                # sortie de `verum doc` (documentation HTML)
├── proof-cache/        # mémoïseurs du solveur SMT (accélèrent la revérification)
└── expand/             # sorties de `verum expand` (expansions de macros)
```

`target/` peut être supprimé sans risque ; il est régénéré intégralement. `proof-cache/` mérite d'être conservé — il stocke les résultats SMT mis en cache qui accélèrent les vérifications ultérieures.

## Motifs à ignorer {#ignore-patterns}

Un `.gitignore` minimal :

```
target/
Verum.lock              # applications : versionner  |  bibliothèques : ne pas versionner
```

Versionnez `Verum.lock` pour les applications (compilations reproductibles) ; excluez-le pour les bibliothèques (les appelants choisissent leurs propres versions de dépendances).

## `verum.toml` minimal {#verum-toml-minimum}

Le strict minimum tient en quatre lignes :

```toml
[cog]
name = "hello"
version = "0.1.0"
edition = "2026"
```

Pas de `src/main.vr` ? `verum new hello` génère les deux.

## Suite {#next}

- **[Bonjour, le monde](/fr/docs/getting-started/hello-world)** — compiler un programme exécutable.
- **[Tour du langage](/fr/docs/getting-started/tour)** — parcourir les fonctionnalités du langage en 10 minutes.
- **[tooling/build-system](/fr/docs/tooling/build-system)** — fonctionnement de `verum build`, profils et cibles.
- **[tooling/cog-packages](/fr/docs/tooling/cog-packages)** — publier et consommer des cogs.
- **[reference/verum-toml](/fr/docs/reference/verum-toml)** — chaque champ du manifeste.
- **[language/modules](/fr/docs/language/modules)** — tout savoir sur les modules et la visibilité.
