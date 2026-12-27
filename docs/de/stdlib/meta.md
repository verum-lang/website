---
sidebar_position: 1
title: meta
description: "Metaprogrammierung zur Kompilierzeit — Fähigkeitskontexte, Token-Streams, Quasiquotation, Reflexion, Attribute, Spans, Taktik-Metaprogrammierung und Hygiene."
status: partial
status_detail: "Die Interpreter-Konformität deckt die reinen Datenoberflächen in core.meta ab (partial bei attribute, quote, span, token und contexts; regression-only bei mod, reflection, tactic, oracle, diakrisis_attrs und framework_hygiene). Compiler-bereitgestellte Kontext-Dispatcher werden im Kompilierzeit-Meta-Evaluator des Compilers statt in eigenständigen Laufzeitbibliotheken ausgeführt."
locale: "de"
canonicalId: "stdlib/meta"
canonicalSha256: "ced619b67fdbe4a6"
slug: "/de/docs/stdlib/meta"
---

# `core.meta` — Metaprogrammierung zur Kompilierzeit {#core-meta-compile-time-metaprogramming}

`core.meta` ist Verums Standardbibliotheks-Oberfläche für die
Metaprogrammierung zur Kompilierzeit. Es liegt in **Ring 4 (`language-services`)**
der Schichtungsarchitektur der Standardbibliothek (`core/rings.toml`), wird
ausschließlich zur Kompilierzeit ohne jeglichen Laufzeit-Footprint ausgeführt und
funktioniert in allen Laufzeitprofilen identisch — einschließlich
`@cfg(runtime = "embedded")` und `@cfg(runtime = "no_runtime")`.

Verwenden Sie `core.meta`, wenn Sie Codegenerierung zur Kompilierzeit,
`@derive`-Makros, Typ- oder Layout-Introspektion, das Einbetten von Assets zur
Build-Zeit, AST-Transformationen, Kompilierzeit-Diagnosen, N-stufige
Staged-Metaprogrammierung oder Taktik-Metaprogrammierung benötigen. Greifen Sie
zuerst zu gewöhnlichen Generics und Protokollen, wenn parametrischer
Polymorphismus ausreicht; verwenden Sie `core.context` für Dependency Injection
zur Laufzeit.

## Schnellstart {#quick-start}

Inspizieren Sie reine Quellpositionen und Token-Streams, ohne eine Makro-Expansion zur Kompilierzeit zu benötigen:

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

## Architektur und Kontexthierarchie {#architecture-and-context-hierarchy}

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

Meta-Fähigkeiten sind von reiner Berechnung bis hin zu vollständigen
Build-Zeit-Werkzeugen geschichtet:

- **Stufe 0 — Reine Berechnung**: Arithmetik, `Text`, Sammlungen, Kontrollfluss
  und Pattern Matching innerhalb einer `meta fn` erfordern keinen Kontext.
- **Stufe 1 — Typ-Introspektion**: `TypeInfo` inspiziert Felder, Varianten,
  Generics, Protokolle, Speicherlayout, Eigentumssemantik und Methoden.
- **Stufe 2 — Syntax und Hygiene**: `AstAccess`, `Hygiene`, `TokenStream` und
  `quote { ... }` parsen, transformieren, formatieren und erzeugen Verum-Code
  hygienisch.
- **Stufe 3 — Build-Ressourcen und Diagnosen**: `BuildAssets` lädt schreibgeschützte
  Projektdateien; `CompileDiag` gibt Fehler, Warnungen, Hinweise und
  strukturierte Korrekturvorschläge aus.
- **Stufe 4 — Meta-Laufzeit, Staging und Tooling**: `MetaRuntime`, `MacroState`,
  `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`
  und `MetaBench` unterstützen Memoisierung, N-stufiges Staging, Codebase-Suche,
  Schemavalidierung und Kompilierzeit-Profiling.

### Den passenden Meta-Kontext wählen {#choosing-a-meta-context}

| Aufgabe innerhalb einer `meta fn` | Kontext (`core.meta.contexts`) | Typische Operationen |
|---|---|---|
| Struct-Felder, Enum-Varianten oder Speicherlayout inspizieren | `TypeInfo` | `name_of<T>()`, `fields_of<T>()`, `variants_of<T>()` |
| Eingehende Syntax parsen oder traversieren | `AstAccess` | Token-Streams in opake AST-Handles parsen |
| Kollisionsfreie lokale Bezeichner erzeugen | `Hygiene` | `Hygiene.gensym("guard")` |
| Kompilierzeit-Fehler, -Warnungen oder Korrekturhinweise ausgeben | `CompileDiag` | Strukturierte Diagnosen, verankert an `MetaSpan` |
| Build-Zeit-Dateien und Schemata einbetten oder validieren | `BuildAssets`, `Schema`, `ProjectInfo` | Schreibgeschütztes Laden von Assets und Manifest-Abfragen |
| Zustand über gestufte Auswertungen hinweg persistieren | `MacroState`, `StageInfo`, `MetaRuntime` | Memoisierung und Steuerung von N-stufigem Staging |

### Isomorphie mit Laufzeitkontexten {#isomorphism-with-runtime-contexts}

Meta-Kontexte teilen dieselbe `using`-Syntax und algebraische Disziplin wie
Laufzeitkontexte in `core.context`, werden jedoch implizit vom Compiler
bereitgestellt:

| Aspekt | Laufzeitkontexte (`core.context`) | Meta-Kontexte (`core.meta.contexts`) |
|---|---|---|
| Deklaration | `fn f() -> T using [C]` | `meta fn f() -> T using [C]` |
| Bereitstellung | Explizites `provide C = value` | Implizit durch den Compiler bereitgestellt |
| Overhead | Laufzeit-Slot-Lookup (~2–30 ns) | Null Laufzeit-Overhead (Kompilierzeit) |
| Kontextgruppen | `using WebCtx = [A, B]` | `using MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` |
| Negative Schranken | `using [!Database]` | `using [!BuildAssets]` |
| Implizite Reinheit | Opt-in (`pure fn`) | Immer rein (`meta fn` ist implizit rein) |

:::note{title="Mount-Pfade: Dach-Re-Exporte vs. Kontexte"}
`core.meta` re-exportiert Kerndatentypen (`TokenStream`, `Token`, `TokenKind`,
`TokenTree`, `MetaSpan`, `SourceLocation`, `SpanRange`, Reflexions-Records,
`Attribute`, `AttributeArg`, `MetaOutput`, `MetaError`, `MetaResult`,
Diagnose-/Such-/Benchmark-Records sowie `framework_hygiene`-Symbole) direkt
an der Dachwurzel.

Die **14 Fähigkeitskontexte** und **15 `using`-Kontextgruppen** werden **nicht**
an der Dachwurzel re-exportiert. Binden Sie sie explizit aus
`core.meta.contexts` ein:

```verum
mount core.meta.{TokenStream, TypeKind, MetaSpan};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene};
```

Kontextgruppen wie `using MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`
sind in `core.meta.contexts` deklariert; führen Sie die einzelnen Kontexte bei
modulübergreifenden Meta-Funktionen explizit in `mount`- und `using [...]`-Klauseln auf.

Spezialisierte Submodule (`core.meta.quote`, `core.meta.tactic`,
`core.meta.diakrisis_attrs`, `core.meta.oracle`) werden über ihren
qualifizierten Pfad eingebunden.
:::

## Schnellstart: ein `@derive`-Makro schreiben {#quick-start-writing-a-derive-macro}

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

## Modulübersicht {#module-map}

| Modul | Rolle | Zentrale Elemente |
|---|---|---|
| `core.meta` | Dach-Re-Exporte, Ausgaben, Fehler und Standardgrenzwerte | `MetaOutput`, `MetaError`, `MetaResult`, `DEFAULT_RECURSION_LIMIT`, `DEFAULT_ITERATION_LIMIT`, `DEFAULT_MEMORY_LIMIT`, `DEFAULT_TIMEOUT_MS`, `VERSION`, `VERSION_INFO` |
| `core.meta.contexts` | Compiler-bereitgestellte Fähigkeitskontexte, Kontextgruppen und AST-Handles | 14 Kontexte, 15 `using`-Gruppen, `ToTokens`, `MetaExpr`, `Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`, `ParseResult`, `MetaParseError`, `DiagnosticBuilder`, `FormatOptions` |
| `core.meta.token` | Token-Streams, ausbalancierte Token-Bäume und lexikalische Primitive | `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `TokenKind`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | Interna der Quasiquotation und programmatische Syntax-Builder | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `empty`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | Kostenlose Typ- und Layout-Introspektion zur Kompilierzeit | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `PrimitiveType`, `TraitBound`, `LifetimeParam`, `OwnershipInfo`, `FieldOffset`, `MethodResolution` |
| `core.meta.attribute` | Attributmetadaten sowie Parser für `@cfg`, `@derive` und `@repr` | `Attribute`, `AttributeStyle`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo`, `ReprKind` |
| `core.meta.span` | Quelltext-Spans, Hygiene-Orte und Multi-Span-Diagnosen | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan`, `MultiSpanIter` |
| `core.meta.diakrisis_attrs` | Hinweisende Grundlagen-Klassifikationsattribute | `DiakrisisEffectKind` (`EffectKind`), `EffectAttr`, `InfinityLevel`, `InfinityCategoryAttr`, `AutopoieticAttr`, `LudicDesignAttr`, `CutEliminationAttr`, `CUT_ELIMINATION_DEFAULT_BOUND`, `parse_*` |
| `core.meta.framework_hygiene` | Kompilierzeit-Hygieneregeln (R1–R3) für `@framework` und `@enact` | `HygieneSeverity`, `HygieneDiagnostic`, `MetaClassifierTally`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable`, `validate_meta_classifier_uniqueness`, `run_all_hygiene_rules` |
| `core.meta.tactic` | Abstrakte Algebra für Taktik-Metaprogrammierung | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_seq`, `meta_const`, `is_meta_value`, `references_elaborator`, `beta_cancel`, `meta_normalise`, `meta_is_normal` |
| `core.meta.oracle` | Experimentelle Orakel-Oberfläche für Beweisvorschläge | `OracleConfig`, `OracleCandidate`, `OracleResponse`, `OracleOutcome`, `default_oracle_config`, `aggressive_oracle_config`, `has_viable_candidate`, `filter_by_confidence`, `candidate_count_above` |

---

## Fähigkeitskontexte (`core.meta.contexts`) {#capability-contexts-core-meta-contexts}

Alle 14 Kontexte sind mit `@compiler_provided` annotiert. Fordern Sie jeweils
nur den engsten Kontext oder die engste Kontextgruppe an, die eine
Meta-Funktion benötigt, damit Aufrufer und Werkzeuge ihren Build-Zeit-Fußabdruck
auditieren können.

### Kern- und Codegenerierungs-Kontexte {#core-and-code-generation-contexts}

| Kontext | Zweck | Zentrale Operationen |
|---|---|---|
| `BuildAssets` | Schreibgeschütztes, gecachtes Laden von Projekt-Assets (kein `..`-Path-Traversal, keine Schreibzugriffe, kein Netzwerk) | `load(path) -> MetaResult<List<Byte>>`, `load_text(path) -> MetaResult<Text>`, `exists(path) -> Bool`, `list_dir(path) -> MetaResult<List<Text>>`, `metadata(path) -> MetaResult<AssetMetadata>`, `project_root() -> Text`, `asset_dirs() -> List<Text>` |
| `TypeInfo` | Typ-, Protokoll-, Layout-, Eigentums- und Methodenreflexion zur Kompilierzeit | `name_of<T>()`, `simple_name_of<T>()`, `module_of<T>()`, `kind_of<T>()`, `fields_of<T>()`, `variants_of<T>()`, `generics_of<T>()`, `protocols_of<T>()`, `implements<T, P>()`, `associated_types_of<T, P>()`, `attributes_of<T>()`, `has_attribute<T>(name)`, `get_attribute<T>(name)`, `doc_of<T>()`, `is_copy<T>()`, `is_send<T>()`, `is_sync<T>()`, `is_sized<T>()`, `type_id<T>()`, `functions_of<T>()`, `method_of<T>(name)`, `static_functions_of<T>()`, `instance_methods_of<T>()`, `bounds_of<T>()`, `lifetime_params_of<T>()`, `where_clause_of<T>()`, `field_offset<T>(name)`, `memory_layout_of<T>()`, `stride_of<T>()`, `ownership_of<T>()`, `needs_drop<T>()`, `super_types_of<T>()`, `inner_type_of<T>()`, `element_type_of<T>()`, `key_value_types_of<T>()` |
| `AstAccess` | Parsing, Recovery-Parsing, AST-Visitors, Pretty-Printing und Zugriff auf Makro-Eingaben | `parse_expr`, `parse_type`, `parse_item`, `parse_pattern`, `parse_statement`, `parse_block`, `validate`, `call_site`, `def_site`, `mixed_site`, `input`, `attr_args`, `visit_expr`, `visit_type`, `visit_pattern`, `visit_statement`, `visit_item`, `visit_all_exprs`, `parse_expr_recovery`, `parse_type_recovery`, `parse_item_recovery`, `parse_items_recovery`, `pretty_print`, `pretty_print_with`, `pretty_print_expr`, `pretty_print_type`, `span_source`, `span_join`, `spans_overlap` |
| `CompileDiag` | Ausgabe von Compilerfehlern, Warnungen, Hinweisen, Hilfetexten und strukturierten Diagnosen | `emit_error`, `emit_warning`, `emit_note`, `emit_help`, `emit_error_with_code`, `emit_warning_with_code`, `diagnostic() -> DiagnosticBuilder`, `has_errors()`, `error_count()`, `warning_count()` |
| `Hygiene` | Einheitliche Hygiene-Fassade über Span-Orte, eindeutige Symbole und Aufruf-IDs | `gensym(base) -> Text`, `call_site() -> MetaSpan`, `def_site() -> MetaSpan`, `mixed_site() -> MetaSpan`, `invocation_id() -> InvocationId`, `stage_unique_ident(base) -> Text` |

### Laufzeit-, Caching- und Staging-Kontexte {#runtime-caching-and-staging-contexts}

| Kontext | Zweck | Zentrale Operationen |
|---|---|---|
| `MetaRuntime` | Crate-/Modul-Identität, Laufzeitprofil, Ressourcengrenzen, `Verum.toml`-Konfiguration und Build-Umgebung | `crate_name()`, `module_path()`, `crate_version() -> (Int, Int, Int)`, `runtime_config() -> Text`, `compiler_version() -> (Int, Int, Int)`, `recursion_limit()`, `iteration_limit()`, `memory_limit()`, `timeout_ms()`, `config_get`, `config_get_int`, `config_get_bool`, `config_get_array`, `env(key)`, `is_ci()` |
| `MacroState` | Kompilierungsbezogenes Caching, Memoisierung, Aufrufzähler und inkrementelle Abhängigkeitsregistrierung | `cache_get<T>`, `cache_set<T>`, `cache_has`, `cache_remove`, `cache_clear`, `memo<T>`, `memo_typed<K, V>`, `invocation_count()`, `invocation_id() -> UInt64`, `current_macro_name()`, `call_depth()`, `depend_on_file(path)`, `depend_on_type<T>()`, `depend_on_env(var)`, `cache_keys()`, `cache_stats() -> CacheStats` |
| `StageInfo` | Abfragen für N-stufige Staged-Metaprogrammierung, Kohärenzvalidierung, Stufengrenzen und Generierungsverfolgung | `current_stage() -> UInt32`, `max_stage() -> UInt32`, `is_runtime()`, `is_compile_time()`, `is_max_stage()`, `is_valid_stage`, `is_valid_transition`, `quote_target_stage()`, `stage_unique_ident(base)`, `quote_depth()`, `function_stage(path)`, `functions_at_stage(level)`, `is_staged_enabled()`, `stage_config(key)`, `stage_iteration_limit()`, `stage_recursion_limit()`, `stage_memory_limit()`, `stage_timeout_ms()`, `can_generate(target)`, `generation_chain() -> List<StageRecord>`, `trace_marker(label) -> TraceMarker`, `stage_trace_markers()`, `generation_origin()`, `generation_source_function()` |

### Analyse-, Tooling- und Validierungskontexte {#analysis-tooling-and-validation-contexts}

| Kontext | Zweck | Zentrale Operationen |
|---|---|---|
| `CodeSearch` | Codebase-weite Suche nach Funktionen, Typen, Verwendungen, AST-Mustern und Modulgraphen | `find_functions_with_attr`, `find_functions_by_pattern`, `find_functions_in_module`, `find_functions_by_return_type`, `find_types_implementing`, `find_types_with_attr`, `find_types_by_pattern`, `find_types_in_module`, `find_function_usages`, `find_type_usages`, `find_const_usages`, `find_pattern`, `find_string_literal`, `all_modules`, `module_public_items`, `module_dependencies`, `module_dependents` |
| `ProjectInfo` | Paketmetadaten, Abhängigkeiten, Cargo-artige Features, Target-Triple/Arch/Endianness und Build-Pfade | `package_name`, `package_version`, `package_authors`, `package_description`, `package_license`, `package_repository`, `dependencies`, `dev_dependencies`, `has_dependency`, `dependency_version`, `enabled_features`, `is_feature_enabled`, `default_features`, `target_triple`, `target_os`, `target_arch`, `is_debug`, `is_release`, `opt_level`, `target_pointer_width`, `target_endian`, `target_has_feature`, `project_root`, `source_dir`, `output_dir`, `manifest_path` |
| `SourceMap` | Verfolgen generierter Scopes und Rückabbildung generierter Spans auf Quell-Spans | `enter_generated(name)`, `exit_generated()`, `current_scope()`, `scope_path()`, `map_span_to_generator`, `map_span_to_source`, `get_source_span`, `synthetic_span(message)`, `add_line_directive(file, line)`, `get_mappings() -> List<SpanMapping>` |
| `Schema` | Strukturelle Validierung generierter `TokenStream`-Ausgaben gegen deklarative Schemata | `function_schema() -> FunctionSchemaBuilder`, `type_schema() -> TypeSchemaBuilder`, `expr_schema() -> ExprSchemaBuilder`, `module_schema() -> ModuleSchemaBuilder`, `validate(code, schema)`, `validate_and_fix(code, schema)`, `is_function`, `is_type`, `is_expression`, `is_statement`, `is_item` |
| `DepGraph` | Modulabhängigkeitsabfragen, Zykluserkennung, topologische/Kompilierreihenfolge und SCCs | `dependencies_of`, `transitive_dependencies`, `dependents_of`, `transitive_dependents`, `find_cycles`, `in_cycle_with`, `topological_order`, `compilation_order`, `depth`, `strongly_connected_components`, `leaf_modules`, `root_modules` |
| `MetaBench` | Zeitmessung zur Kompilierzeit, Speicherverfolgung und Zähler (berichtet über `--bench-meta`) | `start(name) -> BenchTimer`, `now_ns() -> UInt64`, `report`, `report_with_context`, `memory_usage`, `peak_memory`, `report_memory`, `count`, `count_by`, `get_count`, `all_results() -> List<BenchResult>`, `stats(name) -> Maybe<BenchStats>` |

### Stufenkohärenz-Regel {#stage-coherence-rule}

In der N-stufigen Staged-Metaprogrammierung ist Stufe `0` Laufzeitcode, Stufe `1`
eine gewöhnliche `meta fn` und Stufe `N` als `meta(N) fn` deklariert. Jeder
`quote { ... }`-Block senkt die Stufe um **genau eins**:

```text
Stage 3 ──► quote { } ──► Stage 2 ──► quote { } ──► Stage 1 ──► quote { } ──► Stage 0
```

Der Compiler weist ungültige Stufenebenen (`E1001`), den Aufruf einer Funktion
höherer Stufe aus einer niedrigeren Stufe (`E1002`), Stufenabweichungen bei
`quote` (`E1003`), die Rückgabe von Laufzeitwerten über Stufengrenzen hinweg
(`E1004`) und zirkuläre Stufenabhängigkeiten (`E1005`) zurück.

### Unterstützende AST- und Hilfstypen {#supporting-ast-and-utility-types}

`core.meta.contexts` definiert außerdem compiler-opake AST-Handles (`MetaExpr`,
`Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`), Träger für das
Recovery-Parsing (`ParseResult<T>`, `MetaParseError` — an der Wurzel als
`ParseError` re-exportiert), Formatierungsoptionen (`FormatOptions` mit
`default()` / `compact()` und `BraceStyle.{SameLine, NextLine, Adaptive}`),
strukturierte Diagnosen (`DiagnosticBuilder`,
`DiagnosticSeverity.{Error, Warning, Note, Help}`, `SpanLabel`, `Suggestion`,
`SuggestionKind.{Note, Help, Fix}`) sowie Such-, Schema-, Staging- und
Benchmark-Records (`AssetMetadata`, `CacheStats`, `StageRecord`, `TraceMarker`,
`InvocationId`, `FunctionSearchResult`, `TypeSearchResult`, `UsageInfo`,
`UsageContext`, `PatternMatch`, `ItemInfo`, `ItemKind`, `DependencyInfo`,
`SpanMapping`, `CodeSchema`, `SchemaError`,
`SchemaErrorSeverity.{Error, Warning, Info}`, `BenchTimer`, `BenchResult`,
`BenchStats`).

---

## Kontextgruppen (`core.meta.contexts`) {#context-groups-core-meta-contexts}

Alle 15 `using`-Gruppen sind in `core.meta.contexts` definiert:

| Gruppe | Enthaltene Kontexte | Typische Verwendung |
|---|---|---|
| `MetaCore` | `TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene` | Alltägliche hygienische Makros und Codegenerierung |
| `MetaFull` | Alle 14 Meta-Kontexte | Umfassende Meta-Programme (sparsam verwenden) |
| `MetaTypes` | `TypeInfo` | Reine Typ-Introspektion mit minimaler Autorität |
| `MetaSafe` | `TypeInfo`, `AstAccess`, `CompileDiag` | Reine Syntaxtransformationen ohne I/O oder Caching |
| `MetaNoIO` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MetaRuntime`, `MacroState`, `StageInfo`, `ProjectInfo`, `Hygiene` | Reichhaltige Kompilierzeitlogik garantiert ohne Datei-I/O (`!BuildAssets`) |
| `MetaDerive` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | `@derive`-Makros mit Memoisierung und Hygiene |
| `MetaAttr` | `BuildAssets`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Attributmakros, die auch Projektdateien lesen |
| `MetaStaged` | `StageInfo`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Mehrstufige `meta(N) fn`-Codegeneratoren |
| `MetaAnalysis` | `CodeSearch`, `TypeInfo`, `AstAccess`, `CompileDiag` | Registry-Generierung und musterbasierte Codebase-Analyse |
| `MetaProject` | `ProjectInfo`, `TypeInfo`, `AstAccess`, `CompileDiag` | Target- oder feature-bedingte Codegenerierung |
| `MetaSourced` | `SourceMap`, `TypeInfo`, `AstAccess`, `CompileDiag` | Codegeneratoren, die präzise Generator-zu-Quelle-Span-Karten ausgeben |
| `MetaValidated` | `Schema`, `TypeInfo`, `AstAccess`, `CompileDiag` | Codegeneratoren, die erzeugte Token gegen Schemata validieren |
| `MetaDeps` | `DepGraph`, `ProjectInfo`, `CompileDiag` | Architektur- und Zyklusprüfungen beim Build |
| `MetaProfiled` | `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag` | Instrumentierte Makros, die mit `--bench-meta` profiliert werden |
| `MetaTooling` | `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState` | Vollständige Analyse-, Validierungs- und Profiling-Suite |

---

## Token-Streams (`core.meta.token`) {#token-streams-core-meta-token}

`TokenStream` repräsentiert ausbalancierten Quellcode als Folge von
`TokenTree`-Knoten zuzüglich eines umschließenden `MetaSpan`. Es implementiert
`Clone`, `Add` (Stream-Konkatenation über `+`), `Debug` und `Display`.

### Kerntypen {#core-types}

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // Gruppierung ohne sichtbare Zeichen

public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint         // unmittelbar gefolgt von einem weiteren Interpunktions-Token (z. B. `->`, `&&`)
    | Alone;        // vom nächsten Token getrennt

public type Literal is
    | Int { public value: Int, public suffix: Maybe<Text> }
    | Float { public value: Float64, public suffix: Maybe<Text> }
    | String { public value: Text, public kind: StringKind }   // Normal | Format | Raw | RawFormat
    | Char(Char)
    | Bool(Bool)
    | ByteString(Bytes);
```

### API von `TokenStream`, `Token` und `TokenGroup` {#tokenstream-token-and-tokengroup-api}

| Typ | Konstruktoren & Methoden |
|---|---|
| `TokenStream` | `empty()`, `from_token(t)`, `from_tree(tree)`, `from_trees(trees)`, `from_str(src) -> Result<Self, LexError>` (Intrinsic), `ident(name)`, `literal(lit)`, `punct(ch, spacing)` |
| `TokenStream`-Inspektion | `is_empty()`, `len()`, `span() -> MetaSpan`, `first() -> Maybe<&TokenTree>`, `last() -> Maybe<&TokenTree>`, `trees() -> &List<TokenTree>`, `trees_mut()`, `into_trees()`, `to_trees()`, `flatten() -> List<Token>` |
| `TokenStream`-Bearbeitung | `append(other)`, `prepend(other)`, `push(tree)`, `insert(idx, tree)`, `remove(idx) -> (Self, Maybe<TokenTree>)`, `take(n)`, `skip(n)`, `split_at(idx) -> (Self, Self)`, `wrap(delimiter)`, `map(f)`, `filter(pred)`, `filter_map(f)`, `with_span(span)` |
| `TokenTree` | `span()`, `set_span(span)`, `is_token()`, `is_group()`, `as_token() -> Maybe<&Token>`, `as_group() -> Maybe<&TokenGroup>`, `flatten() -> List<Token>` |
| `TokenGroup` | `new(delimiter, tokens)`, `delimiter()`, `tokens() -> &TokenStream`, `tokens_mut()`, `into_tokens()` |
| `Delimiter` | `open() -> Maybe<Char>`, `close() -> Maybe<Char>` |
| `Token` | `ident(name)`, `ident_spanned(name, span)`, `keyword(kw)`, `literal(val)`, `punct(ch, spacing)`, `is_ident()`, `as_ident()`, `is_keyword()`, `as_keyword()`, `is_literal()`, `as_literal()`, `is_punct()`, `as_punct()`, `with_span(span)` |
| `Keyword` | `from_name(name: &Text) -> Maybe<Keyword>` (unterstützt die reservierten Kern-Schlüsselwörter `let`, `fn`, `is` sowie kontextuelle Schlüsselwörter wie `type`, `implement`, `protocol`, `using`, `provide`, `context`, `mount`, `meta`, `pure`, `async`, `await`) |
| `Literal` | `int(v)`, `float(v)`, `string(s)`, `format_string(s)`, `raw_string(s)`, `char(c)`, `bool(b)`, `as_int()`, `as_float()`, `as_string()` |
| `LexError` | `LexError { message: Text, span: MetaSpan }`, `LexError.new(message, span)` (implementiert `Display`, `Debug`, `PartialEq`, `Eq` nach Nachricht) |

### Beispiel: Tokens einwickeln und inspizieren {#example-wrapping-and-inspecting-tokens}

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

## Quasiquotation und Syntax-Builder (`core.meta.quote`) {#quasi-quotation-and-syntax-builders-core-meta-quote}

### Interpolationssyntax von `quote { ... }` {#quote-interpolation-syntax}

Der Parser parst `quote { ... }` direkt in `ExprKind::Quote`, und der Meta-Evaluator expandiert Splices während der Auswertung zur Kompilierzeit in einen `TokenStream`. Beachten Sie, dass das Splicen eines `Text`-Werts ein String-Literal-Token erzeugt; verpacken Sie Bezeichnernamen mit `Token.ident(...)`, wenn Sie sie an Typ- oder Feldnamenspositionen einfügen.

| Syntax | Bedeutung | Beispiel |
|---|---|---|
| `$ident` | Variable aus dem Gültigkeitsbereich interpolieren | `let $name = 0;` |
| `${expr}` | Meta-Ausdruck auswerten und seine Tokens einfügen | `fn ${fn_name}() -> Int { ${value} }` |
| `$[for x in iter { ... }]` | Zitierte Tokens über einen Iterator wiederholen | `$[for f in fields { let n = Token.ident(f.name); self.$n, }]` |
| `$$` / `$$$` | Mehrstufiges Splicing für umschließende Quote-Ebenen (`N-2`, `N-3`) | `quote { quote { $$outer_expr } }` |

### `ToTokens`-Protokoll {#totokens-protocol}

In `core.meta.contexts` definiert, markiert `ToTokens` Typen, die sich zur
Kompilierzeit in einen `TokenStream` umwandeln lassen:

```verum
public type ToTokens is protocol {
    meta fn to_tokens(&self) -> TokenStream using AstAccess;
};
```

Eingebaute Implementierungen existieren für `MetaExpr`, `core.meta.contexts.Type`,
`Item`, `Pattern` und `TokenStream`.

### `QuoteBuilder`, `GroupBuilder` und Helfer {#quotebuilder-groupbuilder-and-helpers}

Wenn die Syntaxstruktur dynamisch bestimmt wird, stellt `core.meta.quote` eine
flüssige Builder-API und freie Hilfsfunktionen bereit:

| Element | Operationen |
|---|---|
| `QuoteBuilder`-Konstruktoren | `new()`, `new_spanned(span)`, `with_span(span)`, `build() -> TokenStream` |
| `QuoteBuilder`-Tokens & -Literale | `ident(name)`, `keyword(kw)`, `punct(ch)`, `punct_joint(ch)`, `operator(op)`, `int_lit(v)`, `float_lit(v)`, `string_lit(v)`, `char_lit(v)`, `bool_lit(v)` |
| `QuoteBuilder`-Gruppen | `paren_open()`, `brace_open()`, `bracket_open()` (liefern `GroupBuilder`), `paren(ts)`, `brace(ts)`, `bracket(ts)`, `group(delim, ts)` |
| `QuoteBuilder`-Splicing & -Vorlagen | `splice(ts)`, `interpolate<T: ToTokens>(v)` (nutzt `AstAccess`), `join<T: ToTokens>(items, sep)` (nutzt `AstAccess`), `let_binding(name, val)`, `function(name, params, ret, body)`, `type_def(name, def)`, `impl_block(proto, ty, body)` |
| `GroupBuilder` | `ident(name)`, `punct(ch)`, `keyword(kw)`, `splice(ts)`, `close() -> QuoteBuilder` |
| Freie Funktionen | `empty()`, `ident(name)`, `string(val)`, `int(val)`, `join_with(streams, sep)`, `parens(ts)`, `braces(ts)`, `brackets(ts)` |

### Beispiel: eine Record-Definition dynamisch aufbauen {#example-building-a-record-definition-dynamically}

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

## Reflexion zur Kompilierzeit (`core.meta.reflection`) {#compile-time-reflection-core-meta-reflection}

`core.meta.reflection` definiert die von `TypeInfo` zurückgegebenen
Metadaten-Records. Alle Reflexion wird zur Kompilierzeit ohne Laufzeitkosten
aufgelöst.

### `TypeKind` {#typekind}

`TypeKind` besitzt 17 Varianten: `Struct`, `Enum`, `Newtype`, `Unit`, `Protocol`,
`Tuple`, `Array`, `Slice`, `Reference`, `Pointer`, `Function`, `TypeParam`,
`Associated`, `Primitive`, `Never`, `Infer` und `Unknown`. Helfer:
`is_compound()` (`Struct`, `Enum`, `Tuple`), `is_reference()` (`Reference`,
`Pointer`), `is_primitive()` und `name() -> Text`.

### Metadaten-Records der Reflexion {#reflection-metadata-records}

| Typ | Zentrale Felder & Methoden |
|---|---|
| `FieldInfo` | `name`, `index`, `type_name`, `type_kind`, `visibility`, `is_mutable`, `attributes`, `doc`, `span`; Methoden `has_attribute`, `get_attribute`, `is_public`, `is_private`, `is_tuple_field`, `accessor() -> Text` |
| `VariantInfo` | `name`, `index`, `kind: VariantKind` (`Unit`, `Tuple`, `Struct`), `fields`, `attributes`, `doc`, `span`; Methoden `has_attribute`, `get_attribute`, `is_unit`, `is_tuple`, `is_struct`, `pattern()`, `wildcard_pattern()` |
| `GenericParam` | `name`, `index`, `kind: GenericParamKind` (`Type`, `Lifetime`, `Const`), `bounds`, `default`, `span`; Methoden `has_bound`, `is_constrained`, `has_default`, `declaration()` |
| `ProtocolInfo` | `name`, `path`, `generics`, `super_protocols`, `associated_types: List<AssociatedTypeInfo>`, `required_methods`, `provided_methods`, `attributes`, `doc`, `span`; Methoden `is_marker`, `all_methods`, `has_associated_type`, `get_associated_type` |
| `FunctionInfo` | `name`, `path`, `generics`, `params: List<ParamInfo>`, `return_type`, `return_kind`, `is_async`, `is_const`, `is_unsafe`, `is_pure`, `is_meta`, `contexts`, `attributes`, `doc`, `visibility`, `span`; Methoden `self_param`, `is_method`, `is_static`, `non_self_params`, `requires_context`, `signature()` |
| `ParamInfo` | `name`, `index`, `type_name`, `type_kind`, `is_mut`, `is_self_param`, `self_kind: Maybe<SelfKind>` (`Value`, `Ref`, `RefMut`), `default`, `attributes`, `span`; Methoden `is_self`, `declaration()` |
| `Visibility` | `Public`, `Private`, `Crate`, `Super`, `In(Text)`; Methoden `is_public()`, `keyword() -> Maybe<Text>` |
| `PrimitiveType` | `Bool`, `Char`, `Int8`, `Int16`, `Int32`, `Int64`, `Int`, `UInt8`, `UInt16`, `UInt32`, `UInt64`, `ISize`, `USize`, `Float32`, `Float64`, `Text`, `Unit`; Methoden `name()`, `size()`, `is_numeric()`, `is_signed()`, `is_unsigned()`, `is_float()` |
| `TraitBound` | `protocol_name`, `protocol_path`, `type_args`, `associated_types`, `is_negative`, `is_maybe`, `span`; Methoden `syntax()`, `is_marker()`, `implies_copy()` |
| `LifetimeParam` | `name`, `index`, `bounds`, `is_static`, `is_anonymous`, `span`; Methoden `syntax()`, `declaration()`, `has_bounds()` |
| `OwnershipInfo` | `is_copy`, `is_clone`, `is_send`, `is_sync`, `has_drop`, `needs_drop`, `is_unpin`, `has_interior_mutability`, `blocking_fields`; Methoden `is_trivially_copyable()`, `is_thread_safe()`, `requires_cleanup()`, `non_copy_reason()` |
| `FieldOffset` | `name`, `offset`, `size`, `align`, `padding_before`; Methoden `end()`, `has_padding()` |
| `MethodResolution` | `function: FunctionInfo`, `source: MethodSource` (`Inherent`, `Protocol`, `Derived`, `Generated`), `providing_protocol: Maybe<Text>`, `is_default_impl: Bool` |

### Beispiel: Padding und Eigentümerschaft zur Kompilierzeit prüfen {#example-auditing-padding-and-ownership-at-compile-time}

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

## Attribute und `@cfg`-Prädikate (`core.meta.attribute`) {#attributes-and-cfg-predicates-core-meta-attribute}

`Attribute` repräsentiert jede `@name`-, `@name = value`- oder `@name(args...)`-Annotation
an einem Item, Feld, einer Variante, einem Parameter oder einem Modul.

| Typ | Varianten / zentrale Methoden |
|---|---|
| `Attribute` | Konstruktoren `simple(name)`, `with_value(name, value)`, `with_args(name, args)`; Accessors `name()`, `span()`, `with_span(span)`, `is_simple()`, `has_args()`, `arg_count()`, `has_arg(name)`, `first_arg()`, `get_arg(index)`, `get_named_arg(name)`, `positional_args()`, `named_args()`, `as_string()`, `as_int()`, `as_bool()`, `as_ident_list()`, `as_key_values()`, `into_key_values()`; Prüfungen `is_cfg()`, `is_derive()`, `is_repr()`, `is_inline()`, `is_deprecated()`, `is_doc()`, `is_builtin()` |
| `AttributeStyle` | `Word`, `Value`, `Call` |
| `AttributeArg` | `positional(value)`, `named(name, value)`, `is_named()`, `has_name(&name)`, `as_string()`, `as_int()`, `as_bool()`, `as_ident()` |
| `MetaAttributeValue` | `Ident(Text)`, `String(Text)`, `Int(Int)`, `Float(Float64)`, `Bool(Bool)`, `Nested(List<AttributeArg>)`, `Eq { left: Text, right: Heap<MetaAttributeValue> }`, `Tokens(TokenStream)`; Konstruktoren `ident`, `string`, `int`, `bool`; Prüfungen `is_ident`, `as_ident`, `as_string` |
| `CfgPredicate` | `Simple(Text)`, `KeyValue { key: Text, value: Text }`, `All(List<CfgPredicate>)`, `Any(List<CfgPredicate>)`, `Not(Heap<CfgPredicate>)`; Methoden `from_attribute(&Attribute) -> Maybe<CfgPredicate>`, `as_key_value() -> Maybe<(Text, Text)>`, `evaluate() -> Bool` (Intrinsic) |
| `DeriveInfo` | `derives: List<Text>`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<DeriveInfo>`, `derives(name: Text) -> Bool` |
| `ReprInfo` / `ReprKind` | `kind: ReprKind` (`Verum`, `C`, `Transparent`, `Int(Text)`), `align: Maybe<Int>`, `packed: Bool`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<ReprInfo>` |

### Konfigurationsprädikat lesen {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` akzeptiert ein `cfg`-Attribut
mit einem Argument. Ein positionaler Bezeichner repräsentiert ein Flag. Eine
benannte Zeichenkette repräsentiert einen Schlüssel und seinen Wert. Für
`@cfg(target_os = "linux")` gibt der Aufruf von `as_key_value()` auf dem
geparsten Prädikat `Maybe.Some` mit dem Paar `("target_os", "linux")` zurück.
Die Felder bleiben privat. Flags und zusammengesetzte Prädikate geben über
diesen Accessor `Maybe.None` zurück.

Bei der programmatischen Konstruktion von Metadaten verwenden Sie
`AttributeArg.named` mit `MetaAttributeValue.string` für eine benannte
Bedingung. Ein benannter Bezeichner kann nicht als Ersatz für eine Zeichenkette
dienen. Ein fehlerhaftes Kindelement macht den gesamten `all`-, `any`- oder
`not`-Ausdruck ungültig. Der Metadaten-Reader akzeptiert höchstens **128
Prädikatsknoten** entlang eines Pfades einschließlich der Wurzel.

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

## Quelltext-Spans und -Positionen (`core.meta.span`) {#source-spans-and-locations-core-meta-span}

Quelltext-Spans heißen in `core.meta` durchgehend `MetaSpan` (abgegrenzt von
Tracing-Spans in `core.tracing`). Jeder `MetaSpan` trägt eine opake Quell-ID,
eine Hygiene-Kontext-ID sowie
`SpanFlags { is_expansion, is_synthetic, is_hidden }`.

| Typ | Konstruktoren & Methoden |
|---|---|
| `MetaSpan` | Hygiene-Orte (Compiler-Intrinsics): `call_site()`, `def_site()`, `mixed_site()`, `synthetic()`; Inspektion: `location() -> Maybe<SourceLocation>`, `start() -> Int`, `end() -> Int`, `len() -> Int`, `is_empty()`, `is_expansion()`, `is_synthetic()`, `source_text() -> Maybe<Text>`; Transformationen: `join(other)`, `subspan(start, end) -> Maybe<MetaSpan>`, `resolved_at_call_site()`, `resolved_at_def_site()`; Prädikate: `overlaps(&other)`, `contains(&other)`, `contains_offset(offset)`; Protokolle: `Clone`, `PartialEq`, `Eq`, `Ord`, `Debug` |
| `SourceLocation` | `SourceLocation { file: Text, line: Int, column: Int, offset: Int }`; `new(file, line, column, offset)`, `display() -> Text` (`"file:line:column"`); `Debug`, `PartialEq`, `Eq` |
| `SpanRange` | `SpanRange { start: MetaSpan, end: MetaSpan }`; `new(start, end)`, `single(span)`, `to_span()`, `start_location()`, `end_location()`, `contains(&span)` |
| `MultiSpan` | `empty()`, `from_span(span)`, `with_primary(span)`, `with_span(span, label)`, `is_empty()`, `primary_span()`, `iter() -> MultiSpanIter` (implementiert `IntoIterator` und liefert `(MetaSpan, Maybe<Text>)` mit dem primären Span zuerst) |

- Verwenden Sie `call_site()` für benutzerseitige Diagnosen und generierten
  Code, der im Gültigkeitsbereich des Aufrufers aufgelöst werden soll.
- Verwenden Sie `def_site()` für interne Hilfsbindungen, die nicht mit
  Bezeichnern des Aufrufers kollidieren dürfen.
- Verwenden Sie `mixed_site()`, wenn eine Bindung makrointerne Namen von
  `def_site()` auflösen soll, während Diagnosen an `call_site()` gemeldet werden.

---

## Ausgaben, Fehler und Ressourcengrenzen (`core.meta`) {#outputs-errors-and-resource-limits-core-meta}

### `MetaOutput`-Protokoll {#metaoutput-protocol}

Typen, die `MetaOutput` implementieren, können von `meta fn`-Einstiegspunkten
zurückgegeben werden:

```verum
public type MetaOutput is protocol {
    meta fn emit(&self) using AstAccess;
};
```

Eingebaute Compiler-Ausgaben sind `TokenStream` (gibt Code aus), `()`
(Meta-Funktionen nur für Diagnosen oder Seiteneffekte) und `Result<T, E>` mit
`T: MetaOutput`.

### `MetaError` und `MetaResult<T>` {#metaerror-and-metaresult}

`public type MetaResult<T> is Result<T, MetaError>;` transportiert strukturierte
Kompilierzeitfehler über alle 13 `MetaError`-Varianten hinweg. Der Aufruf von
`err.message() -> Text` formatiert eine menschenlesbare Diagnosezeichenkette.

| Variante | Felder | Bedeutung |
|---|---|---|
| `AssetNotFound` | `{ path: Text }` | Angeforderter `BuildAssets`-Pfad existiert nicht |
| `AssetReadError` | `{ path: Text, reason: Text }` | Asset konnte nicht gelesen oder als UTF-8 dekodiert werden |
| `SyntaxError` | `{ message: Text, span: MetaSpan }` | Syntaxfehler bei der AST-Manipulation |
| `ParseFailed` | `(List<ParseError>)` | Der Recovery-Parser hat einen oder mehrere Parse-Fehler gesammelt |
| `TypeError` | `{ expected: Text, found: Text }` | Typabweichung bei Reflexion oder Meta-Auswertung |
| `RecursionLimit` | `{ depth: Int, limit: Int }` | Der Meta-Aufrufstapel hat das konfigurierte Rekursionslimit überschritten |
| `IterationLimit` | `{ count: Int, limit: Int }` | Eine Meta-Schleife hat das konfigurierte Iterationsbudget überschritten |
| `MemoryLimit` | `{ used: Int, limit: Int }` | Der Meta-Evaluator hat sein Speicherbudget überschritten |
| `Timeout` | `{ elapsed_ms: Int, limit_ms: Int }` | Die Meta-Ausführung hat ihr Zeitlimit überschritten |
| `InvalidOperation` | `{ operation: Text, reason: Text }` | Operation wird im aktiven Kontext nicht unterstützt |
| `CacheError` | `{ key: Text, reason: Text }` | Cache-Serialisierungs- oder Lookup-Fehler in `MacroState` |
| `MethodNotFound` | `{ type_name: Text, method_name: Text }` | Reflektives Nachschlagen einer Methode fehlgeschlagen |
| `Other` | `{ message: Text }` | Nicht klassifizierter Meta-Fehler |

### Standard-Ressourcengrenzen und Versionskonstanten {#default-resource-limits-and-version-constants}

| Konstante | Typ | Standardwert |
|---|---|---|
| `DEFAULT_RECURSION_LIMIT` | `Int` | `256` |
| `DEFAULT_ITERATION_LIMIT` | `Int` | `1_000_000` |
| `DEFAULT_MEMORY_LIMIT` | `Int` | `67_108_864` (64 MiB) |
| `DEFAULT_TIMEOUT_MS` | `Int` | `30_000` (30 Sekunden) |
| `VERSION` | `&Text` | `"0.1.0"` |
| `VERSION_INFO` | `(Int, Int, Int)` | `(0, 1, 0)` |

---

## Spezialisierte Meta-Submodule {#specialized-meta-submodules}

### Hinweisende Grundlagen-Klassifikationsattribute (`core.meta.diakrisis_attrs`) {#advisory-foundational-attributes-core-meta-diakrisisattrs}

Dieses Modul parst fünf hinweisende Attribute über gewöhnliche Verum-Funktionen,
ohne die Kerngrammatik zu erweitern. Jede `parse_*`-Funktion validiert ein
`&Attribute` und gibt `Maybe<T>` bei einem Treffer oder `Maybe.None` bei
fehlerhafter Eingabe zurück.

:::note{title="Hinweisende Klassifikatoren vs. Computation Properties"}
Verum verfolgt Seiteneffekte zur Kompilierzeit über **Computational Properties**
(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) — Verum hat keine algebraischen
Effekte. Das von `core.meta.diakrisis_attrs` geparste Attribut `@effect(<kind>)`
ist ein hinweisender Grundlagen-Klassifikator (Kleisli-Kategorie-Metadaten),
der das Compiler-Dispatching nicht verändert.
:::

| Attributsyntax | Parser & Rückgabetyp | Akzeptierte Argumente |
|---|---|---|
| `@effect(<kind>)` | `parse_effect_attr(&Attribute) -> Maybe<EffectAttr>` | Ein positionaler Bezeichner, groß-/kleinschreibungsunabhängig geparst durch `DiakrisisEffectKind.from_ident` (Alias `EffectKind`): `pure`, `io`, `state`, `async`, `exception` (`exn`), `nondet` (`non_det`), `quantum` |
| `@infinity_category(<level>)` | `parse_infinity_category(&Attribute) -> Maybe<InfinityCategoryAttr>` | Ein positionales Argument, das `InfinityLevel` erzeugt: nicht-negative Ganzzahl `Finite(n)`, `omega` (`Omega`) oder `omega_omega` (`OmegaOmega`) |
| `@autopoietic(epsilon = "...", depth = N)` | `parse_autopoietic(&Attribute) -> Maybe<AutopoieticAttr>` | Reihenfolgeunabhängige benannte Argumente: `epsilon` (Zeichenkette) und `depth` (nicht-negatives `Int`) |
| `@ludic_design` | `parse_ludic_design(&Attribute) -> Maybe<LudicDesignAttr>` | Null Argumente |
| `@cut_elimination` / `@cut_elimination(N)` / `@cut_elimination(bound = N)` | `parse_cut_elimination(&Attribute) -> Maybe<CutEliminationAttr>` | Null Argumente (Standardwert `CUT_ELIMINATION_DEFAULT_BOUND = 1000`), ein positionales nicht-negatives `Int` oder benannt `bound = <int>` |

### Framework- und Enactment-Hygiene (`core.meta.framework_hygiene`) {#framework-and-enactment-hygiene-core-meta-frameworkhygiene}

Setzt strukturelle Hygieneregeln für `@framework(...)`- und
`@enact(epsilon = "...")`-Deklarationen durch. Re-exportiert unter `core.meta.*`.

| Regel | Funktion | Schweregrad | Richtlinie |
|---|---|---|---|
| **R1** | `validate_foundation_neutral_name(decl_name, decl_span)` (`name_has_brand_prefix`) | `Warning` | Lehnt öffentliche Axiomnamen ab, die mit Korpus-Markenpräfixen beginnen (`diakrisis_`, `actic_`, `msfs_`, `uhm_`, `noesis_`, ohne Berücksichtigung der Groß-/Kleinschreibung); Korpuszitate gehören in `@framework(...)` |
| **R2** | `validate_epsilon_canonicalisable(epsilon_text, decl_span)` | `Warning` | Akzeptiert Primitivnamen (`ε_*`, `epsilon_*`) oder Ordinalzeichenketten aus Ziffern, `+`, `ω`, `Ω`, `·`, `²` ohne führende/abschließende/benachbarte Operatoren und nur alleinstehendes `Ω` |
| **R3** | `validate_meta_classifier_uniqueness(tally, span)` | `Error` | Lässt höchstens einen Meta-Klassifikator-Kandidaten in einem `MetaClassifierTally` (`meta_classifier_tally_new()`) zu; zwei oder mehr lösen einen Fehler aus |

Stapel-Einstiegspunkt: `run_all_hygiene_rules(declarations, epsilon_uses, meta_classifier_tally, tally_span) -> List<HygieneDiagnostic>`. Unterstützende Typen:
`HygieneSeverity.{Info, Warning, Error}`, `severity_as_text`, `HygieneDiagnostic`, `hygiene_diagnostic`.

### Taktik-Metaprogrammierung (`core.meta.tactic`) {#tactic-metaprogramming-core-meta-tactic}

Im Unterschied zu `core.meta.quote` (das auf AST-Token-Streams des Compilers
arbeitet) definiert `core.meta.tactic` eine abstrakte Term-Algebra `MetaTerm`
für die Metaprogrammierung, um Taktik-Kombinatoren als Verum-Daten zu
modellieren und zu normalisieren:

```verum
public type MetaTerm is
    | Quote  { public payload: Text }
    | Splice { public inner: Heap<MetaTerm> }
    | Reflect { public goal_name: Text }
    | Custom { public name: Text, public arg: Heap<MetaTerm> }
    | Seq    { public first: Heap<MetaTerm>, public second: Heap<MetaTerm> }
    | Const  { public payload: Text };
```

| Kategorie | Funktionen |
|---|---|
| Smart-Konstruktoren | `meta_quote(payload)`, `meta_splice(inner)`, `meta_reflect(goal_name)`, `meta_custom(name, arg)`, `meta_seq(first, second)`, `meta_const(payload)` |
| Prädikate | `is_meta_value(t)` (`true` für `Quote` und `Const`), `references_elaborator(t, name)`, `meta_is_normal(t)` |
| Normalisierung | `beta_cancel(t)` (`splice(quote(e)) -> quote(e)` am Kopf), `meta_normalise(t)` (idempotente Bottom-up-β-Kürzung und `Seq`-Eliminierung, wenn `first` auf einen Wert reduziert) |

Das Dispatching externer `Custom`-Elaboratoren und das Caching von `Reflect`-Zielen
erfolgen im Kern des Analysators und bleiben in diesem reinen Oberflächenmodul
unausgewertet.

### Experimentelles Beweis-Orakel (`core.meta.oracle`) {#experimental-proof-oracle-core-meta-oracle}

:::caution{title="Experimentell — nicht vertrauenswürdiger Kandidatengenerator"}
`core.meta.oracle` ist experimentell und über ein Feature-Flag gesteuert. Dem
externen Orakel wird **niemals vertraut**: Jeder vorgeschlagene Beweisterm-Kandidat
muss vor seiner Annahme die Verum-Typprüfung und die SMT-Verifikationspipeline
bestehen.
:::

| Element | Beschreibung |
|---|---|
| `OracleConfig` | `{ min_confidence: Float{>= 0.0, <= 1.0}, max_candidates: Int{>= 1, <= 16}, timeout_ms: Int{>= 100, <= 60_000}, model: Text }` |
| Voreinstellungen & Konstanten | `DEFAULT_MIN_CONFIDENCE` (`0.7`), `AGGRESSIVE_MIN_CONFIDENCE` (`0.4`), `default_oracle_config()` (0.7, 4 Kandidaten, 5 s), `aggressive_oracle_config()` (0.4, 16 Kandidaten, 30 s) |
| Antworttypen | `OracleCandidate { proof_term, confidence, justification }`, `OracleResponse { candidates, goal, elapsed_ms }` |
| `OracleOutcome` | `Verified(OracleCandidate)` \| `NoCandidateVerified(OracleResponse)` \| `Timeout` \| `Unavailable` \| `BelowConfidenceThreshold` |
| Filter-Helfer | `has_viable_candidate(&response, &config) -> Bool`, `filter_by_confidence(response, min_confidence) -> List<OracleCandidate>`, `candidate_count_above(&response, min_confidence) -> Int` |

---

## Konformitätsstatus {#conformance-status}

| Submodul | Status | Konformitätssuite & Umfang |
|---|---|---|
| `core.meta` (`mod.vr`) | **regression-only** | [core-tests/meta/mod](https://github.com/verum-lang/verum/tree/main/core-tests/meta/mod) — `MetaError`-Varianten, Standard-Grenzwertkonstanten, `VERSION_INFO` |
| `core.meta.attribute` | **partial** | [core-tests/meta/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/meta/attribute) — `Attribute`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.quote` | **partial** | [core-tests/meta/quote](https://github.com/verum-lang/verum/tree/main/core-tests/meta/quote) — `QuoteBuilder`, `GroupBuilder`, Komfort-Builder |
| `core.meta.span` | **partial** | [core-tests/meta/span](https://github.com/verum-lang/verum/tree/main/core-tests/meta/span) — `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.token` | **partial** | [core-tests/meta/token](https://github.com/verum-lang/verum/tree/main/core-tests/meta/token) — `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `Keyword`, `Literal`, `LexError` |
| `core.meta.contexts` | **partial** | [core-tests/meta/contexts](https://github.com/verum-lang/verum/tree/main/core-tests/meta/contexts) — Datentypen und Diagnose-/Such-Enums (Kontext-Dispatcher werden vom Compiler bereitgestellt) |
| `core.meta.reflection` | **regression-only** | [core-tests/meta/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/meta/reflection) — Reflexionsdaten-Enums, `OwnershipInfo`, `FieldOffset` |
| `core.meta.diakrisis_attrs` | **regression-only** | [core-tests/meta/diakrisis_attrs](https://github.com/verum-lang/verum/tree/main/core-tests/meta/diakrisis_attrs) — alle fünf hinweisenden Attribut-Parser und Ablehnungspfade |
| `core.meta.framework_hygiene` | **regression-only** | [core-tests/meta/framework_hygiene](https://github.com/verum-lang/verum/tree/main/core-tests/meta/framework_hygiene) — Regeln R1–R3 und Stapel-Runner |
| `core.meta.tactic` | **regression-only** | [core-tests/meta/tactic](https://github.com/verum-lang/verum/tree/main/core-tests/meta/tactic) — `MetaTerm`-Konstruktoren, β-Kürzung und Normalisierung |
| `core.meta.oracle` | **regression-only** | [core-tests/meta/oracle](https://github.com/verum-lang/verum/tree/main/core-tests/meta/oracle) — `OracleConfig`, `OracleOutcome` und Konfidenzfilter |

## Siehe auch {#see-also}

- **[Sprache → Metaprogrammierung-Überblick](/de/docs/language/meta/overview)** — Benutzerhandbuch für `meta fn` und die Auswertung zur Kompilierzeit.
- **[Sprache → Quote und Hygiene](/de/docs/language/meta/quote-and-hygiene)** — Hygiene-Semantik und Quoting-Muster.
- **[Sprache → Staging](/de/docs/language/meta/staging)** — N-stufige Staged-Metaprogrammierung und Stufenkohärenz.
- **[Sprache → Attribute](/de/docs/language/attributes)** — Eingebaute `@`-Attribute und `@cfg`-Auswertung.
- **[Referenz → Meta-Funktionen](/de/docs/reference/meta-functions)** — Kanonisches Verzeichnis der `@name(...)`-Meta-Funktionen in Ausdrucksposition.
- **[Referenz → Taktiken](/de/docs/reference/tactics)** — Registrierte Taktiken, auf die `MetaTerm.Custom` abzielt.
- **[Stdlib → proof](/de/docs/stdlib/proof)** — Beweistragende Bündel, Verfeinerungsreflexion und Taktik-Kombinatoren.
- **[Stdlib → context](/de/docs/stdlib/context)** — Kontexte für Dependency Injection zur Laufzeit.
