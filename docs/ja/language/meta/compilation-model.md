---
sidebar_position: 2
title: コンパイルモデル
description: Verum のコンパイラがメタプログラミングをどのようにスケジュールするか — マルチパスアーキテクチャ、メタサンドボックス、決定性保証、およびリソース制限。
locale: "ja"
canonicalId: "language/meta/compilation-model"
canonicalSha256: "6a920236c2dfa04c"
slug: "/ja/docs/language/meta/compilation-model"
---

# メタプログラミングのコンパイルモデル {#the-metaprogramming-compilation-model}

メタプログラミングは、テキストプリプロセッサとして後付けされるのではなく、Verum のコンパイルパイプラインに組み込まれています。このページでは、コンパイル時コードが**いつ**実行されるのか、サンドボックスが**何を**許可し禁止するのか、そして**どの**リソース制限がすべての評価を保護するのかを説明します。

## クイックスタート {#quick-start}

コンパイル時評価でアライメント済みレイアウト定数を計算し、同じ `@const` 関数を実行時にも再利用します：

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

## 鶏と卵の問題 {#the-chicken-and-egg-problem}

単純なシングルパスパイプラインでは、名前解決は実行前に生成済みのすべての要素が存在することを求め、一方でマクロ展開は展開前に宣言済みの型やファイル横断の要素が可視であることを求めます。

Verum は、展開や意味解析を実行する前に、すべてのモジュールにわたって宣言を登録する**マルチパスコンパイルモデル**によってこの対立を回避します。

### パス 1 — パース＋登録 {#pass-1-parse-register}

cog 内のソースファイルが AST にパースされ、メタレジストリフェーズ（`crates/verum_compiler/src/phases/meta_registry_phase.rs`）がマクロ展開を実行する前にトップレベル宣言を走査します：

- `meta fn` 宣言、`@derive_macro("Name")` ハンドラ、`@tagged_literal("tag")` ハンドラ、`@interpolation_handler("name")` ハンドラ、および `@differentiable` 宣言を `MetaRegistry` と `LiteralRegistry` に登録します。
- メタサンドボックスが外部関数へのコンパイル時呼び出しをブロックできるように、`extern` FFI 宣言を記録します。
- メタ関数間の循環依存をチェックします（`M005`）。

パス 1 の終了時点で、コンパイラはファイル順や宣言順に関係なく、登録済みのすべてのハンドラのファイル横断ビューを保持しています。

### パス 2 — マクロ展開 {#pass-2-expand-macros}

パス 1 のレジストリを使用して、`MacroExpansionPhase`（`crates/verum_compiler/src/phases/macro_expansion.rs`。`verum_compiler::api::compile_with_config` に組み込まれています）がコンパイル時構文を展開します：

1. 組み込み導出が通常の `implement` ブロックを生成します（`verum_compiler::api::compile_with_config` はパス 1 の前に `Clone`、`PartialEq`、`Eq`、`Hash`、`TypedRow`、および `MysqlTypedRow` に対して `expand_source_derives` を実行します。`MacroExpansionPhase` はこれら 6 つに加えて `Debug`、`Default`、`Serialize`、`Deserialize`、`Display`、`Error`、`Builder`、`ShellRender`、および `Command` をカバーする `DeriveRegistry::new()` を使用し、`Ord` は `pipeline/derive_inject.rs` 内のプロジェクトパースパス上で注入されます）。
2. タグ付きリテラル（`LiteralKind::Tagged`）が `LiteralRegistry` を通じてパースおよび検証されます。
3. `MetaLinter` がメタ関数を安全でないパターン（`@safe`/`@unsafe`）について解析します。
4. クォートのスプライスが健全性（hygiene）システムの下で展開され、続いて意図しない捕捉を検出するためのスプライス後健全性チェックが実行されます。

:::note{title="デフォルトの CLI パイプラインと MacroExpansionPhase"}

デフォルトの CLI `CompilationPipeline`（`verum check`、`verum run`、`verum build`）は、タグ付きリテラルに対して `LiteralRegistry::parse_literal` を呼び出しません。`verum_fast_parser` が `json#` と `sh#` の基本構造をチェックし、`verum_types` が公称タグ型を割り当て、`verum_vbc` が `sh#` を `ShellCommand.new(...)` へ直接ローワリングします。正確なパイプライン境界については、**[タグ付きリテラル](/ja/docs/language/tagged-literals)** および **[リテラルハンドラ](./literal-handlers)** を参照してください。

:::

### パス 3 — 意味解析 {#pass-3-semantic-analysis}

展開後、型推論、篩チェック、CBGR（ケイパビリティ付き世代参照）解析、コンテキストチェック、および検証が、展開された AST 上で実行されます。エラーメッセージおよび LSP 診断は、元の位置を指すソーススパンを伴って展開後のコード上で動作します。

### 実践におけるファイル横断名前解決 {#cross-file-resolution-in-practice}

```verum
// ファイル: domain/user.vr
public type User is { id: Int, name: Text, email: Text };

// ファイル: api/endpoints.vr
mount domain.user.User;

@derive(Clone, PartialEq, Hash)
public type UserRecord is {
    user: User,
    active: Bool,
};
```

パス 1 がパス 2 の属性展開より前にすべてのモジュールにわたって宣言を登録するため、`UserRecord` の導出は手動のファイル順序付けや前方宣言なしに `User` を認識できます。

## メタサンドボックス {#the-meta-sandbox}

`meta fn` はコンパイラ内部で実行されるため、無制限の I/O、クロック、乱数、またはサブプロセスは再現可能ビルドやインクリメンタルキャッシュを破壊します。Verum はパース、静的リント、および評価全体にわたってコンパイル時実行に**サンドボックス**を強制します。

### サンドボックスが許可するもの {#what-the-sandbox-allows}

| カテゴリ | 許可される操作 |
|----------|--------------------|
| 純粋計算 | すべての算術、論理、制御フロー、パターンマッチ |
| コレクション | `List`、`Map`、`Set`、`Text` |
| クォート | `quote { ... }`、`QuoteBuilder`、`TokenStream` 操作 |
| リフレクション | `TypeInfo`、`AstAccess`、`SourceMap`、`DepGraph`、`ProjectInfo`、`CodeSearch`、`Schema` |
| 診断 | `CompileDiag.emit_error`、`emit_warning`、`emit_note`、`emit_help`、`diagnostic()` |
| 健全性 | `Hygiene.gensym`、`call_site`、`def_site`、`mixed_site`、`invocation_id`、`stage_unique_ident` |
| ビルド資産 | `BuildAssets.load`、`load_text`、`exists`、`list_dir`、`metadata`（プロジェクトスコープの読み取り専用） |
| キャッシュ | `MacroState.cache_get`、`cache_set`、`memo`、`depend_on_file`、`depend_on_type` |
| 並列メタ処理 | CPU バウンドなコンパイル時処理のための `meta async fn` |

### サンドボックスが禁止するもの {#what-the-sandbox-forbids}

| カテゴリ | 禁止される操作 | エラーコード |
|----------|----------------------|------------|
| ネットワーク I/O | ソケット、HTTP クライアント、あらゆるネットワーク呼び出し | `M306` |
| スコープ外のファイル I/O | あらゆるファイルシステム書き込み、または `BuildAssets` / プロジェクトルート外の読み取り（`..` や絶対パス） | `M306`、`M308` |
| クロックと乱数 | システムクロック、単調増加タイマー、RNG | `M301` |
| プロセス生成と FFI | サブプロセス実行および `extern` FFI 呼び出し | `M301` |
| `unsafe` ブロック | メタコード内の生ポインタ / `unsafe` 構文 | `M307` |
| 可変グローバル変数 | 呼び出し間で共有される可変グローバル状態 | `M301` |

禁止された操作は、静的または評価開始時にサンドボックス診断（`M301`–`M308`）によって拒否されます。

### 決定性保証 {#determinism-guarantees}

1. **入力によって決定される出力。** 同じソーストークンと `BuildAssets` 入力が与えられれば、メタ関数はすべてのビルドで同一の出力を生成します。
2. **キャッシュ可能。** `MacroState.cache_get` / `cache_set` およびコンパイラのインクリメンタルキャッシュは、入力フィンガープリントをキーとして結果を保持します。
3. **再現可能ビルド。** 異なるマシン上で同じ cog をコンパイルしても、同一の VBC（Verum バイトコード）出力と証明メタデータが生成されます。
4. **安全な cog 配布。** 利用者は、作者のビルドホストを信頼することなく、証明付き cog を検証できます。

### `BuildAssets` — プロジェクトスコープの読み取り専用ファイル {#buildassets-project-scoped-read-only-files}

バージョンファイル、スキーマ、または静的テンプレートの読み込みには `BuildAssets` コンテキストを使用します：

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

`BuildAssets` が強制するルール：

- パスはプロジェクトルートまたは設定されたアセットディレクトリからの相対パスとして解決され、絶対パスおよび `..` によるトラバーサルはブロックされます（`M308`）。
- プロジェクトルート外に解決されるシンボリックリンクは、読み取り前に拒否されます。
- 書き込み API は存在せず、メタ関数はファイルシステムを変更できません。
- アセットの読み取りは依存関係追跡（`MacroState.depend_on_file`）と統合されています。

## メタ非同期関数 {#meta-async-functions}

`meta async fn` は CPU バウンドな並列コンパイル時処理（例：独立した型やスキーマの並行処理）をサポートします：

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

`meta async fn` 内でもサンドボックスルールは厳格に強制されます。実行時 I/O コンテキスト（`Http`、`FileSystem`、`Database`）がコンパイル時にスコープへ入ることはありません。

## メタリンタ {#the-meta-linter}

厳格なサンドボックスチェックに加えて、`MetaLinter`（`crates/verum_compiler/src/meta/linter/`）は `meta fn` 本体のセキュリティおよび安全上の危険を静的に解析します：

- **セキュリティパターン（エラー）：** SQL インジェクション、コマンドインジェクション、パストラバーサル、動的コード実行、安全でないメモリアクセス、隠蔽された I/O、グローバル状態の変異、および機密データの露出。
- **安全性とパフォーマンスの警告：** 外部入力を用いたエスケープされていない文字列連結やフォーマット、無検査キャスト、コンパイル時パニックの可能性（`panic` / `unwrap`）、非有界の再帰やループ、実行時 API へのアクセス、非決定的操作、および高い循環的複雑度。
- **安全性アノテーション：** `@safe` が付与された `meta fn` で安全でないパターンが検出されるとリントエラーで失敗し、注釈のない関数で安全でないパターンが検出されると警告が出力されて自動的に `@unsafe` としてマークされます。

完全な診断カタログについては、[診断コード](./error-codes)を参照してください。

## コンパイル時リソース制限 {#compilation-time-resource-limits}

すべてのメタ呼び出しは、`ResourceLimiter`（`crates/verum_compiler/src/meta/sandbox/resource_limits.rs`）によって強制される明示的なリソース制限の下で実行されます：

| リソース | サンドボックスデフォルト | 制限的プロファイル | 許容的プロファイル | エラーコード |
|----------|-----------------|---------------------|--------------------|------------|
| ループ反復回数 | `1_000_000` | `10_000` | `100_000_000` | `M304` |
| 再帰深度 | `1_000`（`core.meta` では `DEFAULT_RECURSION_LIMIT = 256`） | `100` | `10_000` | `M303` |
| メモリ割り当て | `100 MB`（`core.meta` では `DEFAULT_MEMORY_LIMIT = 64 MB`） | `10 MB` | `1 GB` | `M302` |
| 実行タイムアウト | `30_000 ms`（30 秒） | `5_000 ms`（5 秒） | `300_000 ms`（5 分） | `M305` |

`meta fn` は、コンパイル時に `MetaRuntime`（`MetaRuntime.recursion_limit()`、`iteration_limit()`、`memory_limit()`、`timeout_ms()`）を通じて、またはステージ単位で `StageInfo`（`stage_recursion_limit()`、`stage_iteration_limit()`、`stage_memory_limit()`、`stage_timeout_ms()`）を通じてアクティブな制限を参照できます。

マクロがリソース予算に近づいた場合は、制限を引き上げるのではなく、`MacroState.memo` / `MacroState.cache_set` を使って反復する部分計算をキャッシュしてください。

## 可観測性 {#observability}

`CompileDiag` を通じて出力されたコンパイル時診断は `verum build`、`verum check`、および LSP に直接表示され、`MetaBench` はメタコード内でコンパイル時タイマーとメモリカウンタを公開します。展開後のソースをダンプするための専用 CLI フラグ（`--show-expansions` など）は、現在 `verum build` や `verum check` には実装されていません。

## 関連項目 {#see-also}

- **[マクロの種類](./macro-kinds)** — derive、属性、関数形式、および宣言的マクロ形式。
- **[クォートと健全性](./quote-and-hygiene)** — `quote { ... }`、`QuoteBuilder`、および sets-of-scopes 健全性。
- **[ステージング](./staging)** — N ステージクォート、`lift`、およびステージ横断参照。
- **[トークンストリーム API](./token-api)** — `TokenStream`、`Token`、`Literal`、および `MetaSpan`。
- **[診断コード](./error-codes)** — メタサブシステムが出力するすべての `M0xx`–`M6xx`、`E0410`、`E0441`–`E0446`、および `W04xx` コード。
