---
sidebar_position: 1
title: meta
description: "コンパイル時メタプログラミング — ケイパビリティコンテキスト、トークンストリーム、準クォート、リフレクション、属性、スパン、タクティク・メタプログラミング、および衛生管理。"
status: partial
status_detail: "インタプリタ適合性テストでは core.meta 全体の純粋データサーフェスをカバーしています（attribute、quote、span、token、contexts は partial、mod、reflection、tactic、oracle、diakrisis_attrs、framework_hygiene は regression-only）。コンパイラ提供のコンテキストディスパッチャは、独立したランタイムライブラリではなくコンパイラのコンパイル時メタ評価器内で実行されます。"
locale: "ja"
canonicalId: "stdlib/meta"
canonicalSha256: "ced619b67fdbe4a6"
slug: "/ja/docs/stdlib/meta"
---

# `core.meta` — コンパイル時メタプログラミング {#core-meta-compile-time-metaprogramming}

`core.meta` は Verum のコンパイル時メタプログラミング向け標準ライブラリサーフェスです。標準ライブラリ階層アーキテクチャ（`core/rings.toml`）の **Ring 4（`language-services`）** に位置し、実行時フットプリントゼロでコンパイル時にのみ実行され、`@cfg(runtime = "embedded")` や `@cfg(runtime = "no_runtime")` を含むすべてのランタイムプロファイルで同一に動作します。

コンパイル時コード生成、`@derive` マクロ、型やレイアウトのイントロスペクション、ビルド時アセット埋め込み、AST 変換、コンパイル時診断、N レベルのステージドメタプログラミング、またはタクティク・メタプログラミングが必要な場合に `core.meta` を使用してください。パラメトリック多相で十分な場合はまず通常のジェネリクスとプロトコルを選択し、実行時の依存性注入には `core.context` を使用してください。

## クイックスタート {#quick-start}

コンパイル時のマクロ展開を必要とせずに、純粋なソース位置とトークンストリームを検査します：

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

## アーキテクチャとコンテキスト階層 {#architecture-and-context-hierarchy}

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

メタケイパビリティは、純粋な計算から完全なビルド時ツーリングまで階層化されています。

- **レベル 0 — 純粋な計算**：`meta fn` 内部での算術、`Text`、コレクション、制御フロー、パターンマッチングにはコンテキストは不要です。
- **レベル 1 — 型イントロスペクション**：`TypeInfo` はフィールド、バリアント、ジェネリクス、プロトコル、メモリレイアウト、所有権セマンティクス、メソッドを検査します。
- **レベル 2 — 構文と衛生管理**：`AstAccess`、`Hygiene`、`TokenStream`、および `quote { ... }` は、Verum コードを衛生的にパース、変換、整形、および出力します。
- **レベル 3 — ビルドリソースと診断**：`BuildAssets` は読み取り専用のプロジェクトファイルを読み込み、`CompileDiag` はエラー、警告、注記、構造化修正提案を出力します。
- **レベル 4 — メタランタイム、ステージング、およびツーリング**：`MetaRuntime`、`MacroState`、`StageInfo`、`CodeSearch`、`ProjectInfo`、`SourceMap`、`Schema`、`DepGraph`、および `MetaBench` は、メモ化、N レベルステージング、コードベース検索、スキーマ検証、コンパイル時プロファイリングをサポートします。

### メタコンテキストの選択 {#choosing-a-meta-context}

| `meta fn` 内でのタスク | コンテキスト (`core.meta.contexts`) | 代表的な操作 |
|---|---|---|
| 構造体フィールド、列挙型バリアント、レイアウトの検査 | `TypeInfo` | `name_of<T>()`、`fields_of<T>()`、`variants_of<T>()` |
| 入力構文のパースまたは走査 | `AstAccess` | トークンストリームを不透明な AST ハンドルへパース |
| 衝突しないローカル識別子の生成 | `Hygiene` | `Hygiene.gensym("guard")` |
| コンパイル時エラー、警告、修正ヒントの出力 | `CompileDiag` | `MetaSpan` に紐付いた構造化診断メッセージ |
| ビルド時ファイルやスキーマの埋め込み・検証 | `BuildAssets`、`Schema`、`ProjectInfo` | 読み取り専用アセットの読み込みとマニフェスト照会 |
| ステージド評価をまたいだ状態の永続化 | `MacroState`、`StageInfo`、`MetaRuntime` | メモ化と N レベルステージング制御 |

### ランタイムコンテキストとの同型性 {#isomorphism-with-runtime-contexts}

メタコンテキストは `core.context` のランタイムコンテキストと同じ `using` 構文と代数的規律を共有しますが、コンパイラによって暗黙的に供給されます。

| 観点 | ランタイムコンテキスト（`core.context`） | メタコンテキスト（`core.meta.contexts`） |
|---|---|---|
| 宣言 | `fn f() -> T using [C]` | `meta fn f() -> T using [C]` |
| プロバイダ | 明示的な `provide C = value` | コンパイラによって暗黙的に供給 |
| オーバーヘッド | 実行時スロットルックアップ（約 2–30 ns） | 実行時オーバーヘッドゼロ（コンパイル時） |
| コンテキストグループ | `using WebCtx = [A, B]` | `using MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` |
| 否定境界 | `using [!Database]` | `using [!BuildAssets]` |
| 暗黙の純粋性 | オプトイン（`pure fn`） | 常に純粋（`meta fn` は暗黙的に純粋） |

:::note{title="マウントパス：アンブレラ再エクスポートとコンテキスト"}
`core.meta` はアンブレラルートでコアデータ型（`TokenStream`、`Token`、`TokenKind`、`TokenTree`、`MetaSpan`、`SourceLocation`、`SpanRange`、リフレクションレコード、`Attribute`、`AttributeArg`、`MetaOutput`、`MetaError`、`MetaResult`、診断/検索/ベンチマークレコード、および `framework_hygiene` シンボル）を再エクスポートします。

**14 個のケイパビリティコンテキスト**と **15 個の `using` コンテキストグループ**は、アンブレラルートでは**再エクスポートされません**。`core.meta.contexts` から明示的にマウントしてください。

```verum
mount core.meta.{TokenStream, TypeKind, MetaSpan};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene};
```

`using MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]` のようなコンテキストグループは `core.meta.contexts` で宣言されています。モジュールを跨ぐメタ関数を記述する際は、`mount` 句と `using [...]` 句に構成コンテキストを明示的に列挙してください。

特化型サブモジュール（`core.meta.quote`、`core.meta.tactic`、`core.meta.diakrisis_attrs`、`core.meta.oracle`）は修飾パスでマウントします。
:::

## クイックスタート：`@derive` マクロの作成 {#quick-start-writing-a-derive-macro}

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

## モジュールマップ {#module-map}

| モジュール | 役割 | 主な項目 |
|---|---|---|
| `core.meta` | アンブレラ再エクスポート、出力、エラー、デフォルト制限値 | `MetaOutput`, `MetaError`, `MetaResult`, `DEFAULT_RECURSION_LIMIT`, `DEFAULT_ITERATION_LIMIT`, `DEFAULT_MEMORY_LIMIT`, `DEFAULT_TIMEOUT_MS`, `VERSION`, `VERSION_INFO` |
| `core.meta.contexts` | コンパイラ提供のケイパビリティコンテキスト、コンテキストグループ、AST ハンドル | 14 コンテキスト、15 `using` グループ、`ToTokens`, `MetaExpr`, `Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`, `ParseResult`, `MetaParseError`, `DiagnosticBuilder`, `FormatOptions` |
| `core.meta.token` | トークンストリーム、括弧対応トークンツリー、字句プリミティブ | `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `TokenKind`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | 準クォート内部機構およびプログラマティック構文ビルダー | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `empty`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | ゼロオーバーヘッドのコンパイル時型・レイアウトイントロスペクション | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `PrimitiveType`, `TraitBound`, `LifetimeParam`, `OwnershipInfo`, `FieldOffset`, `MethodResolution` |
| `core.meta.attribute` | 属性メタデータおよび `@cfg` / `@derive` / `@repr` パーサ | `Attribute`, `AttributeStyle`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo`, `ReprKind` |
| `core.meta.span` | ソーススパン、衛生サイト、マルチスパン診断 | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan`, `MultiSpanIter` |
| `core.meta.diakrisis_attrs` | 助言的な基礎分類属性 | `DiakrisisEffectKind` (`EffectKind`), `EffectAttr`, `InfinityLevel`, `InfinityCategoryAttr`, `AutopoieticAttr`, `LudicDesignAttr`, `CutEliminationAttr`, `CUT_ELIMINATION_DEFAULT_BOUND`, `parse_*` |
| `core.meta.framework_hygiene` | `@framework` および `@enact` に対するコンパイル時衛生規則（R1–R3） | `HygieneSeverity`, `HygieneDiagnostic`, `MetaClassifierTally`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable`, `validate_meta_classifier_uniqueness`, `run_all_hygiene_rules` |
| `core.meta.tactic` | 抽象タクティク・メタプログラミング代数 | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_seq`, `meta_const`, `is_meta_value`, `references_elaborator`, `beta_cancel`, `meta_normalise`, `meta_is_normal` |
| `core.meta.oracle` | 実験的証明提案オラクルサーフェス | `OracleConfig`, `OracleCandidate`, `OracleResponse`, `OracleOutcome`, `default_oracle_config`, `aggressive_oracle_config`, `has_viable_candidate`, `filter_by_confidence`, `candidate_count_above` |

---

## ケイパビリティコンテキスト（`core.meta.contexts`） {#capability-contexts-core-meta-contexts}

14 個すべてのコンテキストには `@compiler_provided` アノテーションが付与されています。呼び出し側とツールがそのビルド時フットプリントを監査できるよう、メタ関数が必要とする最も狭いコンテキストまたはコンテキストグループのみを要求してください。

### コアおよびコード生成コンテキスト {#core-and-code-generation-contexts}

| コンテキスト | 目的 | 主な操作 |
|---|---|---|
| `BuildAssets` | 読み取り専用かつキャッシュされたプロジェクトアセット読み込み（`..` パストラバーサル不可、書き込み不可、ネットワーク不可） | `load(path) -> MetaResult<List<Byte>>`, `load_text(path) -> MetaResult<Text>`, `exists(path) -> Bool`, `list_dir(path) -> MetaResult<List<Text>>`, `metadata(path) -> MetaResult<AssetMetadata>`, `project_root() -> Text`, `asset_dirs() -> List<Text>` |
| `TypeInfo` | コンパイル時の型、プロトコル、レイアウト、所有権、メソッドのリフレクション | `name_of<T>()`, `simple_name_of<T>()`, `module_of<T>()`, `kind_of<T>()`, `fields_of<T>()`, `variants_of<T>()`, `generics_of<T>()`, `protocols_of<T>()`, `implements<T, P>()`, `associated_types_of<T, P>()`, `attributes_of<T>()`, `has_attribute<T>(name)`, `get_attribute<T>(name)`, `doc_of<T>()`, `is_copy<T>()`, `is_send<T>()`, `is_sync<T>()`, `is_sized<T>()`, `type_id<T>()`, `functions_of<T>()`, `method_of<T>(name)`, `static_functions_of<T>()`, `instance_methods_of<T>()`, `bounds_of<T>()`, `lifetime_params_of<T>()`, `where_clause_of<T>()`, `field_offset<T>(name)`, `memory_layout_of<T>()`, `stride_of<T>()`, `ownership_of<T>()`, `needs_drop<T>()`, `super_types_of<T>()`, `inner_type_of<T>()`, `element_type_of<T>()`, `key_value_types_of<T>()` |
| `AstAccess` | パース、エラー回復パース、AST ビジタ、整形出力、およびマクロ入力アクセス | `parse_expr`, `parse_type`, `parse_item`, `parse_pattern`, `parse_statement`, `parse_block`, `validate`, `call_site`, `def_site`, `mixed_site`, `input`, `attr_args`, `visit_expr`, `visit_type`, `visit_pattern`, `visit_statement`, `visit_item`, `visit_all_exprs`, `parse_expr_recovery`, `parse_type_recovery`, `parse_item_recovery`, `parse_items_recovery`, `pretty_print`, `pretty_print_with`, `pretty_print_expr`, `pretty_print_type`, `span_source`, `span_join`, `spans_overlap` |
| `CompileDiag` | コンパイラエラー、警告、注記、ヘルプメッセージ、構造化診断の出力 | `emit_error`, `emit_warning`, `emit_note`, `emit_help`, `emit_error_with_code`, `emit_warning_with_code`, `diagnostic() -> DiagnosticBuilder`, `has_errors()`, `error_count()`, `warning_count()` |
| `Hygiene` | スパンサイト、一意シンボル、呼び出し ID を統合する衛生管理ファサード | `gensym(base) -> Text`, `call_site() -> MetaSpan`, `def_site() -> MetaSpan`, `mixed_site() -> MetaSpan`, `invocation_id() -> InvocationId`, `stage_unique_ident(base) -> Text` |

### ランタイム、キャッシュ、ステージングコンテキスト {#runtime-caching-and-staging-contexts}

| コンテキスト | 目的 | 主な操作 |
|---|---|---|
| `MetaRuntime` | クレート/モジュール識別、ランタイムプロファイル、リソース制限、`Verum.toml` 設定、ビルド環境 | `crate_name()`, `module_path()`, `crate_version() -> (Int, Int, Int)`, `runtime_config() -> Text`, `compiler_version() -> (Int, Int, Int)`, `recursion_limit()`, `iteration_limit()`, `memory_limit()`, `timeout_ms()`, `config_get`, `config_get_int`, `config_get_bool`, `config_get_array`, `env(key)`, `is_ci()` |
| `MacroState` | コンパイル単位のキャッシュ、メモ化、呼び出しカウンタ、インクリメンタル依存関係登録 | `cache_get<T>`, `cache_set<T>`, `cache_has`, `cache_remove`, `cache_clear`, `memo<T>`, `memo_typed<K, V>`, `invocation_count()`, `invocation_id() -> UInt64`, `current_macro_name()`, `call_depth()`, `depend_on_file(path)`, `depend_on_type<T>()`, `depend_on_env(var)`, `cache_keys()`, `cache_stats() -> CacheStats` |
| `StageInfo` | N レベル・ステージドメタプログラミングのクエリ、整合性検証、ステージ制限、生成トレース | `current_stage() -> UInt32`, `max_stage() -> UInt32`, `is_runtime()`, `is_compile_time()`, `is_max_stage()`, `is_valid_stage`, `is_valid_transition`, `quote_target_stage()`, `stage_unique_ident(base)`, `quote_depth()`, `function_stage(path)`, `functions_at_stage(level)`, `is_staged_enabled()`, `stage_config(key)`, `stage_iteration_limit()`, `stage_recursion_limit()`, `stage_memory_limit()`, `stage_timeout_ms()`, `can_generate(target)`, `generation_chain() -> List<StageRecord>`, `trace_marker(label) -> TraceMarker`, `stage_trace_markers()`, `generation_origin()`, `generation_source_function()` |

### 解析、ツーリング、検証コンテキスト {#analysis-tooling-and-validation-contexts}

| コンテキスト | 目的 | 主な操作 |
|---|---|---|
| `CodeSearch` | 関数、型、使用箇所、AST パターン、モジュールグラフのコードベース横断検索 | `find_functions_with_attr`, `find_functions_by_pattern`, `find_functions_in_module`, `find_functions_by_return_type`, `find_types_implementing`, `find_types_with_attr`, `find_types_by_pattern`, `find_types_in_module`, `find_function_usages`, `find_type_usages`, `find_const_usages`, `find_pattern`, `find_string_literal`, `all_modules`, `module_public_items`, `module_dependencies`, `module_dependents` |
| `ProjectInfo` | パッケージメタデータ、依存関係、Cargo 形式フィーチャ、ターゲットトリプル/アーキテクチャ/エンディアン、ビルドパス | `package_name`, `package_version`, `package_authors`, `package_description`, `package_license`, `package_repository`, `dependencies`, `dev_dependencies`, `has_dependency`, `dependency_version`, `enabled_features`, `is_feature_enabled`, `default_features`, `target_triple`, `target_os`, `target_arch`, `is_debug`, `is_release`, `opt_level`, `target_pointer_width`, `target_endian`, `target_has_feature`, `project_root`, `source_dir`, `output_dir`, `manifest_path` |
| `SourceMap` | 生成スコープの追跡と生成スパンからソーススパンへの逆マッピング | `enter_generated(name)`, `exit_generated()`, `current_scope()`, `scope_path()`, `map_span_to_generator`, `map_span_to_source`, `get_source_span`, `synthetic_span(message)`, `add_line_directive(file, line)`, `get_mappings() -> List<SpanMapping>` |
| `Schema` | 宣言的スキーマに対する生成済み `TokenStream` 出力の構造検証 | `function_schema() -> FunctionSchemaBuilder`, `type_schema() -> TypeSchemaBuilder`, `expr_schema() -> ExprSchemaBuilder`, `module_schema() -> ModuleSchemaBuilder`, `validate(code, schema)`, `validate_and_fix(code, schema)`, `is_function`, `is_type`, `is_expression`, `is_statement`, `is_item` |
| `DepGraph` | モジュール依存関係クエリ、循環検出、トポロジカル/コンパイル順序、強連結成分（SCC） | `dependencies_of`, `transitive_dependencies`, `dependents_of`, `transitive_dependents`, `find_cycles`, `in_cycle_with`, `topological_order`, `compilation_order`, `depth`, `strongly_connected_components`, `leaf_modules`, `root_modules` |
| `MetaBench` | コンパイル時の時間計測、メモリ使用量追跡、カウンタ（`--bench-meta` で出力） | `start(name) -> BenchTimer`, `now_ns() -> UInt64`, `report`, `report_with_context`, `memory_usage`, `peak_memory`, `report_memory`, `count`, `count_by`, `get_count`, `all_results() -> List<BenchResult>`, `stats(name) -> Maybe<BenchStats>` |

### ステージ整合性規則 {#stage-coherence-rule}

N レベルのステージドメタプログラミングでは、Stage `0` がランタイムコード、Stage `1` が標準の `meta fn`、Stage `N` が `meta(N) fn` として宣言されます。各 `quote { ... }` ブロックはステージを**ちょうど 1 つ**下げます。

```text
Stage 3 ──► quote { } ──► Stage 2 ──► quote { } ──► Stage 1 ──► quote { } ──► Stage 0
```

コンパイラは、無効なステージレベル（`E1001`）、下位ステージから上位ステージ関数の呼び出し（`E1002`）、quote のステージ不一致（`E1003`）、ステージ境界を越えるランタイム値の返却（`E1004`）、および循環ステージ依存関係（`E1005`）を拒否します。

### 補助 AST 型とユーティリティ型 {#supporting-ast-and-utility-types}

`core.meta.contexts` は、コンパイラ不透明の AST ハンドル（`MetaExpr`、`Type`、`Item`、`Pattern`、`Statement`、`MetaBlock`）、回復パース用キャリア（`ParseResult<T>`、`MetaParseError` — ルートでは `ParseError` として再エクスポート）、整形オプション（`default()` / `compact()` および `BraceStyle.{SameLine, NextLine, Adaptive}` を備えた `FormatOptions`）、構造化診断（`DiagnosticBuilder`、`DiagnosticSeverity.{Error, Warning, Note, Help}`、`SpanLabel`、`Suggestion`、`SuggestionKind.{Note, Help, Fix}`）、ならびに検索・スキーマ・ステージング・ベンチマーク用レコード（`AssetMetadata`、`CacheStats`、`StageRecord`、`TraceMarker`、`InvocationId`、`FunctionSearchResult`、`TypeSearchResult`、`UsageInfo`、`UsageContext`、`PatternMatch`、`ItemInfo`、`ItemKind`、`DependencyInfo`、`SpanMapping`、`CodeSchema`、`SchemaError`、`SchemaErrorSeverity.{Error, Warning, Info}`、`BenchTimer`、`BenchResult`、`BenchStats`）も定義しています。

---

## コンテキストグループ（`core.meta.contexts`） {#context-groups-core-meta-contexts}

15 個すべての `using` グループは `core.meta.contexts` で定義されています。

| グループ | 含まれるコンテキスト | 典型的な用途 |
|---|---|---|
| `MetaCore` | `TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene` | 日常的な衛生的マクロとコード生成 |
| `MetaFull` | 全 14 メタコンテキスト | 包括的なメタプログラム（控えめに使用すること） |
| `MetaTypes` | `TypeInfo` | 最小権限による純粋な型イントロスペクション |
| `MetaSafe` | `TypeInfo`, `AstAccess`, `CompileDiag` | I/O やキャッシュを伴わない純粋な構文変換 |
| `MetaNoIO` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MetaRuntime`, `MacroState`, `StageInfo`, `ProjectInfo`, `Hygiene` | ファイル I/O を行わないことが保証された（`!BuildAssets`）高度なコンパイル時ロジック |
| `MetaDerive` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | メモ化と衛生管理を備えた `@derive` マクロ |
| `MetaAttr` | `BuildAssets`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | プロジェクトファイルの読み取りも行う属性マクロ |
| `MetaStaged` | `StageInfo`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | マルチステージ `meta(N) fn` コード生成器 |
| `MetaAnalysis` | `CodeSearch`, `TypeInfo`, `AstAccess`, `CompileDiag` | レジストリ生成およびパターンベースのコードベース解析 |
| `MetaProject` | `ProjectInfo`, `TypeInfo`, `AstAccess`, `CompileDiag` | ターゲットまたはフィーチャ条件付きコード生成 |
| `MetaSourced` | `SourceMap`, `TypeInfo`, `AstAccess`, `CompileDiag` | 生成元からソースへの精密なスパンマップを出力するコード生成器 |
| `MetaValidated` | `Schema`, `TypeInfo`, `AstAccess`, `CompileDiag` | 出力トークンをスキーマに対して検証するコード生成器 |
| `MetaDeps` | `DepGraph`, `ProjectInfo`, `CompileDiag` | アーキテクチャおよび循環検査を行うビルドチェック |
| `MetaProfiled` | `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag` | `--bench-meta` でプロファイリングされる計測対象マクロ |
| `MetaTooling` | `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState` | 解析・検証・プロファイリングのフルスイート |

---

## トークンストリーム（`core.meta.token`） {#token-streams-core-meta-token}

`TokenStream` は、括弧が対応したソースコードを `TokenTree` ノードの列とそれを覆う `MetaSpan` として表現します。`Clone`、`Add`（`+` によるストリーム連結）、`Debug`、および `Display` を実装します。

### コア型 {#core-types}

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // 可視文字を伴わないグループ化

public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint         // 別の句読点トークンが直後に続く（例：`->`、`&&`）
    | Alone;        // 次のトークンと分離されている

public type Literal is
    | Int { public value: Int, public suffix: Maybe<Text> }
    | Float { public value: Float64, public suffix: Maybe<Text> }
    | String { public value: Text, public kind: StringKind }   // Normal | Format | Raw | RawFormat
    | Char(Char)
    | Bool(Bool)
    | ByteString(Bytes);
```

### `TokenStream`、`Token`、`TokenGroup` の API {#tokenstream-token-and-tokengroup-api}

| 型 | コンストラクタおよびメソッド |
|---|---|
| `TokenStream` | `empty()`, `from_token(t)`, `from_tree(tree)`, `from_trees(trees)`, `from_str(src) -> Result<Self, LexError>`（組み込み）, `ident(name)`, `literal(lit)`, `punct(ch, spacing)` |
| `TokenStream` 検査 | `is_empty()`, `len()`, `span() -> MetaSpan`, `first() -> Maybe<&TokenTree>`, `last() -> Maybe<&TokenTree>`, `trees() -> &List<TokenTree>`, `trees_mut()`, `into_trees()`, `to_trees()`, `flatten() -> List<Token>` |
| `TokenStream` 編集 | `append(other)`, `prepend(other)`, `push(tree)`, `insert(idx, tree)`, `remove(idx) -> (Self, Maybe<TokenTree>)`, `take(n)`, `skip(n)`, `split_at(idx) -> (Self, Self)`, `wrap(delimiter)`, `map(f)`, `filter(pred)`, `filter_map(f)`, `with_span(span)` |
| `TokenTree` | `span()`, `set_span(span)`, `is_token()`, `is_group()`, `as_token() -> Maybe<&Token>`, `as_group() -> Maybe<&TokenGroup>`, `flatten() -> List<Token>` |
| `TokenGroup` | `new(delimiter, tokens)`, `delimiter()`, `tokens() -> &TokenStream`, `tokens_mut()`, `into_tokens()` |
| `Delimiter` | `open() -> Maybe<Char>`, `close() -> Maybe<Char>` |
| `Token` | `ident(name)`, `ident_spanned(name, span)`, `keyword(kw)`, `literal(val)`, `punct(ch, spacing)`, `is_ident()`, `as_ident()`, `is_keyword()`, `as_keyword()`, `is_literal()`, `as_literal()`, `is_punct()`, `as_punct()`, `with_span(span)` |
| `Keyword` | `from_name(name: &Text) -> Maybe<Keyword>`（コア予約キーワード `let`、`fn`、`is` および `type`、`implement`、`protocol`、`using`、`provide`、`context`、`mount`、`meta`、`pure`、`async`、`await` などの文脈キーワードをサポート） |
| `Literal` | `int(v)`, `float(v)`, `string(s)`, `format_string(s)`, `raw_string(s)`, `char(c)`, `bool(b)`, `as_int()`, `as_float()`, `as_string()` |
| `LexError` | `LexError { message: Text, span: MetaSpan }`, `LexError.new(message, span)`（メッセージによる `Display`, `Debug`, `PartialEq`, `Eq` を実装） |

### 例：トークンのラップと検査 {#example-wrapping-and-inspecting-tokens}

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

## 準クォートと構文ビルダー（`core.meta.quote`） {#quasi-quotation-and-syntax-builders-core-meta-quote}

### `quote { ... }` 補間構文 {#quote-interpolation-syntax}

パーサは `quote { ... }` を直接 `ExprKind::Quote` としてパースし、メタ評価器がコンパイル時評価中にスプライスを展開して `TokenStream` を生成します。なお、`Text` 値をスプライスすると文字列リテラルトークンが出力されるため、型位置やフィールド名位置にスプライスする場合は `Token.ident(...)` で識別子名をラップしてください。

| 構文 | 意味 | 例 |
|---|---|---|
| `$ident` | スコープ内の変数を補間 | `let $name = 0;` |
| `${expr}` | メタ式を評価しそのトークンをスプライス | `fn ${fn_name}() -> Int { ${value} }` |
| `$[for x in iter { ... }]` | イテレータ上でクォート内トークンを反復展開 | `$[for f in fields { let n = Token.ident(f.name); self.$n, }]` |
| `$$` / `$$$` | 外側のクォートレベル（`N-2`、`N-3`）を対象とするマルチステージスプライス | `quote { quote { $$outer_expr } }` |

### `ToTokens` プロトコル {#totokens-protocol}

`core.meta.contexts` で定義されている `ToTokens` は、コンパイル時に `TokenStream` へ変換可能な型を示します。

```verum
public type ToTokens is protocol {
    meta fn to_tokens(&self) -> TokenStream using AstAccess;
};
```

`MetaExpr`、`core.meta.contexts.Type`、`Item`、`Pattern`、および `TokenStream` に対して組み込み実装が存在します。

### `QuoteBuilder`、`GroupBuilder`、およびヘルパー {#quotebuilder-groupbuilder-and-helpers}

構文構造が動的に決定される場合、`core.meta.quote` は流暢なビルダー API と自由関数ヘルパーを提供します。

| 項目 | 操作 |
|---|---|
| `QuoteBuilder` コンストラクタ | `new()`, `new_spanned(span)`, `with_span(span)`, `build() -> TokenStream` |
| `QuoteBuilder` トークン＆リテラル | `ident(name)`, `keyword(kw)`, `punct(ch)`, `punct_joint(ch)`, `operator(op)`, `int_lit(v)`, `float_lit(v)`, `string_lit(v)`, `char_lit(v)`, `bool_lit(v)` |
| `QuoteBuilder` グループ | `paren_open()`, `brace_open()`, `bracket_open()`（`GroupBuilder` を返す）, `paren(ts)`, `brace(ts)`, `bracket(ts)`, `group(delim, ts)` |
| `QuoteBuilder` スプライス＆テンプレート | `splice(ts)`, `interpolate<T: ToTokens>(v)`（`AstAccess` を使用）, `join<T: ToTokens>(items, sep)`（`AstAccess` を使用）, `let_binding(name, val)`, `function(name, params, ret, body)`, `type_def(name, def)`, `impl_block(proto, ty, body)` |
| `GroupBuilder` | `ident(name)`, `punct(ch)`, `keyword(kw)`, `splice(ts)`, `close() -> QuoteBuilder` |
| 自由関数 | `empty()`, `ident(name)`, `string(val)`, `int(val)`, `join_with(streams, sep)`, `parens(ts)`, `braces(ts)`, `brackets(ts)` |

### 例：レコード定義の動的構築 {#example-building-a-record-definition-dynamically}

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

## コンパイル時リフレクション（`core.meta.reflection`） {#compile-time-reflection-core-meta-reflection}

`core.meta.reflection` は、`TypeInfo` によって返されるメタデータレコードを定義します。すべてのリフレクションは実行時コストゼロでコンパイル時に解決されます。

### `TypeKind` {#typekind}

`TypeKind` には 17 個のバリアントがあります：`Struct`、`Enum`、`Newtype`、`Unit`、`Protocol`、`Tuple`、`Array`、`Slice`、`Reference`、`Pointer`、`Function`、`TypeParam`、`Associated`、`Primitive`、`Never`、`Infer`、`Unknown`。ヘルパー：`is_compound()`（`Struct`、`Enum`、`Tuple`）、`is_reference()`（`Reference`、`Pointer`）、`is_primitive()`、および `name() -> Text`。

### リフレクションメタデータレコード {#reflection-metadata-records}

| 型 | 主なフィールドおよびメソッド |
|---|---|
| `FieldInfo` | `name`, `index`, `type_name`, `type_kind`, `visibility`, `is_mutable`, `attributes`, `doc`, `span`; メソッド `has_attribute`, `get_attribute`, `is_public`, `is_private`, `is_tuple_field`, `accessor() -> Text` |
| `VariantInfo` | `name`, `index`, `kind: VariantKind` (`Unit`, `Tuple`, `Struct`), `fields`, `attributes`, `doc`, `span`; メソッド `has_attribute`, `get_attribute`, `is_unit`, `is_tuple`, `is_struct`, `pattern()`, `wildcard_pattern()` |
| `GenericParam` | `name`, `index`, `kind: GenericParamKind` (`Type`, `Lifetime`, `Const`), `bounds`, `default`, `span`; メソッド `has_bound`, `is_constrained`, `has_default`, `declaration()` |
| `ProtocolInfo` | `name`, `path`, `generics`, `super_protocols`, `associated_types: List<AssociatedTypeInfo>`, `required_methods`, `provided_methods`, `attributes`, `doc`, `span`; メソッド `is_marker`, `all_methods`, `has_associated_type`, `get_associated_type` |
| `FunctionInfo` | `name`, `path`, `generics`, `params: List<ParamInfo>`, `return_type`, `return_kind`, `is_async`, `is_const`, `is_unsafe`, `is_pure`, `is_meta`, `contexts`, `attributes`, `doc`, `visibility`, `span`; メソッド `self_param`, `is_method`, `is_static`, `non_self_params`, `requires_context`, `signature()` |
| `ParamInfo` | `name`, `index`, `type_name`, `type_kind`, `is_mut`, `is_self_param`, `self_kind: Maybe<SelfKind>` (`Value`, `Ref`, `RefMut`), `default`, `attributes`, `span`; メソッド `is_self`, `declaration()` |
| `Visibility` | `Public`, `Private`, `Crate`, `Super`, `In(Text)`; メソッド `is_public()`, `keyword() -> Maybe<Text>` |
| `PrimitiveType` | `Bool`, `Char`, `Int8`, `Int16`, `Int32`, `Int64`, `Int`, `UInt8`, `UInt16`, `UInt32`, `UInt64`, `ISize`, `USize`, `Float32`, `Float64`, `Text`, `Unit`; メソッド `name()`, `size()`, `is_numeric()`, `is_signed()`, `is_unsigned()`, `is_float()` |
| `TraitBound` | `protocol_name`, `protocol_path`, `type_args`, `associated_types`, `is_negative`, `is_maybe`, `span`; メソッド `syntax()`, `is_marker()`, `implies_copy()` |
| `LifetimeParam` | `name`, `index`, `bounds`, `is_static`, `is_anonymous`, `span`; メソッド `syntax()`, `declaration()`, `has_bounds()` |
| `OwnershipInfo` | `is_copy`, `is_clone`, `is_send`, `is_sync`, `has_drop`, `needs_drop`, `is_unpin`, `has_interior_mutability`, `blocking_fields`; メソッド `is_trivially_copyable()`, `is_thread_safe()`, `requires_cleanup()`, `non_copy_reason()` |
| `FieldOffset` | `name`, `offset`, `size`, `align`, `padding_before`; メソッド `end()`, `has_padding()` |
| `MethodResolution` | `function: FunctionInfo`, `source: MethodSource` (`Inherent`, `Protocol`, `Derived`, `Generated`), `providing_protocol: Maybe<Text>`, `is_default_impl: Bool` |

### 例：コンパイル時におけるパディングと所有権の監査 {#example-auditing-padding-and-ownership-at-compile-time}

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

## 属性と `@cfg` 述語（`core.meta.attribute`） {#attributes-and-cfg-predicates-core-meta-attribute}

`Attribute` は、項目、フィールド、バリアント、パラメータ、またはモジュールに付与された任意の `@name`、`@name = value`、または `@name(args...)` アノテーションを表現します。

| 型 | バリアント / 主なメソッド |
|---|---|
| `Attribute` | コンストラクタ `simple(name)`, `with_value(name, value)`, `with_args(name, args)`; アクセサ `name()`, `span()`, `with_span(span)`, `is_simple()`, `has_args()`, `arg_count()`, `has_arg(name)`, `first_arg()`, `get_arg(index)`, `get_named_arg(name)`, `positional_args()`, `named_args()`, `as_string()`, `as_int()`, `as_bool()`, `as_ident_list()`, `as_key_values()`, `into_key_values()`; 判定 `is_cfg()`, `is_derive()`, `is_repr()`, `is_inline()`, `is_deprecated()`, `is_doc()`, `is_builtin()` |
| `AttributeStyle` | `Word`, `Value`, `Call` |
| `AttributeArg` | `positional(value)`, `named(name, value)`, `is_named()`, `has_name(&name)`, `as_string()`, `as_int()`, `as_bool()`, `as_ident()` |
| `MetaAttributeValue` | `Ident(Text)`, `String(Text)`, `Int(Int)`, `Float(Float64)`, `Bool(Bool)`, `Nested(List<AttributeArg>)`, `Eq { left: Text, right: Heap<MetaAttributeValue> }`, `Tokens(TokenStream)`; コンストラクタ `ident`, `string`, `int`, `bool`; 判定 `is_ident`, `as_ident`, `as_string` |
| `CfgPredicate` | `Simple(Text)`, `KeyValue { key: Text, value: Text }`, `All(List<CfgPredicate>)`, `Any(List<CfgPredicate>)`, `Not(Heap<CfgPredicate>)`; メソッド `from_attribute(&Attribute) -> Maybe<CfgPredicate>`, `as_key_value() -> Maybe<(Text, Text)>`, `evaluate() -> Bool`（組み込み） |
| `DeriveInfo` | `derives: List<Text>`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<DeriveInfo>`, `derives(name: Text) -> Bool` |
| `ReprInfo` / `ReprKind` | `kind: ReprKind` (`Verum`, `C`, `Transparent`, `Int(Text)`), `align: Maybe<Int>`, `packed: Bool`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<ReprInfo>` |

### 構成述語の読み取り {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` は 1 つの引数を持つ `cfg` 属性を受け付けます。位置指定の識別子はフラグを表し、名前付き文字列はキーとその値を表します。`@cfg(target_os = "linux")` に対してパース済み述語の `as_key_value()` を呼び出すと、ペア `("target_os", "linux")` を含む `Maybe.Some` が返されます。フィールドは非公開のまま保持されます。フラグおよび複合述語はこのアクセサから `Maybe.None` を返します。

メタデータをプログラマティックに構築する場合、名前付き条件には `AttributeArg.named` と `MetaAttributeValue.string` を使用してください。名前付き識別子を文字列の代用にすることはできません。不正な子ノードがあると `all`、`any`、または `not` 式全体が無効になります。メタデータリーダーは、ルートを含めて任意のパスに沿った**最大 128 個の述語ノード**を受け入れます。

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

## ソーススパンと位置情報（`core.meta.span`） {#source-spans-and-locations-core-meta-span}

ソーススパンは `core.meta` 全体を通じて `MetaSpan` と命名されています（`core.tracing` のトレーシングスパンとは別物です）。すべての `MetaSpan` は不透明なソース ID、衛生コンテキスト ID、および `SpanFlags { is_expansion, is_synthetic, is_hidden }` を保持します。

| 型 | コンストラクタおよびメソッド |
|---|---|
| `MetaSpan` | 衛生サイト（コンパイラ組み込み）: `call_site()`, `def_site()`, `mixed_site()`, `synthetic()`; 検査: `location() -> Maybe<SourceLocation>`, `start() -> Int`, `end() -> Int`, `len() -> Int`, `is_empty()`, `is_expansion()`, `is_synthetic()`, `source_text() -> Maybe<Text>`; 変換: `join(other)`, `subspan(start, end) -> Maybe<MetaSpan>`, `resolved_at_call_site()`, `resolved_at_def_site()`; 述語: `overlaps(&other)`, `contains(&other)`, `contains_offset(offset)`; プロトコル: `Clone`, `PartialEq`, `Eq`, `Ord`, `Debug` |
| `SourceLocation` | `SourceLocation { file: Text, line: Int, column: Int, offset: Int }`; `new(file, line, column, offset)`, `display() -> Text` (`"file:line:column"`); `Debug`, `PartialEq`, `Eq` |
| `SpanRange` | `SpanRange { start: MetaSpan, end: MetaSpan }`; `new(start, end)`, `single(span)`, `to_span()`, `start_location()`, `end_location()`, `contains(&span)` |
| `MultiSpan` | `empty()`, `from_span(span)`, `with_primary(span)`, `with_span(span, label)`, `is_empty()`, `primary_span()`, `iter() -> MultiSpanIter`（プライマリスパンを先頭に `(MetaSpan, Maybe<Text>)` を生成する `IntoIterator` を実装） |

- ユーザー向けの診断や、呼び出し側のスコープで解決されるべき生成コードには `call_site()` を使用してください。
- 呼び出し側の識別子と衝突してはならない内部ヘルパー束縛には `def_site()` を使用してください。
- 束縛がマクロ内部名を `def_site()` から解決しつつ、診断は `call_site()` で報告すべき場合には `mixed_site()` を使用してください。

---

## 出力、エラー、リソース制限（`core.meta`） {#outputs-errors-and-resource-limits-core-meta}

### `MetaOutput` プロトコル {#metaoutput-protocol}

`MetaOutput` を実装する型は `meta fn` エントリーポイントから返すことができます。

```verum
public type MetaOutput is protocol {
    meta fn emit(&self) using AstAccess;
};
```

組み込みのコンパイラ出力は `TokenStream`（コードを出力）、`()`（診断または副作用のみのメタ関数）、および `T: MetaOutput` である `Result<T, E>` です。

### `MetaError` と `MetaResult<T>` {#metaerror-and-metaresult}

`public type MetaResult<T> is Result<T, MetaError>;` は、13 個すべての `MetaError` バリアントにわたる構造化されたコンパイル時失敗を運びます。`err.message() -> Text` を呼び出すと人間が読める診断文字列が整形されます。

| バリアント | フィールド | 意味 |
|---|---|---|
| `AssetNotFound` | `{ path: Text }` | 要求された `BuildAssets` パスが存在しません |
| `AssetReadError` | `{ path: Text, reason: Text }` | アセットを読み取れないか UTF-8 としてデコードできません |
| `SyntaxError` | `{ message: Text, span: MetaSpan }` | AST 操作中の構文エラー |
| `ParseFailed` | `(List<ParseError>)` | 回復パーサが 1 つ以上のパースエラーを収集しました |
| `TypeError` | `{ expected: Text, found: Text }` | リフレクションまたはメタ評価における型の不一致 |
| `RecursionLimit` | `{ depth: Int, limit: Int }` | メタ呼び出しスタックが設定された再帰上限を超過しました |
| `IterationLimit` | `{ count: Int, limit: Int }` | メタループが設定された反復バジェットを超過しました |
| `MemoryLimit` | `{ used: Int, limit: Int }` | メタ評価器がメモリバジェットを超過しました |
| `Timeout` | `{ elapsed_ms: Int, limit_ms: Int }` | メタ実行が経過時間タイムアウトを超過しました |
| `InvalidOperation` | `{ operation: Text, reason: Text }` | アクティブなコンテキストでその操作はサポートされていません |
| `CacheError` | `{ key: Text, reason: Text }` | `MacroState` キャッシュのシリアライズまたはルックアップに失敗しました |
| `MethodNotFound` | `{ type_name: Text, method_name: Text }` | リフレクションによるメソッドルックアップに失敗しました |
| `Other` | `{ message: Text }` | 未分類のメタエラー |

### デフォルトのリソース制限とバージョン定数 {#default-resource-limits-and-version-constants}

| 定数 | 型 | デフォルト値 |
|---|---|---|
| `DEFAULT_RECURSION_LIMIT` | `Int` | `256` |
| `DEFAULT_ITERATION_LIMIT` | `Int` | `1_000_000` |
| `DEFAULT_MEMORY_LIMIT` | `Int` | `67_108_864` (64 MiB) |
| `DEFAULT_TIMEOUT_MS` | `Int` | `30_000` (30 秒) |
| `VERSION` | `&Text` | `"0.1.0"` |
| `VERSION_INFO` | `(Int, Int, Int)` | `(0, 1, 0)` |

---

## 特化型メタサブモジュール {#specialized-meta-submodules}

### 助言的基礎属性（`core.meta.diakrisis_attrs`） {#advisory-foundational-attributes-core-meta-diakrisisattrs}

このモジュールは、コア文法を拡張することなく通常の Verum 関数を通じて 5 つの助言的属性をパースします。各 `parse_*` 関数は `&Attribute` を検証し、一致すれば `Maybe<T>` を、不正な入力であれば `Maybe.None` を返します。

:::note{title="助言的分類子と計算特性の違い"}
Verum はコンパイル時に**計算特性**（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`）を通じて副作用を追跡します — Verum には代数的エフェクト（algebraic effects）はありません。`core.meta.diakrisis_attrs` がパースする `@effect(<kind>)` 属性は助言的な基礎分類子（Kleisli 圏メタデータ）であり、コンパイラのディスパッチを変更するものではありません。
:::

| 属性構文 | パーサおよび戻り値型 | 受理される引数 |
|---|---|---|
| `@effect(<kind>)` | `parse_effect_attr(&Attribute) -> Maybe<EffectAttr>` | `DiakrisisEffectKind.from_ident`（エイリアス `EffectKind`）により大文字小文字を区別せずパースされる 1 つの位置識別子：`pure`, `io`, `state`, `async`, `exception` (`exn`), `nondet` (`non_det`), `quantum` |
| `@infinity_category(<level>)` | `parse_infinity_category(&Attribute) -> Maybe<InfinityCategoryAttr>` | `InfinityLevel` を生成する 1 つの位置引数：非負整数 `Finite(n)`、`omega` (`Omega`)、または `omega_omega` (`OmegaOmega`) |
| `@autopoietic(epsilon = "...", depth = N)` | `parse_autopoietic(&Attribute) -> Maybe<AutopoieticAttr>` | 順序非依存の名前付き引数：`epsilon`（文字列）および `depth`（非負 `Int`） |
| `@ludic_design` | `parse_ludic_design(&Attribute) -> Maybe<LudicDesignAttr>` | 引数ゼロ |
| `@cut_elimination` / `@cut_elimination(N)` / `@cut_elimination(bound = N)` | `parse_cut_elimination(&Attribute) -> Maybe<CutEliminationAttr>` | 引数ゼロ（デフォルトは `CUT_ELIMINATION_DEFAULT_BOUND = 1000`）、1 つの位置非負 `Int`、または名前付き `bound = <int>` |

### フレームワークおよび実施の衛生規則（`core.meta.framework_hygiene`） {#framework-and-enactment-hygiene-core-meta-frameworkhygiene}

`@framework(...)` および `@enact(epsilon = "...")` 宣言に対する構造衛生規則を強制します。`core.meta.*` で再エクスポートされます。

| 規則 | 関数 | 重大度 | ポリシー |
|---|---|---|---|
| **R1** | `validate_foundation_neutral_name(decl_name, decl_span)` (`name_has_brand_prefix`) | `Warning` | コーパスブランド接頭辞（`diakrisis_`、`actic_`、`msfs_`、`uhm_`、`noesis_`、大文字小文字不問）で始まる公開公理名を拒否します。コーパス引用は `@framework(...)` に記述すべきです |
| **R2** | `validate_epsilon_canonicalisable(epsilon_text, decl_span)` | `Warning` | プリミティブ名（`ε_*`、`epsilon_*`）または数字、`+`、`ω`、`Ω`、`·`、`²` から成る順序数文字列を受理します（先頭/末尾/隣接演算子なし、単独の `Ω` のみ） |
| **R3** | `validate_meta_classifier_uniqueness(tally, span)` | `Error` | `MetaClassifierTally`（`meta_classifier_tally_new()`）内で最大 1 つのメタ分類子候補のみを許可します。2 つ以上でエラーを出力します |

バッチエントリーポイント：`run_all_hygiene_rules(declarations, epsilon_uses, meta_classifier_tally, tally_span) -> List<HygieneDiagnostic>`。補助型：`HygieneSeverity.{Info, Warning, Error}`、`severity_as_text`、`HygieneDiagnostic`、`hygiene_diagnostic`。

### タクティク・メタプログラミング（`core.meta.tactic`） {#tactic-metaprogramming-core-meta-tactic}

（コンパイラ AST トークンストリームを操作する `core.meta.quote` とは異なり）`core.meta.tactic` は、タクティクコンビネータを Verum データとしてモデル化・正規化するための抽象メタプログラミング項代数 `MetaTerm` を定義します。

```verum
public type MetaTerm is
    | Quote  { public payload: Text }
    | Splice { public inner: Heap<MetaTerm> }
    | Reflect { public goal_name: Text }
    | Custom { public name: Text, public arg: Heap<MetaTerm> }
    | Seq    { public first: Heap<MetaTerm>, public second: Heap<MetaTerm> }
    | Const  { public payload: Text };
```

| カテゴリ | 関数 |
|---|---|
| スマートコンストラクタ | `meta_quote(payload)`, `meta_splice(inner)`, `meta_reflect(goal_name)`, `meta_custom(name, arg)`, `meta_seq(first, second)`, `meta_const(payload)` |
| 述語 | `is_meta_value(t)`（`Quote` と `Const` に対して `true`）、`references_elaborator(t, name)`, `meta_is_normal(t)` |
| 正規化 | `beta_cancel(t)`（先頭での `splice(quote(e)) -> quote(e)`）、`meta_normalise(t)`（冪等なボトムアップ β 消去と、`first` が値に簡約される場合の `Seq` 除去） |

外部の `Custom` エラボレータディスパッチおよび `Reflect` ゴールキャッシュはアナライザコアによって実行され、この純粋サーフェスモジュール内では未評価のまま残ります。

### 実験的証明オラクル（`core.meta.oracle`） {#experimental-proof-oracle-core-meta-oracle}

:::caution{title="実験的 — 非信頼候補生成器"}
`core.meta.oracle` は実験的かつフィーチャゲートされています。外部オラクルは**決して信頼されません**。オラクルが提案するすべての候補証明項は、受理される前に Verum の型チェッカと SMT 検証パイプラインを通過しなければなりません。
:::

| 項目 | 説明 |
|---|---|
| `OracleConfig` | `{ min_confidence: Float{>= 0.0, <= 1.0}, max_candidates: Int{>= 1, <= 16}, timeout_ms: Int{>= 100, <= 60_000}, model: Text }` |
| プリセットおよび定数 | `DEFAULT_MIN_CONFIDENCE` (`0.7`), `AGGRESSIVE_MIN_CONFIDENCE` (`0.4`), `default_oracle_config()` (0.7, 4 候補, 5 秒), `aggressive_oracle_config()` (0.4, 16 候補, 30 秒) |
| レスポンス型 | `OracleCandidate { proof_term, confidence, justification }`, `OracleResponse { candidates, goal, elapsed_ms }` |
| `OracleOutcome` | `Verified(OracleCandidate)` \| `NoCandidateVerified(OracleResponse)` \| `Timeout` \| `Unavailable` \| `BelowConfidenceThreshold` |
| フィルタリングヘルパー | `has_viable_candidate(&response, &config) -> Bool`, `filter_by_confidence(response, min_confidence) -> List<OracleCandidate>`, `candidate_count_above(&response, min_confidence) -> Int` |

---

## 適合性ステータス {#conformance-status}

| サブモジュール | ステータス | 適合性スイートおよび範囲 |
|---|---|---|
| `core.meta` (`mod.vr`) | **regression-only** | [core-tests/meta/mod](https://github.com/verum-lang/verum/tree/main/core-tests/meta/mod) — `MetaError` バリアント、デフォルト制限定数、`VERSION_INFO` |
| `core.meta.attribute` | **partial** | [core-tests/meta/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/meta/attribute) — `Attribute`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.quote` | **partial** | [core-tests/meta/quote](https://github.com/verum-lang/verum/tree/main/core-tests/meta/quote) — `QuoteBuilder`, `GroupBuilder`, 便利ビルダー |
| `core.meta.span` | **partial** | [core-tests/meta/span](https://github.com/verum-lang/verum/tree/main/core-tests/meta/span) — `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.token` | **partial** | [core-tests/meta/token](https://github.com/verum-lang/verum/tree/main/core-tests/meta/token) — `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `Keyword`, `Literal`, `LexError` |
| `core.meta.contexts` | **partial** | [core-tests/meta/contexts](https://github.com/verum-lang/verum/tree/main/core-tests/meta/contexts) — データ型および診断/検索列挙型（コンテキストディスパッチャはコンパイラ提供） |
| `core.meta.reflection` | **regression-only** | [core-tests/meta/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/meta/reflection) — リフレクションデータ列挙型、`OwnershipInfo`, `FieldOffset` |
| `core.meta.diakrisis_attrs` | **regression-only** | [core-tests/meta/diakrisis_attrs](https://github.com/verum-lang/verum/tree/main/core-tests/meta/diakrisis_attrs) — 全 5 種の助言的属性パーサおよび拒否パス |
| `core.meta.framework_hygiene` | **regression-only** | [core-tests/meta/framework_hygiene](https://github.com/verum-lang/verum/tree/main/core-tests/meta/framework_hygiene) — 規則 R1–R3 およびバッチランナー |
| `core.meta.tactic` | **regression-only** | [core-tests/meta/tactic](https://github.com/verum-lang/verum/tree/main/core-tests/meta/tactic) — `MetaTerm` コンストラクタ、β 消去、正規化 |
| `core.meta.oracle` | **regression-only** | [core-tests/meta/oracle](https://github.com/verum-lang/verum/tree/main/core-tests/meta/oracle) — `OracleConfig`, `OracleOutcome`, 信頼度フィルタ |

## 関連項目 {#see-also}

- **[言語仕様 → メタプログラミング概要](/ja/docs/language/meta/overview)** — `meta fn` とコンパイル時評価のユーザーガイド。
- **[言語仕様 → クォートと衛生管理](/ja/docs/language/meta/quote-and-hygiene)** — 衛生セマンティクスと準クォートパターン。
- **[言語仕様 → ステージング](/ja/docs/language/meta/staging)** — N レベルのステージドメタプログラミングとステージ整合性。
- **[言語仕様 → 属性](/ja/docs/language/attributes)** — 組み込み `@` 属性と `@cfg` 評価。
- **[リファレンス → メタ関数](/ja/docs/reference/meta-functions)** — 式位置の `@name(...)` メタ関数の正規レジストリ。
- **[リファレンス → タクティク](/ja/docs/reference/tactics)** — `MetaTerm.Custom` の対象となる登録済みタクティク。
- **[標準ライブラリ → proof](/ja/docs/stdlib/proof)** — 証明付きバンドル、篩型リフレクション、タクティクコンビネータ。
- **[標準ライブラリ → context](/ja/docs/stdlib/context)** — 実行時依存性注入コンテキスト。
