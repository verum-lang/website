---
sidebar_position: 3
title: メンタルモデルとロゼッタストーン
description: Rust、TypeScript、Go、または C++ からの移行ガイド — 並置構文マップと Verum における 5 つの主要なパラダイムシフト。
locale: "ja"
canonicalId: "getting-started/mental-model"
canonicalSha256: "832cc84ad849ebd6"
slug: "/ja/docs/getting-started/mental-model"
---

# メンタルモデルとロゼッタストーン {#mental-model-rosetta-stone}

すでに Rust、TypeScript、Go、または C++ を書いているなら、Verum の制御フローとデータモデリングのほとんどはすでに馴染みがあるはずです。最短で生産性を高めるには、表層構文を一度対応づけたうえで、Verum が意図的に異なる設計トレードオフを選んでいる 5 つのポイントを押さえるのが近道です。

## クイックスタート {#quick-start}

Verum の統一された `type ... is` 構文（ニュータイプ、レコード型、直和型）、セマンティックコレクション（`List`、`Text`）、`is` パターン判定、および `f"..."` 文字列補間を 1 つの実行可能なプログラムで確認できます。

```verum
type UserId is (Int);

type Account is {
    id: UserId,
    name: Text,
    roles: List<Text>,
};

type Access is Granted | Denied(Text);

fn check_admin(a: &Account) -> Access {
    if a.roles.contains(&"admin") {
        Access.Granted
    } else {
        Access.Denied(f"{a.name} lacks admin role")
    }
}

fn main() {
    let acct = Account {
        id: UserId(101),
        name: "Ada",
        roles: List.from(["admin", "reviewer"]),
    };
    assert(check_admin(&acct) is Access.Granted);
    print(f"mental-model ok: id={acct.id.0}, name={acct.name}");
}
```

## 並置構文ロゼッタストーン {#side-by-side-syntax-rosetta-stone}

Verum では、レコード、直和型、ニュータイプ、篩、プロトコルに**統一された 1 つの `type ... is` 形式**を用い、コアコレクションには**セマンティックな名前**（`List`、`Map`、`Text`）を採用し、**`!` 接尾辞付きマクロは存在せず**、**コンパイル時構文には `@` 接頭辞**を使用します。

| 概念 | Rust | TypeScript | Go | Verum |
|---|---|---|---|---|
| レコード / 構造体 | `struct Point { x: f64, y: f64 }` | `type Point = { x: number; y: number }` | `type Point struct { X, Y float64 }` | `type Point is { x: Float, y: Float };` |
| 直和型 / タグ付き共用体 | `enum Opt<T> { None, Some(T) }` | `type Opt<T> = { tag: "none" } \| { tag: "some"; v: T }` | タグ付き構造体 / interface | `type Opt<T> is None \| Some(T);` |
| プロトコル / トレイト / インターフェース | `trait Show { fn show(&self) -> String; }` | `interface Show { show(): string }` | `type Show interface { Show() string }` | `type Show is protocol { fn show(&self) -> Text; };` |
| 実装ブロック | `impl Show for Point { ... }` | `class Point implements Show { ... }` | 暗黙的レシーバ `func (p Point) Show() string` | `implement Show for Point { ... }` |
| ジェネリクスと境界 | `fn dup<T: Clone>(x: &T) -> T` | `function dup<T extends Cloneable>(x: T): T` | `func Dup[T any](x T) T` | `fn dup<T: Clone>(x: &T) -> T` |
| リスト、マップ、テキスト | `Vec<T>`, `HashMap<K, V>`, `String` | `T[]`, `Map<K, V>`, `string` | `[]T`, `map[K]V`, `string` | `List<T>`, `Map<K, V>`, `Text` |
| ヒープ割り当て | `Box::new(x)` | 自動 GC | 自動 GC / `&T{}` | `Heap.new(x)` |
| 文字列補間 | `format!("x={x}")` | `` `x=${x}` `` | `fmt.Sprintf("x=%v", x)` | `f"x={x}"` |
| オプション値と失敗可能な値 | `Option<T>`, `Result<T, E>` | `T \| null`, 例外 | `(*T, bool)`, `(T, error)` | `Maybe<T>`, `Result<T, E>` |
| インポートとパッケージルート | `use foo::bar::Baz;`, `crate::...` | `import { Baz } from "./foo/bar"` | `import "foo/bar"` | `mount foo.bar.Baz;`, `cog....` |
| 可視性 | `pub fn`, `pub(crate)` | `export function` | 大文字始まり `Exported` | `public fn`, `public(cog)` |
| コンパイル時属性 | `#[derive(Clone, Eq)]`, `#[cfg(...)]` | デコレータ / ビルドプラグイン | 構造体タグ / `//go:build` | `@derive(Clone, Eq)`, `@cfg(...)` |
| 出力とアサーション | `println!("{x}")`, `assert_eq!(a, b)` | `console.log(x)`, `assert.strictEqual(a, b)` | `fmt.Println(x)`, `t.Fatalf(...)` | `print(f"{x}")`, `assert_eq(a, b)` |

:::tip{title="C++ からの移行"}
`struct` と `std::variant` は `type ... is` に、`std::vector` / `std::unordered_map` / `std::string` は `List<T>` / `Map<K, V>` / `Text` に、`std::unique_ptr<T>` は `Heap<T>` に、そして C++20 の `concept` は `protocol` に対応づけてください。スコープ終了時のクリーンアップには明示的な `defer` および `errdefer` 文を使用し、安全な参照はデフォルトで世代チェック付きの `&T` となる一方、`systems` プロファイル下の `unsafe` ブロック内では生ポインタ（`*const T`、`*mut T`）も引き続き利用できます。
:::

## 5 つのパラダイムシフト {#the-five-paradigm-shifts}

### 1. デフォルトでコピー可能、オプトインの `affine` と `linear` {#1-copy-by-default-opt-in-affine-and-linear}

Verum の通常の値は **unrestricted（無制約）** です — レコードや数値をあちこちに渡しても、初日から借用チェッカと格闘する必要はありません。ファイル記述子、ロックガード、ソケット、データベーストランザクションといった真に単一使用であるべきリソースをモデリングする場合にのみ、`type` 宣言自体で部分構造規則にオプトインします。

```verum
type Point is { x: Float, y: Float };          // unrestricted: 自由にコピー・使用可能
type affine FileHandle is { fd: Int };         // 高々 1 回: ムーブのみ、破棄は可能
type linear Transaction is { tx_id: Int };     // ちょうど 1 回: 必ず消費されなければならない
```

- **`affine`** は、値の破棄を許容しつつ（Rust のムーブ専用型のように）意図しない複製を防ぎます。
- **`linear`** はさらに一歩進み、`commit(tx)` や `rollback(tx)` のような消費関数へ値を渡さずに破棄するあらゆる制御パスをコンパイラが拒否します。
- 線形性（Linearity）はそれを含むレコード型や直和型を通じて自動的に伝播し、借用（`&handle`）が所有者を消費することはありません。

詳しくは[線形型とアフィン型](/ja/docs/language/linearity)および[メモリモデル](/ja/docs/language/memory-model)を参照してください。

### 2. 3 段階の参照（`&T` → `&checked T` → `&unsafe T`） {#2-three-tier-references-t-checked-t-unsafe-t}

Verum のメモリ安全性は、すべてのシグネチャにライフタイム注釈を強制するのではなく、**CBGR（ケイパビリティ付き世代参照）** に基づいています。各参照にどの程度のチェックを持たせるかは自分で選択できます。

| Tier | 構文 | 目標オーバーヘッド | 安全性の保証方法 |
|---|---|---|---|
| Tier 0（デフォルト） | `&T`, `&mut T` | `< 15 ns` | 参照外し時に世代チェックを実施。ライフタイム注釈は不要。 |
| Tier 1 | `&checked T` | `0 ns` | エスケープ解析により、参照先が参照よりも長寿命であることを静的に証明。 |
| Tier 2 | `&unsafe T` | `0 ns` | `unsafe` コード内（`systems` プロファイル）で手動の安全性証明が必要。 |

最初は通常の `&T` で記述してください。プロファイリングでホットな内側ループが見つかったら、ライフタイムパラメータを中心にデータ構造を書き直すことなく、証明済みの参照を `&checked T` へ昇格させ、`&unsafe T` は低レベルな FFI やアロケータ境界のために温存します。

詳しくは[参照と CBGR](/ja/docs/language/references)および[CBGR の内部構造](/ja/docs/architecture/cbgr-internals)を参照してください。

### 3. コンテキスト（`using [...]`）と計算特性 {#3-contexts-using-vs-computational-properties}

Verum は**実行時の依存性注入**と**コンパイル時の副作用追跡**を 2 つの異なる仕組みに分離しています。

| 仕組み | 構文 | 追跡対象 | フェーズ |
|---|---|---|---|
| **コンテキストシステム** | `context`, `provide`, `using [...]` | 差し替え可能な実行時依存関係（`Database`, `Logger`, `Clock`, `FileSystem`, カスタムサービス） | 実行時（明示的 DI） |
| **計算特性** | 自動推論（`Pure`, `IO`, `Async`, `Fallible`, `Mutates`） | 関数本体および呼び出し先で観測された副作用 | コンパイル時（実行時コスト `0 ns`） |

```verum
context Logger {
    fn info(msg: Text);
}

fn process_order(id: Int) using [Logger] {
    Logger.info(f"processing order {id}");
}
```

呼び出し側は `provide` を通じて具体的な実装を供給します（たとえば本番環境では実際の構造化ロガーを、ユニットテストではインメモリのスパイを供給します）。`print`、`assert`、`panic` のようなコンパイラ組み込み関数は `using [...]` 句を必要としません。

:::info{title="Verum に代数的エフェクトがない理由"}
Verum は意図的に代数的エフェクトや再開可能な限定継続を持た**ず**、計算特性を「エフェクト」と呼ぶことは決してありません。明示的な実行時 DI（`using [...]`）と推論される計算特性を分離することで、ネイティブ AOT コード生成においてコールスタックを予測可能に保ち、隠れた非局所制御遷移を排除し、「`using [...]` は*提供されるべきサービス*を列挙し、計算特性は*関数が何を行うか*を記述する」という直接的なメンタルモデルをチームに提供します。
:::

詳しくは[コンテキストシステム](/ja/docs/language/context-system)を参照してください。

### 4. 段階的検証（`check` → `verify` → `run --tier`） {#4-gradual-verification-check-verify-run-tier}

Verum における検証は型単位・関数単位でオプトインできます。コードを書き始めるために形式証明を用意する必要はありません。

1. **高速な型検査（`verum check`）** — 通常のレコード、直和型、プロトコルを使って素早く反復します。
2. **篩と契約の追加（`verum verify`）** — 正しさが重要な箇所で `{ self > 0 }` のような篩や `requires` / `ensures` 句によってドメインの不変条件を制約し、Verum の SMT パイプラインを通じて解消します。
3. **実行 Tier の選択（`verum run --tier`）** — VBC（Verum バイトコード）インタープリタ（Tier 0）上で即座に実行するか、LLVM AOT 経由でネイティブマシンコードへコンパイル（Tier 1）します。

```bash
verum check app.vr                     # 高速な型検査
verum verify app.vr                    # SMT 経由で篩と契約を解消
verum run --tier interpret app.vr      # Tier 0: VBC インタープリタ（短縮形: --interp）
verum run --tier aot app.vr            # Tier 1: LLVM ネイティブバイナリ（短縮形: --aot）
```

まずは `application` プロファイルの実行時チェックから始め、重要なモジュールを `@verify(static)` や `@verify(formal)` へ引き上げ、証明証書（proof certificate）を必要とする境界にのみ `@verify(certified)` へエスカレートしてください。

詳しくは[段階的検証](/ja/docs/verification/gradual-verification)および[ランタイム Tier](/ja/docs/architecture/runtime-tiers)を参照してください。

### 5. 束縛できない 54 個のキーワードに関する注意点 {#5-the-54-unbindable-keywords-gotcha}

Verum の言語仕様では**コアキーワードをわずか 3 つ**（`let`、`fn`、`is`）のみ予約しており、ほとんどの文法語彙は文脈依存としています。しかし実際には、現在のパーサは変数束縛の位置で **54 個**のキーワードトークンを拒否します。

`view`、`checked`、`match`、`in`、`as`、`async`、`move`、`with`、`type`、`try`、`defer`、`static`、`const`、`unsafe`、`public`、`private`、`mount`、`extern`、`unknown`、`typeof`、`affine`、`linear`、`tensor`、`throws`、`finally` のような日常的な英単語や、制御フロー語（`if`、`else`、`for`、`while`、`loop`、`break`、`continue`、`return`）を束縛名に使うと、`error<E071>` が発生します。

```verum
let view = get_slice();       // error<E071>: 'view' is a reserved keyword
let checked = validate(x);    // error<E071>: 'checked' is a reserved keyword

let slice_view = get_slice(); // OK
let is_checked = validate(x); // OK
```

さらに、`mut`、`ref`、`self`、`Self`、`true`、`false` も変数名として使用できません。`E071` に遭遇した場合は、より具体的な名詞にリネームするか、末尾にアンダースコアを付けてください（`view_`）。

文法の分類全体については[キーワードリファレンス](/ja/docs/reference/keywords)を、エラーの説明については[診断リファレンス](/ja/docs/reference/diagnostics)を参照してください。

## 次に進むべきページ {#where-to-go-next}

- **[最初の 1 時間](/ja/docs/getting-started/first-hour)** — Verum Studio を開き、プログラムとスクリプトを実行し、境界付き契約をエンドツーエンドで検証します。
- **[Hello, World](/ja/docs/getting-started/hello-world)** — `verum new` でプロジェクトを作成し、篩型を証明し、テストを実行します。
- **[言語ツアー](/ja/docs/getting-started/tour)** — 型、プロトコル、コンテキスト、並行性、検証、メタプログラミングを概観します。
- **言語移行ガイド:**
  - [Rust からの移行](/ja/docs/migrating/from-rust)
  - [TypeScript からの移行](/ja/docs/migrating/from-typescript)
  - [Go からの移行](/ja/docs/migrating/from-go)
- **[標準ライブラリ概要](/ja/docs/stdlib/overview)** — コレクション、I/O、ネットワーキング、並行性、検証モジュールを探索します。
