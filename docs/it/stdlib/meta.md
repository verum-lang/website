---
sidebar_position: 1
title: meta
description: "Metaprogrammazione a tempo di compilazione — contesti di capability, flussi di token, quasi-quotation, reflection, attributi, span, metaprogrammazione delle tattiche e igiene."
status: partial
status_detail: "La conformità dell'interprete copre le superfici dati pure attraverso core.meta: attribute, quote, span, token, contexts, diakrisis_attrs, framework_hygiene e oracle dispongono di copertura partial; mod, reflection e tactic rimangono regression-only. I dispatcher dei contesti forniti dal compilatore vengono eseguiti all'interno del valutatore meta a tempo di compilazione del compilatore anziché in librerie runtime autonome."
locale: "it"
canonicalId: "stdlib/meta"
canonicalSha256: "e474742de503bf43"
slug: "/it/docs/stdlib/meta"
---

# `core.meta` — Metaprogrammazione a tempo di compilazione {#core-meta-compile-time-metaprogramming}

`core.meta` è la superficie della libreria standard di Verum per la
metaprogrammazione a tempo di compilazione. Risiede nel **Ring 4 (`language-services`)**
dell'architettura a strati della libreria standard (`core/rings.toml`), viene
eseguita esclusivamente a tempo di compilazione con zero impatto a runtime e
funziona in modo identico in tutti i profili runtime — inclusi
`@cfg(runtime = "embedded")` e `@cfg(runtime = "no_runtime")`.

Usa `core.meta` quando hai bisogno di generazione di codice a tempo di
compilazione, macro `@derive`, introspezione di tipi o layout, incorporamento
di asset in fase di build, trasformazioni AST, diagnostica a tempo di
compilazione, metaprogrammazione a stadi di livello N o metaprogrammazione delle
tattiche. Ricorri prima a generici ordinari e protocolli quando il polimorfismo
parametrico è sufficiente; usa `core.context` per la dependency injection a
runtime.

## Avvio rapido {#quick-start}

Ispeziona posizioni sorgente pure e flussi di token senza richiedere l'espansione di macro a tempo di compilazione:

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

## Architettura e gerarchia dei contesti {#architecture-and-context-hierarchy}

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

Le capability meta sono stratificate dal calcolo puro agli strumenti completi
in fase di build:

- **Livello 0 — Calcolo puro**: aritmetica, `Text`, collezioni, flusso di
  controllo e pattern matching all'interno di `meta fn` non richiedono alcun
  contesto.
- **Livello 1 — Introspezione dei tipi**: `TypeInfo` ispeziona campi, varianti,
  generici, protocolli, layout di memoria, semantica di proprietà e metodi.
- **Livello 2 — Sintassi e igiene**: `AstAccess`, `Hygiene`, `TokenStream` e
  `quote { ... }` analizzano, trasformano, formattano ed emettono codice Verum
  in modo igienico.
- **Livello 3 — Risorse di build e diagnostica**: `BuildAssets` carica file di
  progetto in sola lettura; `CompileDiag` emette errori, avvisi, note e
  suggerimenti di correzione strutturati.
- **Livello 4 — Runtime meta, staging e strumenti**: `MetaRuntime`, `MacroState`,
  `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph` e
  `MetaBench` supportano memoizzazione, staging a N livelli, ricerca nella
  codebase, validazione tramite schema e profilazione a tempo di compilazione.

### Scegliere un meta-contesto {#choosing-a-meta-context}

| Attività all'interno di una `meta fn` | Contesto (`core.meta.contexts`) | Operazioni tipiche |
|---|---|---|
| Ispezionare campi di struct, varianti di enum o layout | `TypeInfo` | `name_of<T>()`, `fields_of<T>()`, `variants_of<T>()` |
| Analizzare o attraversare sintassi in ingresso | `AstAccess` | Analisi dei flussi di token in handle AST opachi |
| Generare identificatori locali privi di collisioni | `Hygiene` | `Hygiene.gensym("guard")` |
| Emettere errori, avvisi o suggerimenti di correzione a tempo di compilazione | `CompileDiag` | Diagnostiche strutturate ancorate a `MetaSpan` |
| Incorporare o validare file e schemi in fase di build | `BuildAssets`, `Schema`, `ProjectInfo` | Caricamento di asset in sola lettura e interrogazioni del manifest |
| Mantenere stato tra valutazioni a stadi | `MacroState`, `StageInfo`, `MetaRuntime` | Memoizzazione e controllo dello staging a N livelli |

### Isomorfismo con i contesti a runtime {#isomorphism-with-runtime-contexts}

I contesti meta condividono la stessa sintassi `using` e la stessa disciplina
algebrica dei contesti a runtime in `core.context`, ma sono forniti
implicitamente dal compilatore:

| Aspetto | Contesti a runtime (`core.context`) | Contesti meta (`core.meta.contexts`) |
|---|---|---|
| Dichiarazione | `fn f() -> T using [C]` | `meta fn f() -> T using [C]` |
| Fornitore | Esplicito `provide C = value` | Fornito implicitamente dal compilatore |
| Costo | Lookup dello slot a runtime (~2–30 ns) | Zero overhead a runtime (tempo di compilazione) |
| Gruppi di contesti | `using WebCtx = [A, B]` | `using MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` |
| Vincoli negativi | `using [!Database]` | `using [!BuildAssets]` |
| Purezza implicita | Esplicita (`pure fn`) | Sempre pura (`meta fn` è implicitamente pura) |

:::note{title="Percorsi di mount: riesportazioni all'ombrello vs contesti"}
`core.meta` riesporta i tipi di dati fondamentali (`TokenStream`, `Token`,
`TokenKind`, `TokenTree`, `MetaSpan`, `SourceLocation`, `SpanRange`, i record
di reflection, `Attribute`, `AttributeArg`, `MetaOutput`, `MetaError`,
`MetaResult`, i record per diagnostica/ricerca/benchmark e i simboli di
`framework_hygiene`) alla radice dell'ombrello.

I **14 contesti di capability** e i **15 gruppi di contesti `using`** **non**
sono riesportati alla radice dell'ombrello. Montali esplicitamente da
`core.meta.contexts`:

```verum
mount core.meta.{TokenStream, TypeKind, MetaSpan};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene};
```

I gruppi di contesti come `using MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`
sono dichiarati in `core.meta.contexts`; elenca esplicitamente i contesti costitutivi
nelle clausole `mount` e `using [...]` quando scrivi funzioni meta cross-modulo.

I sottomoduli specializzati (`core.meta.quote`, `core.meta.tactic`,
`core.meta.diakrisis_attrs`, `core.meta.oracle`) vengono montati tramite
percorso qualificato.
:::

## Avvio rapido: scrivere una macro `@derive` {#quick-start-writing-a-derive-macro}

```verum
mount core.meta.{TokenStream, TypeKind};
mount core.meta.token.Token;
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene};

@derive_macro("Debug")
meta fn derive_debug<T>() -> TokenStream using [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene] {
    let kind = TypeInfo.kind_of<T>();
    if !(kind is TypeKind.Struct) {
        CompileDiag.emit_error(
            f"derive_debug only supports record types, found {kind.name()}",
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

## Mappa dei moduli {#module-map}

| Modulo | Ruolo | Elementi chiave |
|---|---|---|
| `core.meta` | Riesportazioni dell'ombrello, output, errori e limiti predefiniti | `MetaOutput`, `MetaError`, `MetaResult`, `DEFAULT_RECURSION_LIMIT`, `DEFAULT_ITERATION_LIMIT`, `DEFAULT_MEMORY_LIMIT`, `DEFAULT_TIMEOUT_MS`, `VERSION`, `VERSION_INFO` |
| `core.meta.contexts` | Contesti di capability forniti dal compilatore, gruppi di contesti e handle AST | 14 contesti, 15 gruppi `using`, `ToTokens`, `MetaExpr`, `Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`, `ParseResult`, `MetaParseError`, `DiagnosticBuilder`, `FormatOptions` |
| `core.meta.token` | Flussi di token, alberi di token bilanciati e primitive lessicali | `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `TokenKind`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | Meccanismi interni di quasi-quotation e builder sintattici programmatici | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `empty`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | Introspezione di tipi e layout a tempo di compilazione a costo zero | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `PrimitiveType`, `TraitBound`, `LifetimeParam`, `OwnershipInfo`, `FieldOffset`, `MethodResolution` |
| `core.meta.attribute` | Metadati degli attributi e parser per `@cfg` / `@derive` / `@repr` | `Attribute`, `AttributeStyle`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo`, `ReprKind` |
| `core.meta.span` | Span sorgente, siti di igiene e diagnostica multi-span | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan`, `MultiSpanIter` |
| `core.meta.diakrisis_attrs` | Attributi consultivi di classificazione fondazionale | `DiakrisisEffectKind` (`EffectKind`), `EffectAttr`, `InfinityLevel`, `InfinityCategoryAttr`, `AutopoieticAttr`, `LudicDesignAttr`, `CutEliminationAttr`, `CUT_ELIMINATION_DEFAULT_BOUND`, `parse_*` |
| `core.meta.framework_hygiene` | Regole di igiene a tempo di compilazione (R1–R3) per `@framework` ed `@enact` | `HygieneSeverity`, `HygieneDiagnostic`, `MetaClassifierTally`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable`, `validate_meta_classifier_uniqueness`, `run_all_hygiene_rules` |
| `core.meta.tactic` | Algebra astratta di metaprogrammazione delle tattiche | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_seq`, `meta_const`, `is_meta_value`, `references_elaborator`, `beta_cancel`, `meta_normalise`, `meta_is_normal` |
| `core.meta.oracle` | Superficie sperimentale dell'oracolo per suggerimenti di prova | `OracleConfig`, `OracleCandidate`, `OracleResponse`, `OracleOutcome`, `default_oracle_config`, `aggressive_oracle_config`, `has_viable_candidate`, `filter_by_confidence`, `candidate_count_above` |

---

## Contesti di capability (`core.meta.contexts`) {#capability-contexts-core-meta-contexts}

Tutti e 14 i contesti sono annotati con `@compiler_provided`. Richiedi soltanto
il contesto o il gruppo di contesti più ristretto necessario a una meta
funzione, in modo che chiamanti e strumenti possano valutarne l'impronta in fase
di build.

### Contesti fondamentali e di generazione codice {#core-and-code-generation-contexts}

| Contesto | Scopo | Operazioni chiave |
|---|---|---|
| `BuildAssets` | Caricamento in sola lettura e con cache degli asset di progetto (nessuna risalita `..`, nessuna scrittura, nessuna rete) | `load(path) -> MetaResult<List<Byte>>`, `load_text(path) -> MetaResult<Text>`, `exists(path) -> Bool`, `list_dir(path) -> MetaResult<List<Text>>`, `metadata(path) -> MetaResult<AssetMetadata>`, `project_root() -> Text`, `asset_dirs() -> List<Text>` |
| `TypeInfo` | Reflection a tempo di compilazione su tipi, protocolli, layout, proprietà e metodi | `name_of<T>()`, `simple_name_of<T>()`, `module_of<T>()`, `kind_of<T>()`, `fields_of<T>()`, `variants_of<T>()`, `generics_of<T>()`, `protocols_of<T>()`, `implements<T, P>()`, `associated_types_of<T, P>()`, `attributes_of<T>()`, `has_attribute<T>(name)`, `get_attribute<T>(name)`, `doc_of<T>()`, `is_copy<T>()`, `is_send<T>()`, `is_sync<T>()`, `is_sized<T>()`, `type_id<T>()`, `functions_of<T>()`, `method_of<T>(name)`, `static_functions_of<T>()`, `instance_methods_of<T>()`, `bounds_of<T>()`, `lifetime_params_of<T>()`, `where_clause_of<T>()`, `field_offset<T>(name)`, `memory_layout_of<T>()`, `stride_of<T>()`, `ownership_of<T>()`, `needs_drop<T>()`, `super_types_of<T>()`, `inner_type_of<T>()`, `element_type_of<T>()`, `key_value_types_of<T>()` |
| `AstAccess` | Parsing, recovery parsing, visitor AST, pretty-printing e accesso all'input delle macro | `parse_expr`, `parse_type`, `parse_item`, `parse_pattern`, `parse_statement`, `parse_block`, `validate`, `call_site`, `def_site`, `mixed_site`, `input`, `attr_args`, `visit_expr`, `visit_type`, `visit_pattern`, `visit_statement`, `visit_item`, `visit_all_exprs`, `parse_expr_recovery`, `parse_type_recovery`, `parse_item_recovery`, `parse_items_recovery`, `pretty_print`, `pretty_print_with`, `pretty_print_expr`, `pretty_print_type`, `span_source`, `span_join`, `spans_overlap` |
| `CompileDiag` | Emissione di errori, avvisi, note, messaggi di aiuto e diagnostica strutturata del compilatore | `emit_error`, `emit_warning`, `emit_note`, `emit_help`, `emit_error_with_code`, `emit_warning_with_code`, `diagnostic() -> DiagnosticBuilder`, `has_errors()`, `error_count()`, `warning_count()` |
| `Hygiene` | Facciata unificata di igiene su siti di span, simboli univoci e ID di invocazione | `gensym(base) -> Text`, `call_site() -> MetaSpan`, `def_site() -> MetaSpan`, `mixed_site() -> MetaSpan`, `invocation_id() -> InvocationId`, `stage_unique_ident(base) -> Text` |

### Contesti di runtime, caching e staging {#runtime-caching-and-staging-contexts}

| Contesto | Scopo | Operazioni chiave |
|---|---|---|
| `MetaRuntime` | Identità di crate/modulo, profilo runtime, limiti di risorse, configurazione `Verum.toml` e ambiente di build | `crate_name()`, `module_path()`, `crate_version() -> (Int, Int, Int)`, `runtime_config() -> Text`, `compiler_version() -> (Int, Int, Int)`, `recursion_limit()`, `iteration_limit()`, `memory_limit()`, `timeout_ms()`, `config_get`, `config_get_int`, `config_get_bool`, `config_get_array`, `env(key)`, `is_ci()` |
| `MacroState` | Caching per singola compilazione, memoizzazione, contatori di invocazione e registrazione incrementale delle dipendenze | `cache_get<T>`, `cache_set<T>`, `cache_has`, `cache_remove`, `cache_clear`, `memo<T>`, `memo_typed<K, V>`, `invocation_count()`, `invocation_id() -> UInt64`, `current_macro_name()`, `call_depth()`, `depend_on_file(path)`, `depend_on_type<T>()`, `depend_on_env(var)`, `cache_keys()`, `cache_stats() -> CacheStats` |
| `StageInfo` | Query di metaprogrammazione a stadi di livello N, validazione della coerenza, limiti di stadio e tracciamento della generazione | `current_stage() -> UInt32`, `max_stage() -> UInt32`, `is_runtime()`, `is_compile_time()`, `is_max_stage()`, `is_valid_stage`, `is_valid_transition`, `quote_target_stage()`, `stage_unique_ident(base)`, `quote_depth()`, `function_stage(path)`, `functions_at_stage(level)`, `is_staged_enabled()`, `stage_config(key)`, `stage_iteration_limit()`, `stage_recursion_limit()`, `stage_memory_limit()`, `stage_timeout_ms()`, `can_generate(target)`, `generation_chain() -> List<StageRecord>`, `trace_marker(label) -> TraceMarker`, `stage_trace_markers()`, `generation_origin()`, `generation_source_function()` |

### Contesti di analisi, strumenti e validazione {#analysis-tooling-and-validation-contexts}

| Contesto | Scopo | Operazioni chiave |
|---|---|---|
| `CodeSearch` | Ricerca sull'intera codebase di funzioni, tipi, utilizzi, pattern AST e grafi dei moduli | `find_functions_with_attr`, `find_functions_by_pattern`, `find_functions_in_module`, `find_functions_by_return_type`, `find_types_implementing`, `find_types_with_attr`, `find_types_by_pattern`, `find_types_in_module`, `find_function_usages`, `find_type_usages`, `find_const_usages`, `find_pattern`, `find_string_literal`, `all_modules`, `module_public_items`, `module_dependencies`, `module_dependents` |
| `ProjectInfo` | Metadati del pacchetto, dipendenze, feature in stile Cargo, target triple/arch/endianness e percorsi di build | `package_name`, `package_version`, `package_authors`, `package_description`, `package_license`, `package_repository`, `dependencies`, `dev_dependencies`, `has_dependency`, `dependency_version`, `enabled_features`, `is_feature_enabled`, `default_features`, `target_triple`, `target_os`, `target_arch`, `is_debug`, `is_release`, `opt_level`, `target_pointer_width`, `target_endian`, `target_has_feature`, `project_root`, `source_dir`, `output_dir`, `manifest_path` |
| `SourceMap` | Tracciamento degli scope generati e mappatura degli span generati agli span sorgente | `enter_generated(name)`, `exit_generated()`, `current_scope()`, `scope_path()`, `map_span_to_generator`, `map_span_to_source`, `get_source_span`, `synthetic_span(message)`, `add_line_directive(file, line)`, `get_mappings() -> List<SpanMapping>` |
| `Schema` | Validazione strutturale degli output `TokenStream` generati rispetto a schemi dichiarativi | `function_schema() -> FunctionSchemaBuilder`, `type_schema() -> TypeSchemaBuilder`, `expr_schema() -> ExprSchemaBuilder`, `module_schema() -> ModuleSchemaBuilder`, `validate(code, schema)`, `validate_and_fix(code, schema)`, `is_function`, `is_type`, `is_expression`, `is_statement`, `is_item` |
| `DepGraph` | Query sulle dipendenze tra moduli, rilevamento di cicli, ordine topologico/di compilazione e SCC | `dependencies_of`, `transitive_dependencies`, `dependents_of`, `transitive_dependents`, `find_cycles`, `in_cycle_with`, `topological_order`, `compilation_order`, `depth`, `strongly_connected_components`, `leaf_modules`, `root_modules` |
| `MetaBench` | Tempi a tempo di compilazione, tracciamento dell'uso di memoria e contatori (riportati tramite `--bench-meta`) | `start(name) -> BenchTimer`, `now_ns() -> UInt64`, `report`, `report_with_context`, `memory_usage`, `peak_memory`, `report_memory`, `count`, `count_by`, `get_count`, `all_results() -> List<BenchResult>`, `stats(name) -> Maybe<BenchStats>` |

### Regola di coerenza degli stadi {#stage-coherence-rule}

Nella metaprogrammazione a stadi di livello N, lo Stadio `0` è codice a runtime,
lo Stadio `1` è una normale `meta fn` e lo Stadio `N` è dichiarato come
`meta(N) fn`. Ogni blocco `quote { ... }` abbassa lo stadio di **esattamente
uno**:

```text
Stage 3 ──► quote { } ──► Stage 2 ──► quote { } ──► Stage 1 ──► quote { } ──► Stage 0
```

Il compilatore rifiuta livelli di stadio non validi (`E1001`), chiamate a una
funzione di stadio superiore da uno stadio inferiore (`E1002`), discrepanze di
stadio nei quote (`E1003`), restituzione di valori a runtime oltre i confini di
stadio (`E1004`) e dipendenze circolari tra stadi (`E1005`).

### Tipi AST di supporto e di utilità {#supporting-ast-and-utility-types}

`core.meta.contexts` definisce inoltre handle AST opachi per il compilatore
(`MetaExpr`, `Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`), vettori per
il recovery parsing (`ParseResult<T>`, `MetaParseError` — riesportato come
`ParseError` alla radice), opzioni di formattazione (`FormatOptions` con
`default()` / `compact()` e `BraceStyle.{SameLine, NextLine, Adaptive}`),
diagnostica strutturata (`DiagnosticBuilder`,
`DiagnosticSeverity.{Error, Warning, Note, Help}`, `SpanLabel`, `Suggestion`,
`SuggestionKind.{Note, Help, Fix}`) e record per ricerca, schema, staging e
benchmark (`AssetMetadata`, `CacheStats`, `StageRecord`, `TraceMarker`,
`InvocationId`, `FunctionSearchResult`, `TypeSearchResult`, `UsageInfo`,
`UsageContext`, `PatternMatch`, `ItemInfo`, `ItemKind`, `DependencyInfo`,
`SpanMapping`, `CodeSchema`, `SchemaError`,
`SchemaErrorSeverity.{Error, Warning, Info}`, `BenchTimer`, `BenchResult`,
`BenchStats`).

---

## Gruppi di contesti (`core.meta.contexts`) {#context-groups-core-meta-contexts}

Tutti e 15 i gruppi `using` sono definiti in `core.meta.contexts`:

| Gruppo | Contesti inclusi | Uso tipico |
|---|---|---|
| `MetaCore` | `TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene` | Macro igieniche quotidiane e generazione di codice |
| `MetaFull` | Tutti e 14 i contesti meta | Meta-programmi completi (usare con parsimonia) |
| `MetaTypes` | `TypeInfo` | Introspezione pura dei tipi con autorità minima |
| `MetaSafe` | `TypeInfo`, `AstAccess`, `CompileDiag` | Trasformazioni sintattiche pure senza I/O o caching |
| `MetaNoIO` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MetaRuntime`, `MacroState`, `StageInfo`, `ProjectInfo`, `Hygiene` | Logica complessa a tempo di compilazione garantita priva di I/O su file (`!BuildAssets`) |
| `MetaDerive` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Macro `@derive` con memoizzazione e igiene |
| `MetaAttr` | `BuildAssets`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Macro di attributo che leggono anche file di progetto |
| `MetaStaged` | `StageInfo`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Generatori di codice multi-stadio `meta(N) fn` |
| `MetaAnalysis` | `CodeSearch`, `TypeInfo`, `AstAccess`, `CompileDiag` | Generazione di registri e analisi della codebase basata su pattern |
| `MetaProject` | `ProjectInfo`, `TypeInfo`, `AstAccess`, `CompileDiag` | Generazione di codice condizionata al target o alle feature |
| `MetaSourced` | `SourceMap`, `TypeInfo`, `AstAccess`, `CompileDiag` | Generatori di codice che emettono mappe precise generatore→span sorgente |
| `MetaValidated` | `Schema`, `TypeInfo`, `AstAccess`, `CompileDiag` | Generatori di codice che validano i token emessi rispetto a schemi |
| `MetaDeps` | `DepGraph`, `ProjectInfo`, `CompileDiag` | Controlli di build su architettura e assenza di cicli |
| `MetaProfiled` | `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag` | Macro strumentate profilate con `--bench-meta` |
| `MetaTooling` | `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState` | Suite completa di analisi, validazione e profilazione |

---

## Flussi di token (`core.meta.token`) {#token-streams-core-meta-token}

`TokenStream` rappresenta codice sorgente bilanciato come sequenza di nodi
`TokenTree` più un `MetaSpan` di copertura. Implementa `Clone`, `Add`
(concatenazione di flussi tramite `+`), `Debug` e `Display`.

### Tipi fondamentali {#core-types}

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // raggruppamento senza caratteri visibili

public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint         // seguito immediatamente da un altro token di punteggiatura (es. `->`, `&&`)
    | Alone;        // separato dal token successivo

public type Literal is
    | Int { public value: Int, public suffix: Maybe<Text> }
    | Float { public value: Float64, public suffix: Maybe<Text> }
    | String { public value: Text, public kind: StringKind }   // Normal | Format | Raw | RawFormat
    | Char(Char)
    | Bool(Bool)
    | ByteString(Bytes);
```

### API di `TokenStream`, `Token` e `TokenGroup` {#tokenstream-token-and-tokengroup-api}

| Tipo | Costruttori e metodi |
|---|---|
| `TokenStream` | `empty()`, `from_token(t)`, `from_tree(tree)`, `from_trees(trees)`, `from_str(src) -> Result<Self, LexError>` (intrinsic), `ident(name)`, `literal(lit)`, `punct(ch, spacing)` |
| Ispezione `TokenStream` | `is_empty()`, `len()`, `span() -> MetaSpan`, `first() -> Maybe<&TokenTree>`, `last() -> Maybe<&TokenTree>`, `trees() -> &List<TokenTree>`, `trees_mut()`, `into_trees()`, `to_trees()`, `flatten() -> List<Token>` |
| Modifica `TokenStream` | `append(other)`, `prepend(other)`, `push(tree)`, `insert(idx, tree)`, `remove(idx) -> (Self, Maybe<TokenTree>)`, `take(n)`, `skip(n)`, `split_at(idx) -> (Self, Self)`, `wrap(delimiter)`, `map(f)`, `filter(pred)`, `filter_map(f)`, `with_span(span)` |
| `TokenTree` | `span()`, `set_span(span)`, `is_token()`, `is_group()`, `as_token() -> Maybe<&Token>`, `as_group() -> Maybe<&TokenGroup>`, `flatten() -> List<Token>` |
| `TokenGroup` | `new(delimiter, tokens)`, `delimiter()`, `tokens() -> &TokenStream`, `tokens_mut()`, `into_tokens()` |
| `Delimiter` | `open() -> Maybe<Char>`, `close() -> Maybe<Char>` |
| `Token` | `ident(name)`, `ident_spanned(name, span)`, `keyword(kw)`, `literal(val)`, `punct(ch, spacing)`, `is_ident()`, `as_ident()`, `is_keyword()`, `as_keyword()`, `is_literal()`, `as_literal()`, `is_punct()`, `as_punct()`, `with_span(span)` |
| `Keyword` | `from_name(name: &Text) -> Maybe<Keyword>` (supporta le parole chiave riservate di base `let`, `fn`, `is` e parole chiave contestuali come `type`, `implement`, `protocol`, `using`, `provide`, `context`, `mount`, `meta`, `pure`, `async`, `await`) |
| `Literal` | `int(v)`, `float(v)`, `string(s)`, `format_string(s)`, `raw_string(s)`, `char(c)`, `bool(b)`, `as_int()`, `as_float()`, `as_string()` |
| `LexError` | `LexError { message: Text, span: MetaSpan }`, `LexError.new(message, span)` (implementa `Display`, `Debug`, `PartialEq`, `Eq` per messaggio) |

### Esempio: racchiudere e ispezionare token {#example-wrapping-and-inspecting-tokens}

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

## Quasi-quotation e builder sintattici (`core.meta.quote`) {#quasi-quotation-and-syntax-builders-core-meta-quote}

### Sintassi di interpolazione `quote { ... }` {#quote-interpolation-syntax}

Il parser analizza `quote { ... }` direttamente in `ExprKind::Quote` e il meta-valutatore espande le interpolazioni durante la valutazione a tempo di compilazione in un `TokenStream`. Si noti che l'interpolazione di un valore `Text` emette un token stringa letterale; racchiudere i nomi di identificatori con `Token.ident(...)` quando vengono inseriti in posizioni di tipo o di nome di campo.

| Sintassi | Significato | Esempio |
|---|---|---|
| `$ident` | Interpola una variabile nello scope | `let $name = 0;` |
| `${expr}` | Valuta una meta-espressione e ne inserisce i token | `fn ${fn_name}() -> Int { ${value} }` |
| `$[for x in iter { ... }]` | Ripete i token racchiusi su un iteratore | `$[for f in fields { let n = Token.ident(f.name); self.$n, }]` |
| `$$` / `$$$` | Interpolazione multi-stadio indirizzata ai livelli di quote racchiusi (`N-2`, `N-3`) | `quote { quote { $$outer_expr } }` |

### Protocollo `ToTokens` {#totokens-protocol}

Definito in `core.meta.contexts`, `ToTokens` contrassegna i tipi che si
convertono in un `TokenStream` a tempo di compilazione:

```verum
public type ToTokens is protocol {
    meta fn to_tokens(&self) -> TokenStream using AstAccess;
};
```

Esistono implementazioni integrate per `MetaExpr`, `core.meta.contexts.Type`,
`Item`, `Pattern` e `TokenStream`.

### `QuoteBuilder`, `GroupBuilder` e funzioni helper {#quotebuilder-groupbuilder-and-helpers}

Quando la struttura sintattica viene determinata dinamicamente,
`core.meta.quote` fornisce un'API builder fluida e funzioni helper libere:

| Elemento | Operazioni |
|---|---|
| Costruttori `QuoteBuilder` | `new()`, `new_spanned(span)`, `with_span(span)`, `build() -> TokenStream` |
| Token e letterali `QuoteBuilder` | `ident(name)`, `keyword(kw)`, `punct(ch)`, `punct_joint(ch)`, `operator(op)`, `int_lit(v)`, `float_lit(v)`, `string_lit(v)`, `char_lit(v)`, `bool_lit(v)` |
| Gruppi `QuoteBuilder` | `paren_open()`, `brace_open()`, `bracket_open()` (restituiscono `GroupBuilder`), `paren(ts)`, `brace(ts)`, `bracket(ts)`, `group(delim, ts)` |
| Splicing e template `QuoteBuilder` | `splice(ts)`, `interpolate<T: ToTokens>(v)` (usa `AstAccess`), `join<T: ToTokens>(items, sep)` (usa `AstAccess`), `let_binding(name, val)`, `function(name, params, ret, body)`, `type_def(name, def)`, `impl_block(proto, ty, body)` |
| `GroupBuilder` | `ident(name)`, `punct(ch)`, `keyword(kw)`, `splice(ts)`, `close() -> QuoteBuilder` |
| Funzioni libere | `empty()`, `ident(name)`, `string(val)`, `int(val)`, `join_with(streams, sep)`, `parens(ts)`, `braces(ts)`, `brackets(ts)` |

### Esempio: costruire dinamicamente la definizione di un record {#example-building-a-record-definition-dynamically}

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

## Reflection a tempo di compilazione (`core.meta.reflection`) {#compile-time-reflection-core-meta-reflection}

`core.meta.reflection` definisce i record di metadati restituiti da `TypeInfo`.
Tutta la reflection viene risolta a tempo di compilazione a costo zero a runtime.

### `TypeKind` {#typekind}

`TypeKind` ha 17 varianti: `Struct`, `Enum`, `Newtype`, `Unit`, `Protocol`,
`Tuple`, `Array`, `Slice`, `Reference`, `Pointer`, `Function`, `TypeParam`,
`Associated`, `Primitive`, `Never`, `Infer` e `Unknown`. Helper:
`is_compound()` (`Struct`, `Enum`, `Tuple`), `is_reference()` (`Reference`,
`Pointer`), `is_primitive()` e `name() -> Text`.

### Record di metadati della reflection {#reflection-metadata-records}

| Tipo | Campi e metodi chiave |
|---|---|
| `FieldInfo` | `name`, `index`, `type_name`, `type_kind`, `visibility`, `is_mutable`, `attributes`, `doc`, `span`; metodi `has_attribute`, `get_attribute`, `is_public`, `is_private`, `is_tuple_field`, `accessor() -> Text` |
| `VariantInfo` | `name`, `index`, `kind: VariantKind` (`Unit`, `Tuple`, `Struct`), `fields`, `attributes`, `doc`, `span`; metodi `has_attribute`, `get_attribute`, `is_unit`, `is_tuple`, `is_struct`, `pattern()`, `wildcard_pattern()` |
| `GenericParam` | `name`, `index`, `kind: GenericParamKind` (`Type`, `Lifetime`, `Const`), `bounds`, `default`, `span`; metodi `has_bound`, `is_constrained`, `has_default`, `declaration()` |
| `ProtocolInfo` | `name`, `path`, `generics`, `super_protocols`, `associated_types: List<AssociatedTypeInfo>`, `required_methods`, `provided_methods`, `attributes`, `doc`, `span`; metodi `is_marker`, `all_methods`, `has_associated_type`, `get_associated_type` |
| `FunctionInfo` | `name`, `path`, `generics`, `params: List<ParamInfo>`, `return_type`, `return_kind`, `is_async`, `is_const`, `is_unsafe`, `is_pure`, `is_meta`, `contexts`, `attributes`, `doc`, `visibility`, `span`; metodi `self_param`, `is_method`, `is_static`, `non_self_params`, `requires_context`, `signature()` |
| `ParamInfo` | `name`, `index`, `type_name`, `type_kind`, `is_mut`, `is_self_param`, `self_kind: Maybe<SelfKind>` (`Value`, `Ref`, `RefMut`), `default`, `attributes`, `span`; metodi `is_self`, `declaration()` |
| `Visibility` | `Public`, `Private`, `Crate`, `Super`, `In(Text)`; metodi `is_public()`, `keyword() -> Maybe<Text>` |
| `PrimitiveType` | `Bool`, `Char`, `Int8`, `Int16`, `Int32`, `Int64`, `Int`, `UInt8`, `UInt16`, `UInt32`, `UInt64`, `ISize`, `USize`, `Float32`, `Float64`, `Text`, `Unit`; metodi `name()`, `size()`, `is_numeric()`, `is_signed()`, `is_unsigned()`, `is_float()` |
| `TraitBound` | `protocol_name`, `protocol_path`, `type_args`, `associated_types`, `is_negative`, `is_maybe`, `span`; metodi `syntax()`, `is_marker()`, `implies_copy()` |
| `LifetimeParam` | `name`, `index`, `bounds`, `is_static`, `is_anonymous`, `span`; metodi `syntax()`, `declaration()`, `has_bounds()` |
| `OwnershipInfo` | `is_copy`, `is_clone`, `is_send`, `is_sync`, `has_drop`, `needs_drop`, `is_unpin`, `has_interior_mutability`, `blocking_fields`; metodi `is_trivially_copyable()`, `is_thread_safe()`, `requires_cleanup()`, `non_copy_reason()` |
| `FieldOffset` | `name`, `offset`, `size`, `align`, `padding_before`; metodi `end()`, `has_padding()` |
| `MethodResolution` | `function: FunctionInfo`, `source: MethodSource` (`Inherent`, `Protocol`, `Derived`, `Generated`), `providing_protocol: Maybe<Text>`, `is_default_impl: Bool` |

### Esempio: verifica di padding e proprietà a tempo di compilazione {#example-auditing-padding-and-ownership-at-compile-time}

```verum
mount core.meta.contexts.{TypeInfo, CompileDiag, Hygiene};

meta fn assert_packed_and_thread_safe<T>() using [TypeInfo, CompileDiag, Hygiene] {
    let ownership = TypeInfo.ownership_of<T>();
    if !ownership.is_thread_safe() {
        CompileDiag.emit_error(
            f"Type '{TypeInfo.name_of<T>()}' must be Send + Sync",
            Hygiene.call_site(),
        );
    }

    for layout in TypeInfo.memory_layout_of<T>() {
        if layout.has_padding() {
            CompileDiag.emit_warning(
                f"Field '{layout.name}' has {layout.padding_before} byte(s) of leading padding at offset {layout.offset}",
                Hygiene.call_site(),
            );
        }
    }
}
```

---

## Attributi e predicati `@cfg` (`core.meta.attribute`) {#attributes-and-cfg-predicates-core-meta-attribute}

`Attribute` rappresenta qualsiasi annotazione `@name`, `@name = value` o
`@name(args...)` associata a un elemento, campo, variante, parametro o modulo.

| Tipo | Varianti / metodi chiave |
|---|---|
| `Attribute` | Costruttori `simple(name)`, `with_value(name, value)`, `with_args(name, args)`; funzioni di accesso `name()`, `span()`, `with_span(span)`, `is_simple()`, `has_args()`, `arg_count()`, `has_arg(name)`, `first_arg()`, `get_arg(index)`, `get_named_arg(name)`, `positional_args()`, `named_args()`, `as_string()`, `as_int()`, `as_bool()`, `as_ident_list()`, `as_key_values()`, `into_key_values()`; verifiche `is_cfg()`, `is_derive()`, `is_repr()`, `is_inline()`, `is_deprecated()`, `is_doc()`, `is_builtin()` |
| `AttributeStyle` | `Word`, `Value`, `Call` |
| `AttributeArg` | `positional(value)`, `named(name, value)`, `is_named()`, `has_name(&name)`, `as_string()`, `as_int()`, `as_bool()`, `as_ident()` |
| `MetaAttributeValue` | `Ident(Text)`, `String(Text)`, `Int(Int)`, `Float(Float64)`, `Bool(Bool)`, `Nested(List<AttributeArg>)`, `Eq { left: Text, right: Heap<MetaAttributeValue> }`, `Tokens(TokenStream)`; costruttori `ident`, `string`, `int`, `bool`; verifiche `is_ident`, `as_ident`, `as_string` |
| `CfgPredicate` | `Simple(Text)`, `KeyValue { key: Text, value: Text }`, `All(List<CfgPredicate>)`, `Any(List<CfgPredicate>)`, `Not(Heap<CfgPredicate>)`; metodi `from_attribute(&Attribute) -> Maybe<CfgPredicate>`, `as_key_value() -> Maybe<(Text, Text)>`, `evaluate() -> Bool` (intrinsic) |
| `DeriveInfo` | `derives: List<Text>`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<DeriveInfo>`, `derives(name: Text) -> Bool` |
| `ReprInfo` / `ReprKind` | `kind: ReprKind` (`Verum`, `C`, `Transparent`, `Int(Text)`), `align: Maybe<Int>`, `packed: Bool`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<ReprInfo>` |

### Leggere un predicato di configurazione {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` accetta un attributo `cfg`
con un argomento. Un identificatore posizionale rappresenta un flag. Una stringa
con nome rappresenta una chiave e il suo valore. Per `@cfg(target_os = "linux")`,
chiamare `as_key_value()` sul predicato analizzato restituisce `Maybe.Some`
contenente la coppia `("target_os", "linux")`. I campi restano privati. I flag e
i predicati composti restituiscono `Maybe.None` da questa funzione di accesso.

Quando costruisci metadati programmaticamente, usa `AttributeArg.named` con un
`MetaAttributeValue.string` per una condizione con nome. Un identificatore con
nome non può sostituire una stringa. Un figlio malformato invalida l'intera
espressione `all`, `any` o `not`. Il lettore di metadati accetta al massimo
**128 nodi predicato** lungo qualsiasi percorso, includendo la radice.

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

## Span e posizioni sorgente (`core.meta.span`) {#source-spans-and-locations-core-meta-span}

Gli span sorgente sono denominati `MetaSpan` in tutto `core.meta` (distinti
dagli span di tracciamento in `core.tracing`). Ogni `MetaSpan` trasporta un ID
sorgente opaco, un ID di contesto igienico e
`SpanFlags { is_expansion, is_synthetic, is_hidden }`.

| Tipo | Costruttori e metodi |
|---|---|
| `MetaSpan` | Siti igienici (intrinsic del compilatore): `call_site()`, `def_site()`, `mixed_site()`, `synthetic()`; ispezione: `location() -> Maybe<SourceLocation>`, `start() -> Int`, `end() -> Int`, `len() -> Int`, `is_empty()`, `is_expansion()`, `is_synthetic()`, `source_text() -> Maybe<Text>`; trasformazioni: `join(other)`, `subspan(start, end) -> Maybe<MetaSpan>`, `resolved_at_call_site()`, `resolved_at_def_site()`; predicati: `overlaps(&other)`, `contains(&other)`, `contains_offset(offset)`; protocolli: `Clone`, `PartialEq`, `Eq`, `Ord`, `Debug` |
| `SourceLocation` | `SourceLocation { file: Text, line: Int, column: Int, offset: Int }`; `new(file, line, column, offset)`, `display() -> Text` (`"file:line:column"`); `Debug`, `PartialEq`, `Eq` |
| `SpanRange` | `SpanRange { start: MetaSpan, end: MetaSpan }`; `new(start, end)`, `single(span)`, `to_span()`, `start_location()`, `end_location()`, `contains(&span)` |
| `MultiSpan` | `empty()`, `from_span(span)`, `with_primary(span)`, `with_span(span, label)`, `is_empty()`, `primary_span()`, `iter() -> MultiSpanIter` (implementa `IntoIterator` producendo `(MetaSpan, Maybe<Text>)` con lo span primario per primo) |

- Usa `call_site()` per la diagnostica rivolta all'utente e per il codice
  generato che deve risolversi nello scope del chiamante.
- Usa `def_site()` per i binding helper interni che non devono entrare in
  collisione con gli identificatori del chiamante.
- Usa `mixed_site()` quando un binding deve risolvere i nomi interni alla macro
  da `def_site()` segnalando al contempo la diagnostica su `call_site()`.

---

## Output, errori e limiti di risorse (`core.meta`) {#outputs-errors-and-resource-limits-core-meta}

### Protocollo `MetaOutput` {#metaoutput-protocol}

I tipi che implementano `MetaOutput` possono essere restituiti dai punti di
ingresso `meta fn`:

```verum
public type MetaOutput is protocol {
    meta fn emit(&self) using AstAccess;
};
```

Gli output integrati del compilatore sono `TokenStream` (emette codice), `()`
(funzioni meta diagnostiche o con soli effetti collaterali) e `Result<T, E>`
dove `T: MetaOutput`.

### `MetaError` e `MetaResult<T>` {#metaerror-and-metaresult}

`public type MetaResult<T> is Result<T, MetaError>;` trasporta errori
strutturati a tempo di compilazione attraverso tutte le 13 varianti di
`MetaError`. Chiamare `err.message() -> Text` formatta una stringa diagnostica
leggibile.

| Variante | Campi | Significato |
|---|---|---|
| `AssetNotFound` | `{ path: Text }` | Il percorso `BuildAssets` richiesto non esiste |
| `AssetReadError` | `{ path: Text, reason: Text }` | Impossibile leggere o decodificare l'asset come UTF-8 |
| `SyntaxError` | `{ message: Text, span: MetaSpan }` | Errore di sintassi durante la manipolazione dell'AST |
| `ParseFailed` | `(List<ParseError>)` | Il parser con recupero ha raccolto uno o più errori di parsing |
| `TypeError` | `{ expected: Text, found: Text }` | Mancata corrispondenza di tipo nella reflection o nella valutazione meta |
| `RecursionLimit` | `{ depth: Int, limit: Int }` | Lo stack di chiamate meta ha superato il limite di ricorsione configurato |
| `IterationLimit` | `{ count: Int, limit: Int }` | Il ciclo meta ha superato il budget di iterazioni configurato |
| `MemoryLimit` | `{ used: Int, limit: Int }` | Il valutatore meta ha superato il proprio budget di memoria |
| `Timeout` | `{ elapsed_ms: Int, limit_ms: Int }` | L'esecuzione meta ha superato il timeout di clock reale |
| `InvalidOperation` | `{ operation: Text, reason: Text }` | L'operazione non è supportata nel contesto attivo |
| `CacheError` | `{ key: Text, reason: Text }` | Errore di serializzazione o ricerca nella cache `MacroState` |
| `MethodNotFound` | `{ type_name: Text, method_name: Text }` | Ricerca riflessiva del metodo fallita |
| `Other` | `{ message: Text }` | Errore meta non classificato |

### Limiti di risorse predefiniti e costanti di versione {#default-resource-limits-and-version-constants}

| Costante | Tipo | Valore predefinito |
|---|---|---|
| `DEFAULT_RECURSION_LIMIT` | `Int` | `256` |
| `DEFAULT_ITERATION_LIMIT` | `Int` | `1_000_000` |
| `DEFAULT_MEMORY_LIMIT` | `Int` | `67_108_864` (64 MiB) |
| `DEFAULT_TIMEOUT_MS` | `Int` | `30_000` (30 secondi) |
| `VERSION` | `&Text` | `"0.1.0"` |
| `VERSION_INFO` | `(Int, Int, Int)` | `(0, 1, 0)` |

---

## Sottomoduli meta specializzati {#specialized-meta-submodules}

### Attributi consultivi fondazionali (`core.meta.diakrisis_attrs`) {#advisory-foundational-attributes-core-meta-diakrisisattrs}

Questo modulo analizza cinque attributi consultivi tramite normali funzioni
Verum senza estendere la grammatica di base. Ogni funzione `parse_*` valida un
`&Attribute` e restituisce `Maybe<T>` in caso di corrispondenza o `Maybe.None`
su input malformato.

:::note{title="Classificatori consultivi vs proprietà computazionali"}
Verum traccia gli effetti collaterali a tempo di compilazione tramite le
**proprietà computazionali** (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) —
Verum non ha effetti algebrici. L'attributo `@effect(<kind>)` analizzato da
`core.meta.diakrisis_attrs` è un classificatore fondazionale consultivo
(metadati di categoria di Kleisli) che non altera il dispatch del compilatore.
:::

| Sintassi dell'attributo | Parser e tipo di ritorno | Argomenti accettati |
|---|---|---|
| `@effect(<kind>)` | `parse_effect_attr(&Attribute) -> Maybe<EffectAttr>` | Un identificatore posizionale analizzato senza distinzione tra maiuscole e minuscole da `DiakrisisEffectKind.from_ident` (alias `EffectKind`): `pure`, `io`, `state`, `async`, `exception` (`exn`), `nondet` (`non_det`), `quantum` |
| `@infinity_category(<level>)` | `parse_infinity_category(&Attribute) -> Maybe<InfinityCategoryAttr>` | Un argomento posizionale che produce `InfinityLevel`: intero non negativo `Finite(n)`, `omega` (`Omega`) o `omega_omega` (`OmegaOmega`) |
| `@autopoietic(epsilon = "...", depth = N)` | `parse_autopoietic(&Attribute) -> Maybe<AutopoieticAttr>` | Argomenti con nome indipendenti dall'ordine: `epsilon` (stringa) e `depth` (`Int` non negativo) |
| `@ludic_design` | `parse_ludic_design(&Attribute) -> Maybe<LudicDesignAttr>` | Zero argomenti |
| `@cut_elimination` / `@cut_elimination(N)` / `@cut_elimination(bound = N)` | `parse_cut_elimination(&Attribute) -> Maybe<CutEliminationAttr>` | Zero argomenti (predefinito `CUT_ELIMINATION_DEFAULT_BOUND = 1000`), un `Int` posizionale non negativo, oppure con nome `bound = <int>` |

### Igiene di framework ed enactment (`core.meta.framework_hygiene`) {#framework-and-enactment-hygiene-core-meta-frameworkhygiene}

Applica regole strutturali di igiene sulle dichiarazioni `@framework(...)` ed
`@enact(epsilon = "...")`. Riesportato in `core.meta.*`.

| Regola | Funzione | Severità | Politica |
|---|---|---|---|
| **R1** | `validate_foundation_neutral_name(decl_name, decl_span)` (`name_has_brand_prefix`) | `Warning` | Rifiuta nomi pubblici di assiomi che iniziano con prefissi di brand del corpus (`diakrisis_`, `actic_`, `msfs_`, `uhm_`, `noesis_`, senza distinzione di maiuscole/minuscole); le citazioni del corpus spettano a `@framework(...)` |
| **R2** | `validate_epsilon_canonicalisable(epsilon_text, decl_span)` | `Warning` | Accetta nomi primitivi (`ε_*`, `epsilon_*`) o stringhe ordinali su cifre, `+`, `ω`, `Ω`, `·`, `²` senza operatori iniziali/finali/adiacenti e con `Ω` solo isolato |
| **R3** | `validate_meta_classifier_uniqueness(tally, span)` | `Error` | Consente al massimo un candidato meta-classificatore in un `MetaClassifierTally` (`meta_classifier_tally_new()`); due o più emettono un errore |

Punto di ingresso in batch:
`run_all_hygiene_rules(declarations, epsilon_uses, meta_classifier_tally, tally_span) -> List<HygieneDiagnostic>`.
Tipi di supporto: `HygieneSeverity.{Info, Warning, Error}`, `severity_as_text`,
`HygieneDiagnostic`, `hygiene_diagnostic`.

### Metaprogrammazione delle tattiche (`core.meta.tactic`) {#tactic-metaprogramming-core-meta-tactic}

Distinto da `core.meta.quote` (che opera sui flussi di token dell'AST del
compilatore), `core.meta.tactic` definisce un'algebra astratta di termini di
metaprogrammazione `MetaTerm` per modellare e normalizzare combinatori di
tattiche come dati Verum:

```verum
public type MetaTerm is
    | Quote  { public payload: Text }
    | Splice { public inner: Heap<MetaTerm> }
    | Reflect { public goal_name: Text }
    | Custom { public name: Text, public arg: Heap<MetaTerm> }
    | Seq    { public first: Heap<MetaTerm>, public second: Heap<MetaTerm> }
    | Const  { public payload: Text };
```

| Categoria | Funzioni |
|---|---|
| Costruttori intelligenti | `meta_quote(payload)`, `meta_splice(inner)`, `meta_reflect(goal_name)`, `meta_custom(name, arg)`, `meta_seq(first, second)`, `meta_const(payload)` |
| Predicati | `is_meta_value(t)` (`true` per `Quote` e `Const`), `references_elaborator(t, name)`, `meta_is_normal(t)` |
| Normalizzazione | `beta_cancel(t)` (`splice(quote(e)) -> quote(e)` in testa), `meta_normalise(t)` (β-cancellazione bottom-up idempotente ed eliminazione di `Seq` quando `first` si riduce a un valore) |

Il dispatch esterno degli elaboratori `Custom` e il caching dei goal `Reflect`
sono eseguiti dal nucleo dell'analizzatore e restano non valutati in questo
modulo di superficie puro.

### Oracolo di prova sperimentale (`core.meta.oracle`) {#experimental-proof-oracle-core-meta-oracle}

:::caution{title="Sperimentale — generatore di candidati non attendibile"}
`core.meta.oracle` è sperimentale e protetto da feature flag. L'oracolo esterno
**non è mai considerato attendibile**: ogni termine di prova candidato che
suggerisce deve superare il type checker di Verum e la pipeline di verifica SMT
prima dell'accettazione.
:::

| Elemento | Descrizione |
|---|---|
| `OracleConfig` | `{ min_confidence: Float{>= 0.0, <= 1.0}, max_candidates: Int{>= 1, <= 16}, timeout_ms: Int{>= 100, <= 60_000}, model: Text }` |
| Preset e costanti | `DEFAULT_MIN_CONFIDENCE` (`0.7`), `AGGRESSIVE_MIN_CONFIDENCE` (`0.4`), `default_oracle_config()` (0.7, 4 candidati, 5 s), `aggressive_oracle_config()` (0.4, 16 candidati, 30 s) |
| Tipi di risposta | `OracleCandidate { proof_term, confidence, justification }`, `OracleResponse { candidates, goal, elapsed_ms }` |
| `OracleOutcome` | `Verified(OracleCandidate)` \| `NoCandidateVerified(OracleResponse)` \| `Timeout` \| `Unavailable` \| `BelowConfidenceThreshold` |
| Helper di filtraggio | `has_viable_candidate(&response, &config) -> Bool`, `filter_by_confidence(response, min_confidence) -> List<OracleCandidate>`, `candidate_count_above(&response, min_confidence) -> Int` |

---

## Stato di conformità {#conformance-status}

| Sottomodulo | Stato | Suite di conformità e ambito |
|---|---|---|
| `core.meta` (`mod.vr`) | **regression-only** | [core-tests/meta/mod](https://github.com/verum-lang/verum/tree/main/core-tests/meta/mod) — varianti `MetaError`, costanti dei limiti predefiniti, `VERSION_INFO` |
| `core.meta.attribute` | **partial** | [core-tests/meta/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/meta/attribute) — `Attribute`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.quote` | **partial** | [core-tests/meta/quote](https://github.com/verum-lang/verum/tree/main/core-tests/meta/quote) — `QuoteBuilder`, `GroupBuilder`, builder di comodo |
| `core.meta.span` | **partial** | [core-tests/meta/span](https://github.com/verum-lang/verum/tree/main/core-tests/meta/span) — `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.token` | **partial** | [core-tests/meta/token](https://github.com/verum-lang/verum/tree/main/core-tests/meta/token) — `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `Keyword`, `Literal`, `LexError` |
| `core.meta.contexts` | **partial** | [core-tests/meta/contexts](https://github.com/verum-lang/verum/tree/main/core-tests/meta/contexts) — tipi di dati ed enum per diagnostica/ricerca (i dispatcher dei contesti sono forniti dal compilatore) |
| `core.meta.reflection` | **regression-only** | [core-tests/meta/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/meta/reflection) — enum dei dati di reflection, `OwnershipInfo`, `FieldOffset` |
| `core.meta.diakrisis_attrs` | **partial** | [core-tests/meta/diakrisis_attrs](https://github.com/verum-lang/verum/tree/main/core-tests/meta/diakrisis_attrs) — tutti e cinque i parser degli attributi consultivi e percorsi di rifiuto |
| `core.meta.framework_hygiene` | **partial** | [core-tests/meta/framework_hygiene](https://github.com/verum-lang/verum/tree/main/core-tests/meta/framework_hygiene) — regole R1–R3 ed esecutore in batch |
| `core.meta.tactic` | **regression-only** | [core-tests/meta/tactic](https://github.com/verum-lang/verum/tree/main/core-tests/meta/tactic) — costruttori `MetaTerm`, β-cancellazione e normalizzazione |
| `core.meta.oracle` | **partial** | [core-tests/meta/oracle](https://github.com/verum-lang/verum/tree/main/core-tests/meta/oracle) — `OracleConfig`, `OracleOutcome` e filtri di confidenza |

## Voci correlate {#see-also}

- **[Linguaggio → panoramica sulla metaprogrammazione](/it/docs/language/meta/overview)** — guida utente a `meta fn` e alla valutazione a tempo di compilazione.
- **[Linguaggio → quote e igiene](/it/docs/language/meta/quote-and-hygiene)** — semantica dell'igiene e pattern di quotation.
- **[Linguaggio → staging](/it/docs/language/meta/staging)** — metaprogrammazione a stadi di livello N e coerenza degli stadi.
- **[Linguaggio → attributi](/it/docs/language/attributes)** — attributi `@` integrati e valutazione di `@cfg`.
- **[Riferimento → meta-funzioni](/it/docs/reference/meta-functions)** — registro canonico delle meta-funzioni `@name(...)` in posizione di espressione.
- **[Riferimento → tattiche](/it/docs/reference/tactics)** — tattiche registrate indirizzate da `MetaTerm.Custom`.
- **[Stdlib → proof](/it/docs/stdlib/proof)** — bundle con prova incorporata, reflection dei raffinamenti e combinatori di tattiche.
- **[Stdlib → context](/it/docs/stdlib/context)** — contesti di dependency injection a runtime.
