---
sidebar_position: 4
title: Hello, World
description: 初めての Verum プログラム — 基本的な print、篩型、そして SMT の動作を体験します。
locale: "ja"
canonicalId: "getting-started/hello-world"
canonicalSha256: "4f2acd12efc3ca86"
slug: "/ja/docs/getting-started/hello-world"
---

# Hello, World {#hello-world}

これは 5 分で終わる演習です。最後まで進めると、次のことができるようになります。

- プロジェクトを作成する。
- Verum プログラムを実行する。
- 篩型と SMT ソルバの動作を実際に確認する。
- 標準的な Verum ファイルの構成を理解する。

**前提条件:** [インストール](/ja/docs/getting-started/installation) — `verum --version` が動作している必要があります。

## プロジェクトを作成する {#create-a-project}

`verum new` は使用する言語プロファイルを尋ねます。Verum には 3 つのプロファイル（`application`、`systems`、`research`）があり、それぞれ異なるデフォルトの検証・安全性設定を選択します。最初から指定するには `--profile` を渡します。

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

スキャフォールドにより、以下が生成されます。

- **`verum.toml`** — パッケージマニフェスト（`Verum.toml` も受け付けます）。cog 名、バージョン、依存関係、検証のデフォルト設定、ビルドプロファイル、ランタイム設定を記述します。
- **`src/main.vr`** — エントリポイント（バイナリの場合）または `src/lib.vr`（ライブラリの場合）。
- **`tests/`**、**`benches/`**、**`examples/`** — ビルドシステムが自動的に認識する標準サブディレクトリ。

プロジェクトに適したプロファイルを選択してください。

| プロファイル | デフォルト設定 |
|---|---|
| `application` | `unsafe` ブロック不可、篩 + 実行時チェック、デフォルトで安全（推奨） |
| `systems` | `unsafe` ブロックおよび `&unsafe T` 許可、手動メモリ制御、FFI 有効 |
| `research` | 依存型 + 形式証明 + SMT 検証 |

マニフェストスキーマの詳細は[プロジェクト構造](/ja/docs/getting-started/project-structure)を参照してください。

## デフォルトのプログラム {#the-default-program}

`src/main.vr`（`application` プロファイルで生成されたもの）:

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

1. **`print` は関数であり**、マクロではありません。`!` も `println!` もありません。標準出力は明示的なコンテキストを必要としない少数の組み込み操作の 1 つです — 全一覧は [reference/builtins](/ja/docs/reference/builtins) を参照してください。
2. **コンテキスト依存関係は明示的です。** 関数が組み込み機能以外にデータベース、ロガー、クロックなどを必要とする場合は、`fn handle(...) using [Database, Logger, Clock]` のように宣言します。グローバル変数も `@Autowired` もありません。伝播ルールの詳細は[コンテキストシステム](/ja/docs/language/context-system)の章で解説しています。

## ビルドと実行 {#build-and-run}

```bash
$ verum run --interp
Interpreting /path/to/hello/src/main.vr
Hello from hello!
Sum: 15
```

`--interp`（`--tier interpret` の短縮形）はネイティブ実行ファイルをリンクせずに VBC（Verum バイトコード）へコンパイルして即座に実行します。`verum new` の次のステップでは `verum build` と `verum run` が表示されますが、素早くフィードバックを得たいだけのときは `--interp` から始めることで初回の LLVM AOT コンパイルをスキップできます。CLI は実行時間も報告しますが、これはマシンとプログラムに依存します。

明示的なモードを指定しない場合、プロジェクトの実行はマニフェストの `[codegen].tier` に従います。デフォルトは `"aot"` です。ネイティブバイナリをコンパイルして実行するには `verum run --aot` を使用するか、後で実行するためにビルドします。

```bash
$ verum build --release
$ ./target/release/hello
Hello from hello!
Sum: 15
```

リリースプロファイルではデフォルトで最適化が有効になり、デバッグアサーションが無効になります。実行ファイルからシンボルを削除するには、明示的にストリップを指定してください。

```bash
verum build --release --strip
```

バイナリサイズと実行時間はプログラム、ターゲット、およびビルド構成に依存します。デプロイ予定のワークロードで実際に計測してください。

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

`f"..."` 内の埋め込み式はそれぞれ型検査されます。`{name}` と `{version}` はどちらも型推論され、それぞれの `Display` 実装を用いて変換されます。`{value:04}` のような書式指定を含むフォーマットリテラルの完全な文法については、[language/tagged-literals](/ja/docs/language/tagged-literals) を参照してください。

## 篩型を追加する {#adding-a-refinement-type}

篩型は型に述語を付与します。すべての値がその述語を満たす必要があり、コンパイル時に検査されます。

`src/main.vr` を更新します。

```verum
type Greeting is Text { !self.is_empty() && self.len() < 100 };

fn greet(name: Text { self.len() <= 50 }) -> Greeting {
    let msg = f"Hello, {name}!";
    print(msg);
    msg
}

fn main() {
    greet("World");
    greet("Verum");
}
```

`Greeting` は篩述語によって制約された `Text` であり、`name` は `self.len() <= 50` に制限されています。入力パラメータを制限しているからこそ、戻り値の契約を証明可能にできます。任意の無制限な `Text` では `"Hello, " + name + "!"` が 100 バイトを超える可能性があり、どのソルバも `Greeting` を証明できません。`name.len() <= 50` であれば、すべての戻り値の長さは 8 以上 58 以下となるため、`!self.is_empty() && self.len() < 100` が常に成り立ちます。

篩がソルバの決定可能フラグメント内に収まる場合、SMT バックエンドは検証義務を静的に解消し、**実行時チェックは生成されません**。`application` プロファイルでは、ソルバが静的に解消できないチェックは実行時アサーションにフォールバックします。

## コンパイラが充足不可能な篩を拒否する様子を見る {#seeing-the-compiler-reject-an-impossible-refinement}

SMT バックエンド経由で篩の検証義務を解消するには `verum verify` を使用します。コンパイラが明確に反証できる篩を試してみましょう。

```verum
type Positive is Int { self > 0 };

fn return_zero() -> Positive {
    0            // コンパイルエラー: 0 は {self > 0} を満たしません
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

`application` プロファイルの `verum build` は、静的検査で処理できない篩に対して実行時チェックへフォールバックします。独立したエントリポイントである `verum verify` は専用の SMT パイプラインを実行します。これは `verum_smt::SmtBackendSwitcher` を経由してルーティングされ、述語の理論の組み合わせに基づいてアダプタまたはポートフォリオを選択します。ソルバが証明した篩は実行時には消去され、解消できない篩は `application` プロファイルのもとで実行時アサーションへとフォールバックします。

無制限な入力に対する篩（たとえば任意の `Text` パラメータから生成された f 文字列の長さの上界など）については、述語が選択されたソルバの決定可能フラグメントに収まるかどうかに SMT の能力が依存します。完全な判定マトリクスについては [verification/gradual-verification](/ja/docs/verification/gradual-verification) を参照してください。

## テストを追加する {#adding-a-test}

`verum new` はすでに 2 つのスターターテスト（`test_example`、`test_semantic_types`）を含む `tests/main_test.vr` を生成しています。これから追加するテストと一緒にそれらも実行されるため、2 つではなく 4 つのテストが表示されても驚かないでください。`tests/greet_test.vr` を作成します。テストファイルは所属する cog に対する `mount` を必要としません。テストは同じ cog の一部であるため、`greet` はスコープ内にあります。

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

`verum test` は各テストをネイティブバイナリとしてビルドして実行します（ヘッダの `tier=aot` がそれを示しています）。そのため初回実行時はテストごとに AOT コンパイルのコストがかかります。所要時間はそのコンパイル時間とマシンの性能に大きく左右されるため、ここでは省略しています。

:::note{title="2つ目のテストで `let result: Text` と注釈を付けている理由"}

`greet` は `Text` の篩型である `Greeting` を返します。その値に対して `.contains` を呼び出すと AOT メソッドディスパッチを経由しますが、現在の実装では基底型が失われてアボートしてしまいます。`verum test` はデフォルトで `tier=aot` で実行されるため、インタープリタでは通過しても AOT ではテストが失敗します。基底型を通じて束縛することでこれを回避できます。同じ値に対する `.len()` と `.is_empty()` は影響を受けないため、1 つ目のテストには型注釈が不要です。

:::

`@test` は関数をテストとしてマークします。テストはデフォルトで並列実行されます。テストのフィルタリングやオプションについては [tooling/cli](/ja/docs/tooling/cli) を参照してください。

## ここまでの振り返り {#what-you-just-did}

ここまでで、次のことを実践しました。

- `verum new` でプロジェクトを作成した。
- コンパイラ組み込みの `print`（`using [...]` 句不要）を呼び出し、関数が `FileSystem`、`Logger`、カスタムの `IO` コンテキストなどの実行時依存関係を必要とする場合に `using [...]` で明示的に宣言する仕組みを確認した。
- 戻り値の不変条件が証明可能になるよう入力を制限した、篩型チェック付きの関数を作成した。
- `verum verify` が充足不可能な篩をコンパイルエラーとして拒否する様子を確認した。
- テストを作成して実行した。

これが日々の Verum 開発の全体像です。どのプログラムも次のように構成されます。

1. `print` のような組み込み機能は簡潔に保ちつつ、外部の実行時依存関係は `using [...]` コンテキストで明示的に宣言する（`IO` や `Pure` のようなコンパイル時に推論される計算特性とは区別されます）。
2. 型（篩）および関数（`requires` / `ensures`）に不変条件を付与する。
3. 静的チェッカが証明できるものはコンパイラに検証させ、残りを SMT が解消する。
4. まだ証明が書かれていない箇所に限り、実行時アサーションへフォールバックする。

## 次のステップ {#next}

- **[メンタルモデルとロゼッタストーン](/ja/docs/getting-started/mental-model)** — Rust、TypeScript、Go、C++ との並置構文マップと 5 つの主要なパラダイムシフト。
- **[言語ツアー](/ja/docs/getting-started/tour)** — 言語の残りの機能を 10 分で概観します。
- **[プロジェクト構造](/ja/docs/getting-started/project-structure)** — `verum.toml`、モジュール、cog パッケージ、ワークスペースレイアウト。
- **[型付き CLI ツールチュートリアル](/ja/docs/tutorials/cli-tool)** — 小規模で実用的なプログラムをゼロから構築します（30 分）。
- **[エンジニアリング原則](/ja/docs/foundations/principles)** — Verum のあらゆる意思決定を形作る 10 のエンジニアリング原則。
