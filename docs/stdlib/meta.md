---
sidebar_position: 1
title: meta
description: Compile-time metaprogramming — capability contexts, token streams, quasi-quotation, reflection, attributes, spans, tactic metaprogramming, and hygiene.
status: partial
status_detail: "Interpreter conformance covers the pure data surfaces across core.meta (partial on attribute, quote, span, token, and contexts; regression-only on mod, reflection, tactic, oracle, diakrisis_attrs, and framework_hygiene). Compiler-provided context dispatchers execute inside the compiler's compile-time meta evaluator rather than standalone runtime libraries."
---

# `core.meta` — Compile-time metaprogramming

`core.meta` is Verum's standard-library surface for compile-time
metaprogramming. It lives in **Ring 4 (`language-services`)** of the standard
library layering architecture (`core/rings.toml`), executes exclusively at
compile time with zero runtime footprint, and works identically across all
runtime profiles — including `@cfg(runtime = "embedded")` and
`@cfg(runtime = "no_runtime")`.

Use `core.meta` when you need compile-time code generation, `@derive` macros,
type or layout introspection, build-time asset embedding, AST transforms,
compile-time diagnostics, N-level staged metaprogramming, or tactic
metaprogramming. Reach for ordinary generics and protocols first when
parametric polymorphism suffices; use `core.context` for runtime dependency
injection.

## Quick start {#quick-start}

Inspect pure source locations and token streams without requiring compile-time macro expansion:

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

## Architecture and context hierarchy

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

Meta capabilities are stratified from pure computation to full build-time
tooling:

- **Level 0 — Pure computation**: arithmetic, `Text`, collections, control flow,
  and pattern matching inside `meta fn` require no context.
- **Level 1 — Type introspection**: `TypeInfo` inspects fields, variants,
  generics, protocols, memory layout, ownership semantics, and methods.
- **Level 2 — Syntax and hygiene**: `AstAccess`, `Hygiene`, `TokenStream`, and
  `quote { ... }` parse, transform, format, and emit Verum code hygienically.
- **Level 3 — Build resources and diagnostics**: `BuildAssets` loads read-only
  project files; `CompileDiag` emits errors, warnings, notes, and structured
  fix suggestions.
- **Level 4 — Meta runtime, staging, and tooling**: `MetaRuntime`, `MacroState`,
  `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`,
  and `MetaBench` support memoization, N-level staging, codebase search, schema
  validation, and compile-time profiling.

### Choosing a meta context {#choosing-a-meta-context}

| Task inside a `meta fn` | Context (`core.meta.contexts`) | Typical operations |
|---|---|---|
| Inspect struct fields, enum variants, or layout | `TypeInfo` | `name_of<T>()`, `fields_of<T>()`, `variants_of<T>()` |
| Parse or traverse incoming syntax | `AstAccess` | Parse token streams into opaque AST handles |
| Generate non-colliding local identifiers | `Hygiene` | `Hygiene.gensym("guard")` |
| Emit compile-time errors, warnings, or fix hints | `CompileDiag` | Structured diagnostics anchored to `MetaSpan` |
| Embed or validate build-time files & schemas | `BuildAssets`, `Schema`, `ProjectInfo` | Read-only asset loading and manifest queries |
| Persist state across staged evaluations | `MacroState`, `StageInfo`, `MetaRuntime` | Memoization and N-level staging control |

### Isomorphism with runtime contexts

Meta contexts share the same `using` syntax and algebraic discipline as runtime
contexts in `core.context`, but are supplied implicitly by the compiler:

| Aspect | Runtime contexts (`core.context`) | Meta contexts (`core.meta.contexts`) |
|---|---|---|
| Declaration | `fn f() -> T using [C]` | `meta fn f() -> T using [C]` |
| Provider | Explicit `provide C = value` | Implicitly supplied by the compiler |
| Overhead | Runtime slot lookup (~2–30 ns) | Zero runtime overhead (compile time) |
| Context groups | `using WebCtx = [A, B]` | `using MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` |
| Negative bounds | `using [!Database]` | `using [!BuildAssets]` |
| Implicit purity | Opt-in (`pure fn`) | Always pure (`meta fn` is implicitly pure) |

:::note{title="Mount paths: umbrella re-exports vs contexts"}
`core.meta` re-exports core data types (`TokenStream`, `Token`, `TokenKind`,
`TokenTree`, `MetaSpan`, `SourceLocation`, `SpanRange`, reflection records,
`Attribute`, `AttributeArg`, `MetaOutput`, `MetaError`, `MetaResult`,
diagnostic/search/bench records, and `framework_hygiene` symbols) at the
umbrella root.

The **14 capability contexts** and **15 `using` context groups** are **not**
re-exported at the umbrella root. Mount them explicitly from
`core.meta.contexts`:

```verum
mount core.meta.{TokenStream, TypeKind, MetaSpan};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene};
```

Context groups such as `using MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`
are declared in `core.meta.contexts`; list the constituent contexts explicitly in
`mount` and `using [...]` clauses when writing cross-module meta functions.

Specialized submodules (`core.meta.quote`, `core.meta.tactic`,
`core.meta.diakrisis_attrs`, `core.meta.oracle`) are mounted by qualified path.
:::

## Quick start: writing a `@derive` macro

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

## Module map

| Module | Role | Key items |
|---|---|---|
| `core.meta` | Umbrella re-exports, outputs, errors, and default limits | `MetaOutput`, `MetaError`, `MetaResult`, `DEFAULT_RECURSION_LIMIT`, `DEFAULT_ITERATION_LIMIT`, `DEFAULT_MEMORY_LIMIT`, `DEFAULT_TIMEOUT_MS`, `VERSION`, `VERSION_INFO` |
| `core.meta.contexts` | Compiler-provided capability contexts, context groups, and AST handles | 14 contexts, 15 `using` groups, `ToTokens`, `MetaExpr`, `Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`, `ParseResult`, `MetaParseError`, `DiagnosticBuilder`, `FormatOptions` |
| `core.meta.token` | Token streams, balanced token trees, and lexical primitives | `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `TokenKind`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | Quasi-quotation internals and programmatic syntax builders | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `empty`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | Zero-overhead compile-time type and layout introspection | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `PrimitiveType`, `TraitBound`, `LifetimeParam`, `OwnershipInfo`, `FieldOffset`, `MethodResolution` |
| `core.meta.attribute` | Attribute metadata and `@cfg` / `@derive` / `@repr` parsers | `Attribute`, `AttributeStyle`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo`, `ReprKind` |
| `core.meta.span` | Source spans, hygiene sites, and multi-span diagnostics | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan`, `MultiSpanIter` |
| `core.meta.diakrisis_attrs` | Advisory foundational classification attributes | `DiakrisisEffectKind` (`EffectKind`), `EffectAttr`, `InfinityLevel`, `InfinityCategoryAttr`, `AutopoieticAttr`, `LudicDesignAttr`, `CutEliminationAttr`, `CUT_ELIMINATION_DEFAULT_BOUND`, `parse_*` |
| `core.meta.framework_hygiene` | Compile-time hygiene rules (R1–R3) for `@framework` and `@enact` | `HygieneSeverity`, `HygieneDiagnostic`, `MetaClassifierTally`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable`, `validate_meta_classifier_uniqueness`, `run_all_hygiene_rules` |
| `core.meta.tactic` | Abstract tactic-metaprogramming algebra | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_seq`, `meta_const`, `is_meta_value`, `references_elaborator`, `beta_cancel`, `meta_normalise`, `meta_is_normal` |
| `core.meta.oracle` | Experimental proof-suggestion oracle surface | `OracleConfig`, `OracleCandidate`, `OracleResponse`, `OracleOutcome`, `default_oracle_config`, `aggressive_oracle_config`, `has_viable_candidate`, `filter_by_confidence`, `candidate_count_above` |

---

## Capability contexts (`core.meta.contexts`)

All 14 contexts are annotated `@compiler_provided`. Request only the narrowest
context or context group required by a meta function so callers and tooling can
audit its build-time footprint.

### Core and code-generation contexts

| Context | Purpose | Key operations |
|---|---|---|
| `BuildAssets` | Read-only, cached project asset loading (no `..` path traversal, no writes, no network) | `load(path) -> MetaResult<List<Byte>>`, `load_text(path) -> MetaResult<Text>`, `exists(path) -> Bool`, `list_dir(path) -> MetaResult<List<Text>>`, `metadata(path) -> MetaResult<AssetMetadata>`, `project_root() -> Text`, `asset_dirs() -> List<Text>` |
| `TypeInfo` | Compile-time type, protocol, layout, ownership, and method reflection | `name_of<T>()`, `simple_name_of<T>()`, `module_of<T>()`, `kind_of<T>()`, `fields_of<T>()`, `variants_of<T>()`, `generics_of<T>()`, `protocols_of<T>()`, `implements<T, P>()`, `associated_types_of<T, P>()`, `attributes_of<T>()`, `has_attribute<T>(name)`, `get_attribute<T>(name)`, `doc_of<T>()`, `is_copy<T>()`, `is_send<T>()`, `is_sync<T>()`, `is_sized<T>()`, `type_id<T>()`, `functions_of<T>()`, `method_of<T>(name)`, `static_functions_of<T>()`, `instance_methods_of<T>()`, `bounds_of<T>()`, `lifetime_params_of<T>()`, `where_clause_of<T>()`, `field_offset<T>(name)`, `memory_layout_of<T>()`, `stride_of<T>()`, `ownership_of<T>()`, `needs_drop<T>()`, `super_types_of<T>()`, `inner_type_of<T>()`, `element_type_of<T>()`, `key_value_types_of<T>()` |
| `AstAccess` | Parsing, recovery parsing, AST visitors, pretty-printing, and macro input access | `parse_expr`, `parse_type`, `parse_item`, `parse_pattern`, `parse_statement`, `parse_block`, `validate`, `call_site`, `def_site`, `mixed_site`, `input`, `attr_args`, `visit_expr`, `visit_type`, `visit_pattern`, `visit_statement`, `visit_item`, `visit_all_exprs`, `parse_expr_recovery`, `parse_type_recovery`, `parse_item_recovery`, `parse_items_recovery`, `pretty_print`, `pretty_print_with`, `pretty_print_expr`, `pretty_print_type`, `span_source`, `span_join`, `spans_overlap` |
| `CompileDiag` | Emitting compiler errors, warnings, notes, help messages, and structured diagnostics | `emit_error`, `emit_warning`, `emit_note`, `emit_help`, `emit_error_with_code`, `emit_warning_with_code`, `diagnostic() -> DiagnosticBuilder`, `has_errors()`, `error_count()`, `warning_count()` |
| `Hygiene` | Unified hygiene facade over span sites, unique symbols, and invocation IDs | `gensym(base) -> Text`, `call_site() -> MetaSpan`, `def_site() -> MetaSpan`, `mixed_site() -> MetaSpan`, `invocation_id() -> InvocationId`, `stage_unique_ident(base) -> Text` |

### Runtime, caching, and staging contexts

| Context | Purpose | Key operations |
|---|---|---|
| `MetaRuntime` | Crate/module identity, runtime profile, resource limits, `Verum.toml` config, and build environment | `crate_name()`, `module_path()`, `crate_version() -> (Int, Int, Int)`, `runtime_config() -> Text`, `compiler_version() -> (Int, Int, Int)`, `recursion_limit()`, `iteration_limit()`, `memory_limit()`, `timeout_ms()`, `config_get`, `config_get_int`, `config_get_bool`, `config_get_array`, `env(key)`, `is_ci()` |
| `MacroState` | Per-compilation caching, memoization, invocation counters, and incremental dependency registration | `cache_get<T>`, `cache_set<T>`, `cache_has`, `cache_remove`, `cache_clear`, `memo<T>`, `memo_typed<K, V>`, `invocation_count()`, `invocation_id() -> UInt64`, `current_macro_name()`, `call_depth()`, `depend_on_file(path)`, `depend_on_type<T>()`, `depend_on_env(var)`, `cache_keys()`, `cache_stats() -> CacheStats` |
| `StageInfo` | N-level staged metaprogramming queries, coherence validation, stage limits, and generation tracing | `current_stage() -> UInt32`, `max_stage() -> UInt32`, `is_runtime()`, `is_compile_time()`, `is_max_stage()`, `is_valid_stage`, `is_valid_transition`, `quote_target_stage()`, `stage_unique_ident(base)`, `quote_depth()`, `function_stage(path)`, `functions_at_stage(level)`, `is_staged_enabled()`, `stage_config(key)`, `stage_iteration_limit()`, `stage_recursion_limit()`, `stage_memory_limit()`, `stage_timeout_ms()`, `can_generate(target)`, `generation_chain() -> List<StageRecord>`, `trace_marker(label) -> TraceMarker`, `stage_trace_markers()`, `generation_origin()`, `generation_source_function()` |

### Analysis, tooling, and validation contexts

| Context | Purpose | Key operations |
|---|---|---|
| `CodeSearch` | Codebase-wide search for functions, types, usages, AST patterns, and module graphs | `find_functions_with_attr`, `find_functions_by_pattern`, `find_functions_in_module`, `find_functions_by_return_type`, `find_types_implementing`, `find_types_with_attr`, `find_types_by_pattern`, `find_types_in_module`, `find_function_usages`, `find_type_usages`, `find_const_usages`, `find_pattern`, `find_string_literal`, `all_modules`, `module_public_items`, `module_dependencies`, `module_dependents` |
| `ProjectInfo` | Package metadata, dependencies, Cargo-style features, target triple/arch/endianness, and build paths | `package_name`, `package_version`, `package_authors`, `package_description`, `package_license`, `package_repository`, `dependencies`, `dev_dependencies`, `has_dependency`, `dependency_version`, `enabled_features`, `is_feature_enabled`, `default_features`, `target_triple`, `target_os`, `target_arch`, `is_debug`, `is_release`, `opt_level`, `target_pointer_width`, `target_endian`, `target_has_feature`, `project_root`, `source_dir`, `output_dir`, `manifest_path` |
| `SourceMap` | Tracking generated scopes and mapping generated spans back to source spans | `enter_generated(name)`, `exit_generated()`, `current_scope()`, `scope_path()`, `map_span_to_generator`, `map_span_to_source`, `get_source_span`, `synthetic_span(message)`, `add_line_directive(file, line)`, `get_mappings() -> List<SpanMapping>` |
| `Schema` | Structural validation of generated `TokenStream` outputs against declarative schemas | `function_schema() -> FunctionSchemaBuilder`, `type_schema() -> TypeSchemaBuilder`, `expr_schema() -> ExprSchemaBuilder`, `module_schema() -> ModuleSchemaBuilder`, `validate(code, schema)`, `validate_and_fix(code, schema)`, `is_function`, `is_type`, `is_expression`, `is_statement`, `is_item` |
| `DepGraph` | Module dependency queries, cycle detection, topological/compilation order, and SCCs | `dependencies_of`, `transitive_dependencies`, `dependents_of`, `transitive_dependents`, `find_cycles`, `in_cycle_with`, `topological_order`, `compilation_order`, `depth`, `strongly_connected_components`, `leaf_modules`, `root_modules` |
| `MetaBench` | Compile-time timing, memory usage tracking, and counters (reported via `--bench-meta`) | `start(name) -> BenchTimer`, `now_ns() -> UInt64`, `report`, `report_with_context`, `memory_usage`, `peak_memory`, `report_memory`, `count`, `count_by`, `get_count`, `all_results() -> List<BenchResult>`, `stats(name) -> Maybe<BenchStats>` |

### Stage coherence rule

In N-level staged metaprogramming, Stage `0` is runtime code, Stage `1` is a
standard `meta fn`, and Stage `N` is declared as `meta(N) fn`. Every
`quote { ... }` block lowers the stage by **exactly one**:

```text
Stage 3 ──► quote { } ──► Stage 2 ──► quote { } ──► Stage 1 ──► quote { } ──► Stage 0
```

The compiler rejects invalid stage levels (`E1001`), calling a higher-stage
function from a lower stage (`E1002`), quote stage mismatches (`E1003`),
returning runtime values across stage boundaries (`E1004`), and circular stage
dependencies (`E1005`).

### Supporting AST and utility types

`core.meta.contexts` also defines compiler-opaque AST handles (`MetaExpr`,
`Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`), recovery parsing carriers
(`ParseResult<T>`, `MetaParseError` — re-exported as `ParseError` at the root),
formatting options (`FormatOptions` with `default()` / `compact()` and
`BraceStyle.{SameLine, NextLine, Adaptive}`), structured diagnostics
(`DiagnosticBuilder`, `DiagnosticSeverity.{Error, Warning, Note, Help}`,
`SpanLabel`, `Suggestion`, `SuggestionKind.{Note, Help, Fix}`), and search,
schema, staging, and benchmark records (`AssetMetadata`, `CacheStats`,
`StageRecord`, `TraceMarker`, `InvocationId`, `FunctionSearchResult`,
`TypeSearchResult`, `UsageInfo`, `UsageContext`, `PatternMatch`, `ItemInfo`,
`ItemKind`, `DependencyInfo`, `SpanMapping`, `CodeSchema`, `SchemaError`,
`SchemaErrorSeverity.{Error, Warning, Info}`, `BenchTimer`, `BenchResult`,
`BenchStats`).

---

## Context groups (`core.meta.contexts`)

All 15 `using` groups are defined in `core.meta.contexts`:

| Group | Included contexts | Typical use |
|---|---|---|
| `MetaCore` | `TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene` | Everyday hygienic macros and code generation |
| `MetaFull` | All 14 meta contexts | Comprehensive meta programs (use sparingly) |
| `MetaTypes` | `TypeInfo` | Pure type introspection with minimal authority |
| `MetaSafe` | `TypeInfo`, `AstAccess`, `CompileDiag` | Pure syntax transforms without I/O or caching |
| `MetaNoIO` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MetaRuntime`, `MacroState`, `StageInfo`, `ProjectInfo`, `Hygiene` | Rich compile-time logic guaranteed free of file I/O (`!BuildAssets`) |
| `MetaDerive` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | `@derive` macros with memoization and hygiene |
| `MetaAttr` | `BuildAssets`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Attribute macros that also read project files |
| `MetaStaged` | `StageInfo`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Multi-stage `meta(N) fn` code generators |
| `MetaAnalysis` | `CodeSearch`, `TypeInfo`, `AstAccess`, `CompileDiag` | Registry generation and pattern-based codebase analysis |
| `MetaProject` | `ProjectInfo`, `TypeInfo`, `AstAccess`, `CompileDiag` | Target- or feature-conditional code generation |
| `MetaSourced` | `SourceMap`, `TypeInfo`, `AstAccess`, `CompileDiag` | Code generators that emit precise generator-to-source span maps |
| `MetaValidated` | `Schema`, `TypeInfo`, `AstAccess`, `CompileDiag` | Code generators that validate emitted tokens against schemas |
| `MetaDeps` | `DepGraph`, `ProjectInfo`, `CompileDiag` | Architecture and cycle-checking build checks |
| `MetaProfiled` | `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag` | Instrumented macros profiled with `--bench-meta` |
| `MetaTooling` | `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState` | Full analysis, validation, and profiling suite |

---

## Token streams (`core.meta.token`)

`TokenStream` represents balanced source code as a sequence of `TokenTree`
nodes plus a covering `MetaSpan`. It implements `Clone`, `Add` (stream
concatenation via `+`), `Debug`, and `Display`.

### Core types

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // grouping without visible characters

public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint         // immediately followed by another punctuation token (e.g. `->`, `&&`)
    | Alone;        // separated from the next token

public type Literal is
    | Int { public value: Int, public suffix: Maybe<Text> }
    | Float { public value: Float64, public suffix: Maybe<Text> }
    | String { public value: Text, public kind: StringKind }   // Normal | Format | Raw | RawFormat
    | Char(Char)
    | Bool(Bool)
    | ByteString(Bytes);
```

### `TokenStream`, `Token`, and `TokenGroup` API

| Type | Constructors & methods |
|---|---|
| `TokenStream` | `empty()`, `from_token(t)`, `from_tree(tree)`, `from_trees(trees)`, `from_str(src) -> Result<Self, LexError>` (intrinsic), `ident(name)`, `literal(lit)`, `punct(ch, spacing)` |
| `TokenStream` inspection | `is_empty()`, `len()`, `span() -> MetaSpan`, `first() -> Maybe<&TokenTree>`, `last() -> Maybe<&TokenTree>`, `trees() -> &List<TokenTree>`, `trees_mut()`, `into_trees()`, `to_trees()`, `flatten() -> List<Token>` |
| `TokenStream` edits | `append(other)`, `prepend(other)`, `push(tree)`, `insert(idx, tree)`, `remove(idx) -> (Self, Maybe<TokenTree>)`, `take(n)`, `skip(n)`, `split_at(idx) -> (Self, Self)`, `wrap(delimiter)`, `map(f)`, `filter(pred)`, `filter_map(f)`, `with_span(span)` |
| `TokenTree` | `span()`, `set_span(span)`, `is_token()`, `is_group()`, `as_token() -> Maybe<&Token>`, `as_group() -> Maybe<&TokenGroup>`, `flatten() -> List<Token>` |
| `TokenGroup` | `new(delimiter, tokens)`, `delimiter()`, `tokens() -> &TokenStream`, `tokens_mut()`, `into_tokens()` |
| `Delimiter` | `open() -> Maybe<Char>`, `close() -> Maybe<Char>` |
| `Token` | `ident(name)`, `ident_spanned(name, span)`, `keyword(kw)`, `literal(val)`, `punct(ch, spacing)`, `is_ident()`, `as_ident()`, `is_keyword()`, `as_keyword()`, `is_literal()`, `as_literal()`, `is_punct()`, `as_punct()`, `with_span(span)` |
| `Keyword` | `from_name(name: &Text) -> Maybe<Keyword>` (supports core reserved keywords `let`, `fn`, `is` and contextual keywords such as `type`, `implement`, `protocol`, `using`, `provide`, `context`, `mount`, `meta`, `pure`, `async`, `await`) |
| `Literal` | `int(v)`, `float(v)`, `string(s)`, `format_string(s)`, `raw_string(s)`, `char(c)`, `bool(b)`, `as_int()`, `as_float()`, `as_string()` |
| `LexError` | `LexError { message: Text, span: MetaSpan }`, `LexError.new(message, span)` (implements `Display`, `Debug`, `PartialEq`, `Eq` by message) |

### Example: wrapping and inspecting tokens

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

## Quasi-quotation and syntax builders (`core.meta.quote`)

### `quote { ... }` interpolation syntax

The parser parses `quote { ... }` directly into `ExprKind::Quote` and the meta evaluator expands splices during compile-time evaluation into a `TokenStream`. Note that splicing a `Text` value emits a string literal token; wrap identifier names with `Token.ident(...)` when splicing into type or field-name positions.

| Syntax | Meaning | Example |
|---|---|---|
| `$ident` | Interpolate a variable in scope | `let $name = 0;` |
| `${expr}` | Evaluate a meta expression and splice its tokens | `fn ${fn_name}() -> Int { ${value} }` |
| `$[for x in iter { ... }]` | Repeat quoted tokens over an iterator | `$[for f in fields { let n = Token.ident(f.name); self.$n, }]` |
| `$$` / `$$$` | Multi-stage splice targeting enclosing quote levels (`N-2`, `N-3`) | `quote { quote { $$outer_expr } }` |

### `ToTokens` protocol

Defined in `core.meta.contexts`, `ToTokens` marks types that convert into a
`TokenStream` at compile time:

```verum
public type ToTokens is protocol {
    meta fn to_tokens(&self) -> TokenStream using AstAccess;
};
```

Built-in implementations exist for `MetaExpr`, `core.meta.contexts.Type`,
`Item`, `Pattern`, and `TokenStream`.

### `QuoteBuilder`, `GroupBuilder`, and helpers

When syntax structure is determined dynamically, `core.meta.quote` provides a
fluent builder API and free helper functions:

| Item | Operations |
|---|---|
| `QuoteBuilder` constructors | `new()`, `new_spanned(span)`, `with_span(span)`, `build() -> TokenStream` |
| `QuoteBuilder` tokens & literals | `ident(name)`, `keyword(kw)`, `punct(ch)`, `punct_joint(ch)`, `operator(op)`, `int_lit(v)`, `float_lit(v)`, `string_lit(v)`, `char_lit(v)`, `bool_lit(v)` |
| `QuoteBuilder` groups | `paren_open()`, `brace_open()`, `bracket_open()` (return `GroupBuilder`), `paren(ts)`, `brace(ts)`, `bracket(ts)`, `group(delim, ts)` |
| `QuoteBuilder` splicing & templates | `splice(ts)`, `interpolate<T: ToTokens>(v)` (uses `AstAccess`), `join<T: ToTokens>(items, sep)` (uses `AstAccess`), `let_binding(name, val)`, `function(name, params, ret, body)`, `type_def(name, def)`, `impl_block(proto, ty, body)` |
| `GroupBuilder` | `ident(name)`, `punct(ch)`, `keyword(kw)`, `splice(ts)`, `close() -> QuoteBuilder` |
| Free functions | `empty()`, `ident(name)`, `string(val)`, `int(val)`, `join_with(streams, sep)`, `parens(ts)`, `braces(ts)`, `brackets(ts)` |

### Example: building a record definition dynamically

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

## Compile-time reflection (`core.meta.reflection`)

`core.meta.reflection` defines the metadata records returned by `TypeInfo`. All
reflection is resolved at compile time with zero runtime cost.

### `TypeKind`

`TypeKind` has 17 variants: `Struct`, `Enum`, `Newtype`, `Unit`, `Protocol`,
`Tuple`, `Array`, `Slice`, `Reference`, `Pointer`, `Function`, `TypeParam`,
`Associated`, `Primitive`, `Never`, `Infer`, and `Unknown`. Helpers:
`is_compound()` (`Struct`, `Enum`, `Tuple`), `is_reference()` (`Reference`,
`Pointer`), `is_primitive()`, and `name() -> Text`.

### Reflection metadata records

| Type | Key fields & methods |
|---|---|
| `FieldInfo` | `name`, `index`, `type_name`, `type_kind`, `visibility`, `is_mutable`, `attributes`, `doc`, `span`; methods `has_attribute`, `get_attribute`, `is_public`, `is_private`, `is_tuple_field`, `accessor() -> Text` |
| `VariantInfo` | `name`, `index`, `kind: VariantKind` (`Unit`, `Tuple`, `Struct`), `fields`, `attributes`, `doc`, `span`; methods `has_attribute`, `get_attribute`, `is_unit`, `is_tuple`, `is_struct`, `pattern()`, `wildcard_pattern()` |
| `GenericParam` | `name`, `index`, `kind: GenericParamKind` (`Type`, `Lifetime`, `Const`), `bounds`, `default`, `span`; methods `has_bound`, `is_constrained`, `has_default`, `declaration()` |
| `ProtocolInfo` | `name`, `path`, `generics`, `super_protocols`, `associated_types: List<AssociatedTypeInfo>`, `required_methods`, `provided_methods`, `attributes`, `doc`, `span`; methods `is_marker`, `all_methods`, `has_associated_type`, `get_associated_type` |
| `FunctionInfo` | `name`, `path`, `generics`, `params: List<ParamInfo>`, `return_type`, `return_kind`, `is_async`, `is_const`, `is_unsafe`, `is_pure`, `is_meta`, `contexts`, `attributes`, `doc`, `visibility`, `span`; methods `self_param`, `is_method`, `is_static`, `non_self_params`, `requires_context`, `signature()` |
| `ParamInfo` | `name`, `index`, `type_name`, `type_kind`, `is_mut`, `is_self_param`, `self_kind: Maybe<SelfKind>` (`Value`, `Ref`, `RefMut`), `default`, `attributes`, `span`; methods `is_self`, `declaration()` |
| `Visibility` | `Public`, `Private`, `Crate`, `Super`, `In(Text)`; methods `is_public()`, `keyword() -> Maybe<Text>` |
| `PrimitiveType` | `Bool`, `Char`, `Int8`, `Int16`, `Int32`, `Int64`, `Int`, `UInt8`, `UInt16`, `UInt32`, `UInt64`, `ISize`, `USize`, `Float32`, `Float64`, `Text`, `Unit`; methods `name()`, `size()`, `is_numeric()`, `is_signed()`, `is_unsigned()`, `is_float()` |
| `TraitBound` | `protocol_name`, `protocol_path`, `type_args`, `associated_types`, `is_negative`, `is_maybe`, `span`; methods `syntax()`, `is_marker()`, `implies_copy()` |
| `LifetimeParam` | `name`, `index`, `bounds`, `is_static`, `is_anonymous`, `span`; methods `syntax()`, `declaration()`, `has_bounds()` |
| `OwnershipInfo` | `is_copy`, `is_clone`, `is_send`, `is_sync`, `has_drop`, `needs_drop`, `is_unpin`, `has_interior_mutability`, `blocking_fields`; methods `is_trivially_copyable()`, `is_thread_safe()`, `requires_cleanup()`, `non_copy_reason()` |
| `FieldOffset` | `name`, `offset`, `size`, `align`, `padding_before`; methods `end()`, `has_padding()` |
| `MethodResolution` | `function: FunctionInfo`, `source: MethodSource` (`Inherent`, `Protocol`, `Derived`, `Generated`), `providing_protocol: Maybe<Text>`, `is_default_impl: Bool` |

### Example: auditing padding and ownership at compile time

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

## Attributes and `@cfg` predicates (`core.meta.attribute`)

`Attribute` represents any `@name`, `@name = value`, or `@name(args...)`
annotation attached to an item, field, variant, parameter, or module.

| Type | Variants / key methods |
|---|---|
| `Attribute` | Constructors `simple(name)`, `with_value(name, value)`, `with_args(name, args)`; accessors `name()`, `span()`, `with_span(span)`, `is_simple()`, `has_args()`, `arg_count()`, `has_arg(name)`, `first_arg()`, `get_arg(index)`, `get_named_arg(name)`, `positional_args()`, `named_args()`, `as_string()`, `as_int()`, `as_bool()`, `as_ident_list()`, `as_key_values()`, `into_key_values()`; checks `is_cfg()`, `is_derive()`, `is_repr()`, `is_inline()`, `is_deprecated()`, `is_doc()`, `is_builtin()` |
| `AttributeStyle` | `Word`, `Value`, `Call` |
| `AttributeArg` | `positional(value)`, `named(name, value)`, `is_named()`, `has_name(&name)`, `as_string()`, `as_int()`, `as_bool()`, `as_ident()` |
| `MetaAttributeValue` | `Ident(Text)`, `String(Text)`, `Int(Int)`, `Float(Float64)`, `Bool(Bool)`, `Nested(List<AttributeArg>)`, `Eq { left: Text, right: Heap<MetaAttributeValue> }`, `Tokens(TokenStream)`; constructors `ident`, `string`, `int`, `bool`; checks `is_ident`, `as_ident`, `as_string` |
| `CfgPredicate` | `Simple(Text)`, `KeyValue { key: Text, value: Text }`, `All(List<CfgPredicate>)`, `Any(List<CfgPredicate>)`, `Not(Heap<CfgPredicate>)`; methods `from_attribute(&Attribute) -> Maybe<CfgPredicate>`, `as_key_value() -> Maybe<(Text, Text)>`, `evaluate() -> Bool` (intrinsic) |
| `DeriveInfo` | `derives: List<Text>`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<DeriveInfo>`, `derives(name: Text) -> Bool` |
| `ReprInfo` / `ReprKind` | `kind: ReprKind` (`Verum`, `C`, `Transparent`, `Int(Text)`), `align: Maybe<Int>`, `packed: Bool`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<ReprInfo>` |

### Read a configuration predicate

`core.meta.attribute.CfgPredicate.from_attribute` accepts a `cfg` attribute
with one argument. A positional identifier represents a flag. A named string
represents a key and its value. For `@cfg(target_os = "linux")`, calling
`as_key_value()` on the parsed predicate returns `Maybe.Some` containing
the pair `("target_os", "linux")`. The fields stay private. Flags and
compound predicates return `Maybe.None` from this accessor.

When constructing metadata programmatically, use `AttributeArg.named` with a
`MetaAttributeValue.string` for a named condition. A named identifier
cannot stand in for a string. A malformed child invalidates the entire
`all`, `any`, or `not` expression. The metadata reader accepts at most
**128 predicate nodes** along any path, counting the root.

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

## Source spans and locations (`core.meta.span`)

Source spans are named `MetaSpan` throughout `core.meta` (distinct from tracing
spans in `core.tracing`). Every `MetaSpan` carries an opaque source ID, a
hygiene context ID, and `SpanFlags { is_expansion, is_synthetic, is_hidden }`.

| Type | Constructors & methods |
|---|---|
| `MetaSpan` | Hygiene sites (compiler intrinsics): `call_site()`, `def_site()`, `mixed_site()`, `synthetic()`; inspection: `location() -> Maybe<SourceLocation>`, `start() -> Int`, `end() -> Int`, `len() -> Int`, `is_empty()`, `is_expansion()`, `is_synthetic()`, `source_text() -> Maybe<Text>`; transforms: `join(other)`, `subspan(start, end) -> Maybe<MetaSpan>`, `resolved_at_call_site()`, `resolved_at_def_site()`; predicates: `overlaps(&other)`, `contains(&other)`, `contains_offset(offset)`; protocols: `Clone`, `PartialEq`, `Eq`, `Ord`, `Debug` |
| `SourceLocation` | `SourceLocation { file: Text, line: Int, column: Int, offset: Int }`; `new(file, line, column, offset)`, `display() -> Text` (`"file:line:column"`); `Debug`, `PartialEq`, `Eq` |
| `SpanRange` | `SpanRange { start: MetaSpan, end: MetaSpan }`; `new(start, end)`, `single(span)`, `to_span()`, `start_location()`, `end_location()`, `contains(&span)` |
| `MultiSpan` | `empty()`, `from_span(span)`, `with_primary(span)`, `with_span(span, label)`, `is_empty()`, `primary_span()`, `iter() -> MultiSpanIter` (implements `IntoIterator` yielding `(MetaSpan, Maybe<Text>)` with the primary span first) |

- Use `call_site()` for user-facing diagnostics and generated code that should
  resolve in the caller's scope.
- Use `def_site()` for internal helper bindings that must not collide with
  caller identifiers.
- Use `mixed_site()` when a binding should resolve macro-internal names from
  `def_site()` while reporting diagnostics at `call_site()`.

---

## Outputs, errors, and resource limits (`core.meta`)

### `MetaOutput` protocol

Types implementing `MetaOutput` can be returned from `meta fn` entry points:

```verum
public type MetaOutput is protocol {
    meta fn emit(&self) using AstAccess;
};
```

Built-in compiler outputs are `TokenStream` (emits code), `()` (diagnostic or
side-effect-only meta functions), and `Result<T, E>` where `T: MetaOutput`.

### `MetaError` and `MetaResult<T>`

`public type MetaResult<T> is Result<T, MetaError>;` carries structured
compile-time failures across all 13 `MetaError` variants. Calling
`err.message() -> Text` formats a human-readable diagnostic string.

| Variant | Fields | Meaning |
|---|---|---|
| `AssetNotFound` | `{ path: Text }` | Requested `BuildAssets` path does not exist |
| `AssetReadError` | `{ path: Text, reason: Text }` | Asset could not be read or decoded as UTF-8 |
| `SyntaxError` | `{ message: Text, span: MetaSpan }` | Syntax error during AST manipulation |
| `ParseFailed` | `(List<ParseError>)` | Recovery parser collected one or more parse errors |
| `TypeError` | `{ expected: Text, found: Text }` | Type mismatch in reflection or meta evaluation |
| `RecursionLimit` | `{ depth: Int, limit: Int }` | Meta call stack exceeded the configured recursion limit |
| `IterationLimit` | `{ count: Int, limit: Int }` | Meta loop exceeded the configured iteration budget |
| `MemoryLimit` | `{ used: Int, limit: Int }` | Meta evaluator exceeded its memory budget |
| `Timeout` | `{ elapsed_ms: Int, limit_ms: Int }` | Meta execution exceeded its wall-clock timeout |
| `InvalidOperation` | `{ operation: Text, reason: Text }` | Operation is unsupported in the active context |
| `CacheError` | `{ key: Text, reason: Text }` | `MacroState` cache serialization or lookup failure |
| `MethodNotFound` | `{ type_name: Text, method_name: Text }` | Reflective method lookup failed |
| `Other` | `{ message: Text }` | Unclassified meta error |

### Default resource limits and version constants

| Constant | Type | Default value |
|---|---|---|
| `DEFAULT_RECURSION_LIMIT` | `Int` | `256` |
| `DEFAULT_ITERATION_LIMIT` | `Int` | `1_000_000` |
| `DEFAULT_MEMORY_LIMIT` | `Int` | `67_108_864` (64 MiB) |
| `DEFAULT_TIMEOUT_MS` | `Int` | `30_000` (30 seconds) |
| `VERSION` | `&Text` | `"0.1.0"` |
| `VERSION_INFO` | `(Int, Int, Int)` | `(0, 1, 0)` |

---

## Specialized meta submodules

### Advisory foundational attributes (`core.meta.diakrisis_attrs`)

This module parses five advisory attributes via ordinary Verum functions
without extending the core grammar. Each `parse_*` function validates an
`&Attribute` and returns `Maybe<T>` on match or `Maybe.None` on malformed
input.

:::note{title="Advisory classifiers vs computational properties"}
Verum tracks side effects at compile time through **computational properties**
(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) — Verum has no algebraic effects.
The `@effect(<kind>)` attribute parsed by `core.meta.diakrisis_attrs` is an
advisory foundational classifier (Kleisli-category metadata) that does not
alter compiler dispatch.
:::

| Attribute syntax | Parser & return type | Accepted arguments |
|---|---|---|
| `@effect(<kind>)` | `parse_effect_attr(&Attribute) -> Maybe<EffectAttr>` | One positional identifier parsed case-insensitively by `DiakrisisEffectKind.from_ident` (alias `EffectKind`): `pure`, `io`, `state`, `async`, `exception` (`exn`), `nondet` (`non_det`), `quantum` |
| `@infinity_category(<level>)` | `parse_infinity_category(&Attribute) -> Maybe<InfinityCategoryAttr>` | One positional argument producing `InfinityLevel`: non-negative integer `Finite(n)`, `omega` (`Omega`), or `omega_omega` (`OmegaOmega`) |
| `@autopoietic(epsilon = "...", depth = N)` | `parse_autopoietic(&Attribute) -> Maybe<AutopoieticAttr>` | Order-independent named arguments: `epsilon` (string) and `depth` (non-negative `Int`) |
| `@ludic_design` | `parse_ludic_design(&Attribute) -> Maybe<LudicDesignAttr>` | Zero arguments |
| `@cut_elimination` / `@cut_elimination(N)` / `@cut_elimination(bound = N)` | `parse_cut_elimination(&Attribute) -> Maybe<CutEliminationAttr>` | Zero arguments (defaults to `CUT_ELIMINATION_DEFAULT_BOUND = 1000`), one positional non-negative `Int`, or named `bound = <int>` |

### Framework and enactment hygiene (`core.meta.framework_hygiene`)

Enforces structural hygiene rules over `@framework(...)` and
`@enact(epsilon = "...")` declarations. Re-exported at `core.meta.*`.

| Rule | Function | Severity | Policy |
|---|---|---|---|
| **R1** | `validate_foundation_neutral_name(decl_name, decl_span)` (`name_has_brand_prefix`) | `Warning` | Rejects public axiom names starting with corpus brand prefixes (`diakrisis_`, `actic_`, `msfs_`, `uhm_`, `noesis_`, case-insensitive); corpus citations belong in `@framework(...)` |
| **R2** | `validate_epsilon_canonicalisable(epsilon_text, decl_span)` | `Warning` | Accepts primitive names (`ε_*`, `epsilon_*`) or ordinal strings over digits, `+`, `ω`, `Ω`, `·`, `²` with no leading/trailing/adjacent operators and standalone `Ω` only |
| **R3** | `validate_meta_classifier_uniqueness(tally, span)` | `Error` | Allows at most one meta-classifier candidate in a `MetaClassifierTally` (`meta_classifier_tally_new()`); two or more emit an error |

Batch entry point: `run_all_hygiene_rules(declarations, epsilon_uses, meta_classifier_tally, tally_span) -> List<HygieneDiagnostic>`. Supporting types:
`HygieneSeverity.{Info, Warning, Error}`, `severity_as_text`, `HygieneDiagnostic`, `hygiene_diagnostic`.

### Tactic metaprogramming (`core.meta.tactic`)

Distinct from `core.meta.quote` (which operates on compiler AST token streams),
`core.meta.tactic` defines an abstract metaprogramming term algebra `MetaTerm`
for modeling and normalizing tactic combinators as Verum data:

```verum
public type MetaTerm is
    | Quote  { public payload: Text }
    | Splice { public inner: Heap<MetaTerm> }
    | Reflect { public goal_name: Text }
    | Custom { public name: Text, public arg: Heap<MetaTerm> }
    | Seq    { public first: Heap<MetaTerm>, public second: Heap<MetaTerm> }
    | Const  { public payload: Text };
```

| Category | Functions |
|---|---|
| Smart constructors | `meta_quote(payload)`, `meta_splice(inner)`, `meta_reflect(goal_name)`, `meta_custom(name, arg)`, `meta_seq(first, second)`, `meta_const(payload)` |
| Predicates | `is_meta_value(t)` (`true` for `Quote` and `Const`), `references_elaborator(t, name)`, `meta_is_normal(t)` |
| Normalization | `beta_cancel(t)` (`splice(quote(e)) -> quote(e)` at the head), `meta_normalise(t)` (idempotent bottom-up β-cancellation and `Seq` elimination when `first` reduces to a value) |

External `Custom` elaborator dispatch and `Reflect` goal caching are performed
by the analyzer core and remain unevaluated in this pure surface module.

### Experimental proof oracle (`core.meta.oracle`)

:::caution{title="Experimental — untrusted candidate generator"}
`core.meta.oracle` is experimental and feature-gated. The external oracle is
**never trusted**: every candidate proof term it suggests must pass the Verum
type checker and the SMT verification pipeline before acceptance.
:::

| Item | Description |
|---|---|
| `OracleConfig` | `{ min_confidence: Float{>= 0.0, <= 1.0}, max_candidates: Int{>= 1, <= 16}, timeout_ms: Int{>= 100, <= 60_000}, model: Text }` |
| Presets & constants | `DEFAULT_MIN_CONFIDENCE` (`0.7`), `AGGRESSIVE_MIN_CONFIDENCE` (`0.4`), `default_oracle_config()` (0.7, 4 candidates, 5 s), `aggressive_oracle_config()` (0.4, 16 candidates, 30 s) |
| Response types | `OracleCandidate { proof_term, confidence, justification }`, `OracleResponse { candidates, goal, elapsed_ms }` |
| `OracleOutcome` | `Verified(OracleCandidate)` \| `NoCandidateVerified(OracleResponse)` \| `Timeout` \| `Unavailable` \| `BelowConfidenceThreshold` |
| Filtering helpers | `has_viable_candidate(&response, &config) -> Bool`, `filter_by_confidence(response, min_confidence) -> List<OracleCandidate>`, `candidate_count_above(&response, min_confidence) -> Int` |

---

## Conformance status

| Submodule | Status | Conformance suite & scope |
|---|---|---|
| `core.meta` (`mod.vr`) | **regression-only** | [core-tests/meta/mod](https://github.com/verum-lang/verum/tree/main/core-tests/meta/mod) — `MetaError` variants, default limit constants, `VERSION_INFO` |
| `core.meta.attribute` | **partial** | [core-tests/meta/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/meta/attribute) — `Attribute`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.quote` | **partial** | [core-tests/meta/quote](https://github.com/verum-lang/verum/tree/main/core-tests/meta/quote) — `QuoteBuilder`, `GroupBuilder`, convenience builders |
| `core.meta.span` | **partial** | [core-tests/meta/span](https://github.com/verum-lang/verum/tree/main/core-tests/meta/span) — `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.token` | **partial** | [core-tests/meta/token](https://github.com/verum-lang/verum/tree/main/core-tests/meta/token) — `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `Keyword`, `Literal`, `LexError` |
| `core.meta.contexts` | **partial** | [core-tests/meta/contexts](https://github.com/verum-lang/verum/tree/main/core-tests/meta/contexts) — data types and diagnostic/search enums (context dispatchers are compiler-provided) |
| `core.meta.reflection` | **regression-only** | [core-tests/meta/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/meta/reflection) — reflection data enums, `OwnershipInfo`, `FieldOffset` |
| `core.meta.diakrisis_attrs` | **regression-only** | [core-tests/meta/diakrisis_attrs](https://github.com/verum-lang/verum/tree/main/core-tests/meta/diakrisis_attrs) — all five advisory attribute parsers and rejection paths |
| `core.meta.framework_hygiene` | **regression-only** | [core-tests/meta/framework_hygiene](https://github.com/verum-lang/verum/tree/main/core-tests/meta/framework_hygiene) — rules R1–R3 and batch runner |
| `core.meta.tactic` | **regression-only** | [core-tests/meta/tactic](https://github.com/verum-lang/verum/tree/main/core-tests/meta/tactic) — `MetaTerm` constructors, β-cancellation, and normalization |
| `core.meta.oracle` | **regression-only** | [core-tests/meta/oracle](https://github.com/verum-lang/verum/tree/main/core-tests/meta/oracle) — `OracleConfig`, `OracleOutcome`, and confidence filters |

## See also

- **[Language → metaprogramming overview](/docs/language/meta/overview)** — user guide to `meta fn` and compile-time evaluation.
- **[Language → quote and hygiene](/docs/language/meta/quote-and-hygiene)** — hygiene semantics and quotation patterns.
- **[Language → staging](/docs/language/meta/staging)** — N-level staged metaprogramming and stage coherence.
- **[Language → attributes](/docs/language/attributes)** — built-in `@` attributes and `@cfg` evaluation.
- **[Reference → meta-functions](/docs/reference/meta-functions)** — canonical registry of `@name(...)` expression-position meta functions.
- **[Reference → tactics](/docs/reference/tactics)** — registered tactics targeted by `MetaTerm.Custom`.
- **[Stdlib → proof](/docs/stdlib/proof)** — proof-carrying bundles, refinement reflection, and tactic combinators.
- **[Stdlib → context](/docs/stdlib/context)** — runtime dependency-injection contexts.
