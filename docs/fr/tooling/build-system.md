---
sidebar_position: 2
title: "Système de construction"
description: "Documentation Verum : système de construction."
locale: "fr"
canonicalId: "tooling/build-system"
canonicalSha256: "bce2e3bae02ea545"
slug: "/fr/docs/tooling/build-system"
---

# Système de construction {#build-system}

`verum build` exécute le pipeline complet de compilation (voir
[architecture](/fr/docs/architecture/compilation-pipeline)) avec une exécution
incrémentale et parallèle.

## Profils {#profiles}

Trois profils intégrés :

- **`dev`** (par défaut) — compilation rapide, informations de débogage, CBGR activé, `@verify(static)`.
- **`release`** — LLVM -O3, LTO, symboles retirés (`strip`), promotion CBGR agressive.
- **`bench`** — `release` + indications guidées par profilage, symboles de débogage conservés.

Personnalisez dans `verum.toml` :

```toml
[profile.release]
optimize = "aggressive"        # none | balanced | aggressive
lto      = "thin"              # off | thin | full
codegen-units = 1              # moins d'unités = meilleure optimisation, compilation plus lente
strip    = true
panic    = "abort"             # abort | unwind
debug    = false
incremental = false            # forcer une reconstruction propre à chaque modification

[verify]
default_strategy  = "formal"
solver_timeout_ms = 10_000
```

## Compilation incrémentale {#incremental-compilation}

Empreintes par fonction indexées sur les hachages des sources et des dépendances. Une modification
de `src/lib.vr` n’invalide que les fonctions réellement modifiées et
leurs dépendants transitifs en aval. Stocké dans `target/.verum-cache/`.

Reconstruction typique après une modification d’une ligne : ~200 ms pour un projet de 50 K-LOC.

## Parallélisme {#parallelism}

- **Inférence** : parallèle par module via `rayon`.
- **Optimisation MIR** : parallèle par fonction.
- **Génération de code (codegen)** : parallèle par unité de traduction, configurable via
  `codegen-units`.
- **Vérification SMT** : parallèle par obligation, avec cache partagé.

`verum build -j 16` définit explicitement le niveau de parallélisme.

## Compilation croisée {#cross-compilation}

```bash
verum build --target aarch64-linux-gnu
verum build --target wasm32-wasi
verum build --target aarch64-apple-darwin
```

`--target <triple>` est transmis directement à LLVM — la CLI ne le
valide pas par rapport à une liste fixe, si bien que tout triplet reconnu par le backend LLVM
peut être demandé. Vérifié de bout en bout (triplet de module,
corps d’exécution par plateforme et objet lié ne comportant aucun
symbole libc non défini) pour `x86_64-unknown-linux-gnu`,
`aarch64-unknown-linux-gnu`, `x86_64-apple-darwin`,
`aarch64-apple-darwin` et `x86_64-pc-windows-msvc`. D’autres triplets —
`wasm32-*`, `riscv64gc-*`, les cibles embarquées — devraient fonctionner
selon le même mécanisme mais n’ont pas été vérifiés individuellement.

**`verum` ne fournit ni sysroots, ni éditeurs de liens croisés, ni SDK de plateforme.**
L’édition de liens finale nécessite l’installation séparée de la chaîne d’outils de la cible —
voir [Installation → Compilation croisée de programmes Verum](/fr/docs/getting-started/installation#cross-compiling-verum-programs)
pour savoir ce que cela exige et ce que `[cross_compile]` dans `verum.toml` fait
et ne fait pas aujourd’hui.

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
verum build --emit-asm      # → target/*.s     (assembleur spécifique à la cible)
verum build --emit-llvm     # → target/*.ll    (LLVM IR, lisible par l'humain)
verum build --emit-bc       # → target/*.bc    (bitcode LLVM, pour LTO externe)
verum build --emit-types    # → source-adjacent *.vtyp (instantané de types restreint)
verum build --emit-vbc      # → target/*.vbc.txt (désassemblage VBC)
verum build --keep-temps    # ne pas supprimer les fichiers temporaires après la construction
```

`--emit-types` exporte un instantané `.vtyp` optionnel à côté du source d’entrée.
Son extracteur de source prend en charge un ensemble restreint d’annotations de type explicites.
Il signale une erreur pour les contrats qu’il ne peut pas préserver, y compris les déclarations génériques ou
dépendantes du contexte, les types de retour inférés et les identités de déclarations
importées. Le prélude implicite est également une importation, de sorte que les modules ordinaires qui
l’utilisent ne sont pas encore pris en charge par cet exportateur. Une erreur d’exportation ne doit pas être traitée
comme un instantané réussi. Les archives VBC de la bibliothèque standard et leurs métadonnées de vérification de types
utilisent des formats distincts.

Toute combinaison peut être passée ; chaque drapeau est indépendant. Ils remplacent
le binaire de sortie lorsqu’ils sont activés (une construction qui n’émet que `--emit-llvm`
s’arrête avant l’étape de génération de code natif).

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
│   ├── myprog            # exécutable (ou myprog.cog pour une bibliothèque)
│   ├── myprog.vbc        # bytecode
│   └── deps/             # artefacts des dépendances
├── release/
│   └── myprog            # optimisé LTO, symboles retirés
├── bench/drivers/        # pilotes synthétisés par `verum bench --aot`
├── test/                 # binaires par test + profraw de couverture
│   ├── pbt-regressions.json  # base de régressions PBT
│   └── coverage/
└── .verum-cache/         # empreintes incrémentales
```

## Espace de travail de type `cargo` {#cargo-like-workspace}

```toml
# verum.toml à la racine de l'espace de travail
[workspace]
members = ["core", "api", "cli", "tools/*"]
default-members = ["api", "cli"]

[workspace.dependencies]
serde = "1.4"
```

Les membres de l’espace de travail partagent un fichier de verrouillage ; les dépendances communes partagent leurs versions.

## Voir aussi {#see-also}

- **[Paquets Cog](/fr/docs/tooling/cog-packages)** — distribution.
- **[Référence verum.toml](/fr/docs/reference/verum-toml)** — schéma
  du manifeste.
- **[Architecture → pipeline de compilation](/fr/docs/architecture/compilation-pipeline)**
  — ce que fait réellement `verum build`.
