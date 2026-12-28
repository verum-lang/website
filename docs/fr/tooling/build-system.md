---
sidebar_position: 2
title: "Système de construction"
description: "Documentation Verum : système de construction."
locale: "fr"
canonicalId: "tooling/build-system"
canonicalSha256: "124e260b014778c0"
slug: "/fr/docs/tooling/build-system"
---

# Système de construction {#build-system}

`verum build` exécute le pipeline complet de compilation (voir
[architecture](/fr/docs/architecture/compilation-pipeline)) avec une exécution
incrémentale et parallèle.

## Démarrage rapide {#quick-start}

Vérifiez un module autonome minimal utilisant des constantes de compilation
(`const`) et des métadonnées source (`@file()`) avec `verum run --interp` ou
`verum build` :

```verum
const PROFILE_TIER: Int = 1;

fn main() {
    assert_eq(PROFILE_TIER, 1);
    assert(@file().len() > 0);
    print(f"build-system ok: tier={PROFILE_TIER}");
}
```

## Profils {#profiles}

Trois profils intégrés :

- **`dev`** (par défaut) — compilation rapide, informations de débogage, CBGR activé, `@verify(runtime)`.
- **`release`** — LLVM `-O3` (par défaut), LTO optionnelle (`--lto` / `[linker].lto`), CBGR promu par analyse d’échappement (`--cbgr` / `[cbgr]`).
- **`bench`** — optimisations `release` avec conservation des symboles de débogage pour le profilage.

### Comparaison des profils {#profile-comparison}

| Profil | Invocation | Optimisations | Informations de débogage | CBGR et vérification par défaut |
|---|---|---|---|---|
| `dev` | `verum build` | Compilation rapide (`opt_level = 0`) | Activées | Vérifications CBGR complètes, `@verify(runtime)` |
| `release` | `verum build --release` | `-O3` (par défaut) + `--lto` / `[linker].lto` | Désactivées | CBGR promu par analyse d’échappement |
| `bench` | `verum bench` | `-O3` | Activées (pour les profileurs) | Optimisations `release` avec tables de symboles |

Même avec `opt_level = 0`, `verum build --release` utilise `[profile.release.linker]` et écrit l’exécutable dans `target/release/`. Le profil `dev` utilise `[profile.dev.linker]` et `target/debug/`.

Pour le schéma complet du manifeste (`[profile.*]`, `[linker]`, `[runtime]`, `[verify]`), consultez la **[référence `verum.toml`](/fr/docs/reference/verum-toml)**.

Personnalisez dans `verum.toml` (champs `[profile.<name>]` issus de `Profile`) :

```toml
[profile.release]
opt_level     = 3              # 0 | 1 | 2 | 3
debug         = false
incremental   = false          # forcer une reconstruction propre à chaque modification

[profile.release.linker]
lto           = "thin"         # none | thin | fat (contrôle LTO actif)

[verify]
default_strategy  = "formal"
solver_timeout_ms = 10_000
```

`[profile.<name>]` analyse également `lto`, `codegen_units` et `cbgr_checks`
pour la compatibilité du manifeste, bien que ces trois clés au niveau du
profil ne soient pas encore raccordées à `NewCompilerOptions` — configurez
la LTO avec `--lto` ou `[linker].lto` / `[profile.release.linker].lto`, et le
mode CBGR avec `--cbgr` ou `[cbgr]`.

## Compilation incrémentale {#incremental-compilation}

Les caches de compilation résident dans des répertoires dédiés sous `target/`
et `.verum/` :

- `target/.verum-cache/core/` — cache de l’archive `core` précompilée de la bibliothèque standard.
- `target/.verum-check-cache/v1.bin` — cache de vérification incrémentale indexé sur les empreintes des sources et des dépendances.
- `target/aot-object-cache/` — fichiers objets AOT mis en cache.
- `.verum/verify-cache` — verdicts de vérification SMT mis en cache.

Consultez **[Architecture → compilation incrémentale](/fr/docs/architecture/incremental-compilation)**
pour les règles exactes d’invalidation.

## Parallélisme {#parallelism}

- **Inférence** : parallèle par module via `rayon`.
- **Génération de code VBC et LLVM** : abaissement et passes du backend LLVM
  parallèles sur les modules/fonctions.
- **Vérification SMT** : parallèle par obligation, avec cache partagé.

`verum build -j 16` définit explicitement le niveau de parallélisme.

## Compilation croisée {#cross-compilation}

`--target <triple>` sélectionne la cible de génération du code et prévaut sur `[llvm].target_triple` dans `Verum.toml`. Le réglage `[linker].target` seul ne modifie pas la cible de génération du code. Par défaut, le compilateur cible la plateforme hôte. La création d’un exécutable requiert aussi un éditeur de liens compatible. Pour examiner le code ou utiliser l’éditeur de liens du fabricant de la carte, arrêtez la compilation avant cette étape.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target thumbv7em-none-eabi --target-cpu cortex-m4 --emit-obj -o target/board.o
verum build --target riscv32-unknown-elf --target-cpu generic-rv32 \
  --target-features=+m,+c --emit-asm --output target/rv32.s
```

Pour produire une image de micrologiciel ELF statique avec `verum build --target thumbv7em-none-eabi`, indiquez les deux fichiers de la carte dans `Verum.toml`. Les chemins relatifs partent du répertoire du manifeste.

```toml
[linker]
use_lld = true
linker_script = "board.ld"
startup_object = "startup.o"
entry_point = "Reset_Handler"
```

`board.ld` décrit le plan mémoire. L’objet relogeable `startup.o` doit correspondre à la cible, exporter le gestionnaire de réinitialisation et référencer `verum_main` depuis une section exécutable. Spécifiez le gestionnaire dans `entry_point` ou indiquez `ENTRY(Reset_Handler)` dans le script. En mode Thumb, le bit 0 de l’adresse d’entrée doit valoir 1.

Utilisez l’éditeur de liens ELF LLD intégré et supprimez la variable d’environnement `VERUM_USE_SYSTEM_LINKER`. Omettez les bibliothèques, les chemins de recherche, les exportations, `extra_flags`, la LTO à l’édition de liens et `--strip`. L’édition de liens vérifie la structure ELF. Testez le démarrage et l’initialisation de la mémoire sur la carte.

[Installation → Compilation croisée de programmes Verum](/fr/docs/getting-started/installation#cross-compiling-verum-programs)

## Scripts de construction — il n’y en a pas, volontairement {#build-scripts-there-are-none-on-purpose}

Verum n’a ni `build.vr` ni phase de script de construction. Un script de construction
est un second programme que le vérificateur de types ne voit pas, communiquant avec
la construction par des conventions sur stdout ; les deux usages auxquels il sert normalement
sont ici des constructions de première classe du langage.

**Les bibliothèques natives** sont déclarées là où elles sont utilisées, et la ligne d’édition
de liens découle de la déclaration :

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**La lecture d’actifs à la compilation et la génération de code** sont des fonctions `meta`,
qui s’exécutent pendant la compilation et sont vérifiées par types comme
n’importe quelle autre fonction. `BuildAssets` est en lecture seule et confiné au
répertoire du projet ; `CompileDiag` transforme une entrée manquante en un véritable
diagnostic au lieu d’un processus en échec :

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

Voir [meta/staging](/fr/docs/language/meta/staging) pour savoir quand une fonction `meta`
s’exécute, et [meta/token-api](/fr/docs/language/meta/token-api)
pour générer du code plutôt que lire des données.

## Fonctionnalités {#features}

Drapeaux de fonctionnalités à la manière de Cargo :

```toml
[features]
default = ["std", "tls"]
std = []
tls = ["openssl"]
gpu = ["opencl"]
```

```bash
verum build --features gpu
verum build --no-default-features
verum build --all-features
```

## Édition de liens {#linking}

Les drapeaux CLI gèrent les cas courants ; la section `[linker]` du manifeste
couvre les surcharges par plateforme.

**Bascules rapides** (correspondance 1-à-1 avec les drapeaux CLI) :

```bash
verum build --lto thin            # optimisation à l'édition de liens (LTO)
verum build --lto full            # gains maximaux, édition de liens plus longue
verum build --static-link         # demander une édition de liens statique ; inspecter la sortie
verum build --strip               # supprimer tous les symboles
verum build --strip-debug         # supprimer uniquement les infos de débogage, conserver les noms
```

**Section du manifeste** :

```toml
[linker]
# Valeurs globales par défaut
extra_flags = ["-Wl,--as-needed"]
libraries   = ["m", "pthread"]

# Surcharges par plateforme — fusionnées avec les valeurs globales par défaut sur la
# cible correspondante.
[linker.macos]
extra_flags = ["-framework", "CoreFoundation"]

[linker.linux]
libraries   = ["dl", "rt"]

[linker.windows]
libraries   = ["kernel32", "user32"]
```

Les bibliothèques externes demandées explicitement restent des dépendances du programme.
Ni `--static-link` ni l’inclusion statique d’une bibliothèque externe ne prouve la
[conformité sans libc](/fr/docs/architecture/no-libc-architecture).

Surcharges limitées à un profil (les gains de production ne s’appliquent qu’en `release`) :

```toml
[profile.release.linker]
lto   = "full"
strip = true
```

Priorité pour une construction donnée : `CLI flag > [profile.<active>.linker] >
[linker.<os>] > [linker] > default`.

## Émission d’artefacts intermédiaires {#emitting-intermediate-artefacts}

Lorsque vous devez inspecter la sortie du compilateur étape par étape :

```bash
verum build --emit-obj -o target/program.o
verum build --emit-asm --output target/program.s
verum build --emit-llvm     # → *.ll    (LLVM IR, lisible par l'humain)
verum build --emit-bc       # → *.bc    (bitcode LLVM, pour LTO externe)
verum build --emit-types    # → source-adjacent *.vtyp (instantané de types restreint)
verum build --emit-vbc      # → *.vbc.txt (désassemblage VBC)
verum build --keep-temps    # ne pas supprimer les fichiers temporaires après la construction
```

Sans `-o` ni `--output`, le fichier `.o` ou `.s` est créé à côté du fichier source individuel. Dans un projet, `--emit-obj` écrit `target/debug/<cog>.o` ou `target/release/<cog>.o` et `--emit-asm` écrit `src.s` à côté du répertoire `src/`.

`--emit-obj` et `--emit-asm` arrêtent la compilation avant l’édition de liens. Utilisez `--emit-obj` séparément de `--emit-asm`, `--emit-llvm`, `--emit-bc` et `--emit-vbc`. Avec `--emit-llvm` ou `--emit-bc`, la compilation peut se poursuivre jusqu’à l’édition de liens.

`--emit-types` exporte un instantané `.vtyp` optionnel à côté du source d’entrée.
Son extracteur de source prend en charge un ensemble restreint d’annotations de type explicites.
Il signale une erreur pour les contrats qu’il ne peut pas préserver, y compris les déclarations génériques ou
dépendantes du contexte, les types de retour inférés et les identités de déclarations
importées. Le prélude implicite est également une importation, de sorte que les modules ordinaires qui
l’utilisent ne sont pas encore pris en charge par cet exportateur. Une erreur d’exportation ne doit pas être traitée
comme un instantané réussi. Les archives VBC de la bibliothèque standard et leurs métadonnées de vérification de types
utilisent des formats distincts.

## Une dégradation est une erreur de compilation {#degradation-is-a-build-error}

Lorsque le compilateur ne peut pas effectuer un travail correctement, il s’arrête plutôt que de
produire quelque chose qui se lie puis se comporte étrangement. Deux exemples :
une monomorphisation qui échoue laisse des sites d’appel génériques pointer vers le
corps effacé, et une collision de signature laisse une fonction déclarée
sans son corps — le binaire se lie, l’appel trouve des données invalides. Les deux font échouer
la construction, et le message nomme le site.

Si vous avez besoin de l’ancien comportement permissif — bissecter un changement
en amont, ou livrer une construction où un cas dégradé est compris
et acceptable — demandez-le explicitement :

```bash
verum build --lenient          # les sites dégradés émettent un avertissement au lieu d'échouer
```

Le drapeau s’applique à l’ensemble du processus et est volontairement explicite : privilégiez la correction du site
signalé, et réservez `--lenient` au cas où vous avez décidé que la
dégradation est acceptable pour cette fois.

## Sortie {#output}

```
target/
├── debug/
│   ├── myprog                     # exécutable
│   └── deps/                      # artefacts des dépendances
├── release/
│   └── myprog                     # binaire natif optimisé
├── bench/drivers/                 # pilotes synthétisés par `verum bench --aot`
├── test/
│   └── pbt-regressions.json       # base de régressions PBT
├── aot-object-cache/              # cache de fichiers objets AOT
├── .verum-cache/core/             # cache de la bibliothèque standard core précompilée
└── .verum-check-cache/v1.bin      # cache de vérification incrémentale
```

`verum test --coverage` collecte les compteurs de branches et de lignes en
mémoire via `__verum_coverage_counters` plutôt que d’émettre des fichiers LLVM
`.profraw` / `.profdata` sous `target/test/coverage/`.

## Espace de travail de type `cargo` {#cargo-like-workspace}

```toml
# verum.toml à la racine de l'espace de travail
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["scratch/*"]
```

`WorkspaceConfig` (`verum workspace`) lit actuellement `members` et `exclude`.
Des clés telles que `default-members` et `[workspace.dependencies]` ne sont pas
encore raccordées à `Config::load`. Les membres de l’espace de travail partagent
un fichier de verrouillage.

## Voir aussi {#see-also}

- **[Paquets Cog](/fr/docs/tooling/cog-packages)** — distribution.
- **[Référence verum.toml](/fr/docs/reference/verum-toml)** — schéma
  du manifeste.
- **[Architecture → pipeline de compilation](/fr/docs/architecture/compilation-pipeline)**
  — ce que fait réellement `verum build`.
