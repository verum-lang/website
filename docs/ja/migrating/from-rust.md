---
sidebar_position: 1
title: Rust からの移行
description: "Rust から Verum へ移行する開発者のための概念別マッピング。"
locale: "ja"
canonicalId: "migrating/from-rust"
canonicalSha256: "454af4de3c83c604"
slug: "/ja/docs/migrating/from-rust"
---

# Rust からの移行 {#migrating-from-rust}

Verum は Rust 開発者にとって馴染み深く感じられるはずです。以下の全体的なマッピングで
すぐにコードを書き始められます。微妙な違いは**違い**として明記しています。

:::tip{title="Rust 開発者が最初に遭遇しやすい 5 つのコンパイルエラー"}
1. **文字列リテラルから `&Text` への変換（`E400`）:** `"hello"` は所有型 `Text` です。関数が `&Text` を期待する箇所では `&"hello"` を渡してください。
2. **`!` 付きの Rust マクロ:** `!` マクロ構文はありません — `print(...)`、`assert(...)`、`assert_eq(a, b)`、`panic(...)`、`f"x={x}"`、および `@derive(...)` と記述します。
3. **予約済み／束縛不可の短い単語（`E071`）:** `view`、`checked`、`match`、`is`、`ref`、`move` は変数名として使用できません。
4. **パス区切りは `::` ではなく `.`:** `Maybe.Some(x)`、`Result.Ok(v)`、`mount core.base.env;` のように記述します（Verum ソースコード内で `::` は使用しません）。
5. **`verum check` で契約が失敗しない:** `verum check` は型検査のみを行います。`requires`/`ensures`/篩型に対して SMT ソルバを起動するには `verum verify` を実行してください。
:::

## クイックスタート {#quick-start}

このコンパクトな例を実行して、Rust の `struct`、`impl`、`Vec`、`String`、`Option` に直接対応する Verum の表現を体感してみましょう。

```verum
/// Idiomatic Verum side-by-side with Rust habits: `type ... is`, `List`, `Text`, `Maybe`, `implement`.
type Metric is {
    name: Text,
    samples: List<Int>,
};

implement Metric {
    fn total(&self) -> Int {
        let mut acc = 0;
        for v in &self.samples {
            acc = acc + *v;
        }
        acc
    }

    fn first(&self) -> Maybe<Int> {
        if self.samples.is_empty() { Maybe.None } else { Maybe.Some(self.samples[0]) }
    }
}

fn main() {
    let m = Metric { name: "latency_ms", samples: [12, 18, 15] };
    assert_eq(m.total(), 45);
    assert_eq(m.first(), Maybe.Some(12));
    print(f"{m.name}: total={m.total()}");
}
```

## クイックリファレンス {#quick-reference}

| Rust | Verum |
|---|---|
| `struct Foo { x: i32 }` | `type Foo is { x: Int };` |
| `enum Foo { A, B(i32) }` | `type Foo is A \| B(Int);` |
| `trait Foo { ... }` | `type Foo is protocol { ... };` |
| `impl Foo for Bar { ... }` | `implement Foo for Bar { ... }` |
| `impl Bar { fn new() -> Self { ... } }` | `implement Bar { fn new() -> Bar { ... } }` |
| `fn foo() -> Option<i32>` | `fn foo() -> Maybe<Int>` |
| `Option<T>::Some(x)`, `None` | `Maybe.Some(x)`, `Maybe.None` |
| `Result<T, E>` | `Result<T, E>`（同じ） |
| `Box<T>` | `Heap<T>` |
| `Arc<T>` | `Shared<T>` |
| `Rc<T>` | `Shared<T>`（アトミック参照カウント；非アトミックな別の `Rc` はなし） |
| `Vec<T>` | `List<T>` |
| `String`, `&str` | `Text`, `&Text` |
| `HashMap<K, V>` | `Map<K, V>` |
| `HashSet<T>` | `Set<T>` |
| `BTreeMap<K, V>` | `BTreeMap<K, V>` |
| `VecDeque<T>` | `Deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>` |
| `#[derive(Clone)]` | `@derive(Clone)` |
| `#[cfg(feature = "x")]` | `@cfg(feature = "x")` |
| `#[inline]`, `#[cold]` | `@inline`, `@cold` |
| `println!("{x}")` | `print(f"{x}")` — 関数 + フォーマットリテラル |
| `format!("x = {}", x)` | `f"x = {x}"` — リテラル、マクロなし |
| `panic!("msg")` | `panic("msg")` |
| `assert!(cond)` | `assert(cond)` |
| `assert_eq!(a, b)` | `assert_eq(a, b)` |
| `matches!(x, P)` | `x is P` — 演算子、マクロなし |
| `vec![1, 2, 3]` | `[1, 2, 3]` |
| `let _ = expr;` | `let _ = expr;`（同じ） |
| `?` 演算子 | `?` 演算子（同じ） |
| `async fn f() -> T` | `async fn f() -> T`（同じ） |
| `.await` | `.await`（同じ） |
| `use std::collections::*;` | `mount core.collections.*;` |
| `mod foo;` | `module foo;`（サブモジュール；ドット区切りの `module a.b;` は現在のファイルのモジュールパスを宣言する） |
| `pub`, `pub(crate)`, `pub(super)` | `public`（`pub` も同義語として受理）、`public(cog)`、`public(super)` |
| （相当なし） | `public(in path)` — 指定されたサブツリーに制限 |
| （相当なし） | `protected` — アクセスチェッカにより定義モジュールに限定 |
| `unsafe { ... }` | `unsafe { ... }`（同じ） |
| `&T` | `&T`（ただし CBGR チェック付き） |
| `&'a T` | `&T` — CBGR がデリファレンスをチェック；`'a` は構文解析されるが破棄される |
| （相当なし） | `&checked T` — 安全性が証明されたゼロコスト参照 |
| （相当なし） | `&unsafe T` — チェックなしゼロコスト参照 |
| `*const T`, `*mut T` | `*const T`, `*mut T`（同じ） |

可視性の表記が同じであっても、Rust と同一のアクセス規則を意味するわけではありません。
`public(super)`（`pub(super)`）は直近の親モジュールのみにアクセスを許可します。`internal`
は `public(cog)` とは異なり、定義モジュール内に限定されたままです。
`protected` は、アクセスチェックを通じて実装型やサブモジュールへのアクセスを許可しません。
ソースインポートとプロジェクト読み込みのパスでも、制限付き宣言の保持方法に違いがあります。
これらの修飾子をインポート境界として利用する前に、
[モジュール → 可視性](/ja/docs/language/modules#visibility) を参照してください。

---

## 所有権と借用 {#ownership-borrowing}

コアモデルは同じです。違いは以下のとおりです：

**シグネチャにライフタイム注釈が不要です。** CBGR（ケイパビリティ付き世代参照）の実行時世代チェックが、Rust のライフタイム解析で静的に追跡していた内容を吸収します。構文自体は引き続き受理されます（`fn f<'a>(x: &'a T)` は構文解析されます）が、ライフタイム注釈は破棄され何も制約しないため、CBGR で表現できないケースの抜け道にはなりません。実行時チェックを必要とするコードをコンパイラに拒否させたい場合は、`&checked T` を使用してください。

**3 つの参照ティア。** `&T` は CBGR チェック付きです（設計上のバジェットは 15 ns 未満、通常はデリファレンス 1 回あたり数ナノ秒台前半 — 単一のキャッシュラインローカルな世代 + エポック比較）。
エスケープ解析により、ほとんどの `&T` はコンパイル時に `&checked T`（ゼロコスト）へと昇格します。そうでなければ実行時チェックを強制するようなコードをコンパイラに拒否させたい場合は、**明示的に** `&checked T` を使用してください。
`&unsafe T` は FFI とプリミティブ向けです。

**「借用チェッカとの格闘」がありません。** Rust 開発者がライフタイムのために構造を書き直さなければならなかったコードの大半を、Verum はそのまま受け入れます — その小さな実行時コストも、エスケープ解析によって解消されることがほとんどです。

---

## Enum → 直和型 {#enums-sum-types}

```rust
// Rust
enum Shape {
    Circle { radius: f32 },
    Square { side: f32 },
    Triangle(f32, f32, f32),
}
```

```verum
// Verum
type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

構築は `Shape.Circle { radius: 1.0 }`（ドット付き）になります — バリアントコンストラクタは型の名前空間下に置かれます。

---

## トレイト → プロトコル {#traits-protocols}

```rust
// Rust
trait Display {
    fn fmt(&self, f: &mut Formatter) -> fmt::Result;
}
```

```verum
// Verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> FmtResult;
};
```

`trait` → `type ... is protocol`。関連型は `type Item;`（同じ）です。デフォルトメソッドはプロトコル本体に記述します。

**プロトコル拡張**：

```verum
type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;
};
```

**コヒーレンス**：Rust と同じ「孤児ルール（orphan rule）」に従います — 少なくともプロトコルか型のいずれかが、`implement` を提供する cog に属している必要があります。デフォルトの `strict` コヒーレンス下では、`@specialize` なしの重複実装はハードエラー（`error<E405>`）になります。一方、重複しない孤児実装は現在、コンパイルを失敗させるのではなく `[coherence]` 警告を出力します。この警告は、解決すべきエラーとして扱ってください（外部の型とプロトコルを橋渡しする場合はニュータイプラッパーを使用します）。

---

## エラーハンドリング {#error-handling}

- `Result<T, E>` — 同一の API（`map`, `map_err`, `and_then`,
  `or_else`, `unwrap`, `unwrap_or_else`, `?`）。
- `Option<T>` → `Maybe<T>` — 同一の API。
- `thiserror` 風のエラー直和型：直和型に `Display`（および `Debug`）を明示的に実装します（通常のコンパイルパスでは、組み込み derive は `Clone`、`Hash`、`PartialEq`、`Eq`、およびレコード上の `Ord`/`Default` を展開します。`@derive(Debug, Display, Error)` は現在 `W0507` を出力します）。
- `anyhow::Error`：`core.base.result.Error`（`core.base.Error` としてもエクスポートされる、`message: Text` を保持する軽量な汎用エラー）を使用し、必要な箇所では独自の型付きエラーを併用します。

**`throws(E)`**：特定のエラー型を送出できる関数向けです — Swift 6 に似ています。内部で `throw E` を使い、`?` で伝播します。

**`try { } recover { } finally { }`** ：構造化エラーハンドリングです。`match` ブロックに似ていますが文レベルで記述でき、確実なクリーンアップを伴います。

---

## イテレータ {#iterators}

メンタルモデルは同じです。すべてのコレクションが `.iter()`、`.iter_mut()`、`.into_iter()` を備えています。コンビネータ（`map`、`filter`、`fold` など）もすべて揃っています。[標準ライブラリ → base → Iterator](/ja/docs/stdlib/base#iterator-and-adapters) を参照してください。

---

## マクロ {#macros}

`!` はありません。すべて `@` です：

```rust
// Rust
println!("hi {x}");
format!("hi {x}");
vec![1, 2, 3];
#[derive(Clone)]
struct Foo { ... }
```

```verum
// Verum
print(f"hi {x}");              // 関数呼び出し + フォーマットリテラル
let s = f"hi {x}";             // フォーマットリテラルによる Text
let xs = [1, 2, 3];            // リストリテラル、マクロは一切なし
@derive(Clone)
type Foo is { ... };            // 属性
```

**独自の手続き型マクロを書く**：`meta fn` + `quote { ... }`。
[メタプログラミング](/ja/docs/language/meta/overview) を参照してください。

---

## 非同期処理 {#async}

- `async fn`, `.await`, `Future<Output = T>` — 同じ。
- `tokio::spawn` → `spawn`。
- `tokio::task::JoinHandle` → `JoinHandle<T>`。
- `futures::select!` → `select { ... }` — マクロではなくキーワード式。
- `tokio::sync::mpsc::channel` → `bounded<T>(capacity)`（無制限の場合は `channel<T>()`）。
- `tokio::time::sleep` → `sleep(duration).await`。
- `async_scoped` / `tokio_scoped` → 組み込みの `nursery { ... }` — 完全に構造化された並行性。
- async-trait 用の `Pin<Box<Future>>` ボックス化は不要 — プロトコルが非同期メソッドをネイティブにサポートしています。

---

## No-std / 組み込み開発 {#no-std-embedded}

`Verum.toml`（`verum.toml` も受理）：

```toml
[language]
profile = "systems"          # unsafe と生ポインタを許可

[codegen]
tier = "aot"

[runtime]
heap_policy = "adaptive"     # またはコード内で @cfg(runtime = "embedded") を使用
```

`#![no_std]` の代わりに `systems` プロファイルを宣言し、アロケータを必要とするコードを `@cfg(runtime = "embedded")` でゲートします。Verum の標準ライブラリは `core` の下に統合されています。組み込みランタイム構成が有効な場合、OS 依存のランタイム層は省略され、組み込みコードはスタックまたはカスタムアロケータのストレージを対象とします。

---

## Unsafe {#unsafe}

`unsafe { ... }` ブロック、`unsafe fn`、`extern "C"` ブロック — 同じ形式です。追加として、明示的な参照ティア `&unsafe T` があります（保持するだけなら `unsafe` ブロックで囲む必要はありませんが、デリファレンスには `unsafe` が必要です）。

---

## 検証 — 新しい領域 {#verification-the-new-part}

これこそが Verum の存在理由です。Rust には相当する機能がありません。

**篩型**：

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

型システムは `b != 0` を証明できない呼び出し元を拒否します。形式検証エンジンは可能な箇所でこれを証明し、フロー解析は制御フローに沿って型を絞り込み、コンパイラが証明できない箇所では反例付きの詳細な診断情報が表示されます。

**契約**：

```verum
fn sqrt(x: Float { self >= 0.0 }) -> Float
    where ensures result * result == x    // 静的に検証済み
{ ... }
```

段階的に導入できます：
1. `@verify(runtime)` から始める — 篩型をアサーションとして実行時チェック。
2. 不変条件が重要な箇所に篩型を追加する。
3. `@verify(formal)` へアップグレード — 形式検証エンジンが義務を証明。
4. 必須の不変条件／フレーム／停止性チェックには `@verify(thorough)`、独立したデュアルエンジン相互検証には `@verify(reliable)`、カーネル検証済みでエクスポート可能な証明証明書には `@verify(certified)` へとエスカレートする。

[段階的検証](/ja/docs/verification/gradual-verification) を参照してください。

---

## ツーリング {#tooling}

| Rust | Verum |
|---|---|
| `cargo new` | `verum new` |
| `cargo build` | `verum build` |
| `cargo run` | `verum run` |
| `cargo test` | `verum test`（libtest 互換のフラグセット；下記参照） |
| `cargo bench` | `verum bench`（時間予算サンプリング、ベースライン） |
| `proptest!` マクロ | `@property fn(args)` 属性 — 組み込み、クレート不要 |
| `cargo-llvm-cov` | `verum test --coverage`（関数カウンタを計測；ディスク／`llvm-cov` エクスポートは未実装） |
| `cargo check` | `verum check` |
| `cargo doc` | `verum doc` |
| `cargo fmt` | `verum fmt` |
| `cargo clippy` | `verum lint` |
| `cargo publish` | `verum package publish` |
| `Cargo.toml` | `Verum.toml`（`verum.toml` も受理） |
| `Cargo.lock` | `Verum.lock`（`verum.lock` も受理） |
| `rustup` | 不要 — `verum` は単一の自己完結型バイナリ |

---

## テスト {#testing}

Verum のテスト機能は `verum` バイナリに組み込まれています — `proptest`、`criterion`、`insta` のような別クレートをインストールする必要はありません（`verum test --coverage` は基本的な関数カウンタ計測も追加しますが、ディスク／`llvm-cov` エクスポートはまだ実装されていません）。メンタルモデルは概ね libtest に近く、プロパティテストがネイティブに組み込まれています：

```rust
// Rust — 別クレートを使用
#[test]
fn add_works() { assert_eq!(1 + 2, 3); }

#[test] #[ignore] fn slow_test() { /* … */ }

#[cfg(test)]
mod tests {
    use proptest::prelude::*;
    proptest! {
        #[test]
        fn add_commutes(a in 0i64.., b in 0i64..) {
            prop_assert_eq!(a + b, b + a);
        }
    }
}
```

```verum
// Verum — 組み込み
@test
fn add_works() { assert_eq(1 + 2, 3); }

@test
@ignore("slow on CI")
fn slow_test() { /* … */ }

@property
fn add_commutes(a: Int { self >= 0 }, b: Int { self >= 0 }) {
    assert_eq(a + b, b + a);
}
```

主な違い：

- **`#[cfg(test)]` が不要** — テストは `tests/` 配下に配置し、インラインには置きません。ファイル単位の構造が `mod tests` のボイラープレートを置き換えます。
- **`proptest!` ブロックが不要** — `@property` は通常の関数に付ける通常の属性です。篩型がジェネレータへ情報を供給するため、`Strategy` のボイラープレートのほとんどが不要になります。
- **組み込みのリグレッション DB** — 失敗したシードは `target/test/pbt-regressions.json` に永続化され、最初にリプレイされます。これをコミットすれば CI で恒久的にカバーできます。`proptest-regressions/` のような別ファイル管理は不要です。
- **組み込みのベースライン** — `verum bench --save-baseline main`、`--baseline main`、`--noise-threshold 5.0` がバイナリに同梱されています。出力フォーマットは `table`、`json`、`csv`、`markdown` をカバーしています。
- **出力フォーマット**：`--format pretty | terse | json | junit | tap | sarif`。`cargo2junit` や `tap-junit` といったアダプタは不要です。

完全なリファレンスは **[ツーリング → テスト](/ja/docs/tooling/testing)** にあります。**[チュートリアル → テスト実践ガイド](/ja/docs/tutorials/testing-walkthrough)** のウォークスルーでは、Rust 開発者が期待するテスト駆動開発ループを再現しています。

---

## 最初につまずきやすいポイント {#common-first-pain-points}

1. **「なぜライフタイムがないのですか？」** — CBGR がほとんどのケースを実行時に処理します。コンパイラにゼロオーバーヘッドを保証させたい場合は `&checked T` を使ってください。
2. **「なぜコンストラクタにドットを使うのですか？」** — バリアントと関連関数は型の名前空間下に配置されます（`Shape.Circle { ... }`、`List.new()`）。レコード、直和型、プロトコル全体で一貫しています。
3. **「`cargo add` に相当するものはどこですか？」** — `verum deps add <dep>` です。依存関係操作の動詞は `deps`（`add` / `remove` / `update` / `list`）の下に、レジストリ操作の動詞は `package`（`publish` / `search` / `install`）の下にあります。
4. **「`Box<dyn Trait>` はどう書きますか？」** — `Heap<dyn Protocol>` です。
5. **「`mem::replace` / `mem::take` はどこですか？」** — `core.base.memory.replace`（および `core.intrinsics.memory.replace`）は値をその場で置き換えて以前の値を返します。`core.base.memory.take` は `Default` の値を `T.default()` で置き換えて以前の値を返します。`Maybe<T>` も `take(&mut self) -> Maybe<T>` を提供します。（`List.take(n)` は無関係で、先頭 `n` 個の要素を返します。）
6. **「なぜ `format!("{x}")` ではなく `f"{x}"` なのですか？」** — フォーマット文字列はマクロではなくリテラルです。コンパイラが直接検証します。

---

## 関連項目 {#see-also}

- **[言語ツアー](/ja/docs/getting-started/tour)** — 10 分間の速習コース。
- **[エンジニアリング原則](/ja/docs/foundations/principles)** — なぜ Verum は異なる設計上の選択をしたのか。
- **[検証スペクトラム](/ja/docs/verification/gradual-verification)** — Rust にはない機能。
