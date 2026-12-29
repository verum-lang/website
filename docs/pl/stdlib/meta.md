---
sidebar_position: 1
title: meta
description: "Metaprogramowanie w czasie kompilacji — konteksty uprawnień, strumienie tokenów, quasi-cytowanie, refleksja, atrybuty, rozpiętości źródłowe, metaprogramowanie taktyk oraz higiena."
status: partial
status_detail: "Zgodność w interpreterze pokrywa czyste powierzchnie danych w całym core.meta: attribute, quote, span, token, contexts, diakrisis_attrs, framework_hygiene i oracle mają pokrycie częściowe (partial); mod, reflection i tactic pozostają na poziomie regression-only. Dyspozytory kontekstów dostarczanych przez kompilator działają wewnątrz ewaluatora meta czasu kompilacji zamiast samodzielnych bibliotek uruchomieniowych."
locale: "pl"
canonicalId: "stdlib/meta"
canonicalSha256: "e474742de503bf43"
slug: "/pl/docs/stdlib/meta"
---

# `core.meta` — metaprogramowanie w czasie kompilacji {#core-meta-compile-time-metaprogramming}

`core.meta` to powierzchnia biblioteki standardowej języka Verum służąca do
metaprogramowania w czasie kompilacji. Znajduje się w **Ring 4 (`language-services`)**
architektury warstwowej biblioteki standardowej (`core/rings.toml`), wykonuje się
wyłącznie w czasie kompilacji z zerowym śladem w czasie wykonania i działa
identycznie we wszystkich profilach uruchomieniowych — w tym przy
`@cfg(runtime = "embedded")` oraz `@cfg(runtime = "no_runtime")`.

Sięgaj po `core.meta`, gdy potrzebujesz generowania kodu w czasie kompilacji,
makr `@derive`, introspekcji typów lub układu pamięci, osadzania zasobów podczas
budowania, transformacji AST, diagnostyki czasu kompilacji, wielopoziomowego
(N-poziomowego) metaprogramowania etapowego lub metaprogramowania taktyk.
Najpierw wybieraj zwykłe typy generyczne i protokoły, gdy wystarcza polimorfizm
parametryczny; do wstrzykiwania zależności w czasie wykonania użyj `core.context`.

## Szybki start {#quick-start}

Sprawdzaj czyste lokalizacje źródłowe i strumienie tokenów bez potrzeby rozwijania makr w czasie kompilacji:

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

## Architektura i hierarchia kontekstów {#architecture-and-context-hierarchy}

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

Uprawnienia meta są uwarstwione od czystych obliczeń po pełne narzędzia czasu budowania:

- **Poziom 0 — Czyste obliczenia**: arytmetyka, `Text`, kolekcje, sterowanie przepływem
  oraz dopasowywanie wzorców wewnątrz `meta fn` nie wymagają żadnego kontekstu.
- **Poziom 1 — Introspekcja typów**: `TypeInfo` bada pola, warianty, parametry
  generyczne, protokoły, układ pamięci, semantykę własności oraz metody.
- **Poziom 2 — Składnia i higiena**: `AstAccess`, `Hygiene`, `TokenStream` oraz
  `quote { ... }` parsują, przekształcają, formatują i higienicznie emitują kod Verum.
- **Poziom 3 — Zasoby budowania i diagnostyka**: `BuildAssets` wczytuje pliki projektu
  tylko do odczytu; `CompileDiag` emituje błędy, ostrzeżenia, uwagi i ustrukturyzowane
  sugestie poprawek.
- **Poziom 4 — Środowisko meta, etapowanie i narzędzia**: `MetaRuntime`, `MacroState`,
  `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph` oraz
  `MetaBench` obsługują memoizację, N-poziomowe etapowanie, przeszukiwanie bazy kodu,
  walidację schematów oraz profilowanie czasu kompilacji.

### Wybór kontekstu meta {#choosing-a-meta-context}

| Zadanie wewnątrz `meta fn` | Kontekst (`core.meta.contexts`) | Typowe operacje |
|---|---|---|
| Inspekcja pól struktury, wariantów wyliczenia lub układu | `TypeInfo` | `name_of<T>()`, `fields_of<T>()`, `variants_of<T>()` |
| Parsowanie lub przechodzenie napływającej składni | `AstAccess` | Parsowanie strumieni tokenów do nieprzezroczystych uchwytów AST |
| Generowanie niekolizyjnych identyfikatorów lokalnych | `Hygiene` | `Hygiene.gensym("guard")` |
| Emitowanie błędów, ostrzeżeń lub podpowiedzi poprawek czasu kompilacji | `CompileDiag` | Strukturalna diagnostyka zakotwiczona w `MetaSpan` |
| Osadzanie lub walidacja plików i schematów czasu budowania | `BuildAssets`, `Schema`, `ProjectInfo` | Wczytywanie zasobów tylko do odczytu i zapytania o manifest |
| Utrwalanie stanu między etapowanymi ewaluacjami | `MacroState`, `StageInfo`, `MetaRuntime` | Memoizacja i kontrola N-poziomowego etapowania |

### Izomorfizm z kontekstami czasu wykonania {#isomorphism-with-runtime-contexts}

Konteksty meta dzielą tę samą składnię `using` oraz dyscyplinę algebraiczną co
konteksty czasu wykonania w `core.context`, ale są dostarczane niejawnie przez kompilator:

| Aspekt | Konteksty czasu wykonania (`core.context`) | Konteksty meta (`core.meta.contexts`) |
|---|---|---|
| Deklaracja | `fn f() -> T using [C]` | `meta fn f() -> T using [C]` |
| Dostawca | Jawne `provide C = value` | Dostarczane niejawnie przez kompilator |
| Narzut | Wyszukiwanie slotu w czasie wykonania (~2–30 ns) | Zerowy narzut w czasie wykonania (czas kompilacji) |
| Grupy kontekstów | `using WebCtx = [A, B]` | `using MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` |
| Ograniczenia negatywne | `using [!Database]` | `using [!BuildAssets]` |
| Niejawna czystość | Opcjonalna (`pure fn`) | Zawsze czysta (`meta fn` jest niejawnie czysta) |

:::note{title="Ścieżki importu: reeksporty parasolowe a konteksty"}
`core.meta` reeksportuje podstawowe typy danych (`TokenStream`, `Token`, `TokenKind`,
`TokenTree`, `MetaSpan`, `SourceLocation`, `SpanRange`, rekordy refleksji,
`Attribute`, `AttributeArg`, `MetaOutput`, `MetaError`, `MetaResult`,
rekordy diagnostyczne/wyszukiwania/benchmarków oraz symbole `framework_hygiene`)
bezpośrednio w głównym module parasola.

**14 kontekstów uprawnień** oraz **15 grup kontekstów `using`** **nie** są
reeksportowane w głównym module parasola. Montuj je jawnie z `core.meta.contexts`:

```verum
mount core.meta.{TokenStream, TypeKind, MetaSpan};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene};
```

Grupy kontekstów takie jak `using MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`
są zadeklarowane w `core.meta.contexts`; podczas pisania meta-funkcji między
modułami wymieniaj ich konteksty składowe jawnie w klauzulach `mount` oraz `using [...]`.

Wyspecjalizowane podmoduły (`core.meta.quote`, `core.meta.tactic`,
`core.meta.diakrisis_attrs`, `core.meta.oracle`) montuje się przez pełną ścieżkę kwalifikowaną.
:::

## Szybki start: pisanie makra `@derive` {#quick-start-writing-a-derive-macro}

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

## Mapa modułów {#module-map}

| Moduł | Rola | Kluczowe elementy |
|---|---|---|
| `core.meta` | Reeksporty parasolowe, wyjścia, błędy i domyślne limity | `MetaOutput`, `MetaError`, `MetaResult`, `DEFAULT_RECURSION_LIMIT`, `DEFAULT_ITERATION_LIMIT`, `DEFAULT_MEMORY_LIMIT`, `DEFAULT_TIMEOUT_MS`, `VERSION`, `VERSION_INFO` |
| `core.meta.contexts` | Konteksty uprawnień dostarczane przez kompilator, grupy kontekstów oraz uchwyty AST | 14 kontekstów, 15 grup `using`, `ToTokens`, `MetaExpr`, `Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`, `ParseResult`, `MetaParseError`, `DiagnosticBuilder`, `FormatOptions` |
| `core.meta.token` | Strumienie tokenów, zrównoważone drzewa tokenów i prymitywy leksykalne | `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `TokenKind`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | Mechanizmy quasi-cytowania i programowi budowniczowie składni | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `empty`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | Beznarzutowa introspekcja typów i układu pamięci w czasie kompilacji | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `PrimitiveType`, `TraitBound`, `LifetimeParam`, `OwnershipInfo`, `FieldOffset`, `MethodResolution` |
| `core.meta.attribute` | Metadane atrybutów i parsery `@cfg` / `@derive` / `@repr` | `Attribute`, `AttributeStyle`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo`, `ReprKind` |
| `core.meta.span` | Rozpiętości źródłowe, miejsca higieny i diagnostyka wielorozpiętościowa | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan`, `MultiSpanIter` |
| `core.meta.diakrisis_attrs` | Doradcze atrybuty klasyfikacji fundamentalnej | `DiakrisisEffectKind` (`EffectKind`), `EffectAttr`, `InfinityLevel`, `InfinityCategoryAttr`, `AutopoieticAttr`, `LudicDesignAttr`, `CutEliminationAttr`, `CUT_ELIMINATION_DEFAULT_BOUND`, `parse_*` |
| `core.meta.framework_hygiene` | Reguły higieny czasu kompilacji (R1–R3) dla `@framework` i `@enact` | `HygieneSeverity`, `HygieneDiagnostic`, `MetaClassifierTally`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable`, `validate_meta_classifier_uniqueness`, `run_all_hygiene_rules` |
| `core.meta.tactic` | Abstrakcyjna algebra metaprogramowania taktyk | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_seq`, `meta_const`, `is_meta_value`, `references_elaborator`, `beta_cancel`, `meta_normalise`, `meta_is_normal` |
| `core.meta.oracle` | Eksperymentalny interfejs wyroczni sugestii dowodowych | `OracleConfig`, `OracleCandidate`, `OracleResponse`, `OracleOutcome`, `default_oracle_config`, `aggressive_oracle_config`, `has_viable_candidate`, `filter_by_confidence`, `candidate_count_above` |

---

## Konteksty uprawnień (`core.meta.contexts`) {#capability-contexts-core-meta-contexts}

Wszystkie 14 kontekstów jest oznaczonych atrybutem `@compiler_provided`. Żądaj
wyłącznie najwęższego kontekstu lub grupy kontekstów wymaganej przez funkcję meta,
aby wywołujący i narzędzia mogły audytować jej ślad w czasie budowania.

### Konteksty podstawowe i generowania kodu {#core-and-code-generation-contexts}

| Kontekst | Przeznaczenie | Kluczowe operacje |
|---|---|---|
| `BuildAssets` | Wczytywanie zasobów projektu tylko do odczytu z pamięcią podręczną (bez przechodzenia `..`, bez zapisu, bez sieci) | `load(path) -> MetaResult<List<Byte>>`, `load_text(path) -> MetaResult<Text>`, `exists(path) -> Bool`, `list_dir(path) -> MetaResult<List<Text>>`, `metadata(path) -> MetaResult<AssetMetadata>`, `project_root() -> Text`, `asset_dirs() -> List<Text>` |
| `TypeInfo` | Refleksja czasu kompilacji dla typów, protokołów, układu pamięci, własności i metod | `name_of<T>()`, `simple_name_of<T>()`, `module_of<T>()`, `kind_of<T>()`, `fields_of<T>()`, `variants_of<T>()`, `generics_of<T>()`, `protocols_of<T>()`, `implements<T, P>()`, `associated_types_of<T, P>()`, `attributes_of<T>()`, `has_attribute<T>(name)`, `get_attribute<T>(name)`, `doc_of<T>()`, `is_copy<T>()`, `is_send<T>()`, `is_sync<T>()`, `is_sized<T>()`, `type_id<T>()`, `functions_of<T>()`, `method_of<T>(name)`, `static_functions_of<T>()`, `instance_methods_of<T>()`, `bounds_of<T>()`, `lifetime_params_of<T>()`, `where_clause_of<T>()`, `field_offset<T>(name)`, `memory_layout_of<T>()`, `stride_of<T>()`, `ownership_of<T>()`, `needs_drop<T>()`, `super_types_of<T>()`, `inner_type_of<T>()`, `element_type_of<T>()`, `key_value_types_of<T>()` |
| `AstAccess` | Parsowanie, parsowanie z odzyskiwaniem, wizytatory AST, ładne wypisywanie i dostęp do wejścia makra | `parse_expr`, `parse_type`, `parse_item`, `parse_pattern`, `parse_statement`, `parse_block`, `validate`, `call_site`, `def_site`, `mixed_site`, `input`, `attr_args`, `visit_expr`, `visit_type`, `visit_pattern`, `visit_statement`, `visit_item`, `visit_all_exprs`, `parse_expr_recovery`, `parse_type_recovery`, `parse_item_recovery`, `parse_items_recovery`, `pretty_print`, `pretty_print_with`, `pretty_print_expr`, `pretty_print_type`, `span_source`, `span_join`, `spans_overlap` |
| `CompileDiag` | Emitowanie błędów kompilatora, ostrzeżeń, uwag, komunikatów pomocy oraz ustrukturyzowanej diagnostyki | `emit_error`, `emit_warning`, `emit_note`, `emit_help`, `emit_error_with_code`, `emit_warning_with_code`, `diagnostic() -> DiagnosticBuilder`, `has_errors()`, `error_count()`, `warning_count()` |
| `Hygiene` | Ujednolicona fasada higieny dla miejsc rozpiętości, unikalnych symboli i identyfikatorów wywołań | `gensym(base) -> Text`, `call_site() -> MetaSpan`, `def_site() -> MetaSpan`, `mixed_site() -> MetaSpan`, `invocation_id() -> InvocationId`, `stage_unique_ident(base) -> Text` |

### Konteksty uruchomieniowe, pamięci podręcznej i etapowania {#runtime-caching-and-staging-contexts}

| Kontekst | Przeznaczenie | Kluczowe operacje |
|---|---|---|
| `MetaRuntime` | Tożsamość coga/modułu, profil uruchomieniowy, limity zasobów, konfiguracja `Verum.toml` i środowisko budowania | `crate_name()`, `module_path()`, `crate_version() -> (Int, Int, Int)`, `runtime_config() -> Text`, `compiler_version() -> (Int, Int, Int)`, `recursion_limit()`, `iteration_limit()`, `memory_limit()`, `timeout_ms()`, `config_get`, `config_get_int`, `config_get_bool`, `config_get_array`, `env(key)`, `is_ci()` |
| `MacroState` | Buforowanie w ramach kompilacji, memoizacja, liczniki wywołań oraz rejestracja zależności przyrostowych | `cache_get<T>`, `cache_set<T>`, `cache_has`, `cache_remove`, `cache_clear`, `memo<T>`, `memo_typed<K, V>`, `invocation_count()`, `invocation_id() -> UInt64`, `current_macro_name()`, `call_depth()`, `depend_on_file(path)`, `depend_on_type<T>()`, `depend_on_env(var)`, `cache_keys()`, `cache_stats() -> CacheStats` |
| `StageInfo` | Zapytania N-poziomowego metaprogramowania etapowego, walidacja spójności, limity etapów i śledzenie generowania | `current_stage() -> UInt32`, `max_stage() -> UInt32`, `is_runtime()`, `is_compile_time()`, `is_max_stage()`, `is_valid_stage`, `is_valid_transition`, `quote_target_stage()`, `stage_unique_ident(base)`, `quote_depth()`, `function_stage(path)`, `functions_at_stage(level)`, `is_staged_enabled()`, `stage_config(key)`, `stage_iteration_limit()`, `stage_recursion_limit()`, `stage_memory_limit()`, `stage_timeout_ms()`, `can_generate(target)`, `generation_chain() -> List<StageRecord>`, `trace_marker(label) -> TraceMarker`, `stage_trace_markers()`, `generation_origin()`, `generation_source_function()` |

### Konteksty analizy, narzędzi i walidacji {#analysis-tooling-and-validation-contexts}

| Kontekst | Przeznaczenie | Kluczowe operacje |
|---|---|---|
| `CodeSearch` | Przeszukiwanie całej bazy kodu pod kątem funkcji, typów, użyć, wzorców AST i grafów modułów | `find_functions_with_attr`, `find_functions_by_pattern`, `find_functions_in_module`, `find_functions_by_return_type`, `find_types_implementing`, `find_types_with_attr`, `find_types_by_pattern`, `find_types_in_module`, `find_function_usages`, `find_type_usages`, `find_const_usages`, `find_pattern`, `find_string_literal`, `all_modules`, `module_public_items`, `module_dependencies`, `module_dependents` |
| `ProjectInfo` | Metadane pakietu, zależności, flagi funkcji w stylu Cargo, triple/architektura/kolejność bajtów celu i ścieżki budowania | `package_name`, `package_version`, `package_authors`, `package_description`, `package_license`, `package_repository`, `dependencies`, `dev_dependencies`, `has_dependency`, `dependency_version`, `enabled_features`, `is_feature_enabled`, `default_features`, `target_triple`, `target_os`, `target_arch`, `is_debug`, `is_release`, `opt_level`, `target_pointer_width`, `target_endian`, `target_has_feature`, `project_root`, `source_dir`, `output_dir`, `manifest_path` |
| `SourceMap` | Śledzenie wygenerowanych zakresów oraz mapowanie wygenerowanych rozpiętości z powrotem na rozpiętości źródłowe | `enter_generated(name)`, `exit_generated()`, `current_scope()`, `scope_path()`, `map_span_to_generator`, `map_span_to_source`, `get_source_span`, `synthetic_span(message)`, `add_line_directive(file, line)`, `get_mappings() -> List<SpanMapping>` |
| `Schema` | Strukturalna walidacja wyemitowanych strumieni `TokenStream` względem deklaratywnych schematów | `function_schema() -> FunctionSchemaBuilder`, `type_schema() -> TypeSchemaBuilder`, `expr_schema() -> ExprSchemaBuilder`, `module_schema() -> ModuleSchemaBuilder`, `validate(code, schema)`, `validate_and_fix(code, schema)`, `is_function`, `is_type`, `is_expression`, `is_statement`, `is_item` |
| `DepGraph` | Zapytania o zależności modułów, wykrywanie cykli, porządek topologiczny/kompilacji oraz SCC | `dependencies_of`, `transitive_dependencies`, `dependents_of`, `transitive_dependents`, `find_cycles`, `in_cycle_with`, `topological_order`, `compilation_order`, `depth`, `strongly_connected_components`, `leaf_modules`, `root_modules` |
| `MetaBench` | Pomiary czasu kompilacji, śledzenie zużycia pamięci i liczniki (raportowane przez `--bench-meta`) | `start(name) -> BenchTimer`, `now_ns() -> UInt64`, `report`, `report_with_context`, `memory_usage`, `peak_memory`, `report_memory`, `count`, `count_by`, `get_count`, `all_results() -> List<BenchResult>`, `stats(name) -> Maybe<BenchStats>` |

### Reguła spójności etapów {#stage-coherence-rule}

W N-poziomowym metaprogramowaniu etapowym Etap `0` to kod czasu wykonania,
Etap `1` to standardowa funkcja `meta fn`, a Etap `N` deklaruje się jako
`meta(N) fn`. Każdy blok `quote { ... }` obniża etap o **dokładnie jeden**:

```text
Stage 3 ──► quote { } ──► Stage 2 ──► quote { } ──► Stage 1 ──► quote { } ──► Stage 0
```

Kompilator odrzuca nieprawidłowe poziomy etapów (`E1001`), wywołania funkcji
wyższego etapu z niższego etapu (`E1002`), niezgodności etapu cytowania (`E1003`),
zwracanie wartości czasu wykonania ponad granicami etapów (`E1004`) oraz cykliczne
zależności etapowe (`E1005`).

### Pomocnicze typy AST i narzędziowe {#supporting-ast-and-utility-types}

`core.meta.contexts` definiuje również nieprzezroczyste dla użytkownika uchwyty AST
kompilatora (`MetaExpr`, `Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`),
nośniki parsowania z odzyskiwaniem (`ParseResult<T>`, `MetaParseError` — reeksportowany
jako `ParseError` w korzeniu modułu), opcje formatowania (`FormatOptions` z `default()` /
`compact()` oraz `BraceStyle.{SameLine, NextLine, Adaptive}`), ustrukturyzowaną
diagnostykę (`DiagnosticBuilder`, `DiagnosticSeverity.{Error, Warning, Note, Help}`,
`SpanLabel`, `Suggestion`, `SuggestionKind.{Note, Help, Fix}`), a także rekordy
wyszukiwania, schematów, etapowania i benchmarków (`AssetMetadata`, `CacheStats`,
`StageRecord`, `TraceMarker`, `InvocationId`, `FunctionSearchResult`,
`TypeSearchResult`, `UsageInfo`, `UsageContext`, `PatternMatch`, `ItemInfo`,
`ItemKind`, `DependencyInfo`, `SpanMapping`, `CodeSchema`, `SchemaError`,
`SchemaErrorSeverity.{Error, Warning, Info}`, `BenchTimer`, `BenchResult`,
`BenchStats`).

---

## Grupy kontekstów (`core.meta.contexts`) {#context-groups-core-meta-contexts}

Wszystkie 15 grup `using` jest zdefiniowanych w `core.meta.contexts`:

| Grupa | Zawarte konteksty | Typowe zastosowanie |
|---|---|---|
| `MetaCore` | `TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene` | Codzienne higieniczne makra i generowanie kodu |
| `MetaFull` | Wszystkie 14 kontekstów meta | Rozbudowane metaprogramy (używać oszczędnie) |
| `MetaTypes` | `TypeInfo` | Czysta introspekcja typów o minimalnych uprawnieniach |
| `MetaSafe` | `TypeInfo`, `AstAccess`, `CompileDiag` | Czyste transformacje składni bez I/O ani buforowania |
| `MetaNoIO` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MetaRuntime`, `MacroState`, `StageInfo`, `ProjectInfo`, `Hygiene` | Bogata logika czasu kompilacji z gwarancją braku I/O plikowego (`!BuildAssets`) |
| `MetaDerive` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Makra `@derive` z memoizacją i higieną |
| `MetaAttr` | `BuildAssets`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Makra atrybutowe wczytujące również pliki projektu |
| `MetaStaged` | `StageInfo`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Wieloetapowe generatory kodu `meta(N) fn` |
| `MetaAnalysis` | `CodeSearch`, `TypeInfo`, `AstAccess`, `CompileDiag` | Generowanie rejestrów i analiza bazy kodu oparta na wzorcach |
| `MetaProject` | `ProjectInfo`, `TypeInfo`, `AstAccess`, `CompileDiag` | Generowanie kodu warunkowane celem lub flagami funkcji |
| `MetaSourced` | `SourceMap`, `TypeInfo`, `AstAccess`, `CompileDiag` | Generatory kodu emitujące precyzyjne mapy rozpiętości generator-źródło |
| `MetaValidated` | `Schema`, `TypeInfo`, `AstAccess`, `CompileDiag` | Generatory kodu walidujące wyemitowane tokeny względem schematów |
| `MetaDeps` | `DepGraph`, `ProjectInfo`, `CompileDiag` | Kontrole architektury i wykrywanie cykli w czasie budowania |
| `MetaProfiled` | `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag` | Instrumentowane makra profilowane za pomocą `--bench-meta` |
| `MetaTooling` | `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState` | Pełny zestaw analizy, walidacji i profilowania |

---

## Strumienie tokenów (`core.meta.token`) {#token-streams-core-meta-token}

`TokenStream` reprezentuje zrównoważony kod źródłowy jako sekwencję węzłów
`TokenTree` wraz z pokrywającą je rozpiętością `MetaSpan`. Implementuje
`Clone`, `Add` (konkatenacja strumieni przez `+`), `Debug` oraz `Display`.

### Typy podstawowe {#core-types}

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // grupowanie bez widocznych znaków

public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint         // bezpośrednio poprzedza kolejny token interpunkcyjny (np. `->`, `&&`)
    | Alone;        // oddzielony od następnego tokenu

public type Literal is
    | Int { public value: Int, public suffix: Maybe<Text> }
    | Float { public value: Float64, public suffix: Maybe<Text> }
    | String { public value: Text, public kind: StringKind }   // Normal | Format | Raw | RawFormat
    | Char(Char)
    | Bool(Bool)
    | ByteString(Bytes);
```

### API `TokenStream`, `Token` i `TokenGroup` {#tokenstream-token-and-tokengroup-api}

| Typ | Konstruktory i metody |
|---|---|
| `TokenStream` | `empty()`, `from_token(t)`, `from_tree(tree)`, `from_trees(trees)`, `from_str(src) -> Result<Self, LexError>` (operacja wbudowana), `ident(name)`, `literal(lit)`, `punct(ch, spacing)` |
| Inspekcja `TokenStream` | `is_empty()`, `len()`, `span() -> MetaSpan`, `first() -> Maybe<&TokenTree>`, `last() -> Maybe<&TokenTree>`, `trees() -> &List<TokenTree>`, `trees_mut()`, `into_trees()`, `to_trees()`, `flatten() -> List<Token>` |
| Edycja `TokenStream` | `append(other)`, `prepend(other)`, `push(tree)`, `insert(idx, tree)`, `remove(idx) -> (Self, Maybe<TokenTree>)`, `take(n)`, `skip(n)`, `split_at(idx) -> (Self, Self)`, `wrap(delimiter)`, `map(f)`, `filter(pred)`, `filter_map(f)`, `with_span(span)` |
| `TokenTree` | `span()`, `set_span(span)`, `is_token()`, `is_group()`, `as_token() -> Maybe<&Token>`, `as_group() -> Maybe<&TokenGroup>`, `flatten() -> List<Token>` |
| `TokenGroup` | `new(delimiter, tokens)`, `delimiter()`, `tokens() -> &TokenStream`, `tokens_mut()`, `into_tokens()` |
| `Delimiter` | `open() -> Maybe<Char>`, `close() -> Maybe<Char>` |
| `Token` | `ident(name)`, `ident_spanned(name, span)`, `keyword(kw)`, `literal(val)`, `punct(ch, spacing)`, `is_ident()`, `as_ident()`, `is_keyword()`, `as_keyword()`, `is_literal()`, `as_literal()`, `is_punct()`, `as_punct()`, `with_span(span)` |
| `Keyword` | `from_name(name: &Text) -> Maybe<Keyword>` (obsługuje główne słowa zastrzeżone `let`, `fn`, `is` oraz słowa kontekstowe, takie jak `type`, `implement`, `protocol`, `using`, `provide`, `context`, `mount`, `meta`, `pure`, `async`, `await`) |
| `Literal` | `int(v)`, `float(v)`, `string(s)`, `format_string(s)`, `raw_string(s)`, `char(c)`, `bool(b)`, `as_int()`, `as_float()`, `as_string()` |
| `LexError` | `LexError { message: Text, span: MetaSpan }`, `LexError.new(message, span)` (implementuje `Display`, `Debug`, `PartialEq`, `Eq` po treści komunikatu) |

### Przykład: opakowywanie i inspekcja tokenów {#example-wrapping-and-inspecting-tokens}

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

## Quasi-cytowanie i budowniczowie składni (`core.meta.quote`) {#quasi-quotation-and-syntax-builders-core-meta-quote}

### Składnia interpolacji `quote { ... }` {#quote-interpolation-syntax}

Parser parsuje `quote { ... }` bezpośrednio do `ExprKind::Quote`, a ewaluator meta rozwija wplecenia podczas ewaluacji w czasie kompilacji do `TokenStream`. Zwróć uwagę, że wplecenie wartości `Text` emituje token literału napisowego; użyj `Token.ident(...)` na nazwach identyfikatorów przy wplataniu w pozycje nazwy typu lub pola.

| Składnia | Znaczenie | Przykład |
|---|---|---|
| `$ident` | Interpolacja zmiennej w bieżącym zakresie | `let $name = 0;` |
| `${expr}` | Ewaluacja wyrażenia meta i wplecenie jego tokenów | `fn ${fn_name}() -> Int { ${value} }` |
| `$[for x in iter { ... }]` | Powtarzanie cytowanych tokenów po iteratorze | `$[for f in fields { let n = Token.ident(f.name); self.$n, }]` |
| `$$` / `$$$` | Wieloetapowe wplecenie kierowane do otaczających poziomów cytowania (`N-2`, `N-3`) | `quote { quote { $$outer_expr } }` |

### Protokół `ToTokens` {#totokens-protocol}

Zdefiniowany w `core.meta.contexts` protokół `ToTokens` oznacza typy konwertujące się
do `TokenStream` w czasie kompilacji:

```verum
public type ToTokens is protocol {
    meta fn to_tokens(&self) -> TokenStream using AstAccess;
};
```

Wbudowane implementacje istnieją dla `MetaExpr`, `core.meta.contexts.Type`,
`Item`, `Pattern` oraz `TokenStream`.

### `QuoteBuilder`, `GroupBuilder` i funkcje pomocnicze {#quotebuilder-groupbuilder-and-helpers}

Gdy struktura składni jest wyznaczana dynamicznie, `core.meta.quote` udostępnia
płynne API budowniczego oraz wolne funkcje pomocnicze:

| Element | Operacje |
|---|---|
| Konstruktory `QuoteBuilder` | `new()`, `new_spanned(span)`, `with_span(span)`, `build() -> TokenStream` |
| Tokeny i literały `QuoteBuilder` | `ident(name)`, `keyword(kw)`, `punct(ch)`, `punct_joint(ch)`, `operator(op)`, `int_lit(v)`, `float_lit(v)`, `string_lit(v)`, `char_lit(v)`, `bool_lit(v)` |
| Grupy `QuoteBuilder` | `paren_open()`, `brace_open()`, `bracket_open()` (zwracają `GroupBuilder`), `paren(ts)`, `brace(ts)`, `bracket(ts)`, `group(delim, ts)` |
| Wplatanie i szablony `QuoteBuilder` | `splice(ts)`, `interpolate<T: ToTokens>(v)` (używa `AstAccess`), `join<T: ToTokens>(items, sep)` (używa `AstAccess`), `let_binding(name, val)`, `function(name, params, ret, body)`, `type_def(name, def)`, `impl_block(proto, ty, body)` |
| `GroupBuilder` | `ident(name)`, `punct(ch)`, `keyword(kw)`, `splice(ts)`, `close() -> QuoteBuilder` |
| Wolne funkcje | `empty()`, `ident(name)`, `string(val)`, `int(val)`, `join_with(streams, sep)`, `parens(ts)`, `braces(ts)`, `brackets(ts)` |

### Przykład: dynamiczne budowanie definicji rekordu {#example-building-a-record-definition-dynamically}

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

## Refleksja w czasie kompilacji (`core.meta.reflection`) {#compile-time-reflection-core-meta-reflection}

`core.meta.reflection` definiuje rekordy metadanych zwracane przez `TypeInfo`.
Cała refleksja jest rozwiązywana w czasie kompilacji przy zerowym koszcie w czasie wykonania.

### `TypeKind` {#typekind}

`TypeKind` ma 17 wariantów: `Struct`, `Enum`, `Newtype`, `Unit`, `Protocol`,
`Tuple`, `Array`, `Slice`, `Reference`, `Pointer`, `Function`, `TypeParam`,
`Associated`, `Primitive`, `Never`, `Infer` oraz `Unknown`. Metody pomocnicze:
`is_compound()` (`Struct`, `Enum`, `Tuple`), `is_reference()` (`Reference`,
`Pointer`), `is_primitive()` oraz `name() -> Text`.

### Rekordy metadanych refleksji {#reflection-metadata-records}

| Typ | Kluczowe pola i metody |
|---|---|
| `FieldInfo` | `name`, `index`, `type_name`, `type_kind`, `visibility`, `is_mutable`, `attributes`, `doc`, `span`; metody `has_attribute`, `get_attribute`, `is_public`, `is_private`, `is_tuple_field`, `accessor() -> Text` |
| `VariantInfo` | `name`, `index`, `kind: VariantKind` (`Unit`, `Tuple`, `Struct`), `fields`, `attributes`, `doc`, `span`; metody `has_attribute`, `get_attribute`, `is_unit`, `is_tuple`, `is_struct`, `pattern()`, `wildcard_pattern()` |
| `GenericParam` | `name`, `index`, `kind: GenericParamKind` (`Type`, `Lifetime`, `Const`), `bounds`, `default`, `span`; metody `has_bound`, `is_constrained`, `has_default`, `declaration()` |
| `ProtocolInfo` | `name`, `path`, `generics`, `super_protocols`, `associated_types: List<AssociatedTypeInfo>`, `required_methods`, `provided_methods`, `attributes`, `doc`, `span`; metody `is_marker`, `all_methods`, `has_associated_type`, `get_associated_type` |
| `FunctionInfo` | `name`, `path`, `generics`, `params: List<ParamInfo>`, `return_type`, `return_kind`, `is_async`, `is_const`, `is_unsafe`, `is_pure`, `is_meta`, `contexts`, `attributes`, `doc`, `visibility`, `span`; metody `self_param`, `is_method`, `is_static`, `non_self_params`, `requires_context`, `signature()` |
| `ParamInfo` | `name`, `index`, `type_name`, `type_kind`, `is_mut`, `is_self_param`, `self_kind: Maybe<SelfKind>` (`Value`, `Ref`, `RefMut`), `default`, `attributes`, `span`; metody `is_self`, `declaration()` |
| `Visibility` | `Public`, `Private`, `Crate`, `Super`, `In(Text)`; metody `is_public()`, `keyword() -> Maybe<Text>` |
| `PrimitiveType` | `Bool`, `Char`, `Int8`, `Int16`, `Int32`, `Int64`, `Int`, `UInt8`, `UInt16`, `UInt32`, `UInt64`, `ISize`, `USize`, `Float32`, `Float64`, `Text`, `Unit`; metody `name()`, `size()`, `is_numeric()`, `is_signed()`, `is_unsigned()`, `is_float()` |
| `TraitBound` | `protocol_name`, `protocol_path`, `type_args`, `associated_types`, `is_negative`, `is_maybe`, `span`; metody `syntax()`, `is_marker()`, `implies_copy()` |
| `LifetimeParam` | `name`, `index`, `bounds`, `is_static`, `is_anonymous`, `span`; metody `syntax()`, `declaration()`, `has_bounds()` |
| `OwnershipInfo` | `is_copy`, `is_clone`, `is_send`, `is_sync`, `has_drop`, `needs_drop`, `is_unpin`, `has_interior_mutability`, `blocking_fields`; metody `is_trivially_copyable()`, `is_thread_safe()`, `requires_cleanup()`, `non_copy_reason()` |
| `FieldOffset` | `name`, `offset`, `size`, `align`, `padding_before`; metody `end()`, `has_padding()` |
| `MethodResolution` | `function: FunctionInfo`, `source: MethodSource` (`Inherent`, `Protocol`, `Derived`, `Generated`), `providing_protocol: Maybe<Text>`, `is_default_impl: Bool` |

### Przykład: audytowanie dopełnień i własności w czasie kompilacji {#example-auditing-padding-and-ownership-at-compile-time}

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

## Atrybuty i predykaty `@cfg` (`core.meta.attribute`) {#attributes-and-cfg-predicates-core-meta-attribute}

`Attribute` reprezentuje dowolną adnotację `@name`, `@name = value` lub `@name(args...)`
dołączoną do elementu, pola, wariantu, parametru lub modułu.

| Typ | Warianty / kluczowe metody |
|---|---|
| `Attribute` | Konstruktory `simple(name)`, `with_value(name, value)`, `with_args(name, args)`; akcesory `name()`, `span()`, `with_span(span)`, `is_simple()`, `has_args()`, `arg_count()`, `has_arg(name)`, `first_arg()`, `get_arg(index)`, `get_named_arg(name)`, `positional_args()`, `named_args()`, `as_string()`, `as_int()`, `as_bool()`, `as_ident_list()`, `as_key_values()`, `into_key_values()`; sprawdzenia `is_cfg()`, `is_derive()`, `is_repr()`, `is_inline()`, `is_deprecated()`, `is_doc()`, `is_builtin()` |
| `AttributeStyle` | `Word`, `Value`, `Call` |
| `AttributeArg` | `positional(value)`, `named(name, value)`, `is_named()`, `has_name(&name)`, `as_string()`, `as_int()`, `as_bool()`, `as_ident()` |
| `MetaAttributeValue` | `Ident(Text)`, `String(Text)`, `Int(Int)`, `Float(Float64)`, `Bool(Bool)`, `Nested(List<AttributeArg>)`, `Eq { left: Text, right: Heap<MetaAttributeValue> }`, `Tokens(TokenStream)`; konstruktory `ident`, `string`, `int`, `bool`; sprawdzenia `is_ident`, `as_ident`, `as_string` |
| `CfgPredicate` | `Simple(Text)`, `KeyValue { key: Text, value: Text }`, `All(List<CfgPredicate>)`, `Any(List<CfgPredicate>)`, `Not(Heap<CfgPredicate>)`; metody `from_attribute(&Attribute) -> Maybe<CfgPredicate>`, `as_key_value() -> Maybe<(Text, Text)>`, `evaluate() -> Bool` (operacja wbudowana) |
| `DeriveInfo` | `derives: List<Text>`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<DeriveInfo>`, `derives(name: Text) -> Bool` |
| `ReprInfo` / `ReprKind` | `kind: ReprKind` (`Verum`, `C`, `Transparent`, `Int(Text)`), `align: Maybe<Int>`, `packed: Bool`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<ReprInfo>` |

### Odczytywanie predykatu konfiguracji {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` przyjmuje atrybut `cfg`
z jednym argumentem. Pozycyjny identyfikator reprezentuje flagę. Nazwany ciąg znaków
reprezentuje klucz i jego wartość. Dla `@cfg(target_os = "linux")` wywołanie
`as_key_value()` na sparsowanym predykacie zwraca `Maybe.Some` zawierające
parę `("target_os", "linux")`. Pola pozostają prywatne. Flagi oraz
predykaty złożone zwracają z tego akcesora `Maybe.None`.

Podczas programowego tworzenia metadanych użyj `AttributeArg.named` z
`MetaAttributeValue.string` dla warunku nazwanego. Nazwany identyfikator
nie może zastępować ciągu znaków. Niepoprawny element podrzędny unieważnia całe
wyrażenie `all`, `any` lub `not`. Czytnik metadanych akceptuje co najwyżej
**128 węzłów predykatu** wzdłuż dowolnej ścieżki, licząc korzeń.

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

## Rozpiętości źródłowe i lokalizacje (`core.meta.span`) {#source-spans-and-locations-core-meta-span}

Rozpiętości źródłowe noszą w całym `core.meta` nazwę `MetaSpan` (w odróżnieniu od
rozpiętości śledzenia w `core.tracing`). Każdy `MetaSpan` niesie nieprzezroczysty
identyfikator źródła, identyfikator kontekstu higieny oraz
`SpanFlags { is_expansion, is_synthetic, is_hidden }`.

| Typ | Konstruktory i metody |
|---|---|
| `MetaSpan` | Miejsca higieny (operacje wbudowane kompilatora): `call_site()`, `def_site()`, `mixed_site()`, `synthetic()`; inspekcja: `location() -> Maybe<SourceLocation>`, `start() -> Int`, `end() -> Int`, `len() -> Int`, `is_empty()`, `is_expansion()`, `is_synthetic()`, `source_text() -> Maybe<Text>`; transformacje: `join(other)`, `subspan(start, end) -> Maybe<MetaSpan>`, `resolved_at_call_site()`, `resolved_at_def_site()`; predykaty: `overlaps(&other)`, `contains(&other)`, `contains_offset(offset)`; protokoły: `Clone`, `PartialEq`, `Eq`, `Ord`, `Debug` |
| `SourceLocation` | `SourceLocation { file: Text, line: Int, column: Int, offset: Int }`; `new(file, line, column, offset)`, `display() -> Text` (`"file:line:column"`); `Debug`, `PartialEq`, `Eq` |
| `SpanRange` | `SpanRange { start: MetaSpan, end: MetaSpan }`; `new(start, end)`, `single(span)`, `to_span()`, `start_location()`, `end_location()`, `contains(&span)` |
| `MultiSpan` | `empty()`, `from_span(span)`, `with_primary(span)`, `with_span(span, label)`, `is_empty()`, `primary_span()`, `iter() -> MultiSpanIter` (implementuje `IntoIterator`, zwracając `(MetaSpan, Maybe<Text>)` z główną rozpiętością jako pierwszą) |

- Użyj `call_site()` dla diagnostyki widocznej dla użytkownika i wygenerowanego kodu,
  który powinien rozwiązywać się w zakresie wywołującego.
- Użyj `def_site()` dla wewnętrznych wiązań pomocniczych, które nie mogą kolidować
  z identyfikatorami wywołującego.
- Użyj `mixed_site()`, gdy wiązanie ma rozwiązywać nazwy wewnętrzne makra z
  `def_site()`, raportując jednocześnie diagnostykę w `call_site()`.

---

## Wyjścia, błędy i limity zasobów (`core.meta`) {#outputs-errors-and-resource-limits-core-meta}

### Protokół `MetaOutput` {#metaoutput-protocol}

Typy implementujące `MetaOutput` mogą być zwracane z punktów wejścia `meta fn`:

```verum
public type MetaOutput is protocol {
    meta fn emit(&self) using AstAccess;
};
```

Wbudowanymi wyjściami kompilatora są `TokenStream` (emituje kod), `()` (funkcje meta
wyłącznie diagnostyczne lub z efektami ubocznymi) oraz `Result<T, E>`, gdzie `T: MetaOutput`.

### `MetaError` i `MetaResult<T>` {#metaerror-and-metaresult}

`public type MetaResult<T> is Result<T, MetaError>;` przenosi ustrukturyzowane
błędy czasu kompilacji dla wszystkich 13 wariantów `MetaError`. Wywołanie
`err.message() -> Text` formatuje czytelny dla człowieka ciąg diagnostyczny.

| Wariant | Pola | Znaczenie |
|---|---|---|
| `AssetNotFound` | `{ path: Text }` | Żądana ścieżka `BuildAssets` nie istnieje |
| `AssetReadError` | `{ path: Text, reason: Text }` | Nie można odczytać zasobu ani zdekodować go jako UTF-8 |
| `SyntaxError` | `{ message: Text, span: MetaSpan }` | Błąd składni podczas manipulacji AST |
| `ParseFailed` | `(List<ParseError>)` | Parser z odzyskiwaniem zebrał jeden lub więcej błędów parsowania |
| `TypeError` | `{ expected: Text, found: Text }` | Niezgodność typów w refleksji lub ewaluacji meta |
| `RecursionLimit` | `{ depth: Int, limit: Int }` | Stos wywołań meta przekroczył skonfigurowany limit rekurencji |
| `IterationLimit` | `{ count: Int, limit: Int }` | Pętla meta przekroczyła skonfigurowany budżet iteracji |
| `MemoryLimit` | `{ used: Int, limit: Int }` | Ewaluator meta przekroczył budżet pamięci |
| `Timeout` | `{ elapsed_ms: Int, limit_ms: Int }` | Wykonanie meta przekroczyło limit czasu zegarowego |
| `InvalidOperation` | `{ operation: Text, reason: Text }` | Operacja jest nieobsługiwana w aktywnym kontekście |
| `CacheError` | `{ key: Text, reason: Text }` | Błąd serializacji lub wyszukiwania w pamięci podręcznej `MacroState` |
| `MethodNotFound` | `{ type_name: Text, method_name: Text }` | Niepowodzenie refleksyjnego wyszukiwania metody |
| `Other` | `{ message: Text }` | Niesklasyfikowany błąd meta |

### Domyślne limity zasobów i stałe wersji {#default-resource-limits-and-version-constants}

| Stała | Typ | Wartość domyślna |
|---|---|---|
| `DEFAULT_RECURSION_LIMIT` | `Int` | `256` |
| `DEFAULT_ITERATION_LIMIT` | `Int` | `1_000_000` |
| `DEFAULT_MEMORY_LIMIT` | `Int` | `67_108_864` (64 MiB) |
| `DEFAULT_TIMEOUT_MS` | `Int` | `30_000` (30 sekund) |
| `VERSION` | `&Text` | `"0.1.0"` |
| `VERSION_INFO` | `(Int, Int, Int)` | `(0, 1, 0)` |

---

## Wyspecjalizowane podmoduły meta {#specialized-meta-submodules}

### Doradcze atrybuty fundamentalne (`core.meta.diakrisis_attrs`) {#advisory-foundational-attributes-core-meta-diakrisisattrs}

Ten moduł parsuje pięć doradczych atrybutów za pomocą zwykłych funkcji Verum
bez rozszerzania gramatyki rdzenia. Każda funkcja `parse_*` waliduje
`&Attribute` i zwraca `Maybe<T>` w razie dopasowania lub `Maybe.None` dla
niepoprawnego wejścia.

:::note{title="Klasyfikatory doradcze a własności obliczeniowe"}
Verum śledzi efekty uboczne w czasie kompilacji poprzez **własności obliczeniowe**
(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) — Verum nie ma efektów algebraicznych.
Atrybut `@effect(<kind>)` parsowany przez `core.meta.diakrisis_attrs` jest
doradczym klasyfikatorem fundamentalnym (metadane kategorii Kleisliego), który
nie zmienia dyspozycji kompilatora.
:::

| Składnia atrybutu | Parser i typ zwracany | Akceptowane argumenty |
|---|---|---|
| `@effect(<kind>)` | `parse_effect_attr(&Attribute) -> Maybe<EffectAttr>` | Jeden identyfikator pozycyjny parsowany bez uwzględniania wielkości liter przez `DiakrisisEffectKind.from_ident` (alias `EffectKind`): `pure`, `io`, `state`, `async`, `exception` (`exn`), `nondet` (`non_det`), `quantum` |
| `@infinity_category(<level>)` | `parse_infinity_category(&Attribute) -> Maybe<InfinityCategoryAttr>` | Jeden argument pozycyjny dający `InfinityLevel`: nieujemna liczba całkowita `Finite(n)`, `omega` (`Omega`) lub `omega_omega` (`OmegaOmega`) |
| `@autopoietic(epsilon = "...", depth = N)` | `parse_autopoietic(&Attribute) -> Maybe<AutopoieticAttr>` | Niezależne od kolejności argumenty nazwane: `epsilon` (ciąg znaków) oraz `depth` (nieujemny `Int`) |
| `@ludic_design` | `parse_ludic_design(&Attribute) -> Maybe<LudicDesignAttr>` | Zero argumentów |
| `@cut_elimination` / `@cut_elimination(N)` / `@cut_elimination(bound = N)` | `parse_cut_elimination(&Attribute) -> Maybe<CutEliminationAttr>` | Zero argumentów (domyślnie `CUT_ELIMINATION_DEFAULT_BOUND = 1000`), jeden pozycyjny nieujemny `Int` lub nazwany `bound = <int>` |

### Higiena szkieletu i stanowienia (`core.meta.framework_hygiene`) {#framework-and-enactment-hygiene-core-meta-frameworkhygiene}

Wymusza strukturalne reguły higieny nad deklaracjami `@framework(...)` oraz
`@enact(epsilon = "...")`. Reeksportowane w `core.meta.*`.

| Reguła | Funkcja | Ważność | Polityka |
|---|---|---|---|
| **R1** | `validate_foundation_neutral_name(decl_name, decl_span)` (`name_has_brand_prefix`) | `Warning` | Odrzuca nazwy publicznych aksjomatów zaczynające się od prefiksów marek korpusów (`diakrisis_`, `actic_`, `msfs_`, `uhm_`, `noesis_`, bez uwzględniania wielkości liter); cytowania korpusów należą do `@framework(...)` |
| **R2** | `validate_epsilon_canonicalisable(epsilon_text, decl_span)` | `Warning` | Akceptuje nazwy prymitywne (`ε_*`, `epsilon_*`) lub ciągi porządkowe ze znaków cyfr, `+`, `ω`, `Ω`, `·`, `²` bez wiodących/końcowych/sąsiadujących operatorów oraz wyłącznie samodzielne `Ω` |
| **R3** | `validate_meta_classifier_uniqueness(tally, span)` | `Error` | Dopuszcza co najwyżej jednego kandydata na metaklasyfikator w `MetaClassifierTally` (`meta_classifier_tally_new()`); dwa lub więcej emitują błąd |

Punkt wejścia wsadowy: `run_all_hygiene_rules(declarations, epsilon_uses, meta_classifier_tally, tally_span) -> List<HygieneDiagnostic>`. Typy wspierające:
`HygieneSeverity.{Info, Warning, Error}`, `severity_as_text`, `HygieneDiagnostic`, `hygiene_diagnostic`.

### Metaprogramowanie taktyk (`core.meta.tactic`) {#tactic-metaprogramming-core-meta-tactic}

W odróżnieniu od `core.meta.quote` (które operuje na strumieniach tokenów AST kompilatora),
`core.meta.tactic` definiuje abstrakcyjną algebrę termów metaprogramowania `MetaTerm`
do modelowania i normalizowania kombinatorów taktyk jako danych Verum:

```verum
public type MetaTerm is
    | Quote  { public payload: Text }
    | Splice { public inner: Heap<MetaTerm> }
    | Reflect { public goal_name: Text }
    | Custom { public name: Text, public arg: Heap<MetaTerm> }
    | Seq    { public first: Heap<MetaTerm>, public second: Heap<MetaTerm> }
    | Const  { public payload: Text };
```

| Kategoria | Funkcje |
|---|---|
| Inteligentne konstruktory | `meta_quote(payload)`, `meta_splice(inner)`, `meta_reflect(goal_name)`, `meta_custom(name, arg)`, `meta_seq(first, second)`, `meta_const(payload)` |
| Predykaty | `is_meta_value(t)` (`true` dla `Quote` i `Const`), `references_elaborator(t, name)`, `meta_is_normal(t)` |
| Normalizacja | `beta_cancel(t)` (`splice(quote(e)) -> quote(e)` na czole termu), `meta_normalise(t)` (idempotentna β-redukcja wstępująca i eliminacja `Seq`, gdy `first` redukuje się do wartości) |

Zewnętrzna dyspozycja elaboratorów `Custom` oraz buforowanie celów `Reflect`
są wykonywane przez rdzeń analizatora i w tym czystym module powierzchniowym
pozostają nieewaluowane.

### Eksperymentalna wyrocznia dowodowa (`core.meta.oracle`) {#experimental-proof-oracle-core-meta-oracle}

:::caution{title="Eksperymentalne — niezaufany generator kandydatów"}
`core.meta.oracle` jest eksperymentalny i kontrolowany flagą funkcji. Zewnętrzna
wyrocznia **nigdy nie jest zaufana**: każdy proponowany przez nią term dowodowy
musi przejść przez sprawdzanie typów Verum i potok weryfikacji SMT przed akceptacją.
:::

| Element | Opis |
|---|---|
| `OracleConfig` | `{ min_confidence: Float{>= 0.0, <= 1.0}, max_candidates: Int{>= 1, <= 16}, timeout_ms: Int{>= 100, <= 60_000}, model: Text }` |
| Predefiniowane i stałe | `DEFAULT_MIN_CONFIDENCE` (`0.7`), `AGGRESSIVE_MIN_CONFIDENCE` (`0.4`), `default_oracle_config()` (0,7, 4 kandydatów, 5 s), `aggressive_oracle_config()` (0,4, 16 kandydatów, 30 s) |
| Typy odpowiedzi | `OracleCandidate { proof_term, confidence, justification }`, `OracleResponse { candidates, goal, elapsed_ms }` |
| `OracleOutcome` | `Verified(OracleCandidate)` \| `NoCandidateVerified(OracleResponse)` \| `Timeout` \| `Unavailable` \| `BelowConfidenceThreshold` |
| Funkcje filtrujące | `has_viable_candidate(&response, &config) -> Bool`, `filter_by_confidence(response, min_confidence) -> List<OracleCandidate>`, `candidate_count_above(&response, min_confidence) -> Int` |

---

## Status zgodności {#conformance-status}

| Podmoduł | Status | Pakiet zgodności i zakres |
|---|---|---|
| `core.meta` (`mod.vr`) | **regression-only** | [core-tests/meta/mod](https://github.com/verum-lang/verum/tree/main/core-tests/meta/mod) — warianty `MetaError`, domyślne stałe limitów, `VERSION_INFO` |
| `core.meta.attribute` | **partial** | [core-tests/meta/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/meta/attribute) — `Attribute`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.quote` | **partial** | [core-tests/meta/quote](https://github.com/verum-lang/verum/tree/main/core-tests/meta/quote) — `QuoteBuilder`, `GroupBuilder`, wygodne konstruktory |
| `core.meta.span` | **partial** | [core-tests/meta/span](https://github.com/verum-lang/verum/tree/main/core-tests/meta/span) — `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.token` | **partial** | [core-tests/meta/token](https://github.com/verum-lang/verum/tree/main/core-tests/meta/token) — `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `Keyword`, `Literal`, `LexError` |
| `core.meta.contexts` | **partial** | [core-tests/meta/contexts](https://github.com/verum-lang/verum/tree/main/core-tests/meta/contexts) — typy danych oraz wyliczenia diagnostyczne i wyszukiwania (dyspozytory kontekstów dostarcza kompilator) |
| `core.meta.reflection` | **regression-only** | [core-tests/meta/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/meta/reflection) — wyliczenia danych refleksji, `OwnershipInfo`, `FieldOffset` |
| `core.meta.diakrisis_attrs` | **partial** | [core-tests/meta/diakrisis_attrs](https://github.com/verum-lang/verum/tree/main/core-tests/meta/diakrisis_attrs) — wszystkie pięć parserów atrybutów doradczych i ścieżki odrzucania |
| `core.meta.framework_hygiene` | **partial** | [core-tests/meta/framework_hygiene](https://github.com/verum-lang/verum/tree/main/core-tests/meta/framework_hygiene) — reguły R1–R3 i wywołanie wsadowe |
| `core.meta.tactic` | **regression-only** | [core-tests/meta/tactic](https://github.com/verum-lang/verum/tree/main/core-tests/meta/tactic) — konstruktory `MetaTerm`, β-redukcja i normalizacja |
| `core.meta.oracle` | **partial** | [core-tests/meta/oracle](https://github.com/verum-lang/verum/tree/main/core-tests/meta/oracle) — `OracleConfig`, `OracleOutcome` oraz filtry pewności |

## Zobacz też {#see-also}

- **[Język → przegląd metaprogramowania](/pl/docs/language/meta/overview)** — przewodnik użytkownika po `meta fn` i ewaluacji w czasie kompilacji.
- **[Język → cytowanie i higiena](/pl/docs/language/meta/quote-and-hygiene)** — semantyka higieny i wzorce cytowania.
- **[Język → etapowanie](/pl/docs/language/meta/staging)** — N-poziomowe metaprogramowanie etapowe i spójność etapów.
- **[Język → atrybuty](/pl/docs/language/attributes)** — wbudowane atrybuty `@` oraz ewaluacja `@cfg`.
- **[Dokumentacja → metafunkcje](/pl/docs/reference/meta-functions)** — kanoniczny rejestr metafunkcji `@name(...)` w pozycji wyrażenia.
- **[Dokumentacja → taktyki](/pl/docs/reference/tactics)** — zarejestrowane taktyki docelowe dla `MetaTerm.Custom`.
- **[Stdlib → proof](/pl/docs/stdlib/proof)** — pakiety niosące dowód, refleksja uściśleń i kombinatory taktyk.
- **[Stdlib → context](/pl/docs/stdlib/context)** — konteksty wstrzykiwania zależności w czasie wykonania.
