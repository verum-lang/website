---
sidebar_position: 6
title: Structure du projet
description: "Anatomie d’un projet Verum — fichiers, modules, visibilité et espaces de travail."
locale: "fr"
canonicalId: "getting-started/project-structure"
canonicalSha256: "ac9ca3dfc4318729"
slug: "/fr/docs/getting-started/project-structure"
---

# Structure du projet {#project-structure}

Un projet Verum s’appelle un **cog**. Cette page présente son agencement, son
manifeste, le système de modules et la façon dont l’ensemble s’articule.

## Anatomie d’un cog {#anatomy-of-a-cog}

Après `verum new my-project --profile application` :

```
my-project/
├── verum.toml            # manifeste du paquet (accepte aussi Verum.toml)
├── README.md             # généré à l’initialisation
├── .gitignore            # généré à l’initialisation
├── src/
│   └── main.vr           # point d’entrée
├── tests/
│   └── main_test.vr      # tests d’intégration
├── benches/              # benchmarks intégrés (verum bench)
└── examples/             # exemples exécutables
```

À mesure que le projet grandit, vous organisez `src/` en modules — des fichiers `.vr`
et des répertoires contenant un `mod.vr` :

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

Sous-arborescences optionnelles au niveau du projet, prises en charge par le système de build :

| Répertoire    | Rôle                                                |
|---------------|-----------------------------------------------------|
| `tests/`      | Tests d’intégration — un fichier par binaire        |
| `benches/`    | Benchmarks statistiques intégrés exécutables avec `verum bench` |
| `examples/`   | Exemples exécutables avec `verum run examples/<name>.vr` |
| `proofs/`     | Répertoire optionnel pour les certificats de théorèmes (`verum elaborate-proof` écrit par défaut dans `<source-dir>/elaborated/*.vproof` ; surchargeable avec `--output-dir` ; l’exportation générale de preuves de projets étrangers n’est pas disponible) |
| `target/`     | Artefacts de build (ignorés par Git) : `debug/`, `release/`, `doc/`, ainsi que `target/.verum_cache/closure-hashes/` lorsque `--closure-cache` est utilisé. Le cache de vérification par défaut réside dans `.verum/verify-cache` (configurable via `[verify].cache_dir`). |
| `verum.lock`  | Fichier de verrouillage des dépendances (`Verum.lock` avec majuscule est également reconnu) |

Seuls trois éléments sont requis : `verum.toml`, `src/`, et soit
`main.vr`, soit `lib.vr` dans `src/`.

## `verum.toml` — le manifeste {#verum-toml-the-manifest}

Le manifeste décrit l’identité et les dépendances du cog. La CLI
recherche d’abord `Verum.toml` puis se rabat sur `verum.toml` (que
`verum new` génère actuellement). Conservez un seul manifeste par projet.

:::info{title="Bibliothèque standard core vs dépendances externes"}
`core` (la bibliothèque standard de Verum) est précompilée et intégrée dans la chaîne d’outils `verum` — vous pouvez utiliser `mount core.*` sans télécharger de paquets externes. Les modèles tels que `verum new` peuvent encore enregistrer `stdlib = "0.1"` dans `[dependencies]` comme marqueur de compatibilité, tandis que les cogs tiers sont résolus via des versions de registre, des entrées locales `path` ou des coordonnées `git`.
:::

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
# `strict_codegen` et `windows_subsystem` sont actives dans la génération de code ;
# `target`, `opt_level`, `incremental`, `lto`, `codegen_units` et `panic`
# sont prospectives (contrôles actifs : [llvm].target_triple / --target,
# [profile.*] et [linker].lto).
target       = "native"        # "native" = hôte
opt_level    = 2               # 0..3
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
cbgr_mode            = "mixed"   # managed | checked | mixed | unsafe
async_scheduler      = "work_stealing"
async_worker_threads = 0         # 0 = nombre de cœurs CPU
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

Cet extrait reflète un `verum.toml` représentatif après `verum new --profile
application`, allégé pour la lisibilité. Le schéma complet couvre
des sections supplémentaires pour `[codegen]`, `[meta]`, `[protocols]`,
`[context]`, `[safety]`, `[test]`, `[debug]`, `[lsp]`, `[registry]`,
et `[verify.modules]`.

`[verify].default_strategy` accepte les neuf valeurs `runtime`, `static`, `formal`, `proof`, `fast`, `thorough`, `reliable`, `certified` et `synthesize` (toute autre valeur fait échouer la validation du manifeste). `[profile.*].verification` accepte `none`, ces neuf mêmes stratégies et les orthographes en minuscules sans traits de soulignement `complexitytyped`, `coherentstatic`, `coherentruntime` et `coherent` (il n’existe pas de niveau de profil `assume`). Les treize stratégies — y compris les orthographes avec traits de soulignement `complexity_typed`, `coherent_static`, `coherent_runtime` et `coherent` — ainsi que l’échappatoire tracée pour audit `assume` sont disponibles dans les attributs `@verify(...)` / `@assume(...)` au niveau du source. (Pour la politique CBGR, `[runtime].cbgr_mode` accepte `managed`, `checked`, `mixed` ou `unsafe`, tandis que `[profile.*].cbgr_checks` accepte `all`, `optimized`, `proven` ou `audit-points`.) Consultez
[vérification graduelle](/fr/docs/verification/gradual-verification) pour
connaître le rôle de chaque stratégie.

Consultez [reference/verum-toml](/fr/docs/reference/verum-toml) pour le schéma
complet et chaque champ configurable.

### Profils {#profiles}

`[language].profile` choisit les capacités par défaut du langage et les
paramètres de vérification pour le projet :

| Profil | Blocs `unsafe` | Vérification par défaut (`dev` / `release`) | Usage typique |
|--------|----------------|----------------------------------------------|---------------|
| `application` (par défaut) | Interdits | `runtime` / `runtime` | Services, CLI, API web (sûr par défaut). |
| `systems` | Autorisés | `runtime` / `runtime` | Allocateurs, pilotes, FFI, OS et code bas niveau. |
| `research` | Interdits | `formal` / `certified` | Types dépendants, preuves formelles, code intensif en SMT. |

Surchargez n’importe quel paramètre individuel dans `[verify]`, `[safety]`, `[llvm]`,
`[linker]` ou `[profile.*]`.

## Le système de modules {#the-module-system}

### Fichiers de module {#module-files}

Le nom du cog dans le manifeste détermine la première partie de chaque chemin de module.
Pour un cog nommé `my-project`, le compilateur enregistre `src/main.vr` sous
`my_project.main` et `src/model.vr` sous `my_project.model`. Renommer le
répertoire de travail laisse les deux chemins intacts. Un fichier imbriqué ajoute un segment pour
chaque répertoire. Par exemple, `src/handlers/mod.vr` porte `my_project.handlers`.

Un cog imbriqué possède sa propre arborescence source. Lorsque vous compilez ou exécutez un projet,
le compilateur part du fichier d’entrée résolu et cesse de collecter
les modules frères dès qu’il atteint un répertoire doté de son propre `verum.toml` ou
`Verum.toml`. Vous pouvez y conserver un second projet sans ajouter ses
fonctions ni son `main` au cog parent.

### Montage des modules {#mounting-modules}

Commencez avec ce manifeste dans un répertoire vide.

```toml
[cog]
name = "my-project"
version = "0.1.0"
```

Dans `src/model.vr`, donnez aux autres modules de ce cog l’accès à la valeur de la mesure.

```verum
module my_project.model;

public type Reading is {
    public(cog) value: Int,
};

public fn read() -> Result<Reading, Text> {
    Result.Ok(Reading { value: 40 })
}
```

Dans `src/main.vr`, montez la fonction. Le type de `reading` provient de sa
signature de retour, si bien que l’appelant peut utiliser le champ sans monter `Reading`
séparément.

```verum
module my_project.main;
mount my_project.model.{read};

fn main() {
    let reading = read().unwrap();
    print(reading.value + 2);
}
```

Depuis le répertoire contenant le manifeste, exécutez `verum check`, puis
`verum run --tier interpret`. Le programme affiche `42`. Retirez `public(cog)`
de la déclaration du champ et vérifiez à nouveau. Le compilateur signale `E202` à
l’accès au champ, car `value` est désormais privé pour `my_project.model`.

### Chemins {#paths}

| Racine | Signification |
|--------|---------------|
| `cog` | Le module racine du cog courant |
| `self` | Le module courant |
| `super` | Le module parent |

:::note{title="L’analyseur accepte aussi crate actuellement"}
`crate` produit le même jeton lexical que `cog`, de sorte que `crate.types.User` et
`public(crate)` sont acceptés. `cog` est le nom canonique : c’est ainsi que
l’unité est nommée, ce que les diagnostics affichent et ce que la grammaire
spécifie. Écrivez `cog`.
:::

### Visibilité {#visibility}

La visibilité appartient à chaque déclaration. `public` est le mot-clé
canonique (`pub` est accepté comme synonyme) ; une déclaration sans marqueur est
privée.

Le vérificateur d’accès des modules applique ces règles lorsqu’un élément l’atteint :

| Modificateur | Accessible depuis |
|--------------|-------------------|
| `public` | Tout module. |
| `public(cog)` | Les modules du même cog. |
| `public(super)` | Le module parent immédiat uniquement. |
| `public(in net)` | Le module nommé et sa sous-arborescence. |
| `private` ou aucun modificateur | Le module de définition uniquement. |
| `internal` ou `protected` | Le module de définition uniquement dans le vérificateur actuel. |

`internal` est distinct de `public(cog)`. `protected` n’accorde pas d’accès aux
types d’implémentation ni aux sous-modules via cette vérification. L’extraction des exports source
peut rejeter des déclarations restreintes avant même d’en vérifier la portée ; le chargement de projet
et l’accès qualifié présentent également des limitations. Consultez
[Modules → visibilité](/fr/docs/language/modules#visibility) avant de vous appuyer sur un
modificateur pour établir une frontière d’importation.

## Points d’entrée {#entry-points}

Lorsque vous passez un fichier source à `verum run --tier interpret`,
l’interpréteur recherche `main` dans le module de ce fichier. Un fichier frère peut
fournir des déclarations pour le programme sans prendre la main en tant que
point d’entrée. Pour un module ordinaire sans `main`, la commande signale
une erreur. Les scripts exécutables peuvent toujours utiliser des instructions de niveau supérieur.

- **Binaires** (`verum new my-app`, `--template binary` par défaut) :
  compilent `src/main.vr` vers un exécutable. Le point d’entrée est `fn main()`,
  qui peut être `async`.
- **Bibliothèques** (`verum new my-lib --lib` ou `--template library`) :
  compilent `src/lib.vr` en un cog réutilisable.
- **Les deux** : un cog peut contenir à la fois `src/main.vr` et `src/lib.vr`.
- **Le profil de langage** (`[language].profile` : `application`, `systems`
  ou `research`) est orthogonal à la disposition binaire ou bibliothèque.

Un `main.vr` minimal :

```verum
fn main() {
    print("Hello, World!");
}
```

Un `lib.vr` minimal :

```verum
public type UserId is (Int) { self > 0 };

public fn create_user(name: Text) -> User { ... }
```

## Tests {#tests}

Les tests résident dans `tests/`. Trois styles sont disponibles, tous découverts automatiquement :

```verum
// tests/arith.vr

// Test unitaire simple — réussit ssi aucune panique ne survient.
@test
fn addition_commutes() {
    assert(1 + 2 == 2 + 1);
}

// Test par propriétés — le harnais génère 256 entrées List<Int> aléatoires
// par défaut et réduit tout échec à un contre-exemple minimal.
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

// Test paramétré par table — se déploie en add[0]..add[2].
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
fn add(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

Chaque fichier est compilé comme un programme de niveau supérieur distinct ; ils partagent les
dépendances du projet mais s’exécutent indépendamment. Un fichier contenant `fn main()`
et aucun attribut est traité comme un test sur fichier complet (un code de sortie 0 signifie une réussite).

Consultez **[Outillage → Tests](/fr/docs/tooling/testing)** pour le guide complet,
ou **[Outillage → Tests par propriétés](/fr/docs/tooling/property-testing)**
pour approfondir le harnais `@property`.

Exécuter les tests :

```bash
verum test
verum test --filter "addition"             # correspondance de sous-chaîne sur le nom
verum test --interp                        # interpréteur Niveau 0 (--tier interpret)
verum test --aot                           # AOT natif Niveau 1 (--tier aot, par défaut)
```

## Tests de performance {#benchmarks}

Verum inclut un harnais de benchmarking statistique intégré (`verum bench`)
avec budgets d’échauffement, échantillonnage adaptatif, signalement des valeurs aberrantes et
références sauvegardées. Les benchmarks résident dans `benches/` :

```verum
@bench
fn sort_1000_random() {
    let mut xs = random_ints(1000);
    xs.sort();
}
```

`verum bench` découvre les fonctions `@bench` sans argument et les chronomètre
directement (en processus au Niveau 0 avec `--interp`, ou par défaut via un
binaire pilote synthétisé en AOT Niveau 1).

Exécuter :

```bash
verum bench
verum bench --filter "sort"
verum bench --save-baseline main
verum bench --baseline main
verum bench --interp                       # Niveau 0 en processus (--tier interpret)
```

## Exemples {#examples}

Les exemples exécutables résident dans `examples/` :

```
examples/
├── quickstart.vr       # verum run examples/quickstart.vr
└── http_server.vr      # verum run examples/http_server.vr
```

Chaque exemple est un programme Verum complet (il possède sa propre fonction `fn main`).

## Espaces de travail {#workspaces}

Les espaces de travail multi-cogs partagent un fichier de verrouillage et une cible de compilation :

```
my-workspace/
├── verum.toml                 # racine de l’espace de travail
├── verum.lock                 # verrouillage partagé (Verum.lock aussi reconnu)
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

Manifeste de l’espace de travail :

```toml
# my-workspace/verum.toml
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["experiments/*"]
```

Les manifestes des membres individuels référencent les cogs frères locaux via `path` et
déclarent explicitement les versions externes :

```toml
# api/verum.toml
[cog]
name    = "api"
version = "0.1.0"

[language]
profile = "application"

[dependencies]
core  = { path = "../core" }
serde = "1.4"
http  = "0.8"
```

Consultez [tooling/build-system](/fr/docs/tooling/build-system) pour la sémantique de
compilation des espaces de travail et [tooling/cog-packages](/fr/docs/tooling/cog-packages)
pour la publication.

## Travail à la compilation — aucun script de build {#compile-time-work-there-is-no-build-script}

Verum n’a **pas de `build.vr`**, et les deux tâches habituellement assurées par un script de build
sont gérées directement dans le code source ordinaire. C’est une différence délibérée
par rapport à Cargo : un script de build est un second programme, dans un second
langage de conventions, dont le vérificateur de types ne peut pas voir la sortie.
Les deux mécanismes de remplacement ci-dessous sont vérifiés par le même compilateur
que le reste du cog.

**Lier une bibliothèque native** est déclaratif — `@ffi` nomme la
bibliothèque, `extern` déclare ses symboles et la ligne d’édition de liens est
déduite de ce que le module utilise réellement :

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Lire une ressource à la compilation** est une fonction `meta`. Elle s’exécute
pendant la compilation avec le contexte `BuildAssets`, qui est en
lecture seule — `load`, `load_text`, `exists`, `list_dir`, `metadata`,
`project_root`, `asset_dirs` — et signale via `CompileDiag`,
de sorte qu’une ressource manquante produit une erreur de compilation sur une plage de code plutôt qu’un
message sur stderr :

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{MetaSpan};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", MetaSpan.call_site());
            ""
        }
    }
}
```

`BuildAssets` ne peut pas écrire et ne peut pas lire hors des limites du
projet : les chemins contenant `..` sont refusés. Une fonction `meta` qui
doit émettre du code renvoie un `TokenStream` — consultez
[meta/overview](/fr/docs/language/meta/overview).

## Le répertoire `target/` {#the-target-directory}

`target/` contient tous les artefacts de compilation. Son agencement :

```
target/
├── debug/                      # sortie de `verum build`
│   ├── my-project              # binaire compilé (`target/<debug|release>/<cog.name>`)
│   └── deps/                   # fichiers objets par cog
├── release/                    # sortie de `verum build --release`
├── cog-vbca/                   # archives de `verum cog precompile` (`.vbca`)
├── doc/                        # sortie de `verum doc` (documentation HTML)
└── .verum_cache/
    └── closure-hashes/         # cache incrémental de `verum verify --closure-cache`
```

`target/` peut être supprimé sans risque ; il se régénère de zéro. Le cache de
vérification sur disque par défaut réside en dehors de `target/` dans
`.verum/verify-cache` (configurable via `[verify].cache_dir`) — le conserver
accélère les vérifications ultérieures.

## Motifs à ignorer {#ignore-patterns}

Un `.gitignore` minimal :

```
target/
verum.lock              # applications : commiter  |  bibliothèques : ne pas commiter
```

Commitez `verum.lock` (ou `Verum.lock`) pour les applications afin de garantir des builds
reproductibles ; omettez-le pour les bibliothèques afin que les consommateurs résolvent leurs propres
versions de dépendances. La CLI recherche d’abord `Verum.lock` puis se rabat sur
`verum.lock`.

## Manifeste `verum.toml` minimal {#verum-toml-minimum}

Le manifeste minimal d’un projet déclare l’identité du cog et le profil de
langage :

```toml
[cog]
name = "hello"
version = "0.1.0"

[language]
profile = "application"
```

Pas de `src/main.vr` ? `verum new hello` génère les deux.

## Pour aller plus loin {#next}

- **[Hello, World](/fr/docs/getting-started/hello-world)** — construire un
  programme fonctionnel.
- **[Tour d’horizon du langage](/fr/docs/getting-started/tour)** — parcourir les
  fonctionnalités du langage en 10 minutes.
- **[tooling/build-system](/fr/docs/tooling/build-system)** — fonctionnement de
  `verum build`, profils, cibles.
- **[tooling/cog-packages](/fr/docs/tooling/cog-packages)** — publication
  et consommation de cogs.
- **[reference/verum-toml](/fr/docs/reference/verum-toml)** — chaque
  champ du manifeste.
- **[language/modules](/fr/docs/language/modules)** — le fonctionnement complet des
  modules et de la visibilité.
