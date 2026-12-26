---
sidebar_position: 1
title: "言語概要"
description: "Verum の言語仕様の全体像 — 字句構造、型、メモリ、コンテキスト、計算特性、メタプログラミング、および証明。"
locale: "ja"
canonicalId: "language/overview"
canonicalSha256: "3a5cc3262e843e16"
slug: "/ja/docs/language/overview"
---

# 言語リファレンス — 概要 {#language-reference-overview}

このセクションは Verum の言語仕様に関する**規範的な記述**です。このセクションと[文法リファレンス](/ja/docs/reference/grammar-ebnf)の間に齟齬がある場合は文法が優先されます。ここで解説される内容はすべて文法上の生成規則に対応しています。

Verum が初めての方は、まず主要なパラダイムシフトを 5 分で俯瞰できる **[メンタルモデルとロゼッタストーン](/ja/docs/getting-started/mental-model)** を読むか、ハンズオン形式の **[はじめに → ツアー](/ja/docs/getting-started/tour)** を進めてください。各機能の正確なルールを確認したいときに、いつでもこのリファレンスに戻ってくることができます。

## 言語を構成する 7 つの同心円レイヤー {#the-seven-concentric-layers-of-the-language}

Verum の具象構文は、概念的に **7 つ**のレイヤー（レイヤー 0 からレイヤー 6）として積み上げられています。各レイヤーは直交しており、それぞれが明確に定義された意味を付加します。

| レイヤー | 名称 | 代表的な構文 |
|-------|------|----------------------------------------------------------------------|
| **6** | 証明 DSL | `theorem`, `lemma`, `tactic`, `calc`, `forall`, `exists` |
| **5** | メタ | `meta fn`, `quote { … }`, `@`-マクロ, `@cfg`, スプライス |
| **4** | コンテキスト・特性・ケイパビリティ | `using [...]`, `provide`, `with [...]`, `throws(...)`, `pure fn`, `@verify` |
| **3** | メモリ | 値コピー既定, `affine` / `linear`, `&T`, `&checked T`, `&unsafe T`, CBGR |
| **2** | 型 | 篩型, 依存型, プロトコル, HKT, ジェネリクス |
| **1** | 式 | 制御フロー, パターンマッチ, クロージャ, 内包表記 |
| **0** | 字句 | リテラル, 識別子, 演算子, 3 個のコア予約語 |

```mermaid
flowchart BT
    L0["レイヤー 0 — 字句<br/><i>リテラル · 識別子 · 3 個のコア予約語</i>"]
    L1["レイヤー 1 — 式<br/><i>制御フロー · パターンマッチ · クロージャ</i>"]
    L2["レイヤー 2 — 型<br/><i>篩型 · 依存型 · プロトコル · HKT</i>"]
    L3["レイヤー 3 — メモリ<br/><i>値コピー · &T · &checked T · &unsafe T · CBGR</i>"]
    L4["レイヤー 4 — コンテキスト・特性・ケイパビリティ<br/><i>using · provide · with · throws · pure · @verify</i>"]
    L5["レイヤー 5 — メタ<br/><i>meta fn · quote · @-マクロ · @cfg</i>"]
    L6["レイヤー 6 — 証明 DSL<br/><i>theorem · lemma · tactic · calc</i>"]
    L0 --> L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

どのレイヤーからでも生産的な Verum コードを書くことができます。レイヤー 0〜1 だけでも、値コピーを既定とし、初日から借用チェッカと格闘せずに済むクリーンな式指向システム言語として機能します。より強い不変条件にはレイヤー 2 を、ゼロコストの参照制御や `affine`/`linear` リソースにはレイヤー 3 を、明示的な実行時依存性注入（`using [...]`）やケイパビリティ減衰（`with [...]`）にはレイヤー 4 を追加します。レイヤー 5〜6 はオプトインであり、使用した分だけのコストしかかかりません。

## 適切な抽象化の選択 {#choosing-the-right-abstraction}

| 用途・要件 | 構文要素 | 構文例 |
|---|---|---|
| 名前付きデータフィールド（struct） | レコード型 | `type User is { id: Int, name: Text };` |
| 閉じた選択肢の集合（enum / ADT） | 直和型（バリアント） | `type State is Idle \| Running(Int);` |
| ゼロコストで区別されるドメインラッパー | Newtype | `type UserId is (Int);` |
| 述語によって制約される値 | 篩型 | `type Port is Int { self >= 1 && self <= 65535 };` |
| 暗黙に複製・破棄できないリソース | `affine` / `linear` 型 | `type affine FileHandle is { fd: Int };` |
| 多相的な振る舞いの契約 | プロトコル | `type Hash is protocol { fn hash(&self) -> Int; };` |
| 実行時依存性注入（モック可能・スコープ付き） | コンテキスト + `using` / `provide` | `fn load() using [Database, Logger]` |
| コンパイル時のメソッド／権限の減衰 | ケイパビリティ制限 | `conn: Connection with [Read]` |

:::info{title="コンテキストシステムと計算特性（代数的エフェクトではありません）"}
Verum は**実行時依存性注入**と**コンパイル時副作用追跡**を意図的に分離しており、代数的エフェクトは使用**しません**。

| 仕組み | 構文 | モデル化する対象 | フェーズ |
|-----------|--------|----------------|-------|
| **コンテキストシステム** | `context`, `provide`, `using [...]` | 差し替え可能な実行時依存性（`Database`, `Logger`, `FileSystem`, `Clock`） | 実行時（明示的 DI） |
| **計算特性** | 自動推論（`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, …）；`pure fn` で検査 | 関数本体および呼び出し先で観測される副作用 | コンパイル時（`0 ns`） |

両者を混同しないでください。`using [...]` は*実行時にどのサービスを提供しなければならないか*を列挙するものであり、計算特性は*関数がどのような操作を実行するとコンパイラが推論するか*を記述するものです。
:::

## このセクションの各ページ {#pages-in-this-section}

### 字句および構文構造 {#lexical-syntactic-structure}

- **[構文](/ja/docs/language/syntax)** — Verum プログラムの字句的・構文的形態：キーワード、リテラル、演算子、パス、契約、およびトップレベル項目。
- **[タグ付きリテラル](/ja/docs/language/tagged-literals)** — `sql#`、`json#`、`rx#` など、コンパイル時文法検証を伴うタグ。

### 型システム {#the-type-system}

- **[型](/ja/docs/language/types)** — 統一された `type ... is` 文法：プリミティブ、レコード、バリアント、タプル、配列、スライス、関数、ジェネリクス、およびケイパビリティ型。
- **[篩型](/ja/docs/language/refinement-types)** — コンパイル時に SMT によって検査される述語部分型付け。
- **[依存型](/ja/docs/language/dependent-types)** — Σ 型、依存関数パラメータ、キュービカルパス型、および値添字付き型族。
- **[線形性](/ja/docs/language/linearity)** — ちょうど 1 回および高々 1 回使用するリソースのための `linear` 型と `affine` 型（実行時コストゼロでコンパイル時に強制）。
- **[宇宙](/ja/docs/language/universes)** — `Type(n)` / `Prop` 階層、証明無関係性、宇宙多相、およびレベル演算（`max`）。
- **[行多相](/ja/docs/language/row-polymorphism)** — 開いたレコード型 `{ x: Int | r }` と現在の実装境界。
- **[テンソル型](/ja/docs/language/tensor-types)** — コンパイル時の形状およびブロードキャストチェックを備えた形状型付き CPU テンソル（`tensor<3, 224, 224> Float32`）、および `core.math.tensor` の動的な実行時形状 `Tensor<Float32>`。
- **[プロトコル](/ja/docs/language/protocols)** — Verum のインターフェース：メソッド、関連型、GAT、特殊化、および負の境界。
- **[ジェネリクス](/ja/docs/language/generics)** — 型パラメータ、境界、カインド注釈、ランク 2 関数、HKT、および宇宙多相。
- **[型プロパティ](/ja/docs/language/type-properties)** — コンパイル時の型メタデータ：`T.size`、`T.alignment`、`T.stride`、`T.name`。
- **[ケイパビリティ型](/ja/docs/language/capability-types)** — `Database with [Read]`、型レベルのアクセス制御減衰。

### コードの編成 {#code-organisation}

- **[関数](/ja/docs/language/functions)** — 定義、修飾子（`pure`、`meta`、`async`、`cofix`、`unsafe`）、計算特性、ジェネレータ（`fn*`）、`throws(...)`、`using [...]`、および契約節（`requires`、`ensures`、`where ensures`）。
- **[パターン](/ja/docs/language/patterns)** — 完全なパターン文法：リテラル、ワイルドカード、バリアント、レコード、スライス、範囲、`is` 型テスト、or/and パターン、およびガード付きパターン。
- **[アクティブパターン](/ja/docs/language/active-patterns)** — ユーザー定義のパターンマッチャ：全射 `Even()`、パラメータ化 `InRange(0, 100)()`、部分 `ParseInt()(n)`。
- **[分配束縛](/ja/docs/language/destructuring)** — `let` の左辺、代入、およびパラメータにおけるパターン；`let else` および `if let` チェーン。
- **[内包表記](/ja/docs/language/comprehensions)** — 統一された節構文を持つリスト、ストリーム、マップ、集合、およびジェネレータの内包表記。
- **[量化子](/ja/docs/language/quantifiers)** — 仕様記述および証明のための `forall` 式と `exists` 式。
- **[余パターンと余帰納](/ja/docs/language/copatterns)** — `cofix` 関数、観測を通じた無限データ、および生産性。

### メモリ {#memory}

- **[メモリモデル](/ja/docs/language/memory-model)** — 値コピー既定、`Heap<T>` / `Shared<T>`、`affine` / `linear` 所有権、値コピーの深さ、およびアロケータアーキテクチャ。
- **[参照](/ja/docs/language/references)** — 3 層参照システム `&T`、`&checked T`、`&unsafe T`。
- **[CBGR](/ja/docs/language/cbgr)** — CBGR（ケイパビリティ付き世代参照）：Tier 0 を支える実行時機構。

### モジュールとコンテキスト {#modules-contexts}

- **[モジュール](/ja/docs/language/modules)** — `mount`、可視性レベル、一貫性（coherence）、および cog。
- **[コンテキストシステム](/ja/docs/language/context-system)** — `context`、`provide`、`layer`、および `using [...]` による依存性注入：負・条件付き・変換済み・エイリアス付きコンテキスト、コンテキストグループ。

### 計算 {#computation}

- **[非同期と並行性](/ja/docs/language/async-concurrency)** — `async` / `.await`、`select`、`nursery`、`spawn`、`yield`、`for await`、ストリームコンビネータ、および構造化並行性。
- **[エラー処理](/ja/docs/language/error-handling)** — `Result<T, E>`、型付き `throws(...)`、`try` / `recover` / `finally`、`defer` / `errdefer`、および `let else`。
- **[メタプログラミング](/ja/docs/language/meta/overview)** — `meta fn`、`quote { ... }`、N 段階スプライス、トークンツリー、および `@`-接頭辞によるユーザー定義マクロ。
- **[証明 DSL](/ja/docs/language/proof-dsl)** — 定理、補題、タクティク、計算的証明、および `by auto` / `by smt`。

### 境界 {#boundaries}

- **[属性](/ja/docs/language/attributes)** — `@derive`、`@verify`、`@repr`、`@cfg`、`@specialize`、および属性語彙全体。
- **[FFI](/ja/docs/language/ffi)** — `extern "C"` ブロックおよびメモリアクセス契約（`memory_effects`）、スレッド安全性、エラープロトコル、所有権を備えた `ffi { ... }` 境界。

## ページと文法の対応関係 {#relating-pages-to-grammar}

このセクションのすべてのページは、[文法リファレンス](/ja/docs/reference/grammar-ebnf)の生成規則に対応しています。

| 機能 | ページ | 文法セクションおよび生成規則 |
|---------------------------------------|-----------------------------|---------------------------------|
| 字句レイヤー | 構文、タグ付きリテラル | §1 (lexical grammar) |
| コア型 | 型 | §2.3 (`type_def`), §2.8 (`type_expr`) |
| 篩述語 | 篩型 | §2.3 (`type_refinement`) |
| Σ 型、依存パラメータ、パス | 依存型 | §2.3 (`sigma_bindings`), §2.8 (`callable_input`, `path_type_expr`, `dependent_app_type`) |
| 線形性（`linear`、`affine`） | 線形性 | §2.3 (`linearity_qualifier`) |
| 宇宙階層 | 宇宙 | §2.4.1 (`universe_type`, `universe_level_expr`) |
| 行多相 | 行多相 | §2.8 (`record_type`) |
| テンソル型とリテラル | テンソル型 | §2.8 (`generic_type`), §2.12 (`tensor_literal_expr`) |
| プロトコル | プロトコル | §2.3 (`protocol_def`), §2.5, §2.18 |
| ジェネリクス、境界 | ジェネリクス | §2.4, §2.4.1–2.4.8 |
| `T with [Read]` | ケイパビリティ型 | §2.8 (`capability_type`) |
| 関数 | 関数 | §2.4 (`function_def`, `throws_clause`, `function_contract_clause`) |
| パターン文法 | パターン | §2.14 |
| アクティブパターン | アクティブパターン | §2.14 (`active_pattern`), §2.14.1 (`pattern_def`) |
| `forall` / `exists` | 量化子 | §2.19.9 |
| 内包表記とストリーム | 内包表記 | §2.11 (`stream_expr`), §2.12 (`comprehension_expr`) |
| 余パターン | 余パターンと余帰納 | §2.4 (`copattern_body`) |
| 3 層参照 | 参照、CBGR | §2.8 (`managed_reference_type`, `checked_reference_type`, `unsafe_reference_type`) |
| モジュールと可視性 | モジュール | §2.1, §2.2 |
| コンテキストシステム | コンテキストシステム | §2.1 (`layer_def`), §2.4 (`context_clause`), §2.6 |
| 非同期、nursery、select | 非同期と並行性 | §2.12.1.1, §2.12.2, §2.12.3 |
| `try` / `recover` / `finally` | エラー処理 | §2.12.1, §2.13 |
| `meta fn`、`quote`、スプライス | メタプログラミング | §2.4, §2.12.0.1, §2.16 |
| 定理、タクティク、calc | 証明 DSL | §2.19 |
| `@derive`、`@verify` など | 属性 | §2.1 (`attribute_item`) |
| FFI | FFI | §2.7 (`ffi_declaration`, `extern_block`) |

## 基本語彙 {#core-vocabulary}

| 用語 | 意味 |
|----------------------------|---------|
| **項目（Item）** | トップレベル宣言：関数、型、`implement`、`const`、`static`、`module`、`context`、`layer`、`ffi`、`pattern`、`theorem`、`axiom`、または属性付き項目。 |
| **篩（Refinement）** | 型に付加された述語（`Int { self >= 0 }`）。その型のすべての値は述語を満たす必要があり、検証時には SMT によって静的に検証されます。 |
| **プロトコル（Protocol）** | インターフェース：メソッド、関連型、定数、および公理シグネチャの集合。`implement ... for ...` で実装します。 |
| **コンテキスト（Context）** | `context` で宣言され、`provide` / `using [...]` を通じて注入される型付きの実行時依存性。明示的であり、隠れたグローバル状態はありません。 |
| **計算特性（Computational property）** | 実行時コスト `0 ns` で追跡される、コンパイル時推論による副作用分類（`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Divergent`, …）。コンテキストシステムとは明確に区別されます。 |
| **ケイパビリティ（Capability）** | 単調減衰を通じて値上で呼び出し可能なメソッドを絞り込む、型レベルの権限（`Database with [Read, Write]`）。 |
| **Cog** | パッケージ — `verum.toml` マニフェストを備えた、配布可能な Verum コードの単位。 |
| **Tier** | 3 層参照モデルにおけるレベル：`&T`（Tier 0）、`&checked T`（Tier 1）、`&unsafe T`（Tier 2）。 |
| **CBGR** | CBGR（ケイパビリティ付き世代参照） — Verum のデフォルトのメモリ安全機構（チェック予算目標 `< 15 ns`。エスケープ解析により `&checked T` に昇格された場合は `0 ns` に省略されます）。 |
| **VBC** | VBC（Verum バイトコード） — この言語の統一 IR であり、直接インタプリタ実行されるか、LLVM を介してネイティブマシンコードへローワリングされます。 |
| **ステージ（Stage）** | メタプログラミングの段階：`0` = 実行時、`1` = `meta fn`、`N` = `meta(N) fn`。各 `quote` はステージ `N − 1` を対象とします。 |
| **フレームワーク公理（Framework axiom）** | `@framework(identifier, "citation")` を介して要請される外部の数学的結果。すべての使用箇所は `verum audit --framework-axioms` に表示され、隠れた公理はありません。 |
| **カーネル（Kernel）** | `verum_kernel` — LCF スタイルの信頼された証明チェッカ。すべてのタクティク、SMT バックエンド、およびエラボレーションステップは証明項を生成し、カーネルがそれを再検査します。ホストツールチェーンおよび登録済みフレームワーク公理を除き、**Verum の信頼計算基盤における唯一の検証器**です。 |
| **TCB** | 信頼計算基盤（Trusted Computing Base） — バグによって誤った定理を受理する可能性のあるコンポーネント群：ホストツールチェーン + `verum_kernel` + 登録済みフレームワーク公理（`verum audit --framework-axioms` で列挙可能）。 |

## 表記規則 {#reading-conventions}

- `verum` コードブロックは説明用の抜粋であり、簡潔さのために周辺の宣言やコンテキスト節を省略している場合があります。完全な例には `// complete` と記しています。
- 文法スニペット（EBNF）は[文法リファレンス](/ja/docs/reference/grammar-ebnf)の抜粋です。
- `→` はコンパイルまたは評価の方向を示します。
- `⊢` は型検査の判断（judgement）を示します。
- `(layer 2)` のようなレイヤー注記は、その機能が 7 層スタックのどこに位置するかを示します。

## このセクションの 3 つの読み進め方 {#three-ways-to-enter-the-section}

- **システム志向の読者**:
  **[メンタルモデルとロゼッタストーン](/ja/docs/getting-started/mental-model)**
  → **[構文](/ja/docs/language/syntax)** → **[型](/ja/docs/language/types)**
  → **[メモリモデル](/ja/docs/language/memory-model)** → **[参照](/ja/docs/language/references)** の順に読み進めてください。
- **型理論志向の読者**:
  **[型](/ja/docs/language/types)** → **[篩型](/ja/docs/language/refinement-types)**
  → **[依存型](/ja/docs/language/dependent-types)** → **[証明 DSL](/ja/docs/language/proof-dsl)** の順に読み進めてください。
- **並行性志向の読者**:
  **[非同期と並行性](/ja/docs/language/async-concurrency)** →
  **[コンテキストシステム](/ja/docs/language/context-system)** →
  **[余パターンと余帰納](/ja/docs/language/copatterns)** の順に読み進めてください。

各ページは相互に参照し合っており、厳密な線形順序はありません。

## 各レイヤーにおける最小の整形式プログラム {#a-smallest-well-formed-program-per-layer}

### レイヤー 0〜1 — 式と組み込み関数 {#layers-0-1-expressions-and-built-ins}

```verum
fn main() {
    print("hello, world");
}
```

`print` はコンテキストを必要としない組み込み関数です。実行時依存性（`Database`、`Logger`、`Clock` など）は `using [...]` 節で明示的に宣言します（下記のレイヤー 4 を参照）。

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

### レイヤー 4 の追加 — コンテキストとケイパビリティ {#add-layer-4-contexts-and-capabilities}

```verum
fn read_config(path: &Path) throws(IoError) -> Config
    using [FileSystem]
{
    let text = FileSystem.read_to_string(path)?;
    Config.parse(&text)
}
```

ここでは `using [FileSystem]` が実行時依存性（コンテキストシステム）を宣言し、`throws(IoError)` が型付きエラー境界を宣言し、コンパイラはこれとは別にコンパイル時の計算特性（`IO`、`Fallible`）を実行時オーバーヘッドゼロで推論します。

### レイヤー 5 の追加 — メタ {#add-layer-5-meta}

```verum
meta fn derive_serialize<T>() -> TokenStream using TypeInfo {
    let type_ident = Token.ident(TypeInfo.simple_name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    quote {
        implement Serialize for $type_ident {
            fn write(&self, out: &mut Writer) {
                $[for f in fields {
                    let fname = Token.ident(f.name.clone());
                    out.write(self.$fname);
                }]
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

`print("hi")` から形式検証されたシステムまで、あらゆるプログラムはこれら 7 つのレイヤーの部分集合の組み合わせとして構成されます。プロジェクトで必要になった順に学んでください。

## 準備はできましたか？ {#ready}

**[メンタルモデルとロゼッタストーン](/ja/docs/getting-started/mental-model)** で構文の早見表を確認するか、そのまま **[構文](/ja/docs/language/syntax)** へ進んでください。
