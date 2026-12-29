---
sidebar_position: 1
title: meta
description: Métaprogrammation à la compilation — contextes de capacités, flux de jetons, quasi-citation, réflexion, attributs, plages source, métaprogrammation de tactiques et hygiène.
status: partial
status_detail: "La conformité sous l’interpréteur couvre les surfaces de données pures de core.meta : attribute, quote, span, token, contexts, diakrisis_attrs, framework_hygiene et oracle disposent d’une couverture partielle ; mod, reflection et tactic restent en regression-only. Les répartiteurs de contextes fournis par le compilateur s’exécutent dans l’évaluateur méta à la compilation plutôt que dans des bibliothèques d’exécution autonomes."
locale: "fr"
canonicalId: "stdlib/meta"
canonicalSha256: "e474742de503bf43"
slug: "/fr/docs/stdlib/meta"
---

# `core.meta` — Métaprogrammation à la compilation {#core-meta-compile-time-metaprogramming}

`core.meta` est l’interface de la bibliothèque standard de Verum pour la
métaprogrammation à la compilation. Elle réside dans l’**Anneau 4 (`language-services`)**
de l’architecture en couches de la bibliothèque standard (`core/rings.toml`),
s’exécute exclusivement à la compilation avec une empreinte nulle à l’exécution,
et fonctionne de manière identique sur tous les profils d’exécution — y compris
`@cfg(runtime = "embedded")` et `@cfg(runtime = "no_runtime")`.

Utilisez `core.meta` lorsque vous avez besoin de génération de code à la
compilation, de macros `@derive`, d’introspection de types ou d’agencement
mémoire, d’incorporation de ressources au moment de la compilation, de
transformations d’AST, de diagnostics à la compilation, de métaprogrammation
étagée à N niveaux ou de métaprogrammation de tactiques. Privilégiez d’abord
la généricité ordinaire et les protocoles lorsque le polymorphisme paramétrique
suffit ; utilisez `core.context` pour l’injection de dépendances à l’exécution.

## Démarrage rapide {#quick-start}

Inspectez des emplacements source purs et des flux de jetons sans nécessiter d’expansion de macro à la compilation :

```verum
mount core.meta.span.{SourceLocation};
mount core.meta.token.{TokenStream};

fn main() {
    let loc = SourceLocation.new("src/main.vr", 12, 5, 180);
    assert_eq(loc.display(), "src/main.vr:12:5");
    let ts = TokenStream.empty();
    assert(ts.is_empty());
    assert_eq(ts.len(), 0);
    print(f"meta ok: loc={loc.display()}, tokens={ts.len()}\n");
}
```

## Architecture et hiérarchie des contextes {#architecture-and-context-hierarchy}

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                    META PROGRAMMING ARCHITECTURE                        │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  CAPABILITY CONTEXTS (compiler-provided, 0 ns runtime overhead)         │
│  ┌─────────────┐ ┌──────────┐ ┌───────────┐ ┌─────────────┐ ┌────────┐ │
│  │ BuildAssets │ │ TypeInfo │ │ AstAccess │ │ CompileDiag │ │Hygiene │ │
│  └─────────────┘ └──────────┘ └───────────┘ └─────────────┘ └────────┘ │
│  ┌─────────────┐ ┌──────────┐ ┌───────────┐ ┌─────────────┐ ┌────────┐ │
│  │ MetaRuntime │ │MacroState│ │ StageInfo │ │ CodeSearch  │ │ Schema │ │
│  └─────────────┘ └──────────┘ └───────────┘ └─────────────┘ └────────┘ │
│  ┌─────────────┐ ┌──────────┐ ┌───────────┐ ┌─────────────┐            │
│  │ ProjectInfo │ │SourceMap │ │ DepGraph  │ │  MetaBench  │            │
│  └─────────────┘ └──────────┘ └───────────┘ └─────────────┘            │
│                                  │                                      │
│                                  ▼                                      │
│  TOKEN & AST PIPELINE                                                   │
│  TokenStream ──► parse_*() ──► AST Nodes ──► to_tokens() ──► Output    │
│  quote { ... } ($ident, ${expr}, $[for ...]) ──► TokenStream            │
└─────────────────────────────────────────────────────────────────────────┘
```

Les capacités méta sont stratifiées du calcul pur jusqu’à l’outillage complet
au moment de la compilation :

- **Niveau 0 — Calcul pur** : l’arithmétique, `Text`, les collections, le flux
  de contrôle et le filtrage par motif dans une `meta fn` ne requièrent aucun
  contexte.
- **Niveau 1 — Introspection de types** : `TypeInfo` inspecte les champs, les
  variantes, les génériques, les protocoles, l’agencement mémoire, la sémantique
  de possession et les méthodes.
- **Niveau 2 — Syntaxe et hygiène** : `AstAccess`, `Hygiene`, `TokenStream` et
  `quote { ... }` analysent, transforment, formatent et émettent du code Verum
  de manière hygiénique.
- **Niveau 3 — Ressources de compilation et diagnostics** : `BuildAssets` charge
  des fichiers du projet en lecture seule ; `CompileDiag` émet des erreurs,
  avertissements, notes et suggestions de correction structurées.
- **Niveau 4 — Exécution méta, étagement et outillage** : `MetaRuntime`,
  `MacroState`, `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`,
  `DepGraph` et `MetaBench` prennent en charge la mémoïsation, l’étagement à N
  niveaux, la recherche dans le code source, la validation de schémas et le
  profilage à la compilation.

### Choisir un contexte méta {#choosing-a-meta-context}

| Tâche dans une `meta fn` | Contexte (`core.meta.contexts`) | Opérations typiques |
|---|---|---|
| Inspecter les champs de structure, variantes d’énumération ou l’agencement | `TypeInfo` | `name_of<T>()`, `fields_of<T>()`, `variants_of<T>()` |
| Analyser ou parcourir la syntaxe entrante | `AstAccess` | Analyse des flux de jetons en poignées AST opaques |
| Générer des identificateurs locaux sans collision | `Hygiene` | `Hygiene.gensym("guard")` |
| Émettre des erreurs, avertissements ou suggestions de correction à la compilation | `CompileDiag` | Diagnostics structurés ancrés sur `MetaSpan` |
| Incorporer ou valider des fichiers et schémas à la compilation | `BuildAssets`, `Schema`, `ProjectInfo` | Chargement de ressources en lecture seule et requêtes sur le manifeste |
| Conserver un état entre évaluations étagées | `MacroState`, `StageInfo`, `MetaRuntime` | Mémoïsation et contrôle de l’étagement à N niveaux |

### Isomorphisme avec les contextes d’exécution {#isomorphism-with-runtime-contexts}

Les contextes méta partagent la même syntaxe `using` et la même discipline
algébrique que les contextes d’exécution dans `core.context`, mais sont fournis
implicitement par le compilateur :

| Aspect | Contextes d’exécution (`core.context`) | Contextes méta (`core.meta.contexts`) |
|---|---|---|
| Déclaration | `fn f() -> T using [C]` | `meta fn f() -> T using [C]` |
| Fournisseur | `provide C = value` explicite | Fourni implicitement par le compilateur |
| Surcoût | Recherche de logement à l’exécution (~2–30 ns) | Surcoût nul à l’exécution (à la compilation) |
| Groupes de contextes | `using WebCtx = [A, B]` | `using MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` |
| Bornes négatives | `using [!Database]` | `using [!BuildAssets]` |
| Pureté implicite | Sur demande (`pure fn`) | Toujours pure (`meta fn` est implicitement pure) |

:::note{title="Chemins d’importation : réexportations du chapeau vs contextes"}
`core.meta` réexporte les types de données principaux (`TokenStream`, `Token`,
`TokenKind`, `TokenTree`, `MetaSpan`, `SourceLocation`, `SpanRange`, les
enregistrements de réflexion, `Attribute`, `AttributeArg`, `MetaOutput`,
`MetaError`, `MetaResult`, les enregistrements de diagnostic/recherche/mesure et
les symboles de `framework_hygiene`) à la racine du module chapeau.

Les **14 contextes de capacités** et les **15 groupes `using`** ne sont **pas**
réexportés à la racine du module chapeau. Importez-les explicitement depuis
`core.meta.contexts` :

```verum
mount core.meta.{TokenStream, TypeKind, MetaSpan};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene};
```

Les groupes de contextes tels que `using MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`
sont déclarés dans `core.meta.contexts` ; listez explicitement les contextes constitutifs
dans les clauses `mount` et `using [...]` lorsque vous écrivez des fonctions méta inter-modules.

Les sous-modules spécialisés (`core.meta.quote`, `core.meta.tactic`,
`core.meta.diakrisis_attrs`, `core.meta.oracle`) s’importent par leur chemin
qualifié.
:::

## Démarrage rapide : écrire une macro `@derive` {#quick-start-writing-a-derive-macro}

```verum
mount core.meta.{TokenStream, TypeKind};
mount core.meta.token.Token;
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene};

@derive_macro("Debug")
meta fn derive_debug<T>() -> TokenStream using [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene] {
    let kind = TypeInfo.kind_of<T>();
    if !(kind is TypeKind.Struct) {
        CompileDiag.emit_error(
            f"derive_debug ne prend en charge que les types enregistrement, trouvé {kind.name()}",
            Hygiene.call_site(),
        );
        return TokenStream.empty();
    }

    let type_name_text = TypeInfo.simple_name_of<T>();
    let type_ident = Token.ident(type_name_text.clone());
    let fields = TypeInfo.fields_of<T>();

    quote {
        implement Debug for $type_ident {
            fn fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError> {
                f.write_str(${type_name_text})?;
                f.write_str(" { ")?;
                $[for field in fields {
                    let fname = Token.ident(field.name.clone());
                    f.write_str(${field.name})?;
                    f.write_str(": ")?;
                    f.write_str(f"{self.$fname:?}")?;
                    f.write_str(", ")?;
                }]
                f.write_str("}")
            }
        }
    }
}
```

## Carte des modules {#module-map}

| Module | Rôle | Éléments clés |
|---|---|---|
| `core.meta` | Réexportations chapeau, sorties, erreurs et limites par défaut | `MetaOutput`, `MetaError`, `MetaResult`, `DEFAULT_RECURSION_LIMIT`, `DEFAULT_ITERATION_LIMIT`, `DEFAULT_MEMORY_LIMIT`, `DEFAULT_TIMEOUT_MS`, `VERSION`, `VERSION_INFO` |
| `core.meta.contexts` | Contextes de capacités fournis par le compilateur, groupes de contextes et descripteurs AST | 14 contextes, 15 groupes `using`, `ToTokens`, `MetaExpr`, `Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`, `ParseResult`, `MetaParseError`, `DiagnosticBuilder`, `FormatOptions` |
| `core.meta.token` | Flux de jetons, arbres de jetons équilibrés et primitives lexicales | `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `TokenKind`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | Mécanismes de quasi-citation et constructeurs syntaxiques programmatiques | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `empty`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | Introspection de types et d’agencement à la compilation sans surcoût | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `PrimitiveType`, `TraitBound`, `LifetimeParam`, `OwnershipInfo`, `FieldOffset`, `MethodResolution` |
| `core.meta.attribute` | Métadonnées d’attributs et analyseurs `@cfg` / `@derive` / `@repr` | `Attribute`, `AttributeStyle`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo`, `ReprKind` |
| `core.meta.span` | Plages source, sites d’hygiène et diagnostics multi-plages | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan`, `MultiSpanIter` |
| `core.meta.diakrisis_attrs` | Attributs consultatifs de classification fondationnelle | `DiakrisisEffectKind` (`EffectKind`), `EffectAttr`, `InfinityLevel`, `InfinityCategoryAttr`, `AutopoieticAttr`, `LudicDesignAttr`, `CutEliminationAttr`, `CUT_ELIMINATION_DEFAULT_BOUND`, `parse_*` |
| `core.meta.framework_hygiene` | Règles d’hygiène à la compilation (R1–R3) pour `@framework` et `@enact` | `HygieneSeverity`, `HygieneDiagnostic`, `MetaClassifierTally`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable`, `validate_meta_classifier_uniqueness`, `run_all_hygiene_rules` |
| `core.meta.tactic` | Algèbre abstraite de métaprogrammation de tactiques | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_seq`, `meta_const`, `is_meta_value`, `references_elaborator`, `beta_cancel`, `meta_normalise`, `meta_is_normal` |
| `core.meta.oracle` | Surface expérimentale d’oracle de suggestions de preuve | `OracleConfig`, `OracleCandidate`, `OracleResponse`, `OracleOutcome`, `default_oracle_config`, `aggressive_oracle_config`, `has_viable_candidate`, `filter_by_confidence`, `candidate_count_above` |

---

## Contextes de capacités (`core.meta.contexts`) {#capability-contexts-core-meta-contexts}

Les 14 contextes portent l’annotation `@compiler_provided`. Demandez uniquement
le contexte ou groupe de contextes le plus restreint requis par une méta-fonction
afin que les appelants et les outils puissent auditer son empreinte à la
compilation.

### Contextes principaux et de génération de code {#core-and-code-generation-contexts}

| Contexte | Rôle | Opérations clés |
|---|---|---|
| `BuildAssets` | Chargement en lecture seule et mis en cache de ressources du projet (sans traversée `..`, sans écriture, sans réseau) | `load(path) -> MetaResult<List<Byte>>`, `load_text(path) -> MetaResult<Text>`, `exists(path) -> Bool`, `list_dir(path) -> MetaResult<List<Text>>`, `metadata(path) -> MetaResult<AssetMetadata>`, `project_root() -> Text`, `asset_dirs() -> List<Text>` |
| `TypeInfo` | Réflexion à la compilation sur les types, protocoles, agencement, possession et méthodes | `name_of<T>()`, `simple_name_of<T>()`, `module_of<T>()`, `kind_of<T>()`, `fields_of<T>()`, `variants_of<T>()`, `generics_of<T>()`, `protocols_of<T>()`, `implements<T, P>()`, `associated_types_of<T, P>()`, `attributes_of<T>()`, `has_attribute<T>(name)`, `get_attribute<T>(name)`, `doc_of<T>()`, `is_copy<T>()`, `is_send<T>()`, `is_sync<T>()`, `is_sized<T>()`, `type_id<T>()`, `functions_of<T>()`, `method_of<T>(name)`, `static_functions_of<T>()`, `instance_methods_of<T>()`, `bounds_of<T>()`, `lifetime_params_of<T>()`, `where_clause_of<T>()`, `field_offset<T>(name)`, `memory_layout_of<T>()`, `stride_of<T>()`, `ownership_of<T>()`, `needs_drop<T>()`, `super_types_of<T>()`, `inner_type_of<T>()`, `element_type_of<T>()`, `key_value_types_of<T>()` |
| `AstAccess` | Analyse syntaxique, analyse avec reprise sur erreur, visiteurs d’AST, formatage lisible et accès aux entrées de macro | `parse_expr`, `parse_type`, `parse_item`, `parse_pattern`, `parse_statement`, `parse_block`, `validate`, `call_site`, `def_site`, `mixed_site`, `input`, `attr_args`, `visit_expr`, `visit_type`, `visit_pattern`, `visit_statement`, `visit_item`, `visit_all_exprs`, `parse_expr_recovery`, `parse_type_recovery`, `parse_item_recovery`, `parse_items_recovery`, `pretty_print`, `pretty_print_with`, `pretty_print_expr`, `pretty_print_type`, `span_source`, `span_join`, `spans_overlap` |
| `CompileDiag` | Émission d’erreurs, avertissements, notes, messages d’aide et diagnostics structurés du compilateur | `emit_error`, `emit_warning`, `emit_note`, `emit_help`, `emit_error_with_code`, `emit_warning_with_code`, `diagnostic() -> DiagnosticBuilder`, `has_errors()`, `error_count()`, `warning_count()` |
| `Hygiene` | Façade d’hygiène unifiée sur les sites de plage, symboles uniques et identifiants d’invocation | `gensym(base) -> Text`, `call_site() -> MetaSpan`, `def_site() -> MetaSpan`, `mixed_site() -> MetaSpan`, `invocation_id() -> InvocationId`, `stage_unique_ident(base) -> Text` |

### Contextes d’exécution, de cache et d’étagement {#runtime-caching-and-staging-contexts}

| Contexte | Rôle | Opérations clés |
|---|---|---|
| `MetaRuntime` | Identité de cog/module, profil d’exécution, limites de ressources, configuration `Verum.toml` et environnement de compilation | `crate_name()`, `module_path()`, `crate_version() -> (Int, Int, Int)`, `runtime_config() -> Text`, `compiler_version() -> (Int, Int, Int)`, `recursion_limit()`, `iteration_limit()`, `memory_limit()`, `timeout_ms()`, `config_get`, `config_get_int`, `config_get_bool`, `config_get_array`, `env(key)`, `is_ci()` |
| `MacroState` | Mise en cache par compilation, mémoïsation, compteurs d’invocations et enregistrement incrémental des dépendances | `cache_get<T>`, `cache_set<T>`, `cache_has`, `cache_remove`, `cache_clear`, `memo<T>`, `memo_typed<K, V>`, `invocation_count()`, `invocation_id() -> UInt64`, `current_macro_name()`, `call_depth()`, `depend_on_file(path)`, `depend_on_type<T>()`, `depend_on_env(var)`, `cache_keys()`, `cache_stats() -> CacheStats` |
| `StageInfo` | Requêtes de métaprogrammation étagée à N niveaux, validation de cohérence, limites d’étage et traçage de génération | `current_stage() -> UInt32`, `max_stage() -> UInt32`, `is_runtime()`, `is_compile_time()`, `is_max_stage()`, `is_valid_stage`, `is_valid_transition`, `quote_target_stage()`, `stage_unique_ident(base)`, `quote_depth()`, `function_stage(path)`, `functions_at_stage(level)`, `is_staged_enabled()`, `stage_config(key)`, `stage_iteration_limit()`, `stage_recursion_limit()`, `stage_memory_limit()`, `stage_timeout_ms()`, `can_generate(target)`, `generation_chain() -> List<StageRecord>`, `trace_marker(label) -> TraceMarker`, `stage_trace_markers()`, `generation_origin()`, `generation_source_function()` |

### Contextes d’analyse, d’outillage et de validation {#analysis-tooling-and-validation-contexts}

| Contexte | Rôle | Opérations clés |
|---|---|---|
| `CodeSearch` | Recherche dans toute la base de code : fonctions, types, utilisations, motifs AST et graphes de modules | `find_functions_with_attr`, `find_functions_by_pattern`, `find_functions_in_module`, `find_functions_by_return_type`, `find_types_implementing`, `find_types_with_attr`, `find_types_by_pattern`, `find_types_in_module`, `find_function_usages`, `find_type_usages`, `find_const_usages`, `find_pattern`, `find_string_literal`, `all_modules`, `module_public_items`, `module_dependencies`, `module_dependents` |
| `ProjectInfo` | Métadonnées du paquet, dépendances, fonctionnalités de style Cargo, triplet/architecture/boutisme cible et chemins de compilation | `package_name`, `package_version`, `package_authors`, `package_description`, `package_license`, `package_repository`, `dependencies`, `dev_dependencies`, `has_dependency`, `dependency_version`, `enabled_features`, `is_feature_enabled`, `default_features`, `target_triple`, `target_os`, `target_arch`, `is_debug`, `is_release`, `opt_level`, `target_pointer_width`, `target_endian`, `target_has_feature`, `project_root`, `source_dir`, `output_dir`, `manifest_path` |
| `SourceMap` | Suivi des portées générées et correspondance des plages générées vers les plages source | `enter_generated(name)`, `exit_generated()`, `current_scope()`, `scope_path()`, `map_span_to_generator`, `map_span_to_source`, `get_source_span`, `synthetic_span(message)`, `add_line_directive(file, line)`, `get_mappings() -> List<SpanMapping>` |
| `Schema` | Validation structurelle des sorties `TokenStream` générées par rapport à des schémas déclaratifs | `function_schema() -> FunctionSchemaBuilder`, `type_schema() -> TypeSchemaBuilder`, `expr_schema() -> ExprSchemaBuilder`, `module_schema() -> ModuleSchemaBuilder`, `validate(code, schema)`, `validate_and_fix(code, schema)`, `is_function`, `is_type`, `is_expression`, `is_statement`, `is_item` |
| `DepGraph` | Requêtes de dépendances entre modules, détection de cycles, ordre topologique/de compilation et composantes fortement connexes | `dependencies_of`, `transitive_dependencies`, `dependents_of`, `transitive_dependents`, `find_cycles`, `in_cycle_with`, `topological_order`, `compilation_order`, `depth`, `strongly_connected_components`, `leaf_modules`, `root_modules` |
| `MetaBench` | Chronométrage à la compilation, suivi de la consommation mémoire et compteurs (rapportés via `--bench-meta`) | `start(name) -> BenchTimer`, `now_ns() -> UInt64`, `report`, `report_with_context`, `memory_usage`, `peak_memory`, `report_memory`, `count`, `count_by`, `get_count`, `all_results() -> List<BenchResult>`, `stats(name) -> Maybe<BenchStats>` |

### Règle de cohérence d’étage {#stage-coherence-rule}

Dans la métaprogrammation étagée à N niveaux, l’étage `0` correspond au code
d’exécution, l’étage `1` à une `meta fn` standard et l’étage `N` est déclaré
par `meta(N) fn`. Chaque bloc `quote { ... }` abaisse l’étage d’**exactement un
niveau** :

```text
Stage 3 ──► quote { } ──► Stage 2 ──► quote { } ──► Stage 1 ──► quote { } ──► Stage 0
```

Le compilateur rejette les niveaux d’étage invalides (`E1001`), l’appel d’une
fonction d’étage supérieur depuis un étage inférieur (`E1002`), les
discordances d’étage dans `quote` (`E1003`), le renvoi de valeurs d’exécution à
travers les frontières d’étages (`E1004`) et les dépendances d’étages
circulaires (`E1005`).

### Types AST et utilitaires associés {#supporting-ast-and-utility-types}

`core.meta.contexts` définit également des descripteurs d’AST opaques côté
compilateur (`MetaExpr`, `Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`),
les types porteurs d’analyse avec reprise sur erreur (`ParseResult<T>`,
`MetaParseError` — réexporté sous le nom `ParseError` à la racine), les options
de formatage (`FormatOptions` avec `default()` / `compact()` et
`BraceStyle.{SameLine, NextLine, Adaptive}`), les diagnostics structurés
(`DiagnosticBuilder`, `DiagnosticSeverity.{Error, Warning, Note, Help}`,
`SpanLabel`, `Suggestion`, `SuggestionKind.{Note, Help, Fix}`), ainsi que les
enregistrements de recherche, de schéma, d’étagement et de mesure
(`AssetMetadata`, `CacheStats`, `StageRecord`, `TraceMarker`, `InvocationId`,
`FunctionSearchResult`, `TypeSearchResult`, `UsageInfo`, `UsageContext`,
`PatternMatch`, `ItemInfo`, `ItemKind`, `DependencyInfo`, `SpanMapping`,
`CodeSchema`, `SchemaError`, `SchemaErrorSeverity.{Error, Warning, Info}`,
`BenchTimer`, `BenchResult`, `BenchStats`).

---

## Groupes de contextes (`core.meta.contexts`) {#context-groups-core-meta-contexts}

Les 15 groupes `using` sont définis dans `core.meta.contexts` :

| Groupe | Contextes inclus | Usage typique |
|---|---|---|
| `MetaCore` | `TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene` | Macros hygiéniques courantes et génération de code |
| `MetaFull` | Tous les 14 contextes méta | Programmes méta complets (à utiliser avec parcimonie) |
| `MetaTypes` | `TypeInfo` | Introspection de types pure avec autorité minimale |
| `MetaSafe` | `TypeInfo`, `AstAccess`, `CompileDiag` | Transformations syntaxiques pures sans E/S ni cache |
| `MetaNoIO` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MetaRuntime`, `MacroState`, `StageInfo`, `ProjectInfo`, `Hygiene` | Logique avancée à la compilation garantie sans E/S fichier (`!BuildAssets`) |
| `MetaDerive` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Macros `@derive` avec mémoïsation et hygiène |
| `MetaAttr` | `BuildAssets`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Macros d’attribut lisant également les fichiers du projet |
| `MetaStaged` | `StageInfo`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Générateurs de code multi-étages `meta(N) fn` |
| `MetaAnalysis` | `CodeSearch`, `TypeInfo`, `AstAccess`, `CompileDiag` | Génération de registres et analyse par motifs de la base de code |
| `MetaProject` | `ProjectInfo`, `TypeInfo`, `AstAccess`, `CompileDiag` | Génération de code conditionnelle à la cible ou aux fonctionnalités |
| `MetaSourced` | `SourceMap`, `TypeInfo`, `AstAccess`, `CompileDiag` | Générateurs de code émettant des cartes précises générateur-vers-source |
| `MetaValidated` | `Schema`, `TypeInfo`, `AstAccess`, `CompileDiag` | Générateurs de code validant les jetons émis par rapport à des schémas |
| `MetaDeps` | `DepGraph`, `ProjectInfo`, `CompileDiag` | Contrôles d’architecture et de détection de cycles à la compilation |
| `MetaProfiled` | `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag` | Macros instrumentées profilées avec `--bench-meta` |
| `MetaTooling` | `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState` | Suite complète d’analyse, de validation et de profilage |

---

## Flux de jetons (`core.meta.token`) {#token-streams-core-meta-token}

`TokenStream` représente du code source équilibré sous forme d’une séquence de
nœuds `TokenTree` assortie d’un `MetaSpan` englobant. Il implémente `Clone`,
`Add` (concaténation de flux via `+`), `Debug` et `Display`.

### Types principaux {#core-types}

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // regroupement sans caractères visibles

public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint         // immédiatement suivi par un autre jeton de ponctuation (p. ex. `->`, `&&`)
    | Alone;        // séparé du jeton suivant

public type Literal is
    | Int { public value: Int, public suffix: Maybe<Text> }
    | Float { public value: Float64, public suffix: Maybe<Text> }
    | String { public value: Text, public kind: StringKind }   // Normal | Format | Raw | RawFormat
    | Char(Char)
    | Bool(Bool)
    | ByteString(Bytes);
```

### API de `TokenStream`, `Token` et `TokenGroup` {#tokenstream-token-and-tokengroup-api}

| Type | Constructeurs et méthodes |
|---|---|
| `TokenStream` | `empty()`, `from_token(t)`, `from_tree(tree)`, `from_trees(trees)`, `from_str(src) -> Result<Self, LexError>` (intrinsèque), `ident(name)`, `literal(lit)`, `punct(ch, spacing)` |
| Inspection de `TokenStream` | `is_empty()`, `len()`, `span() -> MetaSpan`, `first() -> Maybe<&TokenTree>`, `last() -> Maybe<&TokenTree>`, `trees() -> &List<TokenTree>`, `trees_mut()`, `into_trees()`, `to_trees()`, `flatten() -> List<Token>` |
| Édition de `TokenStream` | `append(other)`, `prepend(other)`, `push(tree)`, `insert(idx, tree)`, `remove(idx) -> (Self, Maybe<TokenTree>)`, `take(n)`, `skip(n)`, `split_at(idx) -> (Self, Self)`, `wrap(delimiter)`, `map(f)`, `filter(pred)`, `filter_map(f)`, `with_span(span)` |
| `TokenTree` | `span()`, `set_span(span)`, `is_token()`, `is_group()`, `as_token() -> Maybe<&Token>`, `as_group() -> Maybe<&TokenGroup>`, `flatten() -> List<Token>` |
| `TokenGroup` | `new(delimiter, tokens)`, `delimiter()`, `tokens() -> &TokenStream`, `tokens_mut()`, `into_tokens()` |
| `Delimiter` | `open() -> Maybe<Char>`, `close() -> Maybe<Char>` |
| `Token` | `ident(name)`, `ident_spanned(name, span)`, `keyword(kw)`, `literal(val)`, `punct(ch, spacing)`, `is_ident()`, `as_ident()`, `is_keyword()`, `as_keyword()`, `is_literal()`, `as_literal()`, `is_punct()`, `as_punct()`, `with_span(span)` |
| `Keyword` | `from_name(name: &Text) -> Maybe<Keyword>` (prend en charge les mots-clés réservés principaux `let`, `fn`, `is` et les mots-clés contextuels tels que `type`, `implement`, `protocol`, `using`, `provide`, `context`, `mount`, `meta`, `pure`, `async`, `await`) |
| `Literal` | `int(v)`, `float(v)`, `string(s)`, `format_string(s)`, `raw_string(s)`, `char(c)`, `bool(b)`, `as_int()`, `as_float()`, `as_string()` |
| `LexError` | `LexError { message: Text, span: MetaSpan }`, `LexError.new(message, span)` (implémente `Display`, `Debug`, `PartialEq`, `Eq` sur le message) |

### Exemple : envelopper et inspecter des jetons {#example-wrapping-and-inspecting-tokens}

```verum
mount core.meta.token.{TokenStream, Delimiter, Literal, Spacing};

meta fn make_pair_tokens(lhs: Int, rhs: Int) -> TokenStream {
    let body = TokenStream.literal(Literal.int(lhs))
        .append(TokenStream.punct(',', Spacing.Alone))
        .append(TokenStream.literal(Literal.int(rhs)));
    body.wrap(Delimiter.Parenthesis)
}
```

---

## Quasi-citation et constructeurs syntaxiques (`core.meta.quote`) {#quasi-quotation-and-syntax-builders-core-meta-quote}

### Syntaxe d’interpolation `quote { ... }` {#quote-interpolation-syntax}

L’analyseur syntaxique analyse `quote { ... }` directement en `ExprKind::Quote` et le méta-évaluateur développe les insertions lors de l’évaluation à la compilation en un `TokenStream`. Notez que l’insertion d’une valeur `Text` émet un jeton littéral de chaîne ; enveloppez les noms d’identifiants avec `Token.ident(...)` lors d’une insertion en position de type ou de nom de champ.

| Syntaxe | Signification | Exemple |
|---|---|---|
| `$ident` | Interpole une variable de la portée | `let $name = 0;` |
| `${expr}` | Évalue une expression méta et insère ses jetons | `fn ${fn_name}() -> Int { ${value} }` |
| `$[for x in iter { ... }]` | Répète des jetons cités sur un itérateur | `$[for f in fields { let n = Token.ident(f.name); self.$n, }]` |
| `$$` / `$$$` | Insertion multi-niveaux ciblant les niveaux `quote` englobants (`N-2`, `N-3`) | `quote { quote { $$outer_expr } }` |

### Protocole `ToTokens` {#totokens-protocol}

Défini dans `core.meta.contexts`, `ToTokens` marque les types qui se
convertissent en `TokenStream` à la compilation :

```verum
public type ToTokens is protocol {
    meta fn to_tokens(&self) -> TokenStream using AstAccess;
};
```

Des implémentations intégrées existent pour `MetaExpr`,
`core.meta.contexts.Type`, `Item`, `Pattern` et `TokenStream`.

### `QuoteBuilder`, `GroupBuilder` et assistants {#quotebuilder-groupbuilder-and-helpers}

Lorsque la structure syntaxique est déterminée dynamiquement,
`core.meta.quote` fournit une API de construction fluide et des fonctions
auxiliaires libres :

| Élément | Opérations |
|---|---|
| Constructeurs de `QuoteBuilder` | `new()`, `new_spanned(span)`, `with_span(span)`, `build() -> TokenStream` |
| Jetons et littéraux de `QuoteBuilder` | `ident(name)`, `keyword(kw)`, `punct(ch)`, `punct_joint(ch)`, `operator(op)`, `int_lit(v)`, `float_lit(v)`, `string_lit(v)`, `char_lit(v)`, `bool_lit(v)` |
| Groupes de `QuoteBuilder` | `paren_open()`, `brace_open()`, `bracket_open()` (renvoient `GroupBuilder`), `paren(ts)`, `brace(ts)`, `bracket(ts)`, `group(delim, ts)` |
| Insertion et modèles de `QuoteBuilder` | `splice(ts)`, `interpolate<T: ToTokens>(v)` (utilise `AstAccess`), `join<T: ToTokens>(items, sep)` (utilise `AstAccess`), `let_binding(name, val)`, `function(name, params, ret, body)`, `type_def(name, def)`, `impl_block(proto, ty, body)` |
| `GroupBuilder` | `ident(name)`, `punct(ch)`, `keyword(kw)`, `splice(ts)`, `close() -> QuoteBuilder` |
| Fonctions libres | `empty()`, `ident(name)`, `string(val)`, `int(val)`, `join_with(streams, sep)`, `parens(ts)`, `braces(ts)`, `brackets(ts)` |

### Exemple : construire dynamiquement une définition d’enregistrement {#example-building-a-record-definition-dynamically}

```verum
mount core.meta.token.TokenStream;
mount core.meta.quote.QuoteBuilder;

meta fn build_record(name: Text, fields: List<(Text, Text)>) -> TokenStream {
    let mut body = QuoteBuilder.new()
        .keyword("type")
        .ident(name)
        .keyword("is")
        .brace_open();

    for (field_name, field_type) in fields {
        body = body.ident(field_name).punct(':').ident(field_type).punct(',');
    }

    body.close().punct(';').build()
}
```

---

## Réflexion à la compilation (`core.meta.reflection`) {#compile-time-reflection-core-meta-reflection}

`core.meta.reflection` définit les enregistrements de métadonnées renvoyés par
`TypeInfo`. Toute la réflexion est résolue à la compilation sans coût
d’exécution.

### `TypeKind` {#typekind}

`TypeKind` possède 17 variantes : `Struct`, `Enum`, `Newtype`, `Unit`,
`Protocol`, `Tuple`, `Array`, `Slice`, `Reference`, `Pointer`, `Function`,
`TypeParam`, `Associated`, `Primitive`, `Never`, `Infer` et `Unknown`.
Fonctions d’aide : `is_compound()` (`Struct`, `Enum`, `Tuple`),
`is_reference()` (`Reference`, `Pointer`), `is_primitive()` et `name() -> Text`.

### Enregistrements de métadonnées de réflexion {#reflection-metadata-records}

| Type | Champs et méthodes clés |
|---|---|
| `FieldInfo` | `name`, `index`, `type_name`, `type_kind`, `visibility`, `is_mutable`, `attributes`, `doc`, `span` ; méthodes `has_attribute`, `get_attribute`, `is_public`, `is_private`, `is_tuple_field`, `accessor() -> Text` |
| `VariantInfo` | `name`, `index`, `kind: VariantKind` (`Unit`, `Tuple`, `Struct`), `fields`, `attributes`, `doc`, `span` ; méthodes `has_attribute`, `get_attribute`, `is_unit`, `is_tuple`, `is_struct`, `pattern()`, `wildcard_pattern()` |
| `GenericParam` | `name`, `index`, `kind: GenericParamKind` (`Type`, `Lifetime`, `Const`), `bounds`, `default`, `span` ; méthodes `has_bound`, `is_constrained`, `has_default`, `declaration()` |
| `ProtocolInfo` | `name`, `path`, `generics`, `super_protocols`, `associated_types: List<AssociatedTypeInfo>`, `required_methods`, `provided_methods`, `attributes`, `doc`, `span` ; méthodes `is_marker`, `all_methods`, `has_associated_type`, `get_associated_type` |
| `FunctionInfo` | `name`, `path`, `generics`, `params: List<ParamInfo>`, `return_type`, `return_kind`, `is_async`, `is_const`, `is_unsafe`, `is_pure`, `is_meta`, `contexts`, `attributes`, `doc`, `visibility`, `span` ; méthodes `self_param`, `is_method`, `is_static`, `non_self_params`, `requires_context`, `signature()` |
| `ParamInfo` | `name`, `index`, `type_name`, `type_kind`, `is_mut`, `is_self_param`, `self_kind: Maybe<SelfKind>` (`Value`, `Ref`, `RefMut`), `default`, `attributes`, `span` ; méthodes `is_self`, `declaration()` |
| `Visibility` | `Public`, `Private`, `Crate`, `Super`, `In(Text)` ; méthodes `is_public()`, `keyword() -> Maybe<Text>` |
| `PrimitiveType` | `Bool`, `Char`, `Int8`, `Int16`, `Int32`, `Int64`, `Int`, `UInt8`, `UInt16`, `UInt32`, `UInt64`, `ISize`, `USize`, `Float32`, `Float64`, `Text`, `Unit` ; méthodes `name()`, `size()`, `is_numeric()`, `is_signed()`, `is_unsigned()`, `is_float()` |
| `TraitBound` | `protocol_name`, `protocol_path`, `type_args`, `associated_types`, `is_negative`, `is_maybe`, `span` ; méthodes `syntax()`, `is_marker()`, `implies_copy()` |
| `LifetimeParam` | `name`, `index`, `bounds`, `is_static`, `is_anonymous`, `span` ; méthodes `syntax()`, `declaration()`, `has_bounds()` |
| `OwnershipInfo` | `is_copy`, `is_clone`, `is_send`, `is_sync`, `has_drop`, `needs_drop`, `is_unpin`, `has_interior_mutability`, `blocking_fields` ; méthodes `is_trivially_copyable()`, `is_thread_safe()`, `requires_cleanup()`, `non_copy_reason()` |
| `FieldOffset` | `name`, `offset`, `size`, `align`, `padding_before` ; méthodes `end()`, `has_padding()` |
| `MethodResolution` | `function: FunctionInfo`, `source: MethodSource` (`Inherent`, `Protocol`, `Derived`, `Generated`), `providing_protocol: Maybe<Text>`, `is_default_impl: Bool` |

### Exemple : auditer le bourrage mémoire et la possession à la compilation {#example-auditing-padding-and-ownership-at-compile-time}

```verum
mount core.meta.contexts.{TypeInfo, CompileDiag, Hygiene};

meta fn assert_packed_and_thread_safe<T>() using [TypeInfo, CompileDiag, Hygiene] {
    let ownership = TypeInfo.ownership_of<T>();
    if !ownership.is_thread_safe() {
        CompileDiag.emit_error(
            f"Le type '{TypeInfo.name_of<T>()}' doit être Send + Sync",
            Hygiene.call_site(),
        );
    }

    for layout in TypeInfo.memory_layout_of<T>() {
        if layout.has_padding() {
            CompileDiag.emit_warning(
                f"Le champ '{layout.name}' a {layout.padding_before} octet(s) de bourrage initial à l’offset {layout.offset}",
                Hygiene.call_site(),
            );
        }
    }
}
```

---

## Attributs et prédicats `@cfg` (`core.meta.attribute`) {#attributes-and-cfg-predicates-core-meta-attribute}

`Attribute` représente toute annotation `@name`, `@name = value` ou
`@name(args...)` attachée à un élément, champ, variante, paramètre ou module.

| Type | Variantes / méthodes clés |
|---|---|
| `Attribute` | Constructeurs `simple(name)`, `with_value(name, value)`, `with_args(name, args)` ; accesseurs `name()`, `span()`, `with_span(span)`, `is_simple()`, `has_args()`, `arg_count()`, `has_arg(name)`, `first_arg()`, `get_arg(index)`, `get_named_arg(name)`, `positional_args()`, `named_args()`, `as_string()`, `as_int()`, `as_bool()`, `as_ident_list()`, `as_key_values()`, `into_key_values()` ; prédicats `is_cfg()`, `is_derive()`, `is_repr()`, `is_inline()`, `is_deprecated()`, `is_doc()`, `is_builtin()` |
| `AttributeStyle` | `Word`, `Value`, `Call` |
| `AttributeArg` | `positional(value)`, `named(name, value)`, `is_named()`, `has_name(&name)`, `as_string()`, `as_int()`, `as_bool()`, `as_ident()` |
| `MetaAttributeValue` | `Ident(Text)`, `String(Text)`, `Int(Int)`, `Float(Float64)`, `Bool(Bool)`, `Nested(List<AttributeArg>)`, `Eq { left: Text, right: Heap<MetaAttributeValue> }`, `Tokens(TokenStream)` ; constructeurs `ident`, `string`, `int`, `bool` ; prédicats `is_ident`, `as_ident`, `as_string` |
| `CfgPredicate` | `Simple(Text)`, `KeyValue { key: Text, value: Text }`, `All(List<CfgPredicate>)`, `Any(List<CfgPredicate>)`, `Not(Heap<CfgPredicate>)` ; méthodes `from_attribute(&Attribute) -> Maybe<CfgPredicate>`, `as_key_value() -> Maybe<(Text, Text)>`, `evaluate() -> Bool` (intrinsèque) |
| `DeriveInfo` | `derives: List<Text>`, `span: MetaSpan` ; `from_attribute(&Attribute) -> Maybe<DeriveInfo>`, `derives(name: Text) -> Bool` |
| `ReprInfo` / `ReprKind` | `kind: ReprKind` (`Verum`, `C`, `Transparent`, `Int(Text)`), `align: Maybe<Int>`, `packed: Bool`, `span: MetaSpan` ; `from_attribute(&Attribute) -> Maybe<ReprInfo>` |

### Lire un prédicat de configuration {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` accepte un attribut `cfg`
avec un seul argument. Un identifiant positionnel représente un drapeau. Une
chaîne nommée représente une clé et sa valeur. Pour `@cfg(target_os = "linux")`,
l’appel à `as_key_value()` sur le prédicat analysé renvoie `Maybe.Some`
contenant la paire `("target_os", "linux")`. Les champs restent privés. Les
drapeaux et les prédicats composés renvoient `Maybe.None` depuis cet accesseur.

Lors de la construction de métadonnées par programmation, utilisez
`AttributeArg.named` avec un `MetaAttributeValue.string` pour une condition
nommée. Un identifiant nommé ne peut pas remplacer une chaîne. Un enfant mal
formé invalide l’ensemble de l’expression `all`, `any` ou `not`. Le lecteur de
métadonnées accepte au plus **128 nœuds de prédicat** le long de n’importe quel
chemin, en comptant la racine.

```verum
mount core.meta.attribute.{Attribute, AttributeArg, MetaAttributeValue, CfgPredicate};

fn read_os_predicate() {
    let arg = AttributeArg.named("target_os", MetaAttributeValue.string("linux"));
    let attr = Attribute.with_args("cfg", [arg]);

    if let Maybe.Some(pred) = CfgPredicate.from_attribute(&attr) {
        assert_eq(pred.as_key_value(), Maybe.Some(("target_os", "linux")));
    }
}
```

---

## Plages source et emplacements (`core.meta.span`) {#source-spans-and-locations-core-meta-span}

Les plages source sont nommées `MetaSpan` dans tout `core.meta` (distinctes des
plages de traçage de `core.tracing`). Chaque `MetaSpan` porte un identifiant
source opaque, un identifiant de contexte d’hygiène et
`SpanFlags { is_expansion, is_synthetic, is_hidden }`.

| Type | Constructeurs et méthodes |
|---|---|
| `MetaSpan` | Sites d’hygiène (intrinsèques du compilateur) : `call_site()`, `def_site()`, `mixed_site()`, `synthetic()` ; inspection : `location() -> Maybe<SourceLocation>`, `start() -> Int`, `end() -> Int`, `len() -> Int`, `is_empty()`, `is_expansion()`, `is_synthetic()`, `source_text() -> Maybe<Text>` ; transformations : `join(other)`, `subspan(start, end) -> Maybe<MetaSpan>`, `resolved_at_call_site()`, `resolved_at_def_site()` ; prédicats : `overlaps(&other)`, `contains(&other)`, `contains_offset(offset)` ; protocoles : `Clone`, `PartialEq`, `Eq`, `Ord`, `Debug` |
| `SourceLocation` | `SourceLocation { file: Text, line: Int, column: Int, offset: Int }` ; `new(file, line, column, offset)`, `display() -> Text` (`"file:line:column"`) ; `Debug`, `PartialEq`, `Eq` |
| `SpanRange` | `SpanRange { start: MetaSpan, end: MetaSpan }` ; `new(start, end)`, `single(span)`, `to_span()`, `start_location()`, `end_location()`, `contains(&span)` |
| `MultiSpan` | `empty()`, `from_span(span)`, `with_primary(span)`, `with_span(span, label)`, `is_empty()`, `primary_span()`, `iter() -> MultiSpanIter` (implémente `IntoIterator` produisant `(MetaSpan, Maybe<Text>)` avec la plage principale en premier) |

- Utilisez `call_site()` pour les diagnostics destinés à l’utilisateur et le
  code généré devant se résoudre dans la portée de l’appelant.
- Utilisez `def_site()` pour les liaisons auxiliaires internes ne devant pas
  entrer en collision avec les identifiants de l’appelant.
- Utilisez `mixed_site()` lorsqu’une liaison doit résoudre les noms internes à
  la macro depuis `def_site()` tout en rapportant les diagnostics à
  `call_site()`.

---

## Sorties, erreurs et limites de ressources (`core.meta`) {#outputs-errors-and-resource-limits-core-meta}

### Protocole `MetaOutput` {#metaoutput-protocol}

Les types implémentant `MetaOutput` peuvent être renvoyés depuis les points
d’entrée `meta fn` :

```verum
public type MetaOutput is protocol {
    meta fn emit(&self) using AstAccess;
};
```

Les sorties intégrées au compilateur sont `TokenStream` (émet du code), `()`
(méta-fonctions purement diagnostiques ou à effets de bord) et `Result<T, E>`
où `T: MetaOutput`.

### `MetaError` et `MetaResult<T>` {#metaerror-and-metaresult}

`public type MetaResult<T> is Result<T, MetaError>;` transporte les échecs
structurés à la compilation à travers l’ensemble des 13 variantes de
`MetaError`. L’appel à `err.message() -> Text` formate une chaîne de diagnostic
lisible par l’humain.

| Variante | Champs | Signification |
|---|---|---|
| `AssetNotFound` | `{ path: Text }` | Le chemin `BuildAssets` demandé n’existe pas |
| `AssetReadError` | `{ path: Text, reason: Text }` | La ressource n’a pas pu être lue ou décodée en UTF-8 |
| `SyntaxError` | `{ message: Text, span: MetaSpan }` | Erreur de syntaxe lors de la manipulation d’AST |
| `ParseFailed` | `(List<ParseError>)` | L’analyseur à reprise sur erreur a recueilli une ou plusieurs erreurs |
| `TypeError` | `{ expected: Text, found: Text }` | Incompatibilité de types lors de la réflexion ou de l’évaluation méta |
| `RecursionLimit` | `{ depth: Int, limit: Int }` | La pile d’appels méta a dépassé la limite de récursion configurée |
| `IterationLimit` | `{ count: Int, limit: Int }` | La boucle méta a dépassé le budget d’itérations configuré |
| `MemoryLimit` | `{ used: Int, limit: Int }` | L’évaluateur méta a dépassé son budget mémoire |
| `Timeout` | `{ elapsed_ms: Int, limit_ms: Int }` | L’exécution méta a dépassé son délai d’horloge |
| `InvalidOperation` | `{ operation: Text, reason: Text }` | Opération non prise en charge dans le contexte actif |
| `CacheError` | `{ key: Text, reason: Text }` | Échec de sérialisation ou de recherche dans le cache `MacroState` |
| `MethodNotFound` | `{ type_name: Text, method_name: Text }` | Échec de la recherche réflexive de méthode |
| `Other` | `{ message: Text }` | Erreur méta non classifiée |

### Limites de ressources par défaut et constantes de version {#default-resource-limits-and-version-constants}

| Constante | Type | Valeur par défaut |
|---|---|---|
| `DEFAULT_RECURSION_LIMIT` | `Int` | `256` |
| `DEFAULT_ITERATION_LIMIT` | `Int` | `1_000_000` |
| `DEFAULT_MEMORY_LIMIT` | `Int` | `67_108_864` (64 Mio) |
| `DEFAULT_TIMEOUT_MS` | `Int` | `30_000` (30 secondes) |
| `VERSION` | `&Text` | `"0.1.0"` |
| `VERSION_INFO` | `(Int, Int, Int)` | `(0, 1, 0)` |

---

## Sous-modules méta spécialisés {#specialized-meta-submodules}

### Attributs consultatifs de classification fondationnelle (`core.meta.diakrisis_attrs`) {#advisory-foundational-attributes-core-meta-diakrisisattrs}

Ce module analyse cinq attributs consultatifs via des fonctions Verum
ordinaires sans étendre la grammaire centrale. Chaque fonction `parse_*` valide
un `&Attribute` et renvoie `Maybe<T>` en cas de correspondance ou `Maybe.None`
sur une entrée mal formée.

:::note{title="Classificateurs consultatifs vs propriétés computationnelles"}
Verum suit les effets de bord à la compilation au moyen des **propriétés
computationnelles** (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) — Verum ne
possède pas d’effets algébriques. L’attribut `@effect(<kind>)` analysé par
`core.meta.diakrisis_attrs` est un classificateur fondationnel consultatif
(métadonnées de catégorie de Kleisli) qui ne modifie pas la répartition du
compilateur.
:::

| Syntaxe d’attribut | Analyseur et type de retour | Arguments acceptés |
|---|---|---|
| `@effect(<kind>)` | `parse_effect_attr(&Attribute) -> Maybe<EffectAttr>` | Un identifiant positionnel analysé sans sensibilité à la casse par `DiakrisisEffectKind.from_ident` (alias `EffectKind`) : `pure`, `io`, `state`, `async`, `exception` (`exn`), `nondet` (`non_det`), `quantum` |
| `@infinity_category(<level>)` | `parse_infinity_category(&Attribute) -> Maybe<InfinityCategoryAttr>` | Un argument positionnel produisant `InfinityLevel` : entier non négatif `Finite(n)`, `omega` (`Omega`) ou `omega_omega` (`OmegaOmega`) |
| `@autopoietic(epsilon = "...", depth = N)` | `parse_autopoietic(&Attribute) -> Maybe<AutopoieticAttr>` | Arguments nommés indépendants de l’ordre : `epsilon` (chaîne) et `depth` (`Int` non négatif) |
| `@ludic_design` | `parse_ludic_design(&Attribute) -> Maybe<LudicDesignAttr>` | Zéro argument |
| `@cut_elimination` / `@cut_elimination(N)` / `@cut_elimination(bound = N)` | `parse_cut_elimination(&Attribute) -> Maybe<CutEliminationAttr>` | Zéro argument (par défaut `CUT_ELIMINATION_DEFAULT_BOUND = 1000`), un `Int` positionnel non négatif, ou nommé `bound = <int>` |

### Hygiène des cadres et de l’énaction (`core.meta.framework_hygiene`) {#framework-and-enactment-hygiene-core-meta-frameworkhygiene}

Applique des règles d’hygiène structurelle sur les déclarations
`@framework(...)` et `@enact(epsilon = "...")`. Réexporté dans `core.meta.*`.

| Règle | Fonction | Sévérité | Politique |
|---|---|---|---|
| **R1** | `validate_foundation_neutral_name(decl_name, decl_span)` (`name_has_brand_prefix`) | `Warning` | Rejette les noms d’axiomes publics commençant par des préfixes de marque de corpus (`diakrisis_`, `actic_`, `msfs_`, `uhm_`, `noesis_`, insensible à la casse) ; les citations de corpus appartiennent à `@framework(...)` |
| **R2** | `validate_epsilon_canonicalisable(epsilon_text, decl_span)` | `Warning` | Accepte les noms primitifs (`ε_*`, `epsilon_*`) ou les chaînes ordinales sur les chiffres, `+`, `ω`, `Ω`, `·`, `²` sans opérateurs en tête, en queue ou adjacents et avec `Ω` isolé uniquement |
| **R3** | `validate_meta_classifier_uniqueness(tally, span)` | `Error` | Autorise au plus un candidat méta-classificateur dans un `MetaClassifierTally` (`meta_classifier_tally_new()`) ; deux ou plus émettent une erreur |

Point d’entrée par lot : `run_all_hygiene_rules(declarations, epsilon_uses, meta_classifier_tally, tally_span) -> List<HygieneDiagnostic>`. Types associés :
`HygieneSeverity.{Info, Warning, Error}`, `severity_as_text`, `HygieneDiagnostic`, `hygiene_diagnostic`.

### Métaprogrammation de tactiques (`core.meta.tactic`) {#tactic-metaprogramming-core-meta-tactic}

Distinct de `core.meta.quote` (qui opère sur les flux de jetons AST du
compilateur), `core.meta.tactic` définit une algèbre abstraite de termes de
métaprogrammation `MetaTerm` pour modéliser et normaliser des combinateurs de
tactiques en tant que données Verum :

```verum
public type MetaTerm is
    | Quote  { public payload: Text }
    | Splice { public inner: Heap<MetaTerm> }
    | Reflect { public goal_name: Text }
    | Custom { public name: Text, public arg: Heap<MetaTerm> }
    | Seq    { public first: Heap<MetaTerm>, public second: Heap<MetaTerm> }
    | Const  { public payload: Text };
```

| Catégorie | Fonctions |
|---|---|
| Constructeurs intelligents | `meta_quote(payload)`, `meta_splice(inner)`, `meta_reflect(goal_name)`, `meta_custom(name, arg)`, `meta_seq(first, second)`, `meta_const(payload)` |
| Prédicats | `is_meta_value(t)` (`true` pour `Quote` et `Const`), `references_elaborator(t, name)`, `meta_is_normal(t)` |
| Normalisation | `beta_cancel(t)` (`splice(quote(e)) -> quote(e)` en tête), `meta_normalise(t)` (β-annulation idempotente de bas en haut et élimination de `Seq` lorsque `first` se réduit à une valeur) |

La répartition externe d’élaborateurs `Custom` et la mise en cache des buts
`Reflect` sont assurées par le cœur de l’analyseur et restent non évaluées dans
ce module de surface pur.

### Oracle de preuve expérimental (`core.meta.oracle`) {#experimental-proof-oracle-core-meta-oracle}

:::caution{title="Expérimental — générateur de candidats non fiable"}
`core.meta.oracle` est expérimental et conditionné par un indicateur de
fonctionnalité. L’oracle externe n’est **jamais considéré comme fiable** : chaque
terme de preuve candidat qu’il suggère doit réussir la vérification de types de
Verum et le pipeline de vérification SMT avant d’être accepté.
:::

| Élément | Description |
|---|---|
| `OracleConfig` | `{ min_confidence: Float{>= 0.0, <= 1.0}, max_candidates: Int{>= 1, <= 16}, timeout_ms: Int{>= 100, <= 60_000}, model: Text }` |
| Préréglages et constantes | `DEFAULT_MIN_CONFIDENCE` (`0.7`), `AGGRESSIVE_MIN_CONFIDENCE` (`0.4`), `default_oracle_config()` (0,7, 4 candidats, 5 s), `aggressive_oracle_config()` (0,4, 16 candidats, 30 s) |
| Types de réponse | `OracleCandidate { proof_term, confidence, justification }`, `OracleResponse { candidates, goal, elapsed_ms }` |
| `OracleOutcome` | `Verified(OracleCandidate)` \| `NoCandidateVerified(OracleResponse)` \| `Timeout` \| `Unavailable` \| `BelowConfidenceThreshold` |
| Assistants de filtrage | `has_viable_candidate(&response, &config) -> Bool`, `filter_by_confidence(response, min_confidence) -> List<OracleCandidate>`, `candidate_count_above(&response, min_confidence) -> Int` |

---

## État de conformité {#conformance-status}

| Sous-module | Statut | Suite de conformité et portée |
|---|---|---|
| `core.meta` (`mod.vr`) | **regression-only** | [core-tests/meta/mod](https://github.com/verum-lang/verum/tree/main/core-tests/meta/mod) — variantes de `MetaError`, constantes de limites par défaut, `VERSION_INFO` |
| `core.meta.attribute` | **partial** | [core-tests/meta/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/meta/attribute) — `Attribute`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.quote` | **partial** | [core-tests/meta/quote](https://github.com/verum-lang/verum/tree/main/core-tests/meta/quote) — `QuoteBuilder`, `GroupBuilder`, constructeurs de commodité |
| `core.meta.span` | **partial** | [core-tests/meta/span](https://github.com/verum-lang/verum/tree/main/core-tests/meta/span) — `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.token` | **partial** | [core-tests/meta/token](https://github.com/verum-lang/verum/tree/main/core-tests/meta/token) — `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `Keyword`, `Literal`, `LexError` |
| `core.meta.contexts` | **partial** | [core-tests/meta/contexts](https://github.com/verum-lang/verum/tree/main/core-tests/meta/contexts) — types de données et énumérations de diagnostic/recherche (les répartiteurs de contextes sont fournis par le compilateur) |
| `core.meta.reflection` | **regression-only** | [core-tests/meta/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/meta/reflection) — énumérations de données de réflexion, `OwnershipInfo`, `FieldOffset` |
| `core.meta.diakrisis_attrs` | **partial** | [core-tests/meta/diakrisis_attrs](https://github.com/verum-lang/verum/tree/main/core-tests/meta/diakrisis_attrs) — les cinq analyseurs d’attributs consultatifs et les chemins de rejet |
| `core.meta.framework_hygiene` | **partial** | [core-tests/meta/framework_hygiene](https://github.com/verum-lang/verum/tree/main/core-tests/meta/framework_hygiene) — règles R1–R3 et exécuteur par lot |
| `core.meta.tactic` | **regression-only** | [core-tests/meta/tactic](https://github.com/verum-lang/verum/tree/main/core-tests/meta/tactic) — constructeurs `MetaTerm`, β-annulation et normalisation |
| `core.meta.oracle` | **partial** | [core-tests/meta/oracle](https://github.com/verum-lang/verum/tree/main/core-tests/meta/oracle) — `OracleConfig`, `OracleOutcome` et filtres de confiance |

## Voir aussi {#see-also}

- **[Langage → aperçu de la métaprogrammation](/fr/docs/language/meta/overview)** — guide utilisateur de `meta fn` et de l’évaluation à la compilation.
- **[Langage → citation et hygiène](/fr/docs/language/meta/quote-and-hygiene)** — sémantique d’hygiène et motifs de citation.
- **[Langage → étagement](/fr/docs/language/meta/staging)** — métaprogrammation étagée à N niveaux et cohérence des étages.
- **[Langage → attributs](/fr/docs/language/attributes)** — attributs `@` intégrés et évaluation de `@cfg`.
- **[Référence → méta-fonctions](/fr/docs/reference/meta-functions)** — registre canonique des méta-fonctions `@name(...)` en position d’expression.
- **[Référence → tactiques](/fr/docs/reference/tactics)** — tactiques enregistrées ciblées par `MetaTerm.Custom`.
- **[Stdlib → proof](/fr/docs/stdlib/proof)** — paquets porteurs de preuves, réflexion sur les raffinements et combinateurs de tactiques.
- **[Stdlib → context](/fr/docs/stdlib/context)** — contextes d’injection de dépendances à l’exécution.
