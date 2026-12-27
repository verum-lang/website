---
sidebar_position: 1
title: meta
description: "編譯期元程式設計 —— 能力上下文、語彙記號串流、準引用、反射、屬性、原始碼區間、策略元程式設計與衛生性。"
status: partial
status_detail: "直譯器一致性測試涵蓋了 core.meta 的純資料介面（attribute、quote、span、token 與 contexts 為 partial；mod、reflection、tactic、oracle、diakrisis_attrs 與 framework_hygiene 為 regression-only）。編譯器提供的上下文分派器會在編譯器的編譯期元求值器內部執行，而非透過獨立的執行階段程式庫。"
locale: "zh-tw"
canonicalId: "stdlib/meta"
canonicalSha256: "ced619b67fdbe4a6"
slug: "/zh-tw/docs/stdlib/meta"
---

# `core.meta` — 編譯期元程式設計 {#core-meta-compile-time-metaprogramming}

`core.meta` 是 Verum 用於編譯期元程式設計的標準程式庫介面。它位於標準程式庫分層架構（`core/rings.toml`）的 **Ring 4（`language-services`）**，完全在編譯期執行且零執行階段足跡，並在所有執行階段設定檔（包含 `@cfg(runtime = "embedded")` 與 `@cfg(runtime = "no_runtime")`）中以完全一致的方式運作。

當你需要編譯期程式碼產生、`@derive` 巨集、型別或記憶體佈局內省、建置期資產嵌入、AST 轉換、編譯期診斷、N 層分階段元程式設計，或策略（tactic）元程式設計時，請使用 `core.meta`。當參數多型已足夠時，請優先使用一般的泛型與協定；執行階段依賴注入則請使用 `core.context`。

## 快速入門 {#quick-start}

無需編譯期巨集展開，即可檢視純原始碼位置與語彙記號串流：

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

## 架構與上下文階層 {#architecture-and-context-hierarchy}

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

元能力依純計算至完整建置期工具鏈分層如下：

- **Level 0 — 純計算**：在 `meta fn` 內部進行算術、`Text`、集合、控制流程與模式比對不需要任何上下文。
- **Level 1 — 型別內省**：`TypeInfo` 可檢視欄位、變體、泛型、協定、記憶體佈局、擁有權語意與方法。
- **Level 2 — 語法與衛生性**：`AstAccess`、`Hygiene`、`TokenStream` 與 `quote { ... }` 可衛生性地剖析、轉換、格式化並輸出 Verum 程式碼。
- **Level 3 — 建置資源與診斷**：`BuildAssets` 載入唯讀專案檔案；`CompileDiag` 發出錯誤、警告、註記與結構化修正建議。
- **Level 4 — 元執行階段、分階段與工具**：`MetaRuntime`、`MacroState`、`StageInfo`、`CodeSearch`、`ProjectInfo`、`SourceMap`、`Schema`、`DepGraph` 與 `MetaBench` 支援記憶化（memoization）、N 層分階段（staging）、程式碼庫搜尋、結構描述驗證與編譯期效能分析。

### 選擇元上下文 {#choosing-a-meta-context}

| `meta fn` 內部任務 | 上下文（`core.meta.contexts`） | 典型操作 |
|---|---|---|
| 檢視結構欄位、列舉變體或記憶體佈局 | `TypeInfo` | `name_of<T>()`, `fields_of<T>()`, `variants_of<T>()` |
| 剖析或走訪傳入語法 | `AstAccess` | 將語彙記號串流剖析為不透明 AST 控制碼 |
| 產生不衝突的區域識別字 | `Hygiene` | `Hygiene.gensym("guard")` |
| 發出編譯期錯誤、警告或修正建議 | `CompileDiag` | 錨定至 `MetaSpan` 的結構化診斷訊息 |
| 嵌入或驗證建置期檔案與結構描述 | `BuildAssets`, `Schema`, `ProjectInfo` | 唯讀資產載入與資訊檔查詢 |
| 跨分階段求值保存狀態 | `MacroState`, `StageInfo`, `MetaRuntime` | 記憶化與 N 層分階段控制 |

### 與執行階段上下文的同構性 {#isomorphism-with-runtime-contexts}

元上下文與 `core.context` 中的執行階段上下文共用相同的 `using` 語法與代數規範，但由編譯器隱式提供：

| 面向 | 執行階段上下文（`core.context`） | 元上下文（`core.meta.contexts`） |
|---|---|---|
| 宣告 | `fn f() -> T using [C]` | `meta fn f() -> T using [C]` |
| 提供者 | 明確 `provide C = value` | 由編譯器隱式提供 |
| 額外開銷 | 執行階段插槽查詢（約 2–30 ns） | 零執行階段開銷（編譯期） |
| 上下文群組 | `using WebCtx = [A, B]` | `using MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` |
| 負向約束 | `using [!Database]` | `using [!BuildAssets]` |
| 隱式純度 | 選擇加入（`pure fn`） | 永遠為純函式（`meta fn` 隱式為純函式） |

:::note{title="掛載路徑：傘狀模組重新匯出與上下文"}
`core.meta` 在傘狀根目錄重新匯出核心資料型別（`TokenStream`、`Token`、`TokenKind`、`TokenTree`、`MetaSpan`、`SourceLocation`、`SpanRange`、反射記錄、`Attribute`、`AttributeArg`、`MetaOutput`、`MetaError`、`MetaResult`、診斷／搜尋／基準測試記錄，以及 `framework_hygiene` 符號）。

**14 個能力上下文**與 **15 個 `using` 上下文群組**則**不會**在傘狀根目錄重新匯出。請從 `core.meta.contexts` 明確掛載：

```verum
mount core.meta.{TokenStream, TypeKind, MetaSpan};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene};
```

諸如 `using MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]` 等上下文群組宣告於 `core.meta.contexts`；在撰寫跨模組元函式時，請於 `mount` 與 `using [...]` 子句中明確列出其組成的上下文。

特化子模組（`core.meta.quote`、`core.meta.tactic`、`core.meta.diakrisis_attrs`、`core.meta.oracle`）需以完整限定路徑掛載。
:::

## 快速開始：撰寫 `@derive` 巨集 {#quick-start-writing-a-derive-macro}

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

## 模組對照表 {#module-map}

| 模組 | 職責 | 主要項目 |
|---|---|---|
| `core.meta` | 傘狀重新匯出、輸出、錯誤與預設限制 | `MetaOutput`、`MetaError`、`MetaResult`、`DEFAULT_RECURSION_LIMIT`、`DEFAULT_ITERATION_LIMIT`、`DEFAULT_MEMORY_LIMIT`、`DEFAULT_TIMEOUT_MS`、`VERSION`、`VERSION_INFO` |
| `core.meta.contexts` | 編譯器提供的能力上下文、上下文群組與 AST 控制代碼 | 14 個上下文、15 個 `using` 群組、`ToTokens`、`MetaExpr`、`Type`、`Item`、`Pattern`、`Statement`、`MetaBlock`、`ParseResult`、`MetaParseError`、`DiagnosticBuilder`、`FormatOptions` |
| `core.meta.token` | 語彙記號串流、平衡語彙記號樹與詞法原語 | `TokenStream`、`TokenTree`、`TokenGroup`、`Token`、`TokenKind`、`Delimiter`、`Spacing`、`Keyword`、`Literal`、`StringKind`、`LexError` |
| `core.meta.quote` | 準引用內部機制與程式化語法建構器 | `QuoteBuilder`、`GroupBuilder`、`QuotePart`、`empty`、`ident`、`string`、`int`、`join_with`、`parens`、`braces`、`brackets` |
| `core.meta.reflection` | 零開銷編譯期型別與記憶體佈局內省 | `TypeKind`、`FieldInfo`、`VariantInfo`、`VariantKind`、`GenericParam`、`ProtocolInfo`、`FunctionInfo`、`ParamInfo`、`Visibility`、`PrimitiveType`、`TraitBound`、`LifetimeParam`、`OwnershipInfo`、`FieldOffset`、`MethodResolution` |
| `core.meta.attribute` | 屬性中繼資料與 `@cfg` / `@derive` / `@repr` 剖析器 | `Attribute`、`AttributeStyle`、`AttributeArg`、`MetaAttributeValue`、`CfgPredicate`、`DeriveInfo`、`ReprInfo`、`ReprKind` |
| `core.meta.span` | 原始碼區間、衛生性站點與多區間診斷 | `MetaSpan`、`SpanFlags`、`SourceLocation`、`SpanRange`、`MultiSpan`、`MultiSpanIter` |
| `core.meta.diakrisis_attrs` | 建議性基礎分類屬性 | `DiakrisisEffectKind`（`EffectKind`）、`EffectAttr`、`InfinityLevel`、`InfinityCategoryAttr`、`AutopoieticAttr`、`LudicDesignAttr`、`CutEliminationAttr`、`CUT_ELIMINATION_DEFAULT_BOUND`、`parse_*` |
| `core.meta.framework_hygiene` | 針對 `@framework` 與 `@enact` 的編譯期衛生性規則（R1–R3） | `HygieneSeverity`、`HygieneDiagnostic`、`MetaClassifierTally`、`validate_foundation_neutral_name`、`validate_epsilon_canonicalisable`、`validate_meta_classifier_uniqueness`、`run_all_hygiene_rules` |
| `core.meta.tactic` | 抽象策略元程式設計代數 | `MetaTerm`、`meta_quote`、`meta_splice`、`meta_reflect`、`meta_custom`、`meta_seq`、`meta_const`、`is_meta_value`、`references_elaborator`、`beta_cancel`、`meta_normalise`、`meta_is_normal` |
| `core.meta.oracle` | 實驗性證明建議 Oracle 介面 | `OracleConfig`、`OracleCandidate`、`OracleResponse`、`OracleOutcome`、`default_oracle_config`、`aggressive_oracle_config`、`has_viable_candidate`、`filter_by_confidence`、`candidate_count_above` |

---

## 能力上下文（`core.meta.contexts`） {#capability-contexts-core-meta-contexts}

全部 14 個上下文皆標註了 `@compiler_provided`。請僅為元函式請求所需範圍最窄的上下文或上下文群組，以便呼叫端與工具能稽核其建置期足跡。

### 核心與程式碼產生上下文 {#core-and-code-generation-contexts}

| 上下文 | 用途 | 主要操作 |
|---|---|---|
| `BuildAssets` | 唯讀且快取的專案資產載入（禁止 `..` 路徑遍歷、禁止寫入、禁止網路存取） | `load(path) -> MetaResult<List<Byte>>`、`load_text(path) -> MetaResult<Text>`、`exists(path) -> Bool`、`list_dir(path) -> MetaResult<List<Text>>`、`metadata(path) -> MetaResult<AssetMetadata>`、`project_root() -> Text`、`asset_dirs() -> List<Text>` |
| `TypeInfo` | 編譯期型別、協定、記憶體佈局、擁有權與方法反射 | `name_of<T>()`、`simple_name_of<T>()`、`module_of<T>()`、`kind_of<T>()`、`fields_of<T>()`、`variants_of<T>()`、`generics_of<T>()`、`protocols_of<T>()`、`implements<T, P>()`、`associated_types_of<T, P>()`、`attributes_of<T>()`、`has_attribute<T>(name)`、`get_attribute<T>(name)`、`doc_of<T>()`、`is_copy<T>()`、`is_send<T>()`、`is_sync<T>()`、`is_sized<T>()`、`type_id<T>()`、`functions_of<T>()`、`method_of<T>(name)`、`static_functions_of<T>()`、`instance_methods_of<T>()`、`bounds_of<T>()`、`lifetime_params_of<T>()`、`where_clause_of<T>()`、`field_offset<T>(name)`、`memory_layout_of<T>()`、`stride_of<T>()`、`ownership_of<T>()`、`needs_drop<T>()`、`super_types_of<T>()`、`inner_type_of<T>()`、`element_type_of<T>()`、`key_value_types_of<T>()` |
| `AstAccess` | 剖析、錯誤復原剖析、AST 走訪器、美化列印與巨集輸入存取 | `parse_expr`、`parse_type`、`parse_item`、`parse_pattern`、`parse_statement`、`parse_block`、`validate`、`call_site`、`def_site`、`mixed_site`、`input`、`attr_args`、`visit_expr`、`visit_type`、`visit_pattern`、`visit_statement`、`visit_item`、`visit_all_exprs`、`parse_expr_recovery`、`parse_type_recovery`、`parse_item_recovery`、`parse_items_recovery`、`pretty_print`、`pretty_print_with`、`pretty_print_expr`、`pretty_print_type`、`span_source`、`span_join`、`spans_overlap` |
| `CompileDiag` | 發出編譯器錯誤、警告、註記、說明訊息與結構化診斷 | `emit_error`、`emit_warning`、`emit_note`、`emit_help`、`emit_error_with_code`、`emit_warning_with_code`、`diagnostic() -> DiagnosticBuilder`、`has_errors()`、`error_count()`、`warning_count()` |
| `Hygiene` | 涵蓋區間站點、唯一符號與呼叫 ID 的統一衛生性外觀（facade） | `gensym(base) -> Text`、`call_site() -> MetaSpan`、`def_site() -> MetaSpan`、`mixed_site() -> MetaSpan`、`invocation_id() -> InvocationId`、`stage_unique_ident(base) -> Text` |

### 執行階段、快取與分階段上下文 {#runtime-caching-and-staging-contexts}

| 上下文 | 用途 | 主要操作 |
|---|---|---|
| `MetaRuntime` | Crate/模組識別、執行階段設定檔、資源限制、`Verum.toml` 組態與建置環境 | `crate_name()`、`module_path()`、`crate_version() -> (Int, Int, Int)`、`runtime_config() -> Text`、`compiler_version() -> (Int, Int, Int)`、`recursion_limit()`、`iteration_limit()`、`memory_limit()`、`timeout_ms()`、`config_get`、`config_get_int`、`config_get_bool`、`config_get_array`、`env(key)`、`is_ci()` |
| `MacroState` | 單次編譯期間的快取、記憶化、呼叫計數器與增量相依註冊 | `cache_get<T>`、`cache_set<T>`、`cache_has`、`cache_remove`、`cache_clear`、`memo<T>`、`memo_typed<K, V>`、`invocation_count()`、`invocation_id() -> UInt64`、`current_macro_name()`、`call_depth()`、`depend_on_file(path)`、`depend_on_type<T>()`、`depend_on_env(var)`、`cache_keys()`、`cache_stats() -> CacheStats` |
| `StageInfo` | N 層分階段元程式設計查詢、連貫性驗證、階段限制與產生追蹤 | `current_stage() -> UInt32`、`max_stage() -> UInt32`、`is_runtime()`、`is_compile_time()`、`is_max_stage()`、`is_valid_stage`、`is_valid_transition`、`quote_target_stage()`、`stage_unique_ident(base)`、`quote_depth()`、`function_stage(path)`、`functions_at_stage(level)`、`is_staged_enabled()`、`stage_config(key)`、`stage_iteration_limit()`、`stage_recursion_limit()`、`stage_memory_limit()`、`stage_timeout_ms()`、`can_generate(target)`、`generation_chain() -> List<StageRecord>`、`trace_marker(label) -> TraceMarker`、`stage_trace_markers()`、`generation_origin()`、`generation_source_function()` |

### 分析、工具鏈與驗證上下文 {#analysis-tooling-and-validation-contexts}

| 上下文 | 用途 | 主要操作 |
|---|---|---|
| `CodeSearch` | 跨程式碼庫搜尋函式、型別、使用處、AST 模式與模組圖 | `find_functions_with_attr`、`find_functions_by_pattern`、`find_functions_in_module`、`find_functions_by_return_type`、`find_types_implementing`、`find_types_with_attr`、`find_types_by_pattern`、`find_types_in_module`、`find_function_usages`、`find_type_usages`、`find_const_usages`、`find_pattern`、`find_string_literal`、`all_modules`、`module_public_items`、`module_dependencies`、`module_dependents` |
| `ProjectInfo` | 套件中繼資料、相依性、Cargo 風格功能旗標、目標三元組／架構／位元組序與建置路徑 | `package_name`、`package_version`、`package_authors`、`package_description`、`package_license`、`package_repository`、`dependencies`、`dev_dependencies`、`has_dependency`、`dependency_version`、`enabled_features`、`is_feature_enabled`、`default_features`、`target_triple`、`target_os`、`target_arch`、`is_debug`、`is_release`、`opt_level`、`target_pointer_width`、`target_endian`、`target_has_feature`、`project_root`、`source_dir`、`output_dir`、`manifest_path` |
| `SourceMap` | 追蹤產生的作用域並將產生的區間映射回原始碼區間 | `enter_generated(name)`、`exit_generated()`、`current_scope()`、`scope_path()`、`map_span_to_generator`、`map_span_to_source`、`get_source_span`、`synthetic_span(message)`、`add_line_directive(file, line)`、`get_mappings() -> List<SpanMapping>` |
| `Schema` | 依據宣告式結構描述對產生的 `TokenStream` 輸出進行結構驗證 | `function_schema() -> FunctionSchemaBuilder`、`type_schema() -> TypeSchemaBuilder`、`expr_schema() -> ExprSchemaBuilder`、`module_schema() -> ModuleSchemaBuilder`、`validate(code, schema)`、`validate_and_fix(code, schema)`、`is_function`、`is_type`、`is_expression`、`is_statement`、`is_item` |
| `DepGraph` | 模組相依查詢、循環偵測、拓撲／編譯順序與強連通分量（SCC） | `dependencies_of`、`transitive_dependencies`、`dependents_of`、`transitive_dependents`、`find_cycles`、`in_cycle_with`、`topological_order`、`compilation_order`、`depth`、`strongly_connected_components`、`leaf_modules`、`root_modules` |
| `MetaBench` | 編譯期計時、記憶體使用量追蹤與計數器（透過 `--bench-meta` 回報） | `start(name) -> BenchTimer`、`now_ns() -> UInt64`、`report`、`report_with_context`、`memory_usage`、`peak_memory`、`report_memory`、`count`、`count_by`、`get_count`、`all_results() -> List<BenchResult>`、`stats(name) -> Maybe<BenchStats>` |

### 階段連貫性規則 {#stage-coherence-rule}

在 N 層分階段元程式設計中，Stage `0` 是執行階段程式碼，Stage `1` 是標準 `meta fn`，而 Stage `N` 則宣告為 `meta(N) fn`。每個 `quote { ... }` 區塊會將階段**剛好降低一級**：

```text
Stage 3 ──► quote { } ──► Stage 2 ──► quote { } ──► Stage 1 ──► quote { } ──► Stage 0
```

編譯器會拒絕無效的階段層級（`E1001`）、從較低階段呼叫較高階段的函式（`E1002`）、quote 階段不符（`E1003`）、跨階段邊界傳回執行階段值（`E1004`），以及循環階段相依（`E1005`）。

### 支援的 AST 與公用程式型別 {#supporting-ast-and-utility-types}

`core.meta.contexts` 亦定義了編譯器不透明 AST 控制代碼（`MetaExpr`、`Type`、`Item`、`Pattern`、`Statement`、`MetaBlock`）、復原剖析載體（`ParseResult<T>`、`MetaParseError` — 在根目錄重新匯出為 `ParseError`）、格式化選項（含 `default()` / `compact()` 的 `FormatOptions` 與 `BraceStyle.{SameLine, NextLine, Adaptive}`）、結構化診斷（`DiagnosticBuilder`、`DiagnosticSeverity.{Error, Warning, Note, Help}`、`SpanLabel`、`Suggestion`、`SuggestionKind.{Note, Help, Fix}`），以及搜尋、結構描述、分階段與基準測試記錄（`AssetMetadata`、`CacheStats`、`StageRecord`、`TraceMarker`、`InvocationId`、`FunctionSearchResult`、`TypeSearchResult`、`UsageInfo`、`UsageContext`、`PatternMatch`、`ItemInfo`、`ItemKind`、`DependencyInfo`、`SpanMapping`、`CodeSchema`、`SchemaError`、`SchemaErrorSeverity.{Error, Warning, Info}`、`BenchTimer`、`BenchResult`、`BenchStats`）。

---

## 上下文群組（`core.meta.contexts`） {#context-groups-core-meta-contexts}

全部 15 個 `using` 群組皆定義於 `core.meta.contexts`：

| 群組 | 包含的上下文 | 典型用途 |
|---|---|---|
| `MetaCore` | `TypeInfo`、`AstAccess`、`CompileDiag`、`Hygiene` | 日常衛生性巨集與程式碼產生 |
| `MetaFull` | 全部 14 個元上下文 | 全功能元程式（請謹慎使用） |
| `MetaTypes` | `TypeInfo` | 具備最小權限的純型別內省 |
| `MetaSafe` | `TypeInfo`、`AstAccess`、`CompileDiag` | 不含 I/O 或快取的純語法轉換 |
| `MetaNoIO` | `TypeInfo`、`AstAccess`、`CompileDiag`、`MetaRuntime`、`MacroState`、`StageInfo`、`ProjectInfo`、`Hygiene` | 保證不含檔案 I/O（`!BuildAssets`）的豐富編譯期邏輯 |
| `MetaDerive` | `TypeInfo`、`AstAccess`、`CompileDiag`、`MacroState`、`Hygiene` | 具記憶化與衛生性的 `@derive` 巨集 |
| `MetaAttr` | `BuildAssets`、`TypeInfo`、`AstAccess`、`CompileDiag`、`MacroState`、`Hygiene` | 同時會讀取專案檔案的屬性巨集 |
| `MetaStaged` | `StageInfo`、`TypeInfo`、`AstAccess`、`CompileDiag`、`MacroState`、`Hygiene` | 多階段 `meta(N) fn` 程式碼產生器 |
| `MetaAnalysis` | `CodeSearch`、`TypeInfo`、`AstAccess`、`CompileDiag` | 登錄檔產生與基於模式的程式碼庫分析 |
| `MetaProject` | `ProjectInfo`、`TypeInfo`、`AstAccess`、`CompileDiag` | 目標或功能條件式的程式碼產生 |
| `MetaSourced` | `SourceMap`、`TypeInfo`、`AstAccess`、`CompileDiag` | 輸出精確產生器至原始碼區間映射的程式碼產生器 |
| `MetaValidated` | `Schema`、`TypeInfo`、`AstAccess`、`CompileDiag` | 依據結構描述驗證所輸出語彙記號的程式碼產生器 |
| `MetaDeps` | `DepGraph`、`ProjectInfo`、`CompileDiag` | 架構與循環檢查建置驗證 |
| `MetaProfiled` | `MetaBench`、`TypeInfo`、`AstAccess`、`CompileDiag` | 使用 `--bench-meta` 進行效能分析的插樁巨集 |
| `MetaTooling` | `CodeSearch`、`ProjectInfo`、`SourceMap`、`Schema`、`DepGraph`、`MetaBench`、`TypeInfo`、`AstAccess`、`CompileDiag`、`MacroState` | 完整的分析、驗證與效能分析套件 |

---

## 語彙記號串流（`core.meta.token`） {#token-streams-core-meta-token}

`TokenStream` 將平衡的原始碼表示為一連串 `TokenTree` 節點加上一個涵蓋的 `MetaSpan`。它實作了 `Clone`、`Add`（透過 `+` 串接串流）、`Debug` 與 `Display`。

### 核心型別 {#core-types}

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // 無可見字元的分組

public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint         // 緊接著另一個標點符號記號（例如 `->`、`&&`）
    | Alone;        // 與下一個記號分開

public type Literal is
    | Int { public value: Int, public suffix: Maybe<Text> }
    | Float { public value: Float64, public suffix: Maybe<Text> }
    | String { public value: Text, public kind: StringKind }   // Normal | Format | Raw | RawFormat
    | Char(Char)
    | Bool(Bool)
    | ByteString(Bytes);
```

### `TokenStream`、`Token` 與 `TokenGroup` API {#tokenstream-token-and-tokengroup-api}

| 型別 | 建構子與方法 |
|---|---|
| `TokenStream` | `empty()`、`from_token(t)`、`from_tree(tree)`、`from_trees(trees)`、`from_str(src) -> Result<Self, LexError>`（內建函式）、`ident(name)`、`literal(lit)`、`punct(ch, spacing)` |
| `TokenStream` 檢視 | `is_empty()`、`len()`、`span() -> MetaSpan`、`first() -> Maybe<&TokenTree>`、`last() -> Maybe<&TokenTree>`、`trees() -> &List<TokenTree>`、`trees_mut()`、`into_trees()`、`to_trees()`、`flatten() -> List<Token>` |
| `TokenStream` 編輯 | `append(other)`、`prepend(other)`、`push(tree)`、`insert(idx, tree)`、`remove(idx) -> (Self, Maybe<TokenTree>)`、`take(n)`、`skip(n)`、`split_at(idx) -> (Self, Self)`、`wrap(delimiter)`、`map(f)`、`filter(pred)`、`filter_map(f)`、`with_span(span)` |
| `TokenTree` | `span()`、`set_span(span)`、`is_token()`、`is_group()`、`as_token() -> Maybe<&Token>`、`as_group() -> Maybe<&TokenGroup>`、`flatten() -> List<Token>` |
| `TokenGroup` | `new(delimiter, tokens)`、`delimiter()`、`tokens() -> &TokenStream`、`tokens_mut()`、`into_tokens()` |
| `Delimiter` | `open() -> Maybe<Char>`、`close() -> Maybe<Char>` |
| `Token` | `ident(name)`、`ident_spanned(name, span)`、`keyword(kw)`、`literal(val)`、`punct(ch, spacing)`、`is_ident()`、`as_ident()`、`is_keyword()`、`as_keyword()`、`is_literal()`、`as_literal()`、`is_punct()`、`as_punct()`、`with_span(span)` |
| `Keyword` | `from_name(name: &Text) -> Maybe<Keyword>`（支援核心保留關鍵字 `let`、`fn`、`is` 以及上下文關鍵字如 `type`、`implement`、`protocol`、`using`、`provide`、`context`、`mount`、`meta`、`pure`、`async`、`await`） |
| `Literal` | `int(v)`、`float(v)`、`string(s)`、`format_string(s)`、`raw_string(s)`、`char(c)`、`bool(b)`、`as_int()`、`as_float()`、`as_string()` |
| `LexError` | `LexError { message: Text, span: MetaSpan }`、`LexError.new(message, span)`（依訊息實作 `Display`、`Debug`、`PartialEq`、`Eq`） |

### 範例：包裝與檢視語彙記號 {#example-wrapping-and-inspecting-tokens}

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

## 準引用與語法建構器（`core.meta.quote`） {#quasi-quotation-and-syntax-builders-core-meta-quote}

### `quote { ... }` 插值語法 {#quote-interpolation-syntax}

剖析器會將 `quote { ... }` 直接剖析為 `ExprKind::Quote`，並由元求值器在編譯時期求值過程中將拼接項目展開為 `TokenStream`。請注意，拼接 `Text` 值時會輸出字串字面值語彙記號；當要拼接到型別或欄位名稱位置時，請使用 `Token.ident(...)` 包裝識別碼名稱。

| 語法 | 意義 | 範例 |
|---|---|---|
| `$ident` | 插入目前作用域中的變數 | `let $name = 0;` |
| `${expr}` | 求值元運算式並拼接其語彙記號 | `fn ${fn_name}() -> Int { ${value} }` |
| `$[for x in iter { ... }]` | 依迭代器重複引用語彙記號 | `$[for f in fields { let n = Token.ident(f.name); self.$n, }]` |
| `$$` / `$$$` | 針對外層引用層級（`N-2`、`N-3`）的多階段拼接 | `quote { quote { $$outer_expr } }` |

### `ToTokens` 協定 {#totokens-protocol}

定義於 `core.meta.contexts`，`ToTokens` 標記能在編譯期轉換為 `TokenStream` 的型別：

```verum
public type ToTokens is protocol {
    meta fn to_tokens(&self) -> TokenStream using AstAccess;
};
```

內建實作涵蓋 `MetaExpr`、`core.meta.contexts.Type`、`Item`、`Pattern` 與 `TokenStream`。

### `QuoteBuilder`、`GroupBuilder` 與輔助函式 {#quotebuilder-groupbuilder-and-helpers}

當語法結構需於執行期動態決定時，`core.meta.quote` 提供了流暢的建構器 API 與獨立輔助函式：

| 項目 | 操作 |
|---|---|
| `QuoteBuilder` 建構子 | `new()`、`new_spanned(span)`、`with_span(span)`、`build() -> TokenStream` |
| `QuoteBuilder` 記號與字面值 | `ident(name)`、`keyword(kw)`、`punct(ch)`、`punct_joint(ch)`、`operator(op)`、`int_lit(v)`、`float_lit(v)`、`string_lit(v)`、`char_lit(v)`、`bool_lit(v)` |
| `QuoteBuilder` 分組 | `paren_open()`、`brace_open()`、`bracket_open()`（回傳 `GroupBuilder`）、`paren(ts)`、`brace(ts)`、`bracket(ts)`、`group(delim, ts)` |
| `QuoteBuilder` 拼接與範本 | `splice(ts)`、`interpolate<T: ToTokens>(v)`（使用 `AstAccess`）、`join<T: ToTokens>(items, sep)`（使用 `AstAccess`）、`let_binding(name, val)`、`function(name, params, ret, body)`、`type_def(name, def)`、`impl_block(proto, ty, body)` |
| `GroupBuilder` | `ident(name)`、`punct(ch)`、`keyword(kw)`、`splice(ts)`、`close() -> QuoteBuilder` |
| 獨立函式 | `empty()`、`ident(name)`、`string(val)`、`int(val)`、`join_with(streams, sep)`、`parens(ts)`、`braces(ts)`、`brackets(ts)` |

### 範例：動態建構記錄定義 {#example-building-a-record-definition-dynamically}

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

## 編譯期反射（`core.meta.reflection`） {#compile-time-reflection-core-meta-reflection}

`core.meta.reflection` 定義了由 `TypeInfo` 回傳的中繼資料記錄。所有反射皆在編譯期解析，零執行階段成本。

### `TypeKind` {#typekind}

`TypeKind` 共有 17 個變體：`Struct`、`Enum`、`Newtype`、`Unit`、`Protocol`、`Tuple`、`Array`、`Slice`、`Reference`、`Pointer`、`Function`、`TypeParam`、`Associated`、`Primitive`、`Never`、`Infer` 與 `Unknown`。輔助方法有：`is_compound()`（`Struct`、`Enum`、`Tuple`）、`is_reference()`（`Reference`、`Pointer`）、`is_primitive()` 與 `name() -> Text`。

### 反射中繼資料記錄 {#reflection-metadata-records}

| 型別 | 主要欄位與方法 |
|---|---|
| `FieldInfo` | `name`、`index`、`type_name`、`type_kind`、`visibility`、`is_mutable`、`attributes`、`doc`、`span`；方法 `has_attribute`、`get_attribute`、`is_public`、`is_private`、`is_tuple_field`、`accessor() -> Text` |
| `VariantInfo` | `name`、`index`、`kind: VariantKind`（`Unit`、`Tuple`、`Struct`）、`fields`、`attributes`、`doc`、`span`；方法 `has_attribute`、`get_attribute`、`is_unit`、`is_tuple`、`is_struct`、`pattern()`、`wildcard_pattern()` |
| `GenericParam` | `name`、`index`、`kind: GenericParamKind`（`Type`、`Lifetime`、`Const`）、`bounds`、`default`、`span`；方法 `has_bound`、`is_constrained`、`has_default`、`declaration()` |
| `ProtocolInfo` | `name`、`path`、`generics`、`super_protocols`、`associated_types: List<AssociatedTypeInfo>`、`required_methods`、`provided_methods`、`attributes`、`doc`、`span`；方法 `is_marker`、`all_methods`、`has_associated_type`、`get_associated_type` |
| `FunctionInfo` | `name`、`path`、`generics`、`params: List<ParamInfo>`、`return_type`、`return_kind`、`is_async`、`is_const`、`is_unsafe`、`is_pure`、`is_meta`、`contexts`、`attributes`、`doc`、`visibility`、`span`；方法 `self_param`、`is_method`、`is_static`、`non_self_params`、`requires_context`、`signature()` |
| `ParamInfo` | `name`、`index`、`type_name`、`type_kind`、`is_mut`、`is_self_param`、`self_kind: Maybe<SelfKind>`（`Value`、`Ref`、`RefMut`）、`default`、`attributes`、`span`；方法 `is_self`、`declaration()` |
| `Visibility` | `Public`、`Private`、`Crate`、`Super`、`In(Text)`；方法 `is_public()`、`keyword() -> Maybe<Text>` |
| `PrimitiveType` | `Bool`、`Char`、`Int8`、`Int16`、`Int32`、`Int64`、`Int`、`UInt8`、`UInt16`、`UInt32`、`UInt64`、`ISize`、`USize`、`Float32`、`Float64`、`Text`、`Unit`；方法 `name()`、`size()`、`is_numeric()`、`is_signed()`、`is_unsigned()`、`is_float()` |
| `TraitBound` | `protocol_name`、`protocol_path`、`type_args`、`associated_types`、`is_negative`、`is_maybe`、`span`；方法 `syntax()`、`is_marker()`、`implies_copy()` |
| `LifetimeParam` | `name`、`index`、`bounds`、`is_static`、`is_anonymous`、`span`；方法 `syntax()`、`declaration()`、`has_bounds()` |
| `OwnershipInfo` | `is_copy`、`is_clone`、`is_send`、`is_sync`、`has_drop`、`needs_drop`、`is_unpin`、`has_interior_mutability`、`blocking_fields`；方法 `is_trivially_copyable()`、`is_thread_safe()`、`requires_cleanup()`、`non_copy_reason()` |
| `FieldOffset` | `name`、`offset`、`size`、`align`、`padding_before`；方法 `end()`、`has_padding()` |
| `MethodResolution` | `function: FunctionInfo`、`source: MethodSource`（`Inherent`、`Protocol`、`Derived`、`Generated`）、`providing_protocol: Maybe<Text>`、`is_default_impl: Bool` |

### 範例：在編譯期稽核填補位元組與擁有權 {#example-auditing-padding-and-ownership-at-compile-time}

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

## 屬性與 `@cfg` 述詞（`core.meta.attribute`） {#attributes-and-cfg-predicates-core-meta-attribute}

`Attribute` 代表附加於項目、欄位、變體、參數或模組上的任何 `@name`、`@name = value` 或 `@name(args...)` 標註。

| 型別 | 變體／主要方法 |
|---|---|
| `Attribute` | 建構子 `simple(name)`、`with_value(name, value)`、`with_args(name, args)`；存取器 `name()`、`span()`、`with_span(span)`、`is_simple()`、`has_args()`、`arg_count()`、`has_arg(name)`、`first_arg()`、`get_arg(index)`、`get_named_arg(name)`、`positional_args()`、`named_args()`、`as_string()`、`as_int()`、`as_bool()`、`as_ident_list()`、`as_key_values()`、`into_key_values()`；檢查 `is_cfg()`、`is_derive()`、`is_repr()`、`is_inline()`、`is_deprecated()`、`is_doc()`、`is_builtin()` |
| `AttributeStyle` | `Word`、`Value`、`Call` |
| `AttributeArg` | `positional(value)`、`named(name, value)`、`is_named()`、`has_name(&name)`、`as_string()`、`as_int()`、`as_bool()`、`as_ident()` |
| `MetaAttributeValue` | `Ident(Text)`、`String(Text)`、`Int(Int)`、`Float(Float64)`、`Bool(Bool)`、`Nested(List<AttributeArg>)`、`Eq { left: Text, right: Heap<MetaAttributeValue> }`、`Tokens(TokenStream)`；建構子 `ident`、`string`、`int`、`bool`；檢查 `is_ident`、`as_ident`、`as_string` |
| `CfgPredicate` | `Simple(Text)`、`KeyValue { key: Text, value: Text }`、`All(List<CfgPredicate>)`、`Any(List<CfgPredicate>)`、`Not(Heap<CfgPredicate>)`；方法 `from_attribute(&Attribute) -> Maybe<CfgPredicate>`、`as_key_value() -> Maybe<(Text, Text)>`、`evaluate() -> Bool`（內建函式） |
| `DeriveInfo` | `derives: List<Text>`、`span: MetaSpan`；`from_attribute(&Attribute) -> Maybe<DeriveInfo>`、`derives(name: Text) -> Bool` |
| `ReprInfo` / `ReprKind` | `kind: ReprKind`（`Verum`、`C`、`Transparent`、`Int(Text)`）、`align: Maybe<Int>`、`packed: Bool`、`span: MetaSpan`；`from_attribute(&Attribute) -> Maybe<ReprInfo>` |

### 讀取組態述詞 {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` 接受帶有一個引數的 `cfg` 屬性。位置識別字代表旗標；具名文字代表鍵與其值。針對 `@cfg(target_os = "linux")`，在剖析後的述詞上呼叫 `as_key_value()` 會回傳包含數對 `("target_os", "linux")` 的 `Maybe.Some`。欄位本身保持私有。旗標與複合述詞會從此存取器回傳 `Maybe.None`。

當以程式方式建構中繼資料時，請對具名條件使用 `AttributeArg.named` 搭配 `MetaAttributeValue.string`。具名識別字無法替代文字。格式錯誤的子節點會使整個 `all`、`any` 或 `not` 運算式無效。中繼資料讀取器在任何路徑上最多接受 **128 個述詞節點**（含根節點）。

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

## 原始碼區間與位置（`core.meta.span`） {#source-spans-and-locations-core-meta-span}

整個 `core.meta` 中皆將原始碼區間命名為 `MetaSpan`（以區別於 `core.tracing` 中的追蹤區間）。每個 `MetaSpan` 都帶有不透明的來源 ID、衛生性上下文 ID，以及 `SpanFlags { is_expansion, is_synthetic, is_hidden }`。

| 型別 | 建構子與方法 |
|---|---|
| `MetaSpan` | 衛生性站點（編譯器內建函式）：`call_site()`、`def_site()`、`mixed_site()`、`synthetic()`；檢視：`location() -> Maybe<SourceLocation>`、`start() -> Int`、`end() -> Int`、`len() -> Int`、`is_empty()`、`is_expansion()`、`is_synthetic()`、`source_text() -> Maybe<Text>`；轉換：`join(other)`、`subspan(start, end) -> Maybe<MetaSpan>`、`resolved_at_call_site()`、`resolved_at_def_site()`；述詞：`overlaps(&other)`、`contains(&other)`、`contains_offset(offset)`；協定：`Clone`、`PartialEq`、`Eq`、`Ord`、`Debug` |
| `SourceLocation` | `SourceLocation { file: Text, line: Int, column: Int, offset: Int }`；`new(file, line, column, offset)`、`display() -> Text`（`"file:line:column"`）；`Debug`、`PartialEq`、`Eq` |
| `SpanRange` | `SpanRange { start: MetaSpan, end: MetaSpan }`；`new(start, end)`、`single(span)`、`to_span()`、`start_location()`、`end_location()`、`contains(&span)` |
| `MultiSpan` | `empty()`、`from_span(span)`、`with_primary(span)`、`with_span(span, label)`、`is_empty()`、`primary_span()`、`iter() -> MultiSpanIter`（實作 `IntoIterator`，依序產生 `(MetaSpan, Maybe<Text>)` 且主要區間在最前） |

- 對使用者可見的診斷訊息以及應在呼叫端作用域中解析的產生程式碼，請使用 `call_site()`。
- 不應與呼叫端識別字衝突的內部輔助繫結，請使用 `def_site()`。
- 當繫結應從 `def_site()` 解析巨集內部名稱，同時在 `call_site()` 回報診斷時，請使用 `mixed_site()`。

---

## 輸出、錯誤與資源限制（`core.meta`） {#outputs-errors-and-resource-limits-core-meta}

### `MetaOutput` 協定 {#metaoutput-protocol}

實作 `MetaOutput` 的型別可以從 `meta fn` 進入點回傳：

```verum
public type MetaOutput is protocol {
    meta fn emit(&self) using AstAccess;
};
```

內建的編譯器輸出包括 `TokenStream`（輸出程式碼）、`()`（僅用於診斷或純副作用的元函式），以及當 `T: MetaOutput` 時的 `Result<T, E>`。

### `MetaError` 與 `MetaResult<T>` {#metaerror-and-metaresult}

`public type MetaResult<T> is Result<T, MetaError>;` 攜帶橫跨全部 13 個 `MetaError` 變體的結構化編譯期失敗。呼叫 `err.message() -> Text` 可格式化為人類可讀的診斷字串。

| 變體 | 欄位 | 意義 |
|---|---|---|
| `AssetNotFound` | `{ path: Text }` | 所請求的 `BuildAssets` 路徑不存在 |
| `AssetReadError` | `{ path: Text, reason: Text }` | 無法讀取資產或無法以 UTF-8 解碼 |
| `SyntaxError` | `{ message: Text, span: MetaSpan }` | AST 操作期間發生語法錯誤 |
| `ParseFailed` | `(List<ParseError>)` | 復原剖析器收集到一或多個剖析錯誤 |
| `TypeError` | `{ expected: Text, found: Text }` | 反射或元求值發生型別不符 |
| `RecursionLimit` | `{ depth: Int, limit: Int }` | 元呼叫堆疊超過設定的遞迴上限 |
| `IterationLimit` | `{ count: Int, limit: Int }` | 元迴圈超過設定的疊代預算 |
| `MemoryLimit` | `{ used: Int, limit: Int }` | 元求值器超過其記憶體預算 |
| `Timeout` | `{ elapsed_ms: Int, limit_ms: Int }` | 元執行超過實際時間逾時上限 |
| `InvalidOperation` | `{ operation: Text, reason: Text }` | 該操作在目前活躍上下文中不受支援 |
| `CacheError` | `{ key: Text, reason: Text }` | `MacroState` 快取序列化或查詢失敗 |
| `MethodNotFound` | `{ type_name: Text, method_name: Text }` | 反射方法查詢失敗 |
| `Other` | `{ message: Text }` | 未分類的元錯誤 |

### 預設資源限制與版本常數 {#default-resource-limits-and-version-constants}

| 常數 | 型別 | 預設值 |
|---|---|---|
| `DEFAULT_RECURSION_LIMIT` | `Int` | `256` |
| `DEFAULT_ITERATION_LIMIT` | `Int` | `1_000_000` |
| `DEFAULT_MEMORY_LIMIT` | `Int` | `67_108_864`（64 MiB） |
| `DEFAULT_TIMEOUT_MS` | `Int` | `30_000`（30 秒） |
| `VERSION` | `&Text` | `"0.1.0"` |
| `VERSION_INFO` | `(Int, Int, Int)` | `(0, 1, 0)` |

---

## 特化元子模組 {#specialized-meta-submodules}

### 建議性基礎屬性（`core.meta.diakrisis_attrs`） {#advisory-foundational-attributes-core-meta-diakrisisattrs}

此模組透過一般 Verum 函式剖析五種建議性屬性，無須擴展核心文法。每個 `parse_*` 函式會驗證 `&Attribute`，符合時回傳 `Maybe<T>`，輸入格式不符時則回傳 `Maybe.None`。

:::note{title="建議性分類器與計算屬性"}
Verum 透過**計算屬性（computational properties）**（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`）在編譯期追蹤副作用——Verum 沒有代數效應（algebraic effects）。由 `core.meta.diakrisis_attrs` 剖析的 `@effect(<kind>)` 屬性是一種建議性基礎分類器（Kleisli 範疇中繼資料），不會改變編譯器分派。
:::

| 屬性語法 | 剖析器與回傳型別 | 接受的引數 |
|---|---|---|
| `@effect(<kind>)` | `parse_effect_attr(&Attribute) -> Maybe<EffectAttr>` | 一個位置識別字，由 `DiakrisisEffectKind.from_ident`（別名 `EffectKind`）不分大小寫剖析：`pure`、`io`、`state`、`async`、`exception`（`exn`）、`nondet`（`non_det`）、`quantum` |
| `@infinity_category(<level>)` | `parse_infinity_category(&Attribute) -> Maybe<InfinityCategoryAttr>` | 一個產生 `InfinityLevel` 的位置引數：非負整數 `Finite(n)`、`omega`（`Omega`）或 `omega_omega`（`OmegaOmega`） |
| `@autopoietic(epsilon = "...", depth = N)` | `parse_autopoietic(&Attribute) -> Maybe<AutopoieticAttr>` | 順序無關的具名引數：`epsilon`（文字）與 `depth`（非負 `Int`） |
| `@ludic_design` | `parse_ludic_design(&Attribute) -> Maybe<LudicDesignAttr>` | 零個引數 |
| `@cut_elimination` / `@cut_elimination(N)` / `@cut_elimination(bound = N)` | `parse_cut_elimination(&Attribute) -> Maybe<CutEliminationAttr>` | 零個引數（預設為 `CUT_ELIMINATION_DEFAULT_BOUND = 1000`）、一個位置非負 `Int`，或具名 `bound = <int>` |

### 框架與施行衛生性（`core.meta.framework_hygiene`） {#framework-and-enactment-hygiene-core-meta-frameworkhygiene}

對 `@framework(...)` 與 `@enact(epsilon = "...")` 宣告強制執行結構衛生性規則。於 `core.meta.*` 重新匯出。

| 規則 | 函式 | 嚴重性 | 原則 |
|---|---|---|---|
| **R1** | `validate_foundation_neutral_name(decl_name, decl_span)`（`name_has_brand_prefix`） | `Warning` | 拒絕以語料庫品牌前綴開頭的公開公理名稱（`diakrisis_`、`actic_`、`msfs_`、`uhm_`、`noesis_`，不分大小寫）；語料庫引用應置於 `@framework(...)` |
| **R2** | `validate_epsilon_canonicalisable(epsilon_text, decl_span)` | `Warning` | 接受原語名稱（`ε_*`、`epsilon_*`）或由數字、`+`、`ω`、`Ω`、`·`、`²` 組成的序數文字，且不得有前導／尾隨／相鄰運算子，且僅允許獨立的 `Ω` |
| **R3** | `validate_meta_classifier_uniqueness(tally, span)` | `Error` | 在單一 `MetaClassifierTally`（`meta_classifier_tally_new()`）中至多允許一個元分類器候選；兩個以上將發出錯誤 |

批次進入點：`run_all_hygiene_rules(declarations, epsilon_uses, meta_classifier_tally, tally_span) -> List<HygieneDiagnostic>`。支援型別：`HygieneSeverity.{Info, Warning, Error}`、`severity_as_text`、`HygieneDiagnostic`、`hygiene_diagnostic`。

### 策略元程式設計（`core.meta.tactic`） {#tactic-metaprogramming-core-meta-tactic}

不同於 `core.meta.quote`（操作編譯器 AST 記號串流），`core.meta.tactic` 定義了一個抽象元程式設計項代數 `MetaTerm`，用於將策略組合子建模與正規化為 Verum 資料：

```verum
public type MetaTerm is
    | Quote  { public payload: Text }
    | Splice { public inner: Heap<MetaTerm> }
    | Reflect { public goal_name: Text }
    | Custom { public name: Text, public arg: Heap<MetaTerm> }
    | Seq    { public first: Heap<MetaTerm>, public second: Heap<MetaTerm> }
    | Const  { public payload: Text };
```

| 類別 | 函式 |
|---|---|
| 智慧建構子 | `meta_quote(payload)`、`meta_splice(inner)`、`meta_reflect(goal_name)`、`meta_custom(name, arg)`、`meta_seq(first, second)`、`meta_const(payload)` |
| 述詞 | `is_meta_value(t)`（對 `Quote` 與 `Const` 為 `true`）、`references_elaborator(t, name)`、`meta_is_normal(t)` |
| 正規化 | `beta_cancel(t)`（於頭部執行 `splice(quote(e)) -> quote(e)`）、`meta_normalise(t)`（冪等的由下而上 β-消去，以及當 `first` 化簡為值時的 `Seq` 消除） |

外部 `Custom` 詳述器分派與 `Reflect` 目標快取由分析器核心執行，在此純介面模組中保持未求值狀態。

### 實驗性證明 Oracle（`core.meta.oracle`） {#experimental-proof-oracle-core-meta-oracle}

:::caution{title="實驗性功能 — 不可信任的候選產生器"}
`core.meta.oracle` 屬於實驗性功能並受功能旗標閘控。外部 Oracle **永遠不可信任**：它所建議的每個候選證明項都必須在獲得接受前，通過 Verum 型別檢查器與 SMT 驗證管線。
:::

| 項目 | 說明 |
|---|---|
| `OracleConfig` | `{ min_confidence: Float{>= 0.0, <= 1.0}, max_candidates: Int{>= 1, <= 16}, timeout_ms: Int{>= 100, <= 60_000}, model: Text }` |
| 預設組態與常數 | `DEFAULT_MIN_CONFIDENCE`（`0.7`）、`AGGRESSIVE_MIN_CONFIDENCE`（`0.4`）、`default_oracle_config()`（0.7、4 個候選、5 秒）、`aggressive_oracle_config()`（0.4、16 個候選、30 秒） |
| 回應型別 | `OracleCandidate { proof_term, confidence, justification }`、`OracleResponse { candidates, goal, elapsed_ms }` |
| `OracleOutcome` | `Verified(OracleCandidate)` \| `NoCandidateVerified(OracleResponse)` \| `Timeout` \| `Unavailable` \| `BelowConfidenceThreshold` |
| 過濾輔助函式 | `has_viable_candidate(&response, &config) -> Bool`、`filter_by_confidence(response, min_confidence) -> List<OracleCandidate>`、`candidate_count_above(&response, min_confidence) -> Int` |

---

## 一致性狀態 {#conformance-status}

| 子模組 | 狀態 | 一致性測試套件與範圍 |
|---|---|---|
| `core.meta`（`mod.vr`） | **regression-only** | [core-tests/meta/mod](https://github.com/verum-lang/verum/tree/main/core-tests/meta/mod) — `MetaError` 變體、預設限制常數、`VERSION_INFO` |
| `core.meta.attribute` | **partial** | [core-tests/meta/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/meta/attribute) — `Attribute`、`CfgPredicate`、`DeriveInfo`、`ReprInfo` |
| `core.meta.quote` | **partial** | [core-tests/meta/quote](https://github.com/verum-lang/verum/tree/main/core-tests/meta/quote) — `QuoteBuilder`、`GroupBuilder`、便利建構器 |
| `core.meta.span` | **partial** | [core-tests/meta/span](https://github.com/verum-lang/verum/tree/main/core-tests/meta/span) — `MetaSpan`、`SpanFlags`、`SourceLocation`、`SpanRange`、`MultiSpan` |
| `core.meta.token` | **partial** | [core-tests/meta/token](https://github.com/verum-lang/verum/tree/main/core-tests/meta/token) — `TokenStream`、`TokenTree`、`TokenGroup`、`Token`、`Keyword`、`Literal`、`LexError` |
| `core.meta.contexts` | **partial** | [core-tests/meta/contexts](https://github.com/verum-lang/verum/tree/main/core-tests/meta/contexts) — 資料型別與診斷／搜尋列舉（上下文分派器由編譯器提供） |
| `core.meta.reflection` | **regression-only** | [core-tests/meta/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/meta/reflection) — 反射資料列舉、`OwnershipInfo`、`FieldOffset` |
| `core.meta.diakrisis_attrs` | **regression-only** | [core-tests/meta/diakrisis_attrs](https://github.com/verum-lang/verum/tree/main/core-tests/meta/diakrisis_attrs) — 全五種建議性屬性剖析器與拒絕路徑 |
| `core.meta.framework_hygiene` | **regression-only** | [core-tests/meta/framework_hygiene](https://github.com/verum-lang/verum/tree/main/core-tests/meta/framework_hygiene) — 規則 R1–R3 與批次執行器 |
| `core.meta.tactic` | **regression-only** | [core-tests/meta/tactic](https://github.com/verum-lang/verum/tree/main/core-tests/meta/tactic) — `MetaTerm` 建構子、β-消去與正規化 |
| `core.meta.oracle` | **regression-only** | [core-tests/meta/oracle](https://github.com/verum-lang/verum/tree/main/core-tests/meta/oracle) — `OracleConfig`、`OracleOutcome` 與信心門檻過濾器 |

## 延伸閱讀 {#see-also}

- **[語言 → 元程式設計概觀](/zh-tw/docs/language/meta/overview)** —— `meta fn` 與編譯期求值的使用者指南。
- **[語言 → 引用與衛生性](/zh-tw/docs/language/meta/quote-and-hygiene)** —— 衛生性語意與引用模式。
- **[語言 → 分階段](/zh-tw/docs/language/meta/staging)** —— N 層分階段元程式設計與階段連貫性。
- **[語言 → 屬性](/zh-tw/docs/language/attributes)** —— 內建 `@` 屬性與 `@cfg` 求值。
- **[參考 → 元函式](/zh-tw/docs/reference/meta-functions)** —— `@name(...)` 運算式位置元函式的規範登錄表。
- **[參考 → 策略](/zh-tw/docs/reference/tactics)** —— 供 `MetaTerm.Custom` 鎖定的已註冊策略。
- **[標準程式庫 → proof](/zh-tw/docs/stdlib/proof)** —— 攜帶證明的封裝、精化反射與策略組合子。
- **[標準程式庫 → context](/zh-tw/docs/stdlib/context)** —— 執行階段依賴注入上下文。
