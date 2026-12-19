---
sidebar_position: 1
title: 言語概要
description: "Verum の言語仕様の全体像 — 字句構造、型、エフェクト、メモリなど。"
locale: "ja"
canonicalId: "language/overview"
canonicalSha256: "b7fe269e657952b3"
slug: "/ja/docs/language/overview"
---

# 言語リファレンス — 概要 {#language-reference-overview}

このセクションは、Verum 言語仕様の**規範的記述**です。このセクションと[文法リファレンス](/ja/docs/reference/grammar-ebnf)の内容が食い違う場合は文法が優先されますが、本来両者が食い違うことはありません。ここで説明するすべての構文には、文法上の生成規則が存在します。

全体像を素早く把握したい場合は、[はじめに → ツアー](/ja/docs/getting-started/tour)をお読みください。各機能の背後にある仕組みを詳しく知りたい場合は、このセクションが適しています。

## 言語の同心円状レイヤー {#the-concentric-layers-of-the-language}

Verum の具象構文は、6 つの概念的なレイヤー（0 を含めると 7 段階）が積み重なって構成されています。各レイヤーは独立しており、それぞれが明確な種類の意味を追加します。

| レイヤー | 名称                        | 代表的な構文                                               |
|----------|-----------------------------|------------------------------------------------------------|
| **6**    | 証明 DSL                    | `theorem`, `lemma`, `tactic`, `calc`, `forall`, `exists`   |
| **5**    | メタプログラミング          | `meta fn`, `quote { … }`, `@`-マクロ, `@cfg`, スプライス   |
| **4**    | コンテキストとケイパビリティ | `using [...]`, `with [...]`, `throws`, `@verify`           |
| **3**    | メモリ                      | `&T`, `&checked T`, `&unsafe T`, CBGR（ケイパビリティ付き世代参照） |
| **2**    | 型                          | 篩型、依存型、プロトコル、HKT、ジェネリクス                 |
| **1**    | 式                          | 制御フロー、パターンマッチ、クロージャ、内包表記           |
| **0**    | 字句構造                    | リテラル、識別子、演算子、3 つの予約キーワード             |

```mermaid
flowchart BT
    L0["レイヤー 0 — 字句構造<br/><i>リテラル · 識別子 · 3 つの予約キーワード</i>"]
    L1["レイヤー 1 — 式<br/><i>制御フロー · パターンマッチ · クロージャ</i>"]
    L2["レイヤー 2 — 型<br/><i>篩型 · 依存型 · プロトコル · HKT</i>"]
    L3["レイヤー 3 — メモリ<br/><i>&T · &checked T · &unsafe T · CBGR</i>"]
    L4["レイヤー 4 — コンテキストとケイパビリティ<br/><i>using · with · throws · @verify</i>"]
    L5["レイヤー 5 — メタプログラミング<br/><i>meta fn · quote · @-マクロ · @cfg</i>"]
    L6["レイヤー 6 — 証明 DSL<br/><i>theorem · lemma · tactic · calc</i>"]
    L0 --> L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

Verum はどのレイヤーでも記述できます。レイヤー 0〜1 だけでも、クリーンな式指向のシステムプログラミング言語として機能します。より強力な型が必要ならレイヤー 2 を、明示的なコンテキスト要件やケイパビリティが必要ならレイヤー 4 を追加してください。上位 2 つのレイヤーはオプトインであり、使用した分だけのコストしかかかりません。

## このセクションのページ構成 {#pages-in-this-section}

### 字句および構文構造 {#lexical-syntactic-structure}

- **[構文](/ja/docs/language/syntax)** — Verum プログラムの字句的および構文的な形状。キーワード、リテラル、演算子、トップレベルアイテム。
- **[タグ付きリテラル](/ja/docs/language/tagged-literals)** — `sql#`、`json#`、`rx#` など、コンパイル時検証を備えた約 40 種類のタグ付きリテラル。

### 型システム {#the-type-system}

- **[型](/ja/docs/language/types)** — 型文法：プリミティブ、レコード、バリアント、タプル、関数、ジェネリクス。
- **[篩型](/ja/docs/language/refinement-types)** — コンパイル時に SMT によって検証される述語部分型付け。
- **[依存型](/ja/docs/language/dependent-types)** — Σ 型、Π 型、パス型、インデックス篩型、値依存ジェネリクス。
- **[線形性](/ja/docs/language/linearity)** — ちょうど 1 回／高々 1 回使用されるリソースのための `linear` 型と `affine` 型。実行時コストゼロでコンパイル時に強制されます。
- **[宇宙 (Universes)](/ja/docs/language/universes)** — `Type(n)` / `Prop` 階層、証明無関係性、宇宙多相、レベル演算（`max`、`imax`）。
- **[行多相 (Row Polymorphism)](/ja/docs/language/row-polymorphism)** — 開いたレコード型 `{ x: Int | r }` は現在パース可能ですが、制約検査はまだ行われません。lacks 述語やパイプスプラットは未実装です。利用する前にステータス表をご確認ください。
- **[テンソル型](/ja/docs/language/tensor-types)** — コンパイル時の形状チェックと形状に対する実行時オーバーヘッドゼロを実現する、形状型付き多次元配列（`Tensor<Float32, [3, H, W]>`）。
- **[プロトコル](/ja/docs/language/protocols)** — Verum のインターフェース。メソッド、関連型、GAT、特殊化、負の境界。
- **[ジェネリクス](/ja/docs/language/generics)** — 型パラメータ、境界、カインド注釈、ランク 2 関数、HKT、宇宙多相。
- **[型プロパティ](/ja/docs/language/type-properties)** — コンパイル時型メタデータ：`T.size`、`T.alignment`、`T.name`。
- **[ケイパビリティ型](/ja/docs/language/capability-types)** — `Database with [Read]`、型レベルのアクセス制御減衰。

### コードの構成 {#code-organisation}

- **[関数](/ja/docs/language/functions)** — 定義、修飾子（`pure`、`meta`、`async`、`cofix`、`unsafe`）、ジェネレータ（`fn*`）、`throws`、`using`、`where ensures`。
- **[パターン](/ja/docs/language/patterns)** — パターン文法の全体像。リテラル、ワイルドカード、バリアント、レコード、スライス、範囲、`is` 型テスト、or/and パターン、ガード付きパターン。
- **[アクティブパターン](/ja/docs/language/active-patterns)** — ユーザー定義のパターンマッチャ：全域 `Even()`、パラメータ付き `InRange(0, 100)()`、部分 `ParseInt()(n)`。
- **[分配束縛](/ja/docs/language/destructuring)** — `let` の左辺、代入、パラメータにおけるパターン；`let else`、if-let チェーン。
- **[内包表記](/ja/docs/language/comprehensions)** — リスト、ストリーム、マップ、セット、ジェネレータ。統一された節構文。
- **[量化子](/ja/docs/language/quantifiers)** — 仕様や証明のための `forall` 式および `exists` 式。
- **[余パターンと余帰納](/ja/docs/language/copatterns)** — `cofix` 関数、観測による無限データ、生産性。

### メモリ {#memory}

- **[メモリモデル](/ja/docs/language/memory-model)** — 所有権、ムーブ、借用、ライフタイム、世代タグ。
- **[参照](/ja/docs/language/references)** — 3 段階（Three-Tier）参照システム `&T`、`&checked T`、`&unsafe T`。
- **[CBGR](/ja/docs/language/cbgr)** — CBGR（ケイパビリティ付き世代参照）：Tier 0 を支えるランタイム機構。

### モジュールとコンテキスト {#modules-contexts}

- **[モジュール](/ja/docs/language/modules)** — `mount`、可視性レベル、コヒーレンス、cog。
- **[コンテキストシステム](/ja/docs/language/context-system)** — `using [...]` による依存性注入；負のコンテキスト、条件付きコンテキスト、変換コンテキスト、名前付きコンテキスト；コンテキストグループ。

### 計算 {#computation}

- **[非同期と並行処理](/ja/docs/language/async-concurrency)** — `async` / `await`、`select`、`nursery`、`spawn`、`yield`、`for await`、ストリームコンビネータ、構造化並行性。
- **[エラー処理](/ja/docs/language/error-handling)** — `Result`、型付き `throws`、`try`/`recover`/`finally`、`defer` / `errdefer`、`let else`。
- **[メタプログラミング](/ja/docs/language/meta/overview)** — `meta fn`、`quote { ... }`、N ステージスプライス、トークンツリー、`@`-プレフィックスによるユーザー定義マクロ。
- **[証明 DSL](/ja/docs/language/proof-dsl)** — 定理、補題、タクティク、計算的証明、`by auto` / `by smt`。

### 境界 {#boundaries}

- **[属性](/ja/docs/language/attributes)** — `@derive`、`@verify`、`@repr`、`@cfg`、`@specialize`、および属性語彙の全体像。
- **[FFI](/ja/docs/language/ffi)** — `extern "C"` ブロック、メモリ作用・スレッド安全性・エラープロトコル・所有権を備えた `ffi { ... }`。

## ページと文法の対応関係 {#relating-pages-to-grammar}

このセクションの各ページは、1 つ以上の文法生成規則に対応しています。素早く参照するための対応表は以下のとおりです。

| 機能                                  | ページ                      | 文法セクション                   |
|---------------------------------------|-----------------------------|----------------------------------|
| 字句レイヤー                          | 構文、タグ付きリテラル      | §1 (lexical grammar)             |
| コア型                                | 型                          | §2.3, 2.8                        |
| 篩述語                                | 篩型                        | §2.3 (type_refinement)           |
| Σ / Π / パス型                        | 依存型                      | §2.3 (sigma_bindings, path_type, pi_type) |
| 線形性 (`linear`, `affine`)           | 線形性                      | §2.4 (linearity_qualifier)       |
| 宇宙階層                              | 宇宙                        | §2.7 (universe_type, universe_level_expr) |
| 行多相                                | 行多相                      | §2.5 (record_type, row_extension) |
| テンソル型                            | テンソル型                  | §2.7 (tensor_type_expr)          |
| プロトコル                            | プロトコル                  | §2.5 + 2.18                      |
| ジェネリクス、境界                    | ジェネリクス                | §2.4 + 2.4.x                     |
| `T with [Read]`                       | ケイパビリティ型            | §2.8 (capability_type)           |
| 関数                                  | 関数                        | §2.4                             |
| パターン文法                          | パターン                    | §2.14                            |
| アクティブパターン                    | アクティブパターン          | §2.14 + 2.14.1                   |
| `forall` / `exists`                   | 量化子                      | §2.19.9                          |
| 内包表記とストリーム                  | 内包表記                    | §2.10, 2.11                      |
| 余パターン                            | 余パターン                  | §2.4 (copattern_body)            |
| 3 段階参照                            | 参照、CBGR                  | §2.8 (managed/checked/unsafe ref)|
| モジュールと可視性                    | モジュール                  | §2.1, 2.2                        |
| コンテキストシステム                  | コンテキストシステム        | §2.4, 2.6                        |
| 非同期、nursery、select               | 非同期と並行処理            | §2.12.1, 2.12.2, 2.12.3          |
| `try` / `recover` / `finally`         | エラー処理                  | §2.12.1, 2.13                    |
| `meta fn`, `quote`, スプライス        | メタプログラミング          | §2.4, 2.12.0.1, 2.16             |
| 定理、タクティク、calc                | 証明 DSL                    | §2.19                            |
| `@derive`, `@verify`, など            | 属性                        | §2.1 (attribute_item)            |
| FFI                                   | FFI                         | §2.7                             |

## 基本用語 {#core-vocabulary}

| 用語           | 意味                                                                                                        |
|----------------|-------------------------------------------------------------------------------------------------------------|
| **アイテム**   | トップレベル宣言：関数、型、implement、const、module、context、protocol、FFI、属性の impl。                 |
| **篩**         | 型に付与される述語。その型のすべての値が満たさなければならず、コンパイル時に SMT によって検証されます。     |
| **プロトコル** | インターフェース：メソッドおよび関連型シグネチャの集合。`implement ... for ...` で実装されます。          |
| **コンテキスト** | `using [...]` を通じて関数に注入される型付きケイパビリティ。明示的であり、隠れたグローバル状態はありません。 |
| **ケイパビリティ** | 型レベルの権限：`T with [Read, Write]` は `T` に対して実行可能な操作を絞り込みます。                      |
| **Cog**        | パッケージ — `verum.toml` マニフェストを持つ、配布可能な Verum コードの単位。                               |
| **Tier**       | 3 段階参照モデルのレベル：`&T`（Tier 0）、`&checked T`（Tier 1）、`&unsafe T`（Tier 2）。                   |
| **CBGR**       | CBGR（ケイパビリティ付き世代参照）— デフォルトのメモリ安全性機構。チェックあたり 1.2〜1.7 ns（高負荷マシンでの計測値であり下限値；目標 ≤ 15 ns）。 |
| **VBC**        | VBC（Verum バイトコード）— 言語の統一 IR。インタプリタ実行、または LLVM 経由でのネイティブコンパイルに使用されます。 |
| **ステージ**   | メタプログラミング階層：0 = ランタイム、1 = 第 1 メタ、N = メタ・メタ…。各 `quote` はステージ N − 1 を対象とします。 |
| **フレームワーク公理** | `@framework(identifier, "citation")` を通じて公理として仮定される外部の結果。すべての使用箇所は `verum audit --framework-axioms` で列挙され、隠れた公理はありません。 |
| **カーネル**   | `verum_kernel` — LCF スタイルの信頼チェッカー。すべてのタクティク、SMT バックエンド、エラボレーション手順は証明項を生成し、カーネルがそれを再検証します。Rust ツールチェーンと登録済み公理を除けば、**Verum の信頼計算基盤（TCB）における唯一の構成要素**です。 |
| **TCB**        | 信頼計算基盤（Trusted Computing Base）— バグによって誤った定理が受理され得るコンポーネントの集合。Verum では Rust ツールチェーン + `verum_kernel` + 登録済みフレームワーク公理。`verum audit --framework-axioms` で列挙可能です。 |

## 表記規則 {#reading-conventions}

- `verum` コードブロックは説明用の例です — 簡潔さのためにコンテキスト節や篩を省略している場合があります。完全な例にはコードコメント内に `// complete` と記されています。
- 文法スニペット（EBNF 形式）は、[文法リファレンス](/ja/docs/reference/grammar-ebnf)からのそのままの抜粋です。
- `→` はコンパイルまたは評価の方向を示します。
- `⊢` は型チェックの判断（ジャッジメント）を示します。
- 機能に付記されたレイヤー注記 `(layer 2)` は、その機能が 6 層スタックのどこに位置するかを示します。

## セクションを読む 3 つの入り口 {#three-ways-to-enter-the-section}

- **システムプログラミング志向の読者**:
  **[構文](/ja/docs/language/syntax)** → **[型](/ja/docs/language/types)**
  → **[メモリモデル](/ja/docs/language/memory-model)** → **[参照](/ja/docs/language/references)** の順に読み始めてください。
- **型理論志向の読者**:
  **[型](/ja/docs/language/types)** → **[篩型](/ja/docs/language/refinement-types)**
  → **[依存型](/ja/docs/language/dependent-types)** → **[証明 DSL](/ja/docs/language/proof-dsl)** の順に読み始めてください。
- **並行処理志向の読者**:
  **[非同期と並行処理](/ja/docs/language/async-concurrency)** →
  **[コンテキストシステム](/ja/docs/language/context-system)** →
  **[余パターンと余帰納](/ja/docs/language/copatterns)** の順に読み始めてください。

各ページは相互に参照し合っており、厳密な線形順序はありません。

## レイヤーごとの最小の適格プログラム {#a-smallest-well-formed-program-per-layer}

### レイヤー 0〜1 のみ — 式 {#layer-0-1-only-an-expression}

```verum
fn main() {
    print("hello, world");
}
```

`print` はコンテキストを必要としない組み込み関数です。ユーザー定義のエフェクト（Database、Logger、Clock など）は `using [...]` 節に現れます — 下のレイヤー 4 を参照してください。

### レイヤー 2 の追加 — 篩型 {#add-layer-2-refined-types}

```verum
type NonNegative is Int { self >= 0 };

fn double(n: NonNegative) -> NonNegative { n * 2 }
```

### レイヤー 3 の追加 — 参照 {#add-layer-3-references}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut acc = 0;
    for x in xs { acc += x; }
    acc
}
```

### レイヤー 4 の追加 — エフェクト {#add-layer-4-effects}

```verum
fn read_config(path: &Path) -> IoResult<Config>
    using [FileSystem]
    where throws(IoError)
{
    let text = fs.read_to_string(path)?;
    Config.parse(&text)
}
```

### レイヤー 5 の追加 — メタ {#add-layer-5-meta}

```verum
meta fn derive_serialize<T>() -> TokenStream {
    let fields = @type_fields<T>();
    quote {
        implement Serialize for $T {
            fn write(&self, out: &mut Writer) {
                $[for f in fields { out.write(self.${f.name}); }]
            }
        }
    }
}
```

### レイヤー 6 の追加 — 証明 {#add-layer-6-proof}

```verum
theorem double_monotone(a: Int, b: Int)
    requires a <= b
    ensures  2 * a <= 2 * b
{
    proof by omega
}
```

`print("hi")` から検証済み台帳（certified ledger）に至るまで、あらゆるプログラムはこれら 6 つのレイヤーの部分集合の組み合わせです。どの順序で習得しても構いません。必要になったときに他のレイヤーへ立ち戻ってください。

## 準備はできましたか？ {#ready}

**[構文](/ja/docs/language/syntax)** から始めましょう。
