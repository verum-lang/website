---
sidebar_position: 2
title: Hello, World
description: 最初の Verum プログラム — 基本的な出力、篩型、そして実際に動作する SMT を体験します。
locale: "ja"
canonicalId: "getting-started/hello-world"
canonicalSha256: "c3433ac50fb8608c"
slug: "/ja/docs/getting-started/hello-world"
---

# Hello, World {#hello-world}

これは 5 分間の演習です。完了すると、次のことができるようになります。

- プロジェクトを作成する。
- Verum プログラムを実行する。
- 篩型と SMT ソルバーの動作を確認する。
- 標準的な Verum ファイルの構造を理解する。

**前提条件:** [インストール](/ja/docs/getting-started/installation) — `verum --version` が動作している必要があります。

## プロジェクトを作成する {#create-a-project}

`verum new` では使用する言語プロファイルを選択します。Verum には 3 つのプロファイル（`application`、`systems`、`research`）があり、デフォルトの検証設定と安全性設定が異なります。あらかじめ指定するには `--profile` を渡します。

```bash
$ verum new hello --profile application
         --> Creating binary project: hello (Application)
         --> Initializing git repository

    Finished Created hello project

Project configuration:
  Language profile: Application
  Profile details:  No unsafe, refinements + runtime checks (80% users)
  Template:         binary

Next steps:
  cd hello
  verum build
  verum run

$ cd hello
$ ls
benches  examples  README.md  src  tests  verum.toml
```

スキャフォールドにより次のファイル・ディレクトリが生成されます。

- **`verum.toml`** — パッケージマニフェスト（`Verum.toml` も受け付けます）。Cog 名、バージョン、依存関係、検証のデフォルト設定、ビルドプロファイル、ランタイム設定を含みます。
- **`src/main.vr`** — エントリーポイント（バイナリ用）、またはライブラリ用の `src/lib.vr`。
- **`tests/`**、**`benches/`**、**`examples/`** — ビルドシステムが自動的に認識する標準サブツリー。

プロジェクトに適したプロファイルを選択してください。

| プロファイル | デフォルト設定 |
|---|---|
| `application` | `@unsafe` なし、篩型 + 実行時チェック、デフォルトで安全（推奨） |
| `systems` | `@unsafe` 許可、手動メモリ制御、FFI 有効 |
| `research` | 依存型 + 形式証明 + SMT 検証 |

完全なマニフェストスキーマについては、[プロジェクト構造](/ja/docs/getting-started/project-structure)を参照してください。

## デフォルトのプログラム {#the-default-program}

`src/main.vr`（`application` プロファイルで生成されたもの）は次のとおりです。

```verum
// hello — Verum アプリケーション
// プロファイル: application（デフォルトで安全、@unsafe なし）

mount core.base.{List, Text, Maybe};

fn main() {
    let greeting: Text = "Hello from hello!";
    print(greeting);

    // セマンティック型: List（Vec ではない）、Text（String ではない）、Maybe（Option ではない）
    let items: List<Int> = [1, 2, 3, 4, 5];
    let sum = items.fold(0, |acc, x| acc + x);
    print(f"Sum: {sum}");
}
```

注目すべき点が 2 つあります。

1. **`print` は関数であり**、マクロではありません。`!` も `println!` もありません。標準出力は明示的なコンテキストを必要としない少数の組み込み操作の 1 つです。完全な一覧は [reference/builtins](/ja/docs/reference/builtins) を参照してください。
2. **コンテキスト依存関係は明示的です。** 関数が組み込み操作以外にデータベース、ロガー、クロックなどを必要とする場合は、`fn handle(...) using [Database, Logger, Clock]` のように宣言します。グローバル変数も `@Autowired` もありません。[コンテキストシステム](/ja/docs/language/context-system)の章で伝播ルール全体を解説しています。

## ビルドと実行 {#build-and-run}

```bash
$ verum run --interp
Interpreting /path/to/hello/src/main.vr
Hello from hello!
Sum: 15
```

`--interp` はネイティブ実行ファイルをリンクせずに VBC（Verum バイトコード）へコンパイルして実行します。CLI は実行時間も報告しますが、その値はマシンとプログラムに依存します。

モードを明示しない場合、プロジェクトの実行はマニフェストの `[codegen].tier` に従います（デフォルトは `"aot"` です）。ネイティブバイナリをコンパイルして実行するには `verum run --aot` を使用するか、後で実行するためにビルドします。

```bash
$ verum build --release
$ ./target/release/hello
Hello from hello!
Sum: 15
```

リリースプロファイルでは、デフォルトで最適化が有効になり、デバッグアサーションが無効になります。実行ファイルからシンボルを削除するには、明示的にストリップを指定します。

```bash
verum build --release --strip
```

バイナリサイズと実行時間は、プログラム、ターゲット、およびビルド構成に依存します。デプロイ予定のワークロードで実際に計測してください。

## フォーマット文字列を試す {#play-with-a-format-string}

フォーマット文字列には `f"..."` を使用します。

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}!");
}
```

出力:

```
Hello, Verum v1!
```

`f"..."` 内の埋め込み式はそれぞれ型チェックが実行されます。`{name}` と `{version}` はどちらも型推論され、それぞれの `Display` 実装によって変換されます。`{value:04}` のようなフォーマット指定を含む完全なフォーマットリテラル文法については、[language/tagged-literals](/ja/docs/language/tagged-literals) を参照してください。

## 篩型を追加する {#adding-a-refinement-type}

篩型は型に述語を付与します。すべての値はその述語を満たさなければならず、コンパイル時にチェックされます。

`src/main.vr` を更新します。

```verum
type Greeting is Text { !self.is_empty() && self.len() < 100 };

fn greet(name: Text) -> Greeting {
    let msg = f"Hello, {name}!";
    print(msg);
    msg
}

fn main() {
    greet("World");
    greet("Verum");
}
```

`Greeting` は篩述語によって制約された `Text` です。`greet` は `Greeting` を返すことが要求されており、コンパイラはすべてのリターンパスが `!self.is_empty() && self.len() < 100` を満たすことを証明しなければなりません。

このケース（リテラル `"Hello, "` と短い名前を連結した場合）では、SMT ソルバーが検証義務を自明に解消できるため、**実行時チェックは一切生成されません**。

## 満たせない篩型をコンパイラが拒否する様子を見る {#seeing-the-compiler-reject-an-impossible-refinement}

SMT バックエンド経由で篩の検証義務を解消するには `verum verify` を使用します。コンパイラが明確に反証できる篩型を試してみましょう。

```verum
type Positive is Int { self > 0 };

fn return_zero() -> Positive {
    0            // コンパイルエラー: 0 は {self > 0} を満たさない
}

fn main() {
    let x: Positive = return_zero();
    print(f"x = {x}");
}
```

```bash
$ verum verify src/main.vr
         --> Verifying src/main.vr
error<E500>: refinement constraint failed: {… > 0}
  --> src/main.vr:4:5
  │
2 │ 
3 │ fn return_zero() -> Positive {
4 │     0
  │     ^
5 │ }
6 │ 
  │
error: compilation failed with 1 error
```

`application` プロファイルでの `verum build` は、静的チェックで解消できない篩型に対して実行時チェックへフォールバックします。一方、`verum verify` エントリーポイントは専用の SMT パイプラインを実行します。これは `verum_smt.BackendSwitcher` を経由してルーティングされ、述語の理論の組み合わせに基づいてアダプターまたはポートフォリオを選択します。ソルバーが証明した篩は実行時に消去され、解消できない篩は `application` では実行時アサーションへフォールバックします。

非有界の入力に対する篩（たとえば任意の `Text` パラメータから生成されるフォーマット文字列の長さの上限チェックなど）において、SMT の能力はその述語が選択されたソルバーの決定可能フラグメントに収まるかどうかに依存します。完全な決定マトリクスについては、[verification/gradual-verification](/ja/docs/verification/gradual-verification) を参照してください。

## テストを追加する {#adding-a-test}

`verum new` はすでに `tests/main_test.vr` を 2 つの初期テスト（`test_example`、`test_semantic_types`）付きでスキャフォールドしています。これらは今回追加するテストと一緒に実行されるため、2 つではなく 4 つのテストが実行されても驚かないでください。`tests/greet_test.vr` を作成します。テストファイルでは自身の所属する cog に対する `mount` は不要です。テストは同じ cog の一部であるため、`greet` はスコープ内にあります。

```verum
@test
fn greet_returns_non_empty() {
    let result = greet("Verum");
    assert(!result.is_empty());
    assert(result.len() < 100);
}

@test
fn greet_includes_name() {
    let result: Text = greet("Alice");
    assert(result.contains("Alice"));
}
```

テストを実行します。

```bash
$ verum test
     Testing hello v0.1.0 (aot)

running 4 tests (tier=aot, threads=2)
test greet_test::greet_returns_non_empty ... ok (…)
test greet_test::greet_includes_name ... ok (…)
test main_test::test_example ... ok (…)
test main_test::test_semantic_types ... ok (…)

test result: ok. 4 passed; 0 failed; 0 ignored; 4 total; finished in …
```

`verum test` は各テストをネイティブバイナリとしてビルド・実行するため（ヘッダーの `tier=aot`）、初回実行時にはテストごとの AOT コンパイルコストがかかります。ここでの所要時間はそのコンパイル時間とマシンの性能に大きく左右されるため省略しています。

:::note{title="2つ目のテストで `let result: Text` と書く理由"}

`greet` は `Text` の篩型である `Greeting` を返します。その値に対して `.contains` を呼び出すと AOT メソッドディスパッチを経由しますが、現在の実装ではベース型が失われてアボートします。`verum test` はデフォルトで `tier=aot` で実行されるため、インタプリタでは成功してもここではテストが失敗してしまいます。ベース型で束縛することでこれを回避できます。同じ値に対する `.len()` と `.is_empty()` には影響がないため、1 つ目のテストでは型注釈が不要です。

:::

`@test` は関数をテストとしてマークします。テストはデフォルトで並列実行されます。テストのフィルタリングやオプションについては [tooling/cli](/ja/docs/tooling/cli) を参照してください。

## ここまでに実行したこと {#what-you-just-did}

ここまでで次のことを実行しました。

- `verum new` でプロジェクトを作成しました。
- 明示的な `IO` コンテキストを持つ関数を呼び出しました。
- 篩型でチェックされる関数を書きました。
- SMT ソルバーが反例を見つけるのを確認しました。
- テストを作成して実行しました。

これが日々の Verum 開発の基本的な流れです。すべてのプログラムでは次のように進めます。

1. 関数シグネチャで必要なコンテキストを宣言します。
2. 型（篩型）と関数（`requires` / `ensures`）に不変条件を付与します。
3. 静的チェッカーが証明できるものをコンパイラに検証させ、残りは SMT が解消します。
4. 証明がまだ書かれていない箇所にのみ実行時アサーションへフォールバックします。

## 次のステップ {#next}

- **[言語ツアー](/ja/docs/getting-started/tour)** — 言語の残りの機能を 10 分で把握します。
- **[プロジェクト構造](/ja/docs/getting-started/project-structure)** — `verum.toml`、モジュール、cog パッケージ、ワークスペースレイアウト。
- **[型付き CLI ツールチュートリアル](/ja/docs/tutorials/cli-tool)** — 小規模で実用的なプログラムをゼロから構築します（30 分）。
- **[設計思想](/ja/docs/foundations/principles)** — Verum のあらゆる意思決定を形作る 6 つの設計原則。
