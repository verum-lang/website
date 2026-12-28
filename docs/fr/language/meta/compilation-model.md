---
sidebar_position: 2
title: Modèle de compilation
description: Comment le compilateur Verum ordonnance la métaprogrammation — architecture multipasse, bac à sable méta, garanties de déterminisme et limites de ressources.
locale: "fr"
canonicalId: "language/meta/compilation-model"
canonicalSha256: "6a920236c2dfa04c"
slug: "/fr/docs/language/meta/compilation-model"
---

# Le modèle de compilation de la métaprogrammation {#the-metaprogramming-compilation-model}

La métaprogrammation est intégrée directement dans le pipeline de compilation de Verum plutôt que greffée comme un préprocesseur textuel. Cette page explique **quand** le code exécuté à la compilation s’exécute, **ce que** le bac à sable autorise et interdit, et **quelles** limites de ressources encadrent chaque évaluation.

## Démarrage rapide {#quick-start}

Calculez une constante de disposition alignée lors de l’évaluation à la
compilation et réutilisez la même fonction `@const` à l’exécution :

```verum
@const
fn align_up(size: Int, align: Int) -> Int {
    ((size + align - 1) / align) * align
}

const HEADER_ALIGNED: Int = align_up(20, 8);

fn main() {
    assert_eq(HEADER_ALIGNED, 24);
    assert_eq(align_up(16, 8), 16);
    print(f"meta-compilation ok: aligned={HEADER_ALIGNED}");
}
```

## Le problème de l’œuf et de la poule {#the-chicken-and-egg-problem}

Dans un pipeline naïf à passe unique, la résolution des noms exige que chaque élément généré existe avant de s’exécuter, tandis que l’expansion des macros exige que les types déclarés et les éléments inter-fichiers soient visibles avant l’expansion.

Verum résout ce conflit grâce à un **modèle de compilation multipasse** qui enregistre les déclarations dans l’ensemble des modules avant de lancer l’expansion ou la vérification sémantique.

### Passe 1 — Analyse syntaxique + enregistrement {#pass-1-parse-register}

Les fichiers source du cog sont analysés en arbres syntaxiques abstraits (AST), et la phase de registre méta (`crates/verum_compiler/src/phases/meta_registry_phase.rs`) parcourt les déclarations de niveau supérieur avant toute expansion de macro :

- Enregistre les déclarations `meta fn`, les gestionnaires `@derive_macro("Name")`, les gestionnaires `@tagged_literal("tag")`, les gestionnaires `@interpolation_handler("name")` et les déclarations `@differentiable` dans `MetaRegistry` et `LiteralRegistry`.
- Consigne les déclarations FFI `extern` afin que le bac à sable méta puisse bloquer les appels aux fonctions étrangères à la compilation.
- Vérifie l’absence de dépendances circulaires entre fonctions méta (`M005`).

À l’issue de la passe 1, le compilateur dispose d’une vue inter-fichiers de tous les gestionnaires enregistrés, indépendamment de l’ordre des fichiers ou des déclarations.

### Passe 2 — Expansion des macros {#pass-2-expand-macros}

À partir des registres de la passe 1, `MacroExpansionPhase` (`crates/verum_compiler/src/phases/macro_expansion.rs`, branchée dans `verum_compiler::api::compile_with_config`) déploie les constructions évaluées à la compilation :

1. Les dérivations intégrées génèrent des blocs `implement` ordinaires (`verum_compiler::api::compile_with_config` exécute `expand_source_derives` pour `Clone`, `PartialEq`, `Eq`, `Hash`, `TypedRow` et `MysqlTypedRow` avant la passe 1 ; `MacroExpansionPhase` utilise `DeriveRegistry::new()` qui couvre `Debug`, `Default`, `Serialize`, `Deserialize`, `Display`, `Error`, `Builder`, `ShellRender` et `Command` en plus de ces six-là, tandis que `Ord` est injecté sur le chemin d’analyse du projet dans `pipeline/derive_inject.rs`).
2. Les littéraux étiquetés (`LiteralKind::Tagged`) sont analysés et validés via `LiteralRegistry`.
3. `MetaLinter` analyse les fonctions méta à la recherche de motifs non sûrs (`@safe`/`@unsafe`).
4. Les épissures de citation (`quote`) sont expansées sous le contrôle du système d’hygiène, suivies d’une vérification d’hygiène post-épissure pour détecter toute capture accidentelle.

:::note{title="Pipeline CLI par défaut vs MacroExpansionPhase"}

Le pipeline CLI par défaut `CompilationPipeline` (`verum check`, `verum run`, `verum build`) n’invoque pas `LiteralRegistry::parse_literal` sur les littéraux étiquetés : `verum_fast_parser` vérifie la structure de base pour `json#` et `sh#`, `verum_types` attribue les types nominaux des étiquettes et `verum_vbc` abaisse directement `sh#` vers `ShellCommand.new(...)`. Consultez **[Littéraux étiquetés](/fr/docs/language/tagged-literals)** et **[Gestionnaires de littéraux](./literal-handlers)** pour connaître la frontière exacte du pipeline.

:::

### Passe 3 — Analyse sémantique {#pass-3-semantic-analysis}

Après l’expansion, l’inférence de types, la vérification des raffinements, l’analyse CBGR, la vérification des contextes et la vérification formelle s’exécutent sur l’AST expansé. Les messages d’erreur et les diagnostics LSP portent sur le code expansé, avec des intervalles source pointant vers les emplacements d’origine.

### Résolution inter-fichiers en pratique {#cross-file-resolution-in-practice}

```verum
// fichier : domain/user.vr
public type User is { id: Int, name: Text, email: Text };

// fichier : api/endpoints.vr
mount domain.user.User;

@derive(Clone, PartialEq, Hash)
public type UserRecord is {
    user: User,
    active: Bool,
};
```

Comme la passe 1 enregistre les déclarations dans tous les modules avant que la passe 2 n’expanse les attributs, les dérivations de `UserRecord` voient `User` sans ordonnancement manuel des fichiers ni déclarations anticipées.

## Le bac à sable méta {#the-meta-sandbox}

Parce qu’une `meta fn` s’exécute à l’intérieur du compilateur, des entrées/sorties non restreintes, l’accès aux horloges, le hasard ou les sous-processus compromettraient la reproductibilité des compilations et le cache incrémental. Verum impose un **bac à sable** à l’exécution au moment de la compilation, tout au long de l’analyse syntaxique, de l’analyse statique et de l’évaluation.

### Ce que le bac à sable autorise {#what-the-sandbox-allows}

| Catégorie | Opérations autorisées |
|-----------|-----------------------|
| Calcul pur | Toute arithmétique, logique, contrôle de flux, filtrage par motif |
| Collections | `List`, `Map`, `Set`, `Text` |
| Citation | `quote { ... }`, `QuoteBuilder`, manipulation de `TokenStream` |
| Réflexion | `TypeInfo`, `AstAccess`, `SourceMap`, `DepGraph`, `ProjectInfo`, `CodeSearch`, `Schema` |
| Diagnostics | `CompileDiag.emit_error`, `emit_warning`, `emit_note`, `emit_help`, `diagnostic()` |
| Hygiène | `Hygiene.gensym`, `call_site`, `def_site`, `mixed_site`, `invocation_id`, `stage_unique_ident` |
| Ressources de compilation | `BuildAssets.load`, `load_text`, `exists`, `list_dir`, `metadata` (lecture seule limitée au projet) |
| Mise en cache | `MacroState.cache_get`, `cache_set`, `memo`, `depend_on_file`, `depend_on_type` |
| Traitement méta parallèle | `meta async fn` pour les tâches limitées par le CPU à la compilation |

### Ce que le bac à sable interdit {#what-the-sandbox-forbids}

| Catégorie | Opérations interdites | Code d’erreur |
|-----------|-----------------------|---------------|
| E/S réseau | Sockets, clients HTTP, tout appel réseau | `M306` |
| E/S fichier non bornées | Toute écriture sur le système de fichiers, ou toute lecture hors de `BuildAssets` / de la racine du projet (`..` ou chemins absolus) | `M306`, `M308` |
| Horloge et aléatoire | Horloges système, temporisateurs monotones, générateurs aléatoires (RNG) | `M301` |
| Lancement de processus et FFI | Exécution de sous-processus et appels FFI `extern` | `M301` |
| Blocs `unsafe` | Pointeurs bruts / constructions `unsafe` dans le code méta | `M307` |
| Variables globales mutables | État global mutable partagé entre invocations | `M301` |

Les opérations interdites sont rejetées statiquement ou à l’entrée de l’évaluation avec un diagnostic du bac à sable (`M301`–`M308`).

### Garanties de déterminisme {#determinism-guarantees}

1. **Sortie déterminée par les entrées.** À jetons source et entrées `BuildAssets` identiques, une fonction méta produit exactement la même sortie à chaque compilation.
2. **Mise en cache.** `MacroState.cache_get` / `cache_set` et le cache incrémental du compilateur indexent les résultats sur les empreintes des entrées.
3. **Compilations reproductibles.** Compiler le même cog sur des machines différentes produit une sortie VBC (Verum Bytecode) et des métadonnées de preuve identiques.
4. **Distribution sûre des cogs.** Les consommateurs peuvent vérifier des cogs porteurs de preuves sans faire confiance à l’hôte de compilation de l’auteur.

### `BuildAssets` — fichiers en lecture seule limités au projet {#buildassets-project-scoped-read-only-files}

Le chargement de fichiers de version, de schémas ou de modèles statiques passe par le contexte `BuildAssets` :

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{BuildAssets, CompileDiag, Hygiene};

meta fn embed_version() -> TokenStream
    using [BuildAssets, CompileDiag, Hygiene]
{
    match BuildAssets.load_text("VERSION") {
        Result.Ok(v) => quote { const VERSION: Text = ${lift(v.trim())}; },
        Result.Err(e) => {
            CompileDiag.emit_error(
                f"failed to read VERSION: {e.message()}",
                Hygiene.call_site(),
            );
            TokenStream.empty()
        }
    }
}
```

Règles imposées par `BuildAssets` :

- Les chemins sont résolus relativement à la racine du projet ou aux répertoires de ressources configurés ; les chemins absolus et la traversée par `..` sont bloqués (`M308`).
- Les liens symboliques pointant hors de la racine du projet sont rejetés avant lecture.
- Aucune API d’écriture n’existe ; les fonctions méta ne peuvent pas modifier le système de fichiers.
- Les lectures de ressources s’intègrent au suivi des dépendances (`MacroState.depend_on_file`).

## Fonctions méta asynchrones {#meta-async-functions}

`meta async fn` prend en charge le travail parallèle limité par le CPU à la compilation (par exemple le traitement concurrent de types ou de schémas indépendants) :

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{TypeInfo, AstAccess};

meta async fn generate_all(names: List<Text>) -> TokenStream
    using [TypeInfo, AstAccess]
{
    let mut out = TokenStream.empty();
    for name in names {
        let part = generate_one(name).await;
        out = out.append(part);
    }
    out
}
```

Les règles du bac à sable restent strictement appliquées à l’intérieur de `meta async fn` : les contextes d’E/S d’exécution (`Http`, `FileSystem`, `Database`) ne sont jamais dans la portée à la compilation.

## Le linter méta {#the-meta-linter}

Au-delà des vérifications strictes du bac à sable, `MetaLinter` (`crates/verum_compiler/src/meta/linter/`) analyse statiquement le corps des `meta fn` pour détecter les risques de sécurité et de sûreté :

- **Motifs de sécurité (erreurs) :** injection SQL, injection de commandes, traversée de chemin, exécution dynamique de code, accès mémoire non sûr, E/S cachées, mutation globale et exposition de données sensibles.
- **Avertissements de sûreté et de performance :** concaténation ou formatage de chaînes non échappées avec des entrées externes, conversions non vérifiées, paniques possibles à la compilation (`panic` / `unwrap`), récursion ou boucles non bornées, accès aux API d’exécution, opérations non déterministes et complexité cyclomatique élevée.
- **Annotations de sûreté :** une `meta fn` annotée `@safe` échoue à l’analyse si un motif non sûr est détecté ; une fonction non annotée contenant des motifs non sûrs détectés reçoit un avertissement et est automatiquement marquée `@unsafe`.

Voir [Diagnostics](./error-codes) pour le catalogue complet des diagnostics.

## Limites de ressources à la compilation {#compilation-time-resource-limits}

Chaque invocation méta s’exécute sous des limites de ressources explicites appliquées par `ResourceLimiter` (`crates/verum_compiler/src/meta/sandbox/resource_limits.rs`) :

| Ressource | Valeur par défaut du bac à sable | Profil restrictif | Profil permissif | Code d’erreur |
|-----------|----------------------------------|-------------------|------------------|---------------|
| Itérations de boucle | `1_000_000` | `10_000` | `100_000_000` | `M304` |
| Profondeur de récursion | `1_000` (`DEFAULT_RECURSION_LIMIT = 256` dans `core.meta`) | `100` | `10_000` | `M303` |
| Allocation mémoire | `100 Mo` (`DEFAULT_MEMORY_LIMIT = 64 MB` dans `core.meta`) | `10 Mo` | `1 Go` | `M302` |
| Délai d’exécution | `30_000 ms` (30 s) | `5_000 ms` (5 s) | `300_000 ms` (5 min) | `M305` |

Une `meta fn` peut inspecter ses limites actives à la compilation via `MetaRuntime` (`MetaRuntime.recursion_limit()`, `iteration_limit()`, `memory_limit()`, `timeout_ms()`) ou par phase via `StageInfo` (`stage_recursion_limit()`, `stage_iteration_limit()`, `stage_memory_limit()`, `stage_timeout_ms()`).

Lorsqu’une macro approche d’un budget de ressources, mettez en cache les sous-calculs répétés avec `MacroState.memo` / `MacroState.cache_set` plutôt que de compter sur des limites plus élevées.

## Observabilité {#observability}

Les diagnostics à la compilation émis via `CompileDiag` remontent directement dans `verum build`, `verum check` et le LSP, et `MetaBench` expose des chronomètres et des compteurs mémoire à la compilation dans le code méta. Un drapeau CLI dédié pour afficher le code source expansé (tel que `--show-expansions`) n’est actuellement pas implémenté sur `verum build` ni sur `verum check`.

## Voir aussi {#see-also}

- **[Types de macros](./macro-kinds)** — formes par dérivation, attribut, similaires aux fonctions et déclaratives.
- **[Citation et hygiène](./quote-and-hygiene)** — `quote { ... }`, `QuoteBuilder` et hygiène par ensembles de portées.
- **[Staging](./staging)** — citation à N niveaux, `lift` et références inter-niveaux.
- **[API des flux de jetons](./token-api)** — `TokenStream`, `Token`, `Literal` et `MetaSpan`.
- **[Diagnostics](./error-codes)** — chaque code `M0xx`–`M6xx`, `E0410`, `E0441`–`E0446` et `W04xx` émis par le sous-système méta.
