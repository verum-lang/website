---
sidebar_position: 1
title: "meta — 编译期元编程"
description: "编译期元编程——能力上下文、词法记号流、准引用、反射、属性、源码跨度、策略元编程与卫生性。"
status: partial
status_detail: "解释器一致性测试覆盖 core.meta 的纯数据接口（attribute、quote、span、token 和 contexts 为 partial；mod、reflection、tactic、oracle、diakrisis_attrs 和 framework_hygiene 为 regression-only）。编译器提供的上下文分派器在编译器的编译期元求值器内部执行，而非作为独立运行时库。"
locale: "zh"
canonicalId: "stdlib/meta"
canonicalSha256: "ced619b67fdbe4a6"
slug: "/zh/docs/stdlib/meta"
---

# `core.meta` — 编译期元编程 {#core-meta-compile-time-metaprogramming}

`core.meta` 是 Verum 用于编译期元编程的标准库接口。它位于标准库分层架构（`core/rings.toml`）的 **Ring 4（`language-services`）**，仅在编译期执行，运行时开销为零，并且在所有运行时配置文件（包括 `@cfg(runtime = "embedded")` 与 `@cfg(runtime = "no_runtime")`）下表现完全一致。

当你需要编译期代码生成、`@derive` 宏、类型或内存布局内省、构建期资源嵌入、AST 变换、编译期诊断、N 级分阶段元编程或策略元编程时，请使用 `core.meta`。若普通参数化多态已足够表达，请优先选用常规泛型与协议；运行时依赖注入请使用 `core.context`。

## 快速开始 {#quick-start}

无需编译期宏展开即可检查纯源码位置与词法记号流：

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

## 架构与上下文层级 {#architecture-and-context-hierarchy}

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

元编程能力按层次从纯计算逐步递进到完整的构建期工具链：

- **第 0 级 — 纯计算**：在 `meta fn` 内部执行算术运算、`Text`、集合、控制流和模式匹配无需任何上下文。
- **第 1 级 — 类型内省**：`TypeInfo` 检查字段、变体、泛型、协议、内存布局、所有权语义以及方法。
- **第 2 级 — 语法与卫生性**：`AstAccess`、`Hygiene`、`TokenStream` 与 `quote { ... }` 以卫生（hygienic）的方式解析、变换、格式化并发出 Verum 代码。
- **第 3 级 — 构建资源与诊断**：`BuildAssets` 以只读方式加载项目文件；`CompileDiag` 发出错误、警告、说明及结构化修复建议。
- **第 4 级 — 元运行时、分阶段与工具链**：`MetaRuntime`、`MacroState`、`StageInfo`、`CodeSearch`、`ProjectInfo`、`SourceMap`、`Schema`、`DepGraph` 和 `MetaBench` 支持记忆化缓存、N 级分阶段计算、代码库检索、Schema 校验以及编译期性能剖析。

### 选择元上下文 {#choosing-a-meta-context}

| `meta fn` 内的任务 | 上下文（`core.meta.contexts`） | 典型操作 |
|---|---|---|
| 检查记录字段、枚举变体或内存布局 | `TypeInfo` | `name_of<T>()`、`fields_of<T>()`、`variants_of<T>()` |
| 解析或遍历传入语法 | `AstAccess` | 将 Token 流解析为不透明 AST 句柄 |
| 生成互不冲突的局部标识符 | `Hygiene` | `Hygiene.gensym("guard")` |
| 发出编译期错误、警告或修复建议 | `CompileDiag` | 锚定至 `MetaSpan` 的结构化诊断信息 |
| 嵌入或校验构建期文件与 Schema | `BuildAssets`、`Schema`、`ProjectInfo` | 只读资源加载与清单查询 |
| 跨分阶段求值持久化状态 | `MacroState`、`StageInfo`、`MetaRuntime` | 记忆化缓存与 N 级分阶段控制 |

### 与运行时上下文的同构性 {#isomorphism-with-runtime-contexts}

元上下文与 `core.context` 中的运行时上下文共享同一套 `using` 语法和代数约束，但由编译器隐式提供：

| 维度 | 运行时上下文（`core.context`） | 元上下文（`core.meta.contexts`） |
|---|---|---|
| 声明形式 | `fn f() -> T using [C]` | `meta fn f() -> T using [C]` |
| 提供方 | 显式 `provide C = value` | 由编译器隐式提供 |
| 开销 | 运行时槽位查找（约 2–30 ns） | 运行时零开销（编译期执行） |
| 上下文组 | `using WebCtx = [A, B]` | `using MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` |
| 否定约束 | `using [!Database]` | `using [!BuildAssets]` |
| 隐式纯度 | 需显式标注（`pure fn`） | 始终为纯（`meta fn` 隐式为纯函数） |

:::note{title="挂载路径：伞形重导出 vs 上下文"}
`core.meta` 在伞形根路径重导出了核心数据类型（`TokenStream`、`Token`、`TokenKind`、`TokenTree`、`MetaSpan`、`SourceLocation`、`SpanRange`、反射记录类型、`Attribute`、`AttributeArg`、`MetaOutput`、`MetaError`、`MetaResult`、诊断/检索/基准测试记录以及 `framework_hygiene` 符号）。

**14 个能力上下文**与 **15 个 `using` 上下文组**并**未**在伞形根路径重导出，请从 `core.meta.contexts` 显式挂载：

```verum
mount core.meta.{TokenStream, TypeKind, MetaSpan};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene};
```

诸如 `using MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]` 等上下文组声明在 `core.meta.contexts` 中；跨模块编写元函数时，请在 `mount` 与 `using [...]` 子句中显式列出各个组成上下文。

专用子模块（`core.meta.quote`、`core.meta.tactic`、`core.meta.diakrisis_attrs`、`core.meta.oracle`）需按限定路径挂载。
:::

## 快速开始：编写 `@derive` 宏 {#quick-start-writing-a-derive-macro}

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

## 模块地图 {#module-map}

| 模块 | 职责 | 核心条目 |
|---|---|---|
| `core.meta` | 伞形重导出、输出、错误与默认资源上限 | `MetaOutput`、`MetaError`、`MetaResult`、`DEFAULT_RECURSION_LIMIT`、`DEFAULT_ITERATION_LIMIT`、`DEFAULT_MEMORY_LIMIT`、`DEFAULT_TIMEOUT_MS`、`VERSION`、`VERSION_INFO` |
| `core.meta.contexts` | 编译器提供的能力上下文、上下文组与 AST 句柄 | 14 个上下文、15 个 `using` 上下文组、`ToTokens`、`MetaExpr`、`Type`、`Item`、`Pattern`、`Statement`、`MetaBlock`、`ParseResult`、`MetaParseError`、`DiagnosticBuilder`、`FormatOptions` |
| `core.meta.token` | 词法记号流、平衡词法记号树与词法原语 | `TokenStream`、`TokenTree`、`TokenGroup`、`Token`、`TokenKind`、`Delimiter`、`Spacing`、`Keyword`、`Literal`、`StringKind`、`LexError` |
| `core.meta.quote` | 准引用内部机制与编程式语法构建器 | `QuoteBuilder`、`GroupBuilder`、`QuotePart`、`empty`、`ident`、`string`、`int`、`join_with`、`parens`、`braces`、`brackets` |
| `core.meta.reflection` | 零开销编译期类型与布局内省 | `TypeKind`、`FieldInfo`、`VariantInfo`、`VariantKind`、`GenericParam`、`ProtocolInfo`、`FunctionInfo`、`ParamInfo`、`Visibility`、`PrimitiveType`、`TraitBound`、`LifetimeParam`、`OwnershipInfo`、`FieldOffset`、`MethodResolution` |
| `core.meta.attribute` | 属性元数据与 `@cfg` / `@derive` / `@repr` 解析器 | `Attribute`、`AttributeStyle`、`AttributeArg`、`MetaAttributeValue`、`CfgPredicate`、`DeriveInfo`、`ReprInfo`、`ReprKind` |
| `core.meta.span` | 源码跨度、卫生性位点与多跨度诊断 | `MetaSpan`、`SpanFlags`、`SourceLocation`、`SpanRange`、`MultiSpan`、`MultiSpanIter` |
| `core.meta.diakrisis_attrs` | 提示性基础分类属性 | `DiakrisisEffectKind`（`EffectKind`）、`EffectAttr`、`InfinityLevel`、`InfinityCategoryAttr`、`AutopoieticAttr`、`LudicDesignAttr`、`CutEliminationAttr`、`CUT_ELIMINATION_DEFAULT_BOUND`、`parse_*` |
| `core.meta.framework_hygiene` | 面向 `@framework` 与 `@enact` 的编译期卫生规则（R1–R3） | `HygieneSeverity`、`HygieneDiagnostic`、`MetaClassifierTally`、`validate_foundation_neutral_name`、`validate_epsilon_canonicalisable`、`validate_meta_classifier_uniqueness`、`run_all_hygiene_rules` |
| `core.meta.tactic` | 抽象策略元编程代数 | `MetaTerm`、`meta_quote`、`meta_splice`、`meta_reflect`、`meta_custom`、`meta_seq`、`meta_const`、`is_meta_value`、`references_elaborator`、`beta_cancel`、`meta_normalise`、`meta_is_normal` |
| `core.meta.oracle` | 实验性证明建议预言机接口 | `OracleConfig`、`OracleCandidate`、`OracleResponse`、`OracleOutcome`、`default_oracle_config`、`aggressive_oracle_config`、`has_viable_candidate`、`filter_by_confidence`、`candidate_count_above` |

---

## 能力上下文（`core.meta.contexts`） {#capability-contexts-core-meta-contexts}

全部 14 个上下文均带有 `@compiler_provided` 注解。请仅请求元函数所需的最小上下文或上下文组，以便调用方与工具链审计其构建期权限足迹。

### 核心与代码生成上下文 {#core-and-code-generation-contexts}

| 上下文 | 用途 | 核心操作 |
|---|---|---|
| `BuildAssets` | 只读、带缓存的项目资源加载（禁止 `..` 路径穿越、禁止写入、无网络访问） | `load(path) -> MetaResult<List<Byte>>`、`load_text(path) -> MetaResult<Text>`、`exists(path) -> Bool`、`list_dir(path) -> MetaResult<List<Text>>`、`metadata(path) -> MetaResult<AssetMetadata>`、`project_root() -> Text`、`asset_dirs() -> List<Text>` |
| `TypeInfo` | 编译期类型、协议、内存布局、所有权与方法反射 | `name_of<T>()`、`simple_name_of<T>()`、`module_of<T>()`、`kind_of<T>()`、`fields_of<T>()`、`variants_of<T>()`、`generics_of<T>()`、`protocols_of<T>()`、`implements<T, P>()`、`associated_types_of<T, P>()`、`attributes_of<T>()`、`has_attribute<T>(name)`、`get_attribute<T>(name)`、`doc_of<T>()`、`is_copy<T>()`、`is_send<T>()`、`is_sync<T>()`、`is_sized<T>()`、`type_id<T>()`、`functions_of<T>()`、`method_of<T>(name)`、`static_functions_of<T>()`、`instance_methods_of<T>()`、`bounds_of<T>()`、`lifetime_params_of<T>()`、`where_clause_of<T>()`、`field_offset<T>(name)`、`memory_layout_of<T>()`、`stride_of<T>()`、`ownership_of<T>()`、`needs_drop<T>()`、`super_types_of<T>()`、`inner_type_of<T>()`、`element_type_of<T>()`、`key_value_types_of<T>()` |
| `AstAccess` | 解析、恢复式解析、AST 访问者、美化打印以及宏输入访问 | `parse_expr`、`parse_type`、`parse_item`、`parse_pattern`、`parse_statement`、`parse_block`、`validate`、`call_site`、`def_site`、`mixed_site`、`input`、`attr_args`、`visit_expr`、`visit_type`、`visit_pattern`、`visit_statement`、`visit_item`、`visit_all_exprs`、`parse_expr_recovery`、`parse_type_recovery`、`parse_item_recovery`、`parse_items_recovery`、`pretty_print`、`pretty_print_with`、`pretty_print_expr`、`pretty_print_type`、`span_source`、`span_join`、`spans_overlap` |
| `CompileDiag` | 发出编译器错误、警告、说明、帮助消息以及结构化诊断 | `emit_error`、`emit_warning`、`emit_note`、`emit_help`、`emit_error_with_code`、`emit_warning_with_code`、`diagnostic() -> DiagnosticBuilder`、`has_errors()`、`error_count()`、`warning_count()` |
| `Hygiene` | 统一封装跨度位点、唯一符号与调用 ID 的卫生性门面 | `gensym(base) -> Text`、`call_site() -> MetaSpan`、`def_site() -> MetaSpan`、`mixed_site() -> MetaSpan`、`invocation_id() -> InvocationId`、`stage_unique_ident(base) -> Text` |

### 运行时、缓存与分阶段上下文 {#runtime-caching-and-staging-contexts}

| 上下文 | 用途 | 核心操作 |
|---|---|---|
| `MetaRuntime` | Crate/模块标识、运行时配置、资源限制、`Verum.toml` 配置与构建环境 | `crate_name()`、`module_path()`、`crate_version() -> (Int, Int, Int)`、`runtime_config() -> Text`、`compiler_version() -> (Int, Int, Int)`、`recursion_limit()`、`iteration_limit()`、`memory_limit()`、`timeout_ms()`、`config_get`、`config_get_int`、`config_get_bool`、`config_get_array`、`env(key)`、`is_ci()` |
| `MacroState` | 单次编译缓存、记忆化、调用计数器与增量依赖注册 | `cache_get<T>`、`cache_set<T>`、`cache_has`、`cache_remove`、`cache_clear`、`memo<T>`、`memo_typed<K, V>`、`invocation_count()`、`invocation_id() -> UInt64`、`current_macro_name()`、`call_depth()`、`depend_on_file(path)`、`depend_on_type<T>()`、`depend_on_env(var)`、`cache_keys()`、`cache_stats() -> CacheStats` |
| `StageInfo` | N 级分阶段元编程查询、阶段一致性校验、阶段限制与生成链路追踪 | `current_stage() -> UInt32`、`max_stage() -> UInt32`、`is_runtime()`、`is_compile_time()`、`is_max_stage()`、`is_valid_stage`、`is_valid_transition`、`quote_target_stage()`、`stage_unique_ident(base)`、`quote_depth()`、`function_stage(path)`、`functions_at_stage(level)`、`is_staged_enabled()`、`stage_config(key)`、`stage_iteration_limit()`、`stage_recursion_limit()`、`stage_memory_limit()`、`stage_timeout_ms()`、`can_generate(target)`、`generation_chain() -> List<StageRecord>`、`trace_marker(label) -> TraceMarker`、`stage_trace_markers()`、`generation_origin()`、`generation_source_function()` |

### 分析、工具链与校验上下文 {#analysis-tooling-and-validation-contexts}

| 上下文 | 用途 | 核心操作 |
|---|---|---|
| `CodeSearch` | 代码库范围内搜索函数、类型、引用点、AST 模式与模块图 | `find_functions_with_attr`、`find_functions_by_pattern`、`find_functions_in_module`、`find_functions_by_return_type`、`find_types_implementing`、`find_types_with_attr`、`find_types_by_pattern`、`find_types_in_module`、`find_function_usages`、`find_type_usages`、`find_const_usages`、`find_pattern`、`find_string_literal`、`all_modules`、`module_public_items`、`module_dependencies`、`module_dependents` |
| `ProjectInfo` | 包元数据、依赖项、Cargo 风格特性开关、目标三元组/架构/字节序与构建路径 | `package_name`、`package_version`、`package_authors`、`package_description`、`package_license`、`package_repository`、`dependencies`、`dev_dependencies`、`has_dependency`、`dependency_version`、`enabled_features`、`is_feature_enabled`、`default_features`、`target_triple`、`target_os`、`target_arch`、`is_debug`、`is_release`、`opt_level`、`target_pointer_width`、`target_endian`、`target_has_feature`、`project_root`、`source_dir`、`output_dir`、`manifest_path` |
| `SourceMap` | 追踪生成作用域并将生成的跨度映射回源码跨度 | `enter_generated(name)`、`exit_generated()`、`current_scope()`、`scope_path()`、`map_span_to_generator`、`map_span_to_source`、`get_source_span`、`synthetic_span(message)`、`add_line_directive(file, line)`、`get_mappings() -> List<SpanMapping>` |
| `Schema` | 依据声明式 Schema 对生成的 `TokenStream` 输出进行结构校验 | `function_schema() -> FunctionSchemaBuilder`、`type_schema() -> TypeSchemaBuilder`、`expr_schema() -> ExprSchemaBuilder`、`module_schema() -> ModuleSchemaBuilder`、`validate(code, schema)`、`validate_and_fix(code, schema)`、`is_function`、`is_type`、`is_expression`、`is_statement`、`is_item` |
| `DepGraph` | 模块依赖查询、环路检测、拓扑/编译顺序以及强连通分量（SCC） | `dependencies_of`、`transitive_dependencies`、`dependents_of`、`transitive_dependents`、`find_cycles`、`in_cycle_with`、`topological_order`、`compilation_order`、`depth`、`strongly_connected_components`、`leaf_modules`、`root_modules` |
| `MetaBench` | 编译期耗时统计、内存占用追踪与计数器（通过 `--bench-meta` 报告） | `start(name) -> BenchTimer`、`now_ns() -> UInt64`、`report`、`report_with_context`、`memory_usage`、`peak_memory`、`report_memory`、`count`、`count_by`、`get_count`、`all_results() -> List<BenchResult>`、`stats(name) -> Maybe<BenchStats>` |

### 阶段一致性规则 {#stage-coherence-rule}

在 N 级分阶段元编程中，Stage `0` 是运行时代码，Stage `1` 是标准的 `meta fn`，Stage `N` 声明为 `meta(N) fn`。每个 `quote { ... }` 块将阶段层级**精确降低一级**：

```text
Stage 3 ──► quote { } ──► Stage 2 ──► quote { } ──► Stage 1 ──► quote { } ──► Stage 0
```

编译器会拒绝无效的阶段级别（`E1001`）、从低阶段调用高阶段函数（`E1002`）、quote 阶段不匹配（`E1003`）、跨阶段边界返回运行时值（`E1004`）以及循环阶段依赖（`E1005`）。

### 辅助 AST 与工具类型 {#supporting-ast-and-utility-types}

`core.meta.contexts` 还定义了编译器不透明 AST 句柄（`MetaExpr`、`Type`、`Item`、`Pattern`、`Statement`、`MetaBlock`）、恢复式解析载体（`ParseResult<T>`、`MetaParseError`——在根路径重导出为 `ParseError`）、格式化选项（带 `default()` / `compact()` 的 `FormatOptions` 以及 `BraceStyle.{SameLine, NextLine, Adaptive}`）、结构化诊断类型（`DiagnosticBuilder`、`DiagnosticSeverity.{Error, Warning, Note, Help}`、`SpanLabel`、`Suggestion`、`SuggestionKind.{Note, Help, Fix}`），以及检索、Schema、分阶段与基准测试记录类型（`AssetMetadata`、`CacheStats`、`StageRecord`、`TraceMarker`、`InvocationId`、`FunctionSearchResult`、`TypeSearchResult`、`UsageInfo`、`UsageContext`、`PatternMatch`、`ItemInfo`、`ItemKind`、`DependencyInfo`、`SpanMapping`、`CodeSchema`、`SchemaError`、`SchemaErrorSeverity.{Error, Warning, Info}`、`BenchTimer`、`BenchResult`、`BenchStats`）。

---

## 上下文组（`core.meta.contexts`） {#context-groups-core-meta-contexts}

`core.meta.contexts` 中定义了全部 15 个 `using` 上下文组：

| 上下文组 | 包含的上下文 | 典型用途 |
|---|---|---|
| `MetaCore` | `TypeInfo`、`AstAccess`、`CompileDiag`、`Hygiene` | 日常卫生宏与代码生成 |
| `MetaFull` | 全部 14 个元上下文 | 综合元程序（谨慎使用） |
| `MetaTypes` | `TypeInfo` | 仅需最小权限的纯类型内省 |
| `MetaSafe` | `TypeInfo`、`AstAccess`、`CompileDiag` | 无 I/O 且无缓存的纯语法变换 |
| `MetaNoIO` | `TypeInfo`、`AstAccess`、`CompileDiag`、`MetaRuntime`、`MacroState`、`StageInfo`、`ProjectInfo`、`Hygiene` | 保证不涉及文件 I/O（`!BuildAssets`）的复杂编译期逻辑 |
| `MetaDerive` | `TypeInfo`、`AstAccess`、`CompileDiag`、`MacroState`、`Hygiene` | 带记忆化缓存与卫生性的 `@derive` 宏 |
| `MetaAttr` | `BuildAssets`、`TypeInfo`、`AstAccess`、`CompileDiag`、`MacroState`、`Hygiene` | 需要同时读取项目文件的属性宏 |
| `MetaStaged` | `StageInfo`、`TypeInfo`、`AstAccess`、`CompileDiag`、`MacroState`、`Hygiene` | 多阶段 `meta(N) fn` 代码生成器 |
| `MetaAnalysis` | `CodeSearch`、`TypeInfo`、`AstAccess`、`CompileDiag` | 注册表生成与基于模式的代码库分析 |
| `MetaProject` | `ProjectInfo`、`TypeInfo`、`AstAccess`、`CompileDiag` | 基于目标平台或特性开关的条件代码生成 |
| `MetaSourced` | `SourceMap`、`TypeInfo`、`AstAccess`、`CompileDiag` | 产出精确生成器到源码跨度映射的代码生成器 |
| `MetaValidated` | `Schema`、`TypeInfo`、`AstAccess`、`CompileDiag` | 依据 Schema 校验所生成词法记号的代码生成器 |
| `MetaDeps` | `DepGraph`、`ProjectInfo`、`CompileDiag` | 架构约束与环路检测的构建期检查 |
| `MetaProfiled` | `MetaBench`、`TypeInfo`、`AstAccess`、`CompileDiag` | 配合 `--bench-meta` 进行性能剖析的插桩宏 |
| `MetaTooling` | `CodeSearch`、`ProjectInfo`、`SourceMap`、`Schema`、`DepGraph`、`MetaBench`、`TypeInfo`、`AstAccess`、`CompileDiag`、`MacroState` | 完整的分析、校验与性能剖析套件 |

---

## 词法记号流（`core.meta.token`） {#token-streams-core-meta-token}

`TokenStream` 将括号平衡的源码表示为一组 `TokenTree` 节点序列以及一个覆盖范围 `MetaSpan`。它实现了 `Clone`、`Add`（通过 `+` 拼接记号流）、`Debug` 和 `Display`。

### 核心类型 {#core-types}

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // 无可见定界符的分组

public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint         // 紧随另一个标点记号（例如 `->`、`&&`）
    | Alone;        // 与下一个记号分隔

public type Literal is
    | Int { public value: Int, public suffix: Maybe<Text> }
    | Float { public value: Float64, public suffix: Maybe<Text> }
    | String { public value: Text, public kind: StringKind }   // Normal | Format | Raw | RawFormat
    | Char(Char)
    | Bool(Bool)
    | ByteString(Bytes);
```

### `TokenStream`、`Token` 与 `TokenGroup` API {#tokenstream-token-and-tokengroup-api}

| 类型 | 构造器与方法 |
|---|---|
| `TokenStream` | `empty()`、`from_token(t)`、`from_tree(tree)`、`from_trees(trees)`、`from_str(src) -> Result<Self, LexError>`（内建原语）、`ident(name)`、`literal(lit)`、`punct(ch, spacing)` |
| `TokenStream` 检查 | `is_empty()`、`len()`、`span() -> MetaSpan`、`first() -> Maybe<&TokenTree>`、`last() -> Maybe<&TokenTree>`、`trees() -> &List<TokenTree>`、`trees_mut()`、`into_trees()`、`to_trees()`、`flatten() -> List<Token>` |
| `TokenStream` 编辑 | `append(other)`、`prepend(other)`、`push(tree)`、`insert(idx, tree)`、`remove(idx) -> (Self, Maybe<TokenTree>)`、`take(n)`、`skip(n)`、`split_at(idx) -> (Self, Self)`、`wrap(delimiter)`、`map(f)`、`filter(pred)`、`filter_map(f)`、`with_span(span)` |
| `TokenTree` | `span()`、`set_span(span)`、`is_token()`、`is_group()`、`as_token() -> Maybe<&Token>`、`as_group() -> Maybe<&TokenGroup>`、`flatten() -> List<Token>` |
| `TokenGroup` | `new(delimiter, tokens)`、`delimiter()`、`tokens() -> &TokenStream`、`tokens_mut()`、`into_tokens()` |
| `Delimiter` | `open() -> Maybe<Char>`、`close() -> Maybe<Char>` |
| `Token` | `ident(name)`、`ident_spanned(name, span)`、`keyword(kw)`、`literal(val)`、`punct(ch, spacing)`、`is_ident()`、`as_ident()`、`is_keyword()`、`as_keyword()`、`is_literal()`、`as_literal()`、`is_punct()`、`as_punct()`、`with_span(span)` |
| `Keyword` | `from_name(name: &Text) -> Maybe<Keyword>`（支持核心保留关键字 `let`、`fn`、`is` 以及上下文关键字如 `type`、`implement`、`protocol`、`using`、`provide`、`context`、`mount`、`meta`、`pure`、`async`、`await`） |
| `Literal` | `int(v)`、`float(v)`、`string(s)`、`format_string(s)`、`raw_string(s)`、`char(c)`、`bool(b)`、`as_int()`、`as_float()`、`as_string()` |
| `LexError` | `LexError { message: Text, span: MetaSpan }`、`LexError.new(message, span)`（按消息内容实现了 `Display`、`Debug`、`PartialEq`、`Eq`） |

### 示例：包装与检查词法记号 {#example-wrapping-and-inspecting-tokens}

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

## 准引用与语法构建器（`core.meta.quote`） {#quasi-quotation-and-syntax-builders-core-meta-quote}

### `quote { ... }` 插值语法 {#quote-interpolation-syntax}

解析器会直接将 `quote { ... }` 解析为 `ExprKind::Quote`，并在编译期求值期间由元求值器将拼接展开为 `TokenStream`。注意，直接拼接 `Text` 值会生成字符串字面量记号；当将标识符名称拼接到类型或字段名位置时，请使用 `Token.ident(...)` 进行包装。

| 语法 | 含义 | 示例 |
|---|---|---|
| `$ident` | 插值当前作用域中的变量 | `let $name = 0;` |
| `${expr}` | 求值元表达式并拼接其词法记号 | `fn ${fn_name}() -> Int { ${value} }` |
| `$[for x in iter { ... }]` | 遍历迭代器重复生成被引用记号 | `$[for f in fields { let n = Token.ident(f.name); self.$n, }]` |
| `$$` / `$$$` | 指向外层引用层级（`N-2`、`N-3`）的多阶段拼接 | `quote { quote { $$outer_expr } }` |

### `ToTokens` 协议 {#totokens-protocol}

`ToTokens` 定义在 `core.meta.contexts` 中，用于标记可在编译期转换为 `TokenStream` 的类型：

```verum
public type ToTokens is protocol {
    meta fn to_tokens(&self) -> TokenStream using AstAccess;
};
```

编译器已为 `MetaExpr`、`core.meta.contexts.Type`、`Item`、`Pattern` 和 `TokenStream` 提供内置实现。

### `QuoteBuilder`、`GroupBuilder` 与辅助函数 {#quotebuilder-groupbuilder-and-helpers}

当语法结构需要动态决定时，`core.meta.quote` 提供了流式构建器 API 与自由辅助函数：

| 条目 | 操作 |
|---|---|
| `QuoteBuilder` 构造器 | `new()`、`new_spanned(span)`、`with_span(span)`、`build() -> TokenStream` |
| `QuoteBuilder` 记号与字面量 | `ident(name)`、`keyword(kw)`、`punct(ch)`、`punct_joint(ch)`、`operator(op)`、`int_lit(v)`、`float_lit(v)`、`string_lit(v)`、`char_lit(v)`、`bool_lit(v)` |
| `QuoteBuilder` 分组 | `paren_open()`、`brace_open()`、`bracket_open()`（返回 `GroupBuilder`）、`paren(ts)`、`brace(ts)`、`bracket(ts)`、`group(delim, ts)` |
| `QuoteBuilder` 拼接与模板 | `splice(ts)`、`interpolate<T: ToTokens>(v)`（使用 `AstAccess`）、`join<T: ToTokens>(items, sep)`（使用 `AstAccess`）、`let_binding(name, val)`、`function(name, params, ret, body)`、`type_def(name, def)`、`impl_block(proto, ty, body)` |
| `GroupBuilder` | `ident(name)`、`punct(ch)`、`keyword(kw)`、`splice(ts)`、`close() -> QuoteBuilder` |
| 自由函数 | `empty()`、`ident(name)`、`string(val)`、`int(val)`、`join_with(streams, sep)`、`parens(ts)`、`braces(ts)`、`brackets(ts)` |

### 示例：动态构建记录定义 {#example-building-a-record-definition-dynamically}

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

## 编译期反射（`core.meta.reflection`） {#compile-time-reflection-core-meta-reflection}

`core.meta.reflection` 定义了 `TypeInfo` 返回的元数据记录类型。所有反射均在编译期解析，运行时零开销。

### `TypeKind` {#typekind}

`TypeKind` 包含 17 个变体：`Struct`、`Enum`、`Newtype`、`Unit`、`Protocol`、`Tuple`、`Array`、`Slice`、`Reference`、`Pointer`、`Function`、`TypeParam`、`Associated`、`Primitive`、`Never`、`Infer` 和 `Unknown`。辅助方法包括：`is_compound()`（`Struct`、`Enum`、`Tuple`）、`is_reference()`（`Reference`、`Pointer`）、`is_primitive()` 与 `name() -> Text`。

### 反射元数据记录 {#reflection-metadata-records}

| 类型 | 核心字段与方法 |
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

### 示例：在编译期审计填充字节与所有权 {#example-auditing-padding-and-ownership-at-compile-time}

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

## 属性与 `@cfg` 谓词（`core.meta.attribute`） {#attributes-and-cfg-predicates-core-meta-attribute}

`Attribute` 表示附加在条目、字段、变体、参数或模块上的任意 `@name`、`@name = value` 或 `@name(args...)` 注解。

| 类型 | 变体 / 核心方法 |
|---|---|
| `Attribute` | 构造器 `simple(name)`、`with_value(name, value)`、`with_args(name, args)`；访问器 `name()`、`span()`、`with_span(span)`、`is_simple()`、`has_args()`、`arg_count()`、`has_arg(name)`、`first_arg()`、`get_arg(index)`、`get_named_arg(name)`、`positional_args()`、`named_args()`、`as_string()`、`as_int()`、`as_bool()`、`as_ident_list()`、`as_key_values()`、`into_key_values()`；判断方法 `is_cfg()`、`is_derive()`、`is_repr()`、`is_inline()`、`is_deprecated()`、`is_doc()`、`is_builtin()` |
| `AttributeStyle` | `Word`、`Value`、`Call` |
| `AttributeArg` | `positional(value)`、`named(name, value)`、`is_named()`、`has_name(&name)`、`as_string()`、`as_int()`、`as_bool()`、`as_ident()` |
| `MetaAttributeValue` | `Ident(Text)`、`String(Text)`、`Int(Int)`、`Float(Float64)`、`Bool(Bool)`、`Nested(List<AttributeArg>)`、`Eq { left: Text, right: Heap<MetaAttributeValue> }`、`Tokens(TokenStream)`；构造器 `ident`、`string`、`int`、`bool`；检查 `is_ident`、`as_ident`、`as_string` |
| `CfgPredicate` | `Simple(Text)`、`KeyValue { key: Text, value: Text }`、`All(List<CfgPredicate>)`、`Any(List<CfgPredicate>)`、`Not(Heap<CfgPredicate>)`；方法 `from_attribute(&Attribute) -> Maybe<CfgPredicate>`、`as_key_value() -> Maybe<(Text, Text)>`、`evaluate() -> Bool`（内建原语） |
| `DeriveInfo` | `derives: List<Text>`、`span: MetaSpan`；`from_attribute(&Attribute) -> Maybe<DeriveInfo>`、`derives(name: Text) -> Bool` |
| `ReprInfo` / `ReprKind` | `kind: ReprKind`（`Verum`、`C`、`Transparent`、`Int(Text)`）、`align: Maybe<Int>`、`packed: Bool`、`span: MetaSpan`；`from_attribute(&Attribute) -> Maybe<ReprInfo>` |

### 读取配置谓词 {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` 接受带有一个参数的 `cfg` 属性。位置标识符表示一个标志（flag）。命名字符串表示一个键及其值。对于 `@cfg(target_os = "linux")`，在已解析的谓词上调用 `as_key_value()` 会返回包含键值对 `("target_os", "linux")` 的 `Maybe.Some`。其字段保持私有。标志和复合谓词从此访问器返回 `Maybe.None`。

在以编程方式构造元数据时，请为命名条件使用 `AttributeArg.named` 配合 `MetaAttributeValue.string`。命名标识符不能替代字符串。格式错误的子项会使整个 `all`、`any` 或 `not` 表达式失效。元数据读取器沿任意路径最多接受 **128 个谓词节点**（含根节点）。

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

## 源码跨度与位置（`core.meta.span`） {#source-spans-and-locations-core-meta-span}

在 `core.meta` 中，源码跨度统一命名为 `MetaSpan`（区别于 `core.tracing` 中的追踪跨度）。每个 `MetaSpan` 携带不透明的源码 ID、卫生性上下文 ID 以及 `SpanFlags { is_expansion, is_synthetic, is_hidden }`。

| 类型 | 构造器与方法 |
|---|---|
| `MetaSpan` | 卫生性位点（编译器内建原语）：`call_site()`、`def_site()`、`mixed_site()`、`synthetic()`；检查方法：`location() -> Maybe<SourceLocation>`、`start() -> Int`、`end() -> Int`、`len() -> Int`、`is_empty()`、`is_expansion()`、`is_synthetic()`、`source_text() -> Maybe<Text>`；变换方法：`join(other)`、`subspan(start, end) -> Maybe<MetaSpan>`、`resolved_at_call_site()`、`resolved_at_def_site()`；谓词：`overlaps(&other)`、`contains(&other)`、`contains_offset(offset)`；协议：`Clone`、`PartialEq`、`Eq`、`Ord`、`Debug` |
| `SourceLocation` | `SourceLocation { file: Text, line: Int, column: Int, offset: Int }`；`new(file, line, column, offset)`、`display() -> Text`（`"file:line:column"`）；`Debug`、`PartialEq`、`Eq` |
| `SpanRange` | `SpanRange { start: MetaSpan, end: MetaSpan }`；`new(start, end)`、`single(span)`、`to_span()`、`start_location()`、`end_location()`、`contains(&span)` |
| `MultiSpan` | `empty()`、`from_span(span)`、`with_primary(span)`、`with_span(span, label)`、`is_empty()`、`primary_span()`、`iter() -> MultiSpanIter`（实现 `IntoIterator`，先产出主跨度，元素类型为 `(MetaSpan, Maybe<Text>)`） |

- 对面向用户的诊断信息以及应在调用方作用域中解析的生成代码使用 `call_site()`。
- 对绝不能与调用方标识符冲突的内部辅助绑定使用 `def_site()`。
- 当绑定既需要从 `def_site()` 解析宏内部名称、又需要在 `call_site()` 报告诊断时，使用 `mixed_site()`。

---

## 输出、错误与资源限制（`core.meta`） {#outputs-errors-and-resource-limits-core-meta}

### `MetaOutput` 协议 {#metaoutput-protocol}

实现 `MetaOutput` 的类型可作为 `meta fn` 入口函数的返回值：

```verum
public type MetaOutput is protocol {
    meta fn emit(&self) using AstAccess;
};
```

编译器内置支持的输出类型包括 `TokenStream`（发出代码）、`()`（仅用于诊断或副作用的元函数）以及满足 `T: MetaOutput` 的 `Result<T, E>`。

### `MetaError` 与 `MetaResult<T>` {#metaerror-and-metaresult}

`public type MetaResult<T> is Result<T, MetaError>;` 在 `MetaError` 的全部 13 个变体中传递结构化编译期失败信息。调用 `err.message() -> Text` 可格式化可读的诊断字符串。

| 变体 | 字段 | 含义 |
|---|---|---|
| `AssetNotFound` | `{ path: Text }` | 请求的 `BuildAssets` 路径不存在 |
| `AssetReadError` | `{ path: Text, reason: Text }` | 资源无法读取或无法按 UTF-8 解码 |
| `SyntaxError` | `{ message: Text, span: MetaSpan }` | AST 操作期间发生语法错误 |
| `ParseFailed` | `(List<ParseError>)` | 恢复式解析器收集到一个或多个解析错误 |
| `TypeError` | `{ expected: Text, found: Text }` | 反射或元求值过程中发生类型不匹配 |
| `RecursionLimit` | `{ depth: Int, limit: Int }` | 元函数调用栈超出配置的递归上限 |
| `IterationLimit` | `{ count: Int, limit: Int }` | 元循环超出配置的迭代预算 |
| `MemoryLimit` | `{ used: Int, limit: Int }` | 元求值器超出其内存预算 |
| `Timeout` | `{ elapsed_ms: Int, limit_ms: Int }` | 元函数执行超出其挂钟时间上限 |
| `InvalidOperation` | `{ operation: Text, reason: Text }` | 当前上下文不支持该操作 |
| `CacheError` | `{ key: Text, reason: Text }` | `MacroState` 缓存序列化或查找失败 |
| `MethodNotFound` | `{ type_name: Text, method_name: Text }` | 反射方法查找失败 |
| `Other` | `{ message: Text }` | 未归类的元错误 |

### 默认资源限制与版本常量 {#default-resource-limits-and-version-constants}

| 常量 | 类型 | 默认值 |
|---|---|---|
| `DEFAULT_RECURSION_LIMIT` | `Int` | `256` |
| `DEFAULT_ITERATION_LIMIT` | `Int` | `1_000_000` |
| `DEFAULT_MEMORY_LIMIT` | `Int` | `67_108_864`（64 MiB） |
| `DEFAULT_TIMEOUT_MS` | `Int` | `30_000`（30 秒） |
| `VERSION` | `&Text` | `"0.1.0"` |
| `VERSION_INFO` | `(Int, Int, Int)` | `(0, 1, 0)` |

---

## 专用元编程子模块 {#specialized-meta-submodules}

### 提示性基础分类属性（`core.meta.diakrisis_attrs`） {#advisory-foundational-attributes-core-meta-diakrisisattrs}

该模块通过普通 Verum 函数解析五种提示性属性，无需扩展核心语法。每个 `parse_*` 函数校验一个 `&Attribute`，匹配时返回 `Maybe<T>`，格式错误时返回 `Maybe.None`。

:::note{title="提示性分类器 vs 计算属性"}
Verum 在编译期通过**计算属性**（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`）追踪副作用——Verum 没有代数效应（algebraic effects）。`core.meta.diakrisis_attrs` 解析的 `@effect(<kind>)` 属性是一种提示性的基础分类器（Kleisli 范畴元数据），不会改变编译器分派行为。
:::

| 属性语法 | 解析器与返回类型 | 可接受的参数 |
|---|---|---|
| `@effect(<kind>)` | `parse_effect_attr(&Attribute) -> Maybe<EffectAttr>` | 单个位置标识符，由 `DiakrisisEffectKind.from_ident`（别名 `EffectKind`）大小写不敏感地解析：`pure`、`io`、`state`、`async`、`exception`（`exn`）、`nondet`（`non_det`）、`quantum` |
| `@infinity_category(<level>)` | `parse_infinity_category(&Attribute) -> Maybe<InfinityCategoryAttr>` | 单个位置参数，产出 `InfinityLevel`：非负整数 `Finite(n)`、`omega`（`Omega`）或 `omega_omega`（`OmegaOmega`） |
| `@autopoietic(epsilon = "...", depth = N)` | `parse_autopoietic(&Attribute) -> Maybe<AutopoieticAttr>` | 与顺序无关的命名参数：`epsilon`（字符串）与 `depth`（非负 `Int`） |
| `@ludic_design` | `parse_ludic_design(&Attribute) -> Maybe<LudicDesignAttr>` | 零参数 |
| `@cut_elimination` / `@cut_elimination(N)` / `@cut_elimination(bound = N)` | `parse_cut_elimination(&Attribute) -> Maybe<CutEliminationAttr>` | 零参数（默认为 `CUT_ELIMINATION_DEFAULT_BOUND = 1000`）、单个非负整数位置参数，或命名参数 `bound = <int>` |

### 框架与实施卫生性（`core.meta.framework_hygiene`） {#framework-and-enactment-hygiene-core-meta-frameworkhygiene}

对 `@framework(...)` 和 `@enact(epsilon = "...")` 声明强制执行结构卫生性规则。已在 `core.meta.*` 处重导出。

| 规则 | 函数 | 严重级别 | 策略 |
|---|---|---|---|
| **R1** | `validate_foundation_neutral_name(decl_name, decl_span)`（`name_has_brand_prefix`） | `Warning` | 拒绝以语料库品牌前缀（`diakrisis_`、`actic_`、`msfs_`、`uhm_`、`noesis_`，不区分大小写）开头的公开公理名称；语料库引用应标注在 `@framework(...)` 中 |
| **R2** | `validate_epsilon_canonicalisable(epsilon_text, decl_span)` | `Warning` | 接受原语名称（`ε_*`、`epsilon_*`）或由数字、`+`、`ω`、`Ω`、`·`、`²` 组成的序数字符串，不允许首尾或相邻运算符，且仅允许单独出现的 `Ω` |
| **R3** | `validate_meta_classifier_uniqueness(tally, span)` | `Error` | 在 `MetaClassifierTally`（`meta_classifier_tally_new()`）中至多允许一个元分类器候选；出现两个及以上时发出错误 |

批量入口函数：`run_all_hygiene_rules(declarations, epsilon_uses, meta_classifier_tally, tally_span) -> List<HygieneDiagnostic>`。辅助类型：`HygieneSeverity.{Info, Warning, Error}`、`severity_as_text`、`HygieneDiagnostic`、`hygiene_diagnostic`。

### 策略元编程（`core.meta.tactic`） {#tactic-metaprogramming-core-meta-tactic}

与操作编译器 AST 词法记号流的 `core.meta.quote` 不同，`core.meta.tactic` 定义了一个抽象元编程项代数 `MetaTerm`，用于将策略组合子建模和规范化为 Verum 数据：

```verum
public type MetaTerm is
    | Quote  { public payload: Text }
    | Splice { public inner: Heap<MetaTerm> }
    | Reflect { public goal_name: Text }
    | Custom { public name: Text, public arg: Heap<MetaTerm> }
    | Seq    { public first: Heap<MetaTerm>, public second: Heap<MetaTerm> }
    | Const  { public payload: Text };
```

| 类别 | 函数 |
|---|---|
| 智能构造器 | `meta_quote(payload)`、`meta_splice(inner)`、`meta_reflect(goal_name)`、`meta_custom(name, arg)`、`meta_seq(first, second)`、`meta_const(payload)` |
| 谓词 | `is_meta_value(t)`（对 `Quote` 和 `Const` 为 `true`）、`references_elaborator(t, name)`、`meta_is_normal(t)` |
| 规范化 | `beta_cancel(t)`（在头部执行 `splice(quote(e)) -> quote(e)`）、`meta_normalise(t)`（幂等的自底向上 β-消去，并在 `first` 归约为值时消除 `Seq`） |

外部 `Custom` 繁饰器（elaborator）分派与 `Reflect` 目标缓存由分析器核心执行，在此纯表面模块中保持未求值状态。

### 实验性证明预言机（`core.meta.oracle`） {#experimental-proof-oracle-core-meta-oracle}

:::caution{title="实验性功能 —— 不可信候选生成器"}
`core.meta.oracle` 属于实验性且受特性开关门控的功能。外部预言机**绝不被直接信任**：它所建议的每一个候选证明项都必须通过 Verum 类型检查器与 SMT 验证管线，方可被接受。
:::

| 条目 | 说明 |
|---|---|
| `OracleConfig` | `{ min_confidence: Float{>= 0.0, <= 1.0}, max_candidates: Int{>= 1, <= 16}, timeout_ms: Int{>= 100, <= 60_000}, model: Text }` |
| 预设与常量 | `DEFAULT_MIN_CONFIDENCE`（`0.7`）、`AGGRESSIVE_MIN_CONFIDENCE`（`0.4`）、`default_oracle_config()`（0.7、4 个候选、5 秒）、`aggressive_oracle_config()`（0.4、16 个候选、30 秒） |
| 响应类型 | `OracleCandidate { proof_term, confidence, justification }`、`OracleResponse { candidates, goal, elapsed_ms }` |
| `OracleOutcome` | `Verified(OracleCandidate)` \| `NoCandidateVerified(OracleResponse)` \| `Timeout` \| `Unavailable` \| `BelowConfidenceThreshold` |
| 过滤辅助函数 | `has_viable_candidate(&response, &config) -> Bool`、`filter_by_confidence(response, min_confidence) -> List<OracleCandidate>`、`candidate_count_above(&response, min_confidence) -> Int` |

---

## 一致性状态 {#conformance-status}

| 子模块 | 状态 | 一致性测试套件与范围 |
|---|---|---|
| `core.meta` (`mod.vr`) | **regression-only** | [core-tests/meta/mod](https://github.com/verum-lang/verum/tree/main/core-tests/meta/mod) —— `MetaError` 变体、默认资源限制常量、`VERSION_INFO` |
| `core.meta.attribute` | **partial** | [core-tests/meta/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/meta/attribute) —— `Attribute`、`CfgPredicate`、`DeriveInfo`、`ReprInfo` |
| `core.meta.quote` | **partial** | [core-tests/meta/quote](https://github.com/verum-lang/verum/tree/main/core-tests/meta/quote) —— `QuoteBuilder`、`GroupBuilder`、便捷构建器 |
| `core.meta.span` | **partial** | [core-tests/meta/span](https://github.com/verum-lang/verum/tree/main/core-tests/meta/span) —— `MetaSpan`、`SpanFlags`、`SourceLocation`、`SpanRange`、`MultiSpan` |
| `core.meta.token` | **partial** | [core-tests/meta/token](https://github.com/verum-lang/verum/tree/main/core-tests/meta/token) —— `TokenStream`、`TokenTree`、`TokenGroup`、`Token`、`Keyword`、`Literal`、`LexError` |
| `core.meta.contexts` | **partial** | [core-tests/meta/contexts](https://github.com/verum-lang/verum/tree/main/core-tests/meta/contexts) —— 数据类型与诊断/检索枚举（上下文分派器由编译器提供） |
| `core.meta.reflection` | **regression-only** | [core-tests/meta/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/meta/reflection) —— 反射数据枚举、`OwnershipInfo`、`FieldOffset` |
| `core.meta.diakrisis_attrs` | **regression-only** | [core-tests/meta/diakrisis_attrs](https://github.com/verum-lang/verum/tree/main/core-tests/meta/diakrisis_attrs) —— 全部五个提示性属性解析器与拒绝路径 |
| `core.meta.framework_hygiene` | **regression-only** | [core-tests/meta/framework_hygiene](https://github.com/verum-lang/verum/tree/main/core-tests/meta/framework_hygiene) —— 规则 R1–R3 与批量运行器 |
| `core.meta.tactic` | **regression-only** | [core-tests/meta/tactic](https://github.com/verum-lang/verum/tree/main/core-tests/meta/tactic) —— `MetaTerm` 构造器、β-消去与规范化 |
| `core.meta.oracle` | **regression-only** | [core-tests/meta/oracle](https://github.com/verum-lang/verum/tree/main/core-tests/meta/oracle) —— `OracleConfig`、`OracleOutcome` 与置信度过滤器 |

## 另请参阅 {#see-also}

- **[语言 → 元编程概览](/zh/docs/language/meta/overview)** —— `meta fn` 与编译期求值用户指南。
- **[语言 → 引用与卫生性](/zh/docs/language/meta/quote-and-hygiene)** —— 卫生性语义与引用模式。
- **[语言 → 分阶段](/zh/docs/language/meta/staging)** —— N 级分阶段元编程与阶段一致性。
- **[语言 → 属性](/zh/docs/language/attributes)** —— 内置 `@` 属性与 `@cfg` 求值。
- **[参考 → 元函数](/zh/docs/reference/meta-functions)** —— 表达式位置 `@name(...)` 元函数的规范注册表。
- **[参考 → 策略](/zh/docs/reference/tactics)** —— `MetaTerm.Custom` 所指向的已注册策略。
- **[标准库 → proof](/zh/docs/stdlib/proof)** —— 携证数据包（proof-carrying bundles）、精化反射与策略组合子。
- **[标准库 → context](/zh/docs/stdlib/context)** —— 运行时依赖注入上下文。
