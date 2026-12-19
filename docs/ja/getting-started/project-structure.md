---
sidebar_position: 4
title: プロジェクト構造
description: Verum プロジェクトの構造 — ファイル、モジュール、可視性、およびワークスペースについて解説します。
locale: "ja"
canonicalId: "getting-started/project-structure"
canonicalSha256: "1d8e98cf1df28025"
slug: "/ja/docs/getting-started/project-structure"
---

# プロジェクト構造 {#project-structure}

Verum のプロジェクトは **cog** と呼ばれます。このページでは、ディレクトリレイアウト、マニフェスト、モジュールシステム、およびそれらの連携方法について説明します。

## cog の構造 {#anatomy-of-a-cog}

`verum new my-project --profile application` を実行した後の構成は次のようになります。

```
my-project/
├── verum.toml            # パッケージマニフェスト（Verum.toml も受け付けます）
├── README.md             # スキャフォールドで生成
├── .gitignore            # スキャフォールドで生成
├── src/
│   └── main.vr           # エントリーポイント
├── tests/
│   └── main_test.vr      # 結合テスト
├── benches/              # criterion スタイルのベンチマーク
└── examples/             # 実行可能なサンプル
```

プロジェクトが大きくなるにつれて、`src/` を `.vr` ファイルと `mod.vr` ディレクトリによるモジュールへと整理していきます。

```
my-project/src/
├── main.vr
├── lib.vr                # 任意のライブラリルート
├── config.vr             # モジュール: my_project.config
├── handlers/             # ディレクトリモジュール: my_project.handlers
│   ├── mod.vr            #   モジュールのルート
│   ├── user.vr           #   サブモジュール: my_project.handlers.user
│   └── order.vr          #   サブモジュール: my_project.handlers.order
└── protocols.vr          # モジュール: my_project.protocols
```

ビルドシステムによって自動的に認識されるプロジェクトレベルの任意サブツリーは次のとおりです。

| ディレクトリ | 目的 |
|---|---|
| `tests/` | 結合テスト — 1 ファイルにつき 1 バイナリ |
| `benches/` | Criterion スタイルのベンチマーク |
| `examples/` | `verum run --example <name>` で実行可能なサンプル |
| `proofs/` | エクスポートされた `.verum-cert` バンドル（`@verify(certified)` によって生成） |
| `target/` | ビルド成果物（gitignore 対象）。`debug/`、`release/`、およびコンテンツアドレス化された SMT 結果キャッシュである `target/smt-cache/` を含みます。 |
| `verum.lock` | 依存関係ロックファイル |

必須となるのは `verum.toml`、`src/`、および `src/` 内の `main.vr` または `lib.vr` のいずれか、の 3 つだけです。

## `verum.toml` — マニフェスト {#verum-toml-the-manifest}

マニフェストは cog の識別情報と依存関係を記述します。正規のファイル名は `verum.toml`（小文字 — `verum new` が生成するもの）です。コンパイラは後方互換性のために従来の `Verum.toml` 表記も受け付けますが、新規プロジェクトでは小文字を使用してください。

```toml
[cog]
name        = "my-project"
version     = "0.1.0"
description = "Verum URL shortener"
license     = "Apache-2.0 OR MIT"
authors     = ["Alice Smith <alice@example.com>"]
keywords    = []
categories  = []

[language]
profile     = "application"     # application | systems | research

[dependencies]
stdlib       = "0.1"
serde        = "1.4"
http         = { version = "0.8", features = ["tls"] }
my-utils     = { path = "../utils" }
security     = { git = "https://github.com/verum-lang/security-ext", tag = "v0.3" }
optional-dep = { version = "2.0", optional = true }

[dev_dependencies]
test-helpers = { path = "../test-helpers" }
proptest     = "1.0"

[features]
default      = ["tls"]
tls          = []
metrics      = ["dep:optional-dep"]

[verify]
default_strategy       = "formal"   # runtime | static | formal | proof | fast | thorough | reliable | certified | synthesize
solver_timeout_ms      = 10000
enable_telemetry       = true
persist_stats          = true
fail_on_divergence     = true
profile_slow_functions = true

[build]
target       = ""              # "" = ホスト
opt_level    = 0               # 0..3
incremental  = false
lto          = false
panic        = "unwind"        # unwind | abort

[profile.release]
tier            = "1"
verification    = "runtime"
opt_level       = 3
debug           = false
overflow_checks = false
lto             = true

[runtime]
cbgr_mode            = "mixed"   # all | mixed | optimized
async_scheduler      = "work_stealing"
async_worker_threads = 0         # 0 = CPU コア数
futures              = true
nurseries            = true

[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

これは `verum new --profile application` 後の代表的な `verum.toml` を、読みやすさのために抜粋したものです。完全なスキーマには、`[codegen]`、`[meta]`、`[protocols]`、`[context]`、`[safety]`、`[test]`、`[debug]`、`[lsp]`、`[registry]`、および `[verify.modules]` といった追加セクションも含まれます。

`default_strategy` には 9 つの `verify_strategy` 名すべて（`runtime`、`static`、`formal`、`proof`、`fast`、`thorough`、`reliable`、`certified`、`synthesize`）を指定できます。それぞれの動作については[段階的検証](/ja/docs/verification/gradual-verification)を参照してください。

完全なスキーマおよび設定可能なすべてのフィールドについては、[reference/verum-toml](/ja/docs/reference/verum-toml) を参照してください。

### プロファイル {#profiles}

`[cog].profile` はプロジェクトのデフォルトの検証設定およびビルド設定を選択します。

| プロファイル | デフォルト戦略 | ビルド最適化 | 主な用途 |
|---|---|---|---|
| `application` | `static` | `balanced` | サービス、CLI。 |
| `systems` | `formal` | `aggressive` | システムコード（OS、ネットワーク）。 |
| `research` | `thorough` | `balanced` | 証明中心の研究開発。 |

個別の設定は `[verify]` / `[build]` セクションで上書きできます。

## モジュールシステム {#the-module-system}

### モジュールファイル {#module-files}

マニフェスト内の cog 名が、各モジュールパスの先頭部分を決定します。`my-project` という名前の cog では、コンパイラは `src/main.vr` を `my_project.main`、`src/model.vr` を `my_project.model` として登録します。チェックアウトディレクトリの名前を変更しても両方のパスは変わりません。ネストされたファイルは、ディレクトリごとにセグメントが 1 つ追加されます。たとえば、`src/handlers/mod.vr` は `my_project.handlers` を所有します。

ネストされた cog には独自のソースツリーがあります。プロジェクトをビルドまたは実行するとき、コンパイラは解決されたエントリーファイルから開始し、独自の `verum.toml` または `Verum.toml` を持つディレクトリに到達すると兄弟モジュールの収集を停止します。そのため、親 cog に関数や `main` を混入させることなく、2 つ目のプロジェクトを内部に配置できます。

### モジュールのマウント {#mounting-modules}

空のディレクトリに次のマニフェストを用意して始めます。

```toml
[cog]
name = "my-project"
version = "0.1.0"
```

`src/model.vr` で、この cog 内の他のモジュールに対して計測値の値へのアクセスを許可します。

```verum
module my_project.model;

public type Reading is {
    public(cog) value: Int,
};

public fn read() -> Result<Reading, Text> {
    Result.Ok(Reading { value: 40 })
}
```

`src/main.vr` で、その関数をマウントします。`reading` の型は戻り値シグネチャから導かれるため、呼び出し側は `Reading` を個別にマウントしなくてもフィールドを使用できます。

```verum
module my_project.main;
mount my_project.model.{read};

fn main() {
    let reading = read().unwrap();
    print(reading.value + 2);
}
```

マニフェストを含むディレクトリから `verum check` を実行し、次に `verum run --tier interpret` を実行します。プログラムは `42` を出力します。フィールド宣言から `public(cog)` を削除して再度チェックしてください。`value` が `my_project.model` に対してプライベートになったため、コンパイラはフィールドアクセスの箇所で `E202` を報告します。

### パス {#paths}

| ルート | 意味 |
|------|---------|
| `cog` | 現在の cog のルートモジュール |
| `self` | 現在のモジュール |
| `super` | 親モジュール |

:::note{title="現在 `crate` も構文解析されます"}
`crate` は字句解析上 `cog` と同じトークンになるため、`crate.types.User` や `public(crate)` も受け付けられます。ただし、正規の名称は `cog` です。ユニットの正式名称であり、診断メッセージに出力され、文法でも規定されているため、`cog` と記述してください。
:::

### 可視性 {#visibility}

可視性は各宣言に属します。`public` と `pub` は等価であり、修飾子のない宣言はプライベートになります。

モジュールアクセスチェッカーは、要素が到達した際に次のルールを適用します。

| 修飾子 | アクセス可能な範囲 |
|----------|-----------------|
| `pub` | 任意のモジュール。 |
| `pub(cog)` または `pub(crate)` | 同じ cog 内のモジュール。 |
| `pub(super)` | 直接の親モジュールのみ。 |
| `pub(in net)` | 指定されたモジュールとそのサブツリー。 |
| `private` または修飾子なし | 定義しているモジュールのみ。 |
| `internal` または `protected` | 現在のチェッカーでは定義しているモジュールのみ。 |

`internal` は `pub(cog)` とは異なります。また、このチェックにおいて `protected` は実装型やサブモジュールへのアクセスを許可しません。ソースのエクスポート抽出ではスコープをチェックする前に制限付き宣言を拒否する場合があり、プロジェクトの読み込みや修飾アクセスにも制限があります。インポート境界を確立する目的で修飾子に依存する前に、[モジュール → 可視性](/ja/docs/language/modules#visibility)を参照してください。

## エントリーポイント {#entry-points}

ソースファイルを `verum run --tier interpret` に渡すと、インタプリタはそのファイルのモジュール内で `main` を探します。兄弟モジュールはエントリーポイントを引き継ぐことなく、プログラムに宣言を提供できます。`main` を持たない通常のモジュールに対してはこのコマンドはエラーを報告します。実行可能スクリプトでは引き続きトップレベル文を使用できます。

- **アプリケーション**（`profile = "application"`）: `src/main.vr` を実行ファイルへコンパイルします。エントリーポイントは `fn main()` であり、`async` にすることもできます。
- **ライブラリ**（`profile = "systems"` または `"research"`）: `src/lib.vr` を配布可能な cog へコンパイルします。
- **両方**: 1 つのプロジェクトに両方のファイルを含めることができます — `verum build` は両方の成果物を生成します。

最小限の `main.vr`:

```verum
fn main() {
    print("Hello, World!");
}
```

最小限の `lib.vr`:

```verum
pub type UserId is (Int) { self > 0 };

pub fn create_user(name: Text) -> User { ... }
```

## テスト {#tests}

テストは `tests/` に配置します。以下の 3 つのスタイルがあり、すべて自動的に検出されます。

```verum
// tests/arith.vr

// 通常の単体テスト — パニックしなければ成功。
@test
fn addition_commutes() {
    assert(1 + 2 == 2 + 1);
}

// プロパティベーステスト — ハーネスが 100 個のランダムな (Int, Int) ペアを選び、
// 失敗時は最小の反例へシュリンクします。
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

// パラメータ化されたテーブル駆動テスト — add[0]..add[2] に展開されます。
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
fn add(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

各ファイルは独立したトップレベルプログラムとしてコンパイルされ、プロジェクトの依存関係を共有しつつ個別に実行されます。`fn main()` を持ち属性のないファイルは、1 つのファイル全体テストとして扱われます（終了コード 0 が成功を意味します）。

完全なガイドについては **[ツール → テスト](/ja/docs/tooling/testing)** を、また `@property` ハーネスの詳細については **[ツール → プロパティテスト](/ja/docs/tooling/property-testing)** を参照してください。

テストの実行方法:

```bash
verum test
verum test --filter "addition"             # 名前で絞り込み
verum test --tier integration              # integration/ のみ実行
verum test --tier aot                      # スイートを Tier 1 で実行
```

## ベンチマーク {#benchmarks}

ベンチマークは `benches/` に配置します。

```verum
@bench
fn sort_1000_random() using [Benchmark] {
    // コンテキストは `Benchmark`、そこから渡されるのが `Bencher` です。
    let xs = random_ints(1000);
    let mut b = Benchmark.new("sort_1000_random");
    b.iter(|| xs.clone().sort());
}
```

実行方法:

```bash
verum bench
verum bench --filter "sort"
verum bench --baseline baseline
```

## サンプル {#examples}

実行可能なサンプルは `examples/` に配置します。

```
examples/
├── quickstart.vr       # verum run --example quickstart
└── http_server.vr      # verum run --example http_server
```

各サンプルは完全な Verum プログラム（独自の `fn main` を持つ）です。

## ワークスペース {#workspaces}

マルチ cog ワークスペースでは、ロックファイルとビルドターゲットを共有します。

```
my-workspace/
├── verum.toml                 # ワークスペースルート
├── Verum.lock                 # 共有ロックファイル
├── target/                    # 共有ビルドターゲット
├── core/
│   ├── verum.toml
│   └── src/lib.vr
├── api/
│   ├── verum.toml
│   └── src/main.vr
└── cli/
    ├── verum.toml
    └── src/main.vr
```

ワークスペースマニフェスト:

```toml
# my-workspace/verum.toml
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["experiments/*"]

[workspace.dependencies]
# 共有する依存関係バージョン
serde = "1.4"
http  = "0.8"
```

個別のメンバーマニフェストはこれらを継承できます。

```toml
# api/verum.toml
[cog]
name    = "api"
version = "0.1.0"

[dependencies]
core  = { path = "../core" }
serde = { workspace = true }       # ワークスペースから継承
http  = { workspace = true }
```

ワークスペースのビルドセマンティクスについては [tooling/build-system](/ja/docs/tooling/build-system) を、公開については [tooling/cog-packages](/ja/docs/tooling/cog-packages) を参照してください。

## コンパイル時処理 — ビルドスクリプトはありません {#compile-time-work-there-is-no-build-script}

Verum には **`build.vr` が存在せず**、通常ビルドスクリプトが行う 2 つの作業は代わりに通常のソースコード内で処理されます。これは Cargo との意図的な違いです。ビルドスクリプトは第 2 の規約言語で書かれた第 2 のプログラムであり、その出力を型チェッカーが把握できないためです。以下の 2 つの代替手段はいずれも、cog の残りの部分をチェックするのと同じコンパイラによって検証されます。

**ネイティブライブラリのリンク**は宣言的に行います。`@ffi` でライブラリを指定し、`extern` でシンボルを宣言すると、モジュールが実際に使用する内容からリンカ行が導出されます。

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**コンパイル時のアセット読み込み**は `meta` 関数です。これは読み取り専用の `BuildAssets` コンテキスト（`load`、`load_text`、`exists`、`list_dir`、`metadata`、`project_root`、`asset_dirs`）を使用してコンパイル中に実行され、`CompileDiag` を通じて報告されるため、アセットが見つからない場合は標準エラー出力への単なるメッセージではなく、ソース位置（span）付きのコンパイルエラーになります。

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{Span};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", Span.call_site());
            ""
        }
    }
}
```

`BuildAssets` は書き込みができず、プロジェクト境界の外側を読み取ることもできません（`..` を含むパスは拒否されます）。コードを生成する必要がある `meta` 関数は `TokenStream` を返します。[meta/overview](/ja/docs/language/meta/overview) を参照してください。

## `target/` ディレクトリ {#the-target-directory}

`target/` にはすべてのビルド成果物が格納されます。レイアウトは次のとおりです。

```
target/
├── debug/              # `verum build` の出力
│   ├── my-project      # バイナリ（ライブラリの場合は my-project.cog）
│   └── deps/           # cog ごとのオブジェクトファイル
├── release/            # `verum build --release` の出力
├── doc/                # `verum doc` の出力（HTML ドキュメント）
├── proof-cache/        # SMT ソルバーのメモ（再検証を高速化）
└── expand/             # `verum expand` の出力（マクロ展開結果）
```

`target/` は安全に削除でき、ゼロから再生成されます。`proof-cache/` には後続の検証を高速化するキャッシュ済み SMT 結果が保持されているため、残しておく価値があります。

## 除外パターン {#ignore-patterns}

最小限の `.gitignore`:

```
target/
Verum.lock              # アプリケーション: コミットする | ライブラリ: コミットしない
```

アプリケーションでは `Verum.lock` をコミットし（再現可能なビルドのため）、ライブラリでは除外してください（呼び出し側が独自の依存関係バージョンを選択するため）。

## 最小構成の verum.toml {#verum-toml-minimum}

絶対的な最小構成は次の 4 行です。

```toml
[cog]
name = "hello"
version = "0.1.0"
edition = "2026"
```

`src/main.vr` がまだない場合は、`verum new hello` で両方を生成できます。

## 次のステップ {#next}

- **[Hello, World](/ja/docs/getting-started/hello-world)** — 動作するプログラムを構築します。
- **[言語ツアー](/ja/docs/getting-started/tour)** — 10 分で言語機能の全体像をつかみます。
- **[tooling/build-system](/ja/docs/tooling/build-system)** — `verum build` の仕組み、プロファイル、ターゲット。
- **[tooling/cog-packages](/ja/docs/tooling/cog-packages)** — cog の公開と利用。
- **[reference/verum-toml](/ja/docs/reference/verum-toml)** — すべてのマニフェストフィールド。
- **[language/modules](/ja/docs/language/modules)** — モジュールと可視性の詳細。
