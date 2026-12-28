---
sidebar_position: 6
title: "プロジェクト構造"
description: "Verum プロジェクトの構造 — ファイル、モジュール、可視性、ワークスペース。"
locale: "ja"
canonicalId: "getting-started/project-structure"
canonicalSha256: "ac9ca3dfc4318729"
slug: "/ja/docs/getting-started/project-structure"
---

# プロジェクト構造 {#project-structure}

Verum のプロジェクトは **cog** と呼ばれます。このページでは、ディレクトリ構成、マニフェスト、モジュールシステム、そしてそれらがどのように連携して動作するかを解説します。

## cog の構造 {#anatomy-of-a-cog}

`verum new my-project --profile application` を実行すると、次の構成が生成されます。

```
my-project/
├── verum.toml            # パッケージマニフェスト（Verum.toml も可）
├── README.md             # 自動生成された README
├── .gitignore            # 自動生成された .gitignore
├── src/
│   └── main.vr           # エントリポイント
├── tests/
│   └── main_test.vr      # 結合テスト
├── benches/              # 組み込みベンチマーク（verum bench）
└── examples/             # 実行可能なサンプル
```

プロジェクトの規模が大きくなるにつれて、`src/` をモジュール（`.vr` ファイルおよび `mod.vr` ディレクトリ）へと整理します。

```
my-project/src/
├── main.vr
├── lib.vr                # 省略可能なライブラリルート
├── config.vr             # モジュール: my_project.config
├── handlers/             # ディレクトリモジュール: my_project.handlers
│   ├── mod.vr            #   モジュールのルート
│   ├── user.vr           #   サブモジュール: my_project.handlers.user
│   └── order.vr          #   サブモジュール: my_project.handlers.order
└── protocols.vr          # モジュール: my_project.protocols
```

ビルドシステムによって認識される、省略可能なプロジェクト直下のサブツリーは次のとおりです。

| ディレクトリ | 目的 |
|--------------|------|
| `tests/` | 結合テスト — 1 ファイルにつき 1 バイナリ |
| `benches/` | `verum bench` で実行できる組み込み統計ベンチマーク |
| `examples/` | `verum run examples/<name>.vr` で実行できるサンプルプログラム |
| `proofs/` | 定理証明書用の省略可能なディレクトリ（`verum elaborate-proof` の既定出力先は `<source-dir>/elaborated/*.vproof`、`--output-dir` で変更可能。汎用的な外部プロジェクト向け証明エクスポートは利用不可） |
| `target/` | ビルド成果物（gitignore 対象）：`debug/`、`release/`、`doc/`、および `--closure-cache` 使用時の `target/.verum_cache/closure-hashes/`。既定の検証キャッシュは `.verum/verify-cache` に配置されます（`[verify].cache_dir` で設定可能）。 |
| `verum.lock` | 依存関係ロックファイル（先頭大文字の `Verum.lock` も認識されます） |

必須となるのは、`verum.toml`、`src/`、および `src/` 内の `main.vr` または `lib.vr` のいずれか 1 つだけです。

## `verum.toml` — マニフェスト {#verum-toml-the-manifest}

マニフェストには cog の識別情報と依存関係を記述します。CLI は最初に `Verum.toml` を探索し、見つからない場合は `verum.toml`（現在の `verum new` が生成するファイル名）にフォールバックします。1 つのプロジェクトにつきマニフェストは 1 つだけ配置してください。

:::info{title="core 標準ライブラリと外部依存関係の違い"}
`core`（Verum の標準ライブラリ）は事前コンパイルされて `verum` ツールチェーンに同梱されているため、外部パッケージをダウンロードすることなく `mount core.*` を使用できます。`verum new` などのテンプレートは互換性マーカーとして `[dependencies]` に `stdlib = "0.1"` を記録する場合がありますが、サードパーティ製 cog はレジストリのバージョン、ローカルの `path` エントリ、または `git` 指定によって解決されます。
:::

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
# `strict_codegen` と `windows_subsystem` はコード生成で有効です。
# `target`、`opt_level`、`incremental`、`lto`、`codegen_units`、および `panic`
# は将来向けです（現在の有効な制御手段: [llvm].target_triple / --target、
# [profile.*]、および [linker].lto）。
target       = "native"        # "native" = ホスト環境
opt_level    = 2               # 0..3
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
cbgr_mode            = "mixed"   # managed | checked | mixed | unsafe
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

これは `verum new --profile application` で生成される代表的な `verum.toml` を、読みやすさのために抜粋したものです。完全なスキーマには、`[codegen]`、`[meta]`、`[protocols]`、`[context]`、`[safety]`、`[test]`、`[debug]`、`[lsp]`、`[registry]`、および `[verify.modules]` の各セクションも含まれます。

`[verify].default_strategy` は 9 つの値 `runtime`、`static`、`formal`、`proof`、`fast`、`thorough`、`reliable`、`certified`、および `synthesize` を受け付けます（それ以外の値はマニフェスト検証に失敗します）。`[profile.*].verification` は `none`、その同じ 9 つの戦略、およびアンダースコアなしの小文字表記 `complexitytyped`、`coherentstatic`、`coherentruntime`、`coherent` を受け付けます（`assume` プロファイルレベルはありません）。13 種類すべての戦略 — アンダースコア付きの `complexity_typed`、`coherent_static`、`coherent_runtime`、および `coherent` 表記を含む — に加えて、監査で追跡されるエスケープハッチ `assume` はソースレベルの `@verify(...)` / `@assume(...)` 属性で利用できます。（CBGR ポリシーについては、`[runtime].cbgr_mode` が `managed`、`checked`、`mixed`、または `unsafe` を受け付けるのに対し、`[profile.*].cbgr_checks` は `all`、`optimized`、`proven`、または `audit-points` を受け付けます。）各戦略の動作については、[段階的検証](/ja/docs/verification/gradual-verification)を参照してください。

完全なスキーマと設定可能なすべてのフィールドについては、[reference/verum-toml](/ja/docs/reference/verum-toml) を参照してください。

### プロファイル {#profiles}

`[language].profile` は、プロジェクトのデフォルトの言語機能と検証設定を選択します。

| プロファイル | `unsafe` ブロック | デフォルト検証（`dev` / `release`） | 主な用途 |
|--------------|-------------------|-------------------------------------|----------|
| `application`（デフォルト） | 禁止 | `runtime` / `runtime` | サービス、CLI、Web API（デフォルトで安全）。 |
| `systems` | 許可 | `runtime` / `runtime` | アロケータ、ドライバ、FFI、OS および低レイヤーコード。 |
| `research` | 禁止 | `formal` / `certified` | 依存型、形式証明、SMT を多用する処理。 |

個別の設定は、`[verify]`、`[safety]`、`[llvm]`、`[linker]`、または `[profile.*]` で上書きできます。

## モジュールシステム {#the-module-system}

### モジュールファイル {#module-files}

マニフェスト内の cog 名が、各モジュールパスの先頭部分を決定します。`my-project` という名前の cog の場合、コンパイラは `src/main.vr` を `my_project.main`、`src/model.vr` を `my_project.model` として登録します。チェックアウトディレクトリ名を変更しても、両方のパスは変わりません。ネストされたファイルにはディレクトリごとにセグメントが追加されます。たとえば、`src/handlers/mod.vr` は `my_project.handlers` に対応します。

ネストされた cog は独自のソースツリーを持ちます。プロジェクトをビルドまたは実行するとき、コンパイラは解決されたエントリファイルから開始し、独自の `verum.toml` または `Verum.toml` を持つディレクトリに到達すると兄弟モジュールの収集を停止します。そのため、親 cog に関数や `main` を混入させることなく、別プロジェクトを内部に配置できます。

### モジュールのマウント {#mounting-modules}

空のディレクトリに次のマニフェストを用意するところから始めましょう。

```toml
[cog]
name = "my-project"
version = "0.1.0"
```

`src/model.vr` で、この cog 内の他モジュールに対して読み取り値へのアクセスを許可します。

```verum
module my_project.model;

public type Reading is {
    public(cog) value: Int,
};

public fn read() -> Result<Reading, Text> {
    Result.Ok(Reading { value: 40 })
}
```

`src/main.vr` で関数をマウントします。`reading` の型は戻り値シグネチャから定まるため、呼び出し側は `Reading` を別途マウントしなくてもフィールドを利用できます。

```verum
module my_project.main;
mount my_project.model.{read};

fn main() {
    let reading = read().unwrap();
    print(reading.value + 2);
}
```

マニフェストのあるディレクトリで `verum check` を実行し、続いて `verum run --tier interpret` を実行します。プログラムは `42` を出力します。フィールド宣言から `public(cog)` を削除して再度チェックすると、`value` が `my_project.model` に対してプライベートになったため、コンパイラはフィールドアクセス箇所で `E202` を報告します。

### パス {#paths}

| ルート | 意味 |
|--------|------|
| `cog` | 現在の cog のルートモジュール |
| `self` | 現在のモジュール |
| `super` | 親モジュール |

:::note{title="crate も現在はパースされます"}
`crate` は `cog` と同じトークンとして字句解析されるため、`crate.types.User` や `public(crate)` も受理されます。ただし、`cog` が正規の名前です。コンパイル単位の名称であり、診断メッセージに出力され、文法でも規定されています。コードでは `cog` を記述してください。
:::

### 可視性 {#visibility}

可視性は各宣言に付与します。`public` が正規のキーワードです（同義語として `pub` も受理されます）。修飾子のない宣言はプライベートになります。

モジュールアクセスチェッカーは、要素がチェッカーに到達した際、次のルールを適用します。

| 修飾子 | アクセス可能な範囲 |
|--------|--------------------|
| `public` | すべてのモジュール。 |
| `public(cog)` | 同じ cog 内のモジュール。 |
| `public(super)` | 直接の親モジュールのみ。 |
| `public(in net)` | 指定されたモジュールとそのサブツリー。 |
| `private` または修飾子なし | 定義元モジュールのみ。 |
| `internal` または `protected` | 現在のチェッカーでは定義元モジュールのみ。 |

`internal` は `public(cog)` とは異なります。`protected` は、このチェックを通じて実装型やサブモジュールへのアクセスを許可するものではありません。ソースエクスポート抽出では、スコープを確認する前に制限された宣言を拒否する場合があり、プロジェクトの読み込みや修飾付きアクセスにも制約があります。修飾子を使ってインポート境界を設ける前に、[モジュール → 可視性](/ja/docs/language/modules#visibility) を確認してください。

## エントリポイント {#entry-points}

`verum run --tier interpret` にソースファイルを渡すと、インタプリタはそのファイルのモジュール内にある `main` を探します。兄弟モジュールはエントリポイントとして割り込むことなく、プログラムに対して宣言を提供できます。`main` を持たない通常のモジュールに対して実行すると、コマンドはエラーを報告します。実行可能なスクリプトでは引き続きトップレベル文を使用できます。

- **バイナリ**（`verum new my-app`、デフォルトは `--template binary`）: `src/main.vr` を実行可能ファイルへコンパイルします。エントリポイントは `fn main()` で、`async` にすることもできます。
- **ライブラリ**（`verum new my-lib --lib` または `--template library`）: `src/lib.vr` を再利用可能な cog としてコンパイルします。
- **両方**: 1 つの cog に `src/main.vr` と `src/lib.vr` の両方を含めることができます。
- **言語プロファイル**（`[language].profile`: `application`、`systems`、または `research`）は、バイナリ／ライブラリのレイアウトとは直交しています。

最小限の `main.vr`:

```verum
fn main() {
    print("Hello, World!");
}
```

最小限の `lib.vr`:

```verum
public type UserId is (Int) { self > 0 };

public fn create_user(name: Text) -> User { ... }
```

## テスト {#tests}

テストは `tests/` に配置します。次の 3 つのスタイルがあり、すべて自動的に検出されます。

```verum
// tests/arith.vr

// 通常の単体テスト — パニックしなければ成功。
@test
fn addition_commutes() {
    assert(1 + 2 == 2 + 1);
}

// プロパティベーステスト — ハーネスはデフォルトでランダムな List<Int> 入力を
// 256 件生成し、失敗時は最小の反例へシュリンクします。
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

各ファイルは独立したトップレベルプログラムとしてコンパイルされ、プロジェクトの依存関係を共有しつつ個別に実行されます。属性を持たず `fn main()` を含むファイルは、ファイル全体で 1 つのテストとして扱われます（終了コード 0 で成功）。

詳細なガイドについては **[ツール → テスト](/ja/docs/tooling/testing)**、また `@property` ハーネスの詳しい解説については **[ツール → プロパティテスト](/ja/docs/tooling/property-testing)** を参照してください。

テストを実行するには次のようにします。

```bash
verum test
verum test --filter "addition"             # 名前による部分一致フィルタ
verum test --interp                        # Tier 0 インタプリタ（--tier interpret）
verum test --aot                           # Tier 1 ネイティブ AOT（--tier aot、デフォルト）
```

## ベンチマーク {#benchmarks}

Verum には、ウォームアップ予算、適応的サンプリング、外れ値レポート、ベースライン保存機能を備えた組み込みの統計ベンチマークハーネス（`verum bench`）が用意されています。ベンチマークは `benches/` に配置します。

```verum
@bench
fn sort_1000_random() {
    let mut xs = random_ints(1000);
    xs.sort();
}
```

`verum bench` は引数なしの `@bench` 関数を検出し、直接計測します（`--interp` 指定時は Tier 0 上のインプロセス実行、デフォルトでは Tier 1 AOT 上の合成ドライババイナリ経由）。

実行コマンドは次のとおりです。

```bash
verum bench
verum bench --filter "sort"
verum bench --save-baseline main
verum bench --baseline main
verum bench --interp                       # Tier 0 インプロセス実行（--tier interpret）
```

## サンプル {#examples}

実行可能なサンプルは `examples/` に配置します。

```
examples/
├── quickstart.vr       # verum run examples/quickstart.vr
└── http_server.vr      # verum run examples/http_server.vr
```

各サンプルは完全な Verum プログラム（独自の `fn main` を持つ）です。

## ワークスペース {#workspaces}

マルチ cog ワークスペースでは、ロックファイルとビルドターゲットを共有します。

```
my-workspace/
├── verum.toml                 # ワークスペースルート
├── verum.lock                 # 共有ロックファイル（Verum.lock も認識）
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
```

各メンバーのマニフェストは、ローカルの兄弟 cog を `path` で参照し、外部バージョンを明示的に宣言します。

```toml
# api/verum.toml
[cog]
name    = "api"
version = "0.1.0"

[language]
profile = "application"

[dependencies]
core  = { path = "../core" }
serde = "1.4"
http  = "0.8"
```

ワークスペースのビルドセマンティクスについては [tooling/build-system](/ja/docs/tooling/build-system)、公開方法については [tooling/cog-packages](/ja/docs/tooling/cog-packages) を参照してください。

## コンパイル時の処理 — ビルドスクリプトは存在しません {#compile-time-work-there-is-no-build-script}

Verum には **`build.vr` が存在せず**、従来ビルドスクリプトが担ってきた 2 つの役割は、通常のソースコード内で処理されます。これは Cargo との意図的な違いです。ビルドスクリプトは、型チェッカーから見えない出力を生成する、独自の規約体系を持った別プログラムになってしまうためです。以下の 2 つの代替手段は、どちらも cog の残りの部分と同じコンパイラによって検査されます。

**ネイティブライブラリのリンク**は宣言的です — `@ffi` がライブラリ名を指定し、`extern` がそのシンボルを宣言し、リンカへの引数はそのモジュールが実際に使用するものから導出されます。

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**コンパイル時のアセット読み込み**は `meta` 関数で行います。これはコンパイル中に `BuildAssets` コンテキストを使用して実行されます。`BuildAssets` は読み取り専用であり、`load`、`load_text`、`exists`、`list_dir`、`metadata`、`project_root`、`asset_dirs` を提供し、`CompileDiag` を通じて報告を行います。そのため、アセットが見つからない場合は stderr へのメッセージではなく、ソース上の位置（span）付きのコンパイルエラーになります。

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{MetaSpan};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", MetaSpan.call_site());
            ""
        }
    }
}
```

`BuildAssets` は書き込みができず、プロジェクト境界の外を読み取ることもできません。`..` を含むパスは拒否されます。コードを生成する必要がある `meta` 関数は `TokenStream` を返します — [meta/overview](/ja/docs/language/meta/overview) を参照してください。

## `target/` ディレクトリ {#the-target-directory}

`target/` にはすべてのビルド成果物が格納されます。構成は次のとおりです。

```
target/
├── debug/                      # `verum build` の出力
│   ├── my-project              # コンパイル済みバイナリ（`target/<debug|release>/<cog.name>`）
│   └── deps/                   # cog ごとのオブジェクトファイル
├── release/                    # `verum build --release` の出力
├── cog-vbca/                   # `verum cog precompile` のアーカイブ（`.vbca`）
├── doc/                        # `verum doc` の出力（HTML ドキュメント）
└── .verum_cache/
    └── closure-hashes/         # `verum verify --closure-cache` のインクリメンタルキャッシュ
```

`target/` は削除しても安全であり、最初から再生成されます。既定のディスク上検証キャッシュは `target/` の外側の `.verum/verify-cache` に配置されており（`[verify].cache_dir` で設定可能）、これを残しておくと後続の検証が高速化されます。

## 無視パターン {#ignore-patterns}

最小限の `.gitignore`:

```
target/
verum.lock              # アプリケーション: コミットする  |  ライブラリ: コミットしない
```

ビルドの再現性を保つため、アプリケーションでは `verum.lock`（または `Verum.lock`）をコミットしてください。ライブラリでは利用側が独自の依存関係バージョンを解決できるよう、コミットから除外してください。CLI は最初に `Verum.lock` を探索し、見つからない場合は `verum.lock` にフォールバックします。

## 最小限の verum.toml {#verum-toml-minimum}

最小構成のプロジェクトマニフェストでは、cog の識別情報と言語プロファイルを宣言します。

```toml
[cog]
name = "hello"
version = "0.1.0"

[language]
profile = "application"
```

`src/main.vr` がまだない場合は、`verum new hello` を実行すると両方が生成されます。

## 次のステップ {#next}

- **[Hello, World](/ja/docs/getting-started/hello-world)** — 動作するプログラムをビルドします。
- **[言語ツアー](/ja/docs/getting-started/tour)** — 10 分で言語機能の全体像を把握します。
- **[tooling/build-system](/ja/docs/tooling/build-system)** — `verum build` の仕組み、プロファイル、ターゲットについて解説します。
- **[tooling/cog-packages](/ja/docs/tooling/cog-packages)** — cog の公開と利用方法について解説します。
- **[reference/verum-toml](/ja/docs/reference/verum-toml)** — マニフェストの全フィールドを解説します。
- **[language/modules](/ja/docs/language/modules)** — モジュールと可視性の全体像を解説します。
