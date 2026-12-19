---
title: "core.types — 高度な型システムプリミティブ"
description: "多相カインド、量的型理論（QTT）、および二段階型理論（2LTT）— 検証レイヤーや高カインドライブラリが基盤とする研究水準の語彙。"
status: regression-only
locale: "ja"
canonicalId: "stdlib/types"
canonicalSha256: "24f98905f7122aca"
slug: "/ja/docs/stdlib/types"
---

# `core.types` — 高度な型システムプリミティブ {#core-types-advanced-type-system-primitives}

このモジュールは、コンパイラの研究的機構をユーザー向けに公開するインターフェースです。
互いに直交する 3 つの語彙を公開しています：

| サブモジュール | 理論 | 主な参考文献 |
|----------------|------|--------------|
| `core.types.poly_kinds` | 多相カインド + カインド単一化 | Weirich, Hsu, Eisenberg. *System FC with Explicit Kind Equality*. ICFP 2013. |
| `core.types.qtt` | 量的型理論（リソース認識） | Atkey. *Syntax and Semantics of Quantitative Type Theory*. LICS 2018. |
| `core.types.two_level` | 二段階型理論（フェーズ分離） | Annenkov, Capriotti, Kraus, Sattler. *Two-Level Type Theory and Applications*. MSCS 2023. |

ほとんどのアプリケーションコードはこれらのモジュールに直接触れることはありません —
これらは形式検証拡張、リソース認識ライブラリ、および多段階評価（staged-evaluation）マクロの
作者が用いる語彙です。それ以外の利用者は、1 つ上のレイヤーである `core.base.*` に留まり、
`Maybe`、`Result`、`List`、`Iterator`、`Heap`、および `Shared` が提供する使いやすい
インターフェースを利用します。

## コンパイラとの関係 {#relationship-to-the-compiler}

`core.types.*` はこれらの語彙の権威ある定義**そのもの**であり、
コンパイラクレート `verum_types` が標準ライブラリの宣言を消費します。
`verum_types` 側にカインド／使用量タグ／レイヤーの並列したハードコード一覧は存在しません —
ここで標準ライブラリ型を拡張すれば、コンパイラの推論能力が直接拡張されます。

```text
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.poly_kinds   │      │  verum_types             │
│  (Kind ADT, unifier)     │─────▶│  ::poly_kinds            │
│                          │      │  (型検査時の             │
│                          │      │   カインド推論)          │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.qtt          │      │  verum_types             │
│  (Quantity, add,         │─────▶│  ::qtt_usage             │
│   UsageCount, violation) │      │  ::qtt_walker            │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.two_level    │      │  verum_types             │
│  (Layer, Stratified      │─────▶│  ::two_level             │
│   Universe, flow rules)  │      │  (ステージング分離)      │
└──────────────────────────┘      └──────────────────────────┘
```

## `core.types.poly_kinds` — 多相カインド {#core-types-polykinds-polymorphic-kinds}

カインドレベルの Hindley-Milner 体系です：カインド変数、3 つのカインド構成子
（`Type`、`Constraint`、`→`）、および出現検査（occurs-check）付きのカインド単一化を備えます。
ユーザー宣言の型構成子（ジェネリック型、プロトコル、および高カインドパラメータ）の
カインドを推論する際に型チェッカーによって消費されます。

### API サーフェス {#surface}

```verum
public type Kind is
    | KType                                                    // *
    | KConstraint                                              // 型クラス矢印の終域
    | KArrow { domain: Heap<Kind>, codomain: Heap<Kind> }      // K₁ → K₂
    | KVar { name: Text };                                     // κ、量化可能

public fn k_type() -> Kind;
public fn k_constraint() -> Kind;
public fn k_arrow(a: Kind, b: Kind) -> Kind;
public fn k_var(name: Text) -> Kind;
```

### 単一化 {#unification}

完全な Robinson スタイルの 1 階単一化器がこのモジュールに含まれています。
結果は `KindUnifyResult` として返され、`KindOk { bindings: List<KindBinding> }`
（`a ≡ b` を成り立たせる最汎代入）または `KindError { reason: Text }`
（構造的不一致／出現検査の失敗）のいずれかに判別されます。

```verum
public fn kind_unify(a: Kind, b: Kind) -> KindUnifyResult;
public fn kind_apply(bindings: List<KindBinding>, k: Kind) -> Kind;
public fn kind_occurs(k: Kind, var_name: Text) -> Bool;
```

出現検査は、無限カインドへ展開されてしまうような `α ~ * → α` の循環を排除します。
`kind_apply` はカインドを走査し、束縛を持つすべての `KVar` を置換します —
代入が正規形に達していればべき等です。

```verum
mount core.types.poly_kinds.{k_type, k_arrow, k_var, kind_unify};
```

| | |
|---|---|
| `// (α → *) ~ (* → β) ⇒ α ↦ *, β ↦ *` |  |
| `let lhs = k_arrow(k_var("α"), k_type())` |  |
| `let rhs = k_arrow(k_type(), k_var("β"))` |  |
| `match kind_unify(lhs, rhs) {` |  |
| `KindUnifyResult.KindOk { bindings } => /* α ↦ *, β ↦ * */ ,` |  |
| `KindUnifyResult.KindError { reason } => panic(reason),` |  |
| `}` |  |

### 便利なヘルパー {#convenience-helpers}

```verum
public fn is_concrete(k: Kind) -> Bool;
public fn kind_arity(k: Kind) -> Int;
public fn apply_args(k: Kind, args: List<Kind>) -> KindUnifyResult;
public fn free_vars(k: Kind) -> List<Text>;
```

- `is_concrete` — すべての葉が `KType` / `KConstraint` であり、`KVar` がどこにもないこと。
  推論完了後の製品形状です。
- `kind_arity` — 右スパイン上の `KArrow` 段数。`Type` のアリティは 0、
  `Type → Type → Type` のアリティは 2 です。
- `apply_args` — スパインを通じて引数カインドのリストを連鎖単一化し、単一化代入の下での
  結果カインドを返します。過剰適用やペアごとの不一致でエラーとなります。
- `free_vars` — すべての `KVar` 名を収集します（重複あり；集合が必要な呼び出し元は
  リストを一度走査します）。

### 典型的な利用例 {#typical-consumers}

- **高カインドプロトコル**：`protocol Functor { type F<_>; … }` —
  `F<_>` 型パラメータはカインド `* → *` として推論されます。
- **型構成子に対する型クラス一貫性**：たとえば、`Monad<M<_>> extends Applicative<M<_>>` は
  両方の `M` がカインド `* → *` であることを要求します。
- **異種コンテナ**：`HList` / `HMap` は要素カインドリストをカインドレベルで符号化し、
  コンテナが要素上で写像する際、各要素カインドを `* → *` に対して単一化します。

## `core.types.qtt` — 量的型理論 {#core-types-qtt-quantitative-type-theory}

すべての束縛は*数量（quantity）* — 半環 `{0, 1, ω}`（消去／線形／無制限）の元 — を持ちます。
型システムはコンパイル時にこれらのカウントを強制し、*リソースリーク*
（線形束縛が 0 回しか使われない）および*エイリアシング違反*（線形束縛が 2 回使われる）を防ぎます。

### API サーフェス {#surface-1}

```verum
public type Quantity is
    | Zero                            // 消去（コンパイル時のみ）
    | One                             // 実行時に厳密に 1 回
    | Many                            // 無制限の再利用
    | AtMost { n: Int{>= 0} };        // アフィン（最大 n 回使用）

public fn allows(q: Quantity, uses: Int{>= 0}) -> Bool;

// 逐次合成（`let` シーケンス全体での使用回数の和）。
public fn add_quantity(a: Quantity, b: Quantity) -> Quantity;

// 乗法的合成（λ 束縛子のもとでのスケーリング）。
public fn mul_quantity(a: Quantity, b: Quantity) -> Quantity;

// サブ数量順序：Zero ≤ One ≤ AtMost(n) ≤ Many。
public fn is_sub(a: Quantity, b: Quantity) -> Bool;
public fn quantity_eq(a: Quantity, b: Quantity) -> Bool;
public fn top_quantity() -> Quantity;        // Many
public fn bottom_quantity() -> Quantity;     // Zero
```

代数構造：

| 演算 | 単位元 | 吸収元 | 備考 |
|------|--------|--------|------|
| `add_quantity` | `Zero` | `Many` | 逐次 `let` フロー |
| `mul_quantity` | `One`  | `Zero`/`Many` | λ 下でのスケーリング |
| `is_sub`       | 反射的・反対称的・推移的 | — | 数量強制変換を駆動 |

`add_quantity` は逐次合成演算です：束縛がシーケンスの両方の分岐を流れる場合、
観測された使用量は合算されます。`mul_quantity` は束縛子の下でスケーリングするときに
使用する演算です — 仮引数が関数本体で `outer` 回使われ、束縛されたものに `inner` という
注釈が付いている場合、呼び出し箇所あたりの実効使用量は `outer × inner` となります。

実装は全域（total）であり、`AtMost` ラダーは早期に `Many` へ畳み込むのではなく正確なカウントを
保持するため、有用な篩（refinement）フィードバックが維持されます。

### 使用量追跡 {#usage-tracking}

```verum
public type UsageCount is { runtime: Int{>= 0} };
public type TrackedBinding is { name: Text, declared: Quantity };

// 大文字表記 — OverUse / UnderUse — と、OverUse のみが観測カウントを
// 保持する点に注意してください：過少使用は「宣言より少ない」という事実そのものであり、
// 宣言内容がすべてを語っています。
public type QttViolation is
    | OverUse  { binding: Text, observed: Int, declared: Quantity }
    | UnderUse { binding: Text, declared: Quantity }
    | ErasedUsedAtRuntime { binding: Text };

public fn check_binding(
    name: Text,
    declared: Quantity,
    observed: Int{>= 0},
) -> Maybe<QttViolation>;
```

`check_binding` は、コンパイラが各関数本体に対して実行する最小単位の束縛ごとのクエリです。
まず宣言された数量を正規化し、次に以下を判定します：

| 宣言値 | 観測値 | 判定 |
|---|---|---|
| `Zero` | `> 0` | `ErasedUsedAtRuntime` — 消去された束縛が実行時に到達した |
| `One` | `0` | `UnderUse` |
| `One` | `> 1` | `OverUse` |
| `AtMost { n }` | `> n` | `OverUse` |
| `Many` | 任意 | `None` |

したがって、`observed != 1` の場合の `One` は 1 つではなく 2 つの**異なる**違反となります：
0 回使用は過少使用、2 回使用は過剰使用であり、カウントを保持するのは過剰使用アームだけです —
過少使用には宣言以外に報告すべき事項がありません。

### 典型的な利用例 {#typical-consumers-1}

- **ファイルハンドル、ソケット、チャネル** — 線形束縛により use-after-close、
  二重クローズ、およびクローズ漏れを防ぎます。
- **ワンショット Future**（`oneshot.Sender`）— `send` 操作が数量 `One` で送信側を消費します。
- **ケイパビリティトークン** — シークレット、セッションスコープの認可、暗号ノンス；
  `Zero` 数量により検証後にトークンを消去可能にします。

QTT の上に構築される表層構文（`affine` 修飾子および `linear` プロトコル制約）については、
[`language/linearity`](/ja/docs/language/linearity) を参照してください。

## `core.types.two_level` — 2LTT フェーズ分離 {#core-types-twolevel-2ltt-phase-separation}

Voevodsky および Annenkov–Capriotti–Kraus–Sattler グループは、宇宙（universe）を 2 つのレイヤーに層別化します：

- **Fibrant** — HoTT / 立体型理論（cubical type theory）をサポートします。UIP（同一性証明の一意性）は
  成り立ち**ません**。パスが第一級オブジェクトとなります。
- **Strict** — 同一性証明の一意性原理（UIP）を満たします。等価性は決定可能であり、
  パスの計算はありません。

標準ライブラリのこのインターフェースにより、コンパイラは各宇宙がどちらのレイヤーに属するかを判定し、
一方向の強制変換規則を強制します。

### API サーフェス {#surface-2}

```verum
public type Layer is
    | Fibrant                         // HoTT / cubical — UIP は不成立
    | Strict;                         // UIP 成立 — 決定可能な等価性

public fn layer_flows_to(lo: Layer, hi: Layer) -> Bool;   // Fib ≼ Strict
public fn layer_mix(a: Layer, b: Layer) -> Layer;         // strictness の伝播

public type StratifiedUniverse is {
    layer: Layer,
    level: Int{>= 0},
};

public fn stratified_fibrant(level: Int{>= 0}) -> StratifiedUniverse;
public fn stratified_strict(level: Int{>= 0}) -> StratifiedUniverse;

public fn universe_coerces_to(from: StratifiedUniverse,
                              to:   StratifiedUniverse) -> Bool;

public type LayerVerdict is
    | LayerOk
    | StrictInFibrant { universe: StratifiedUniverse }
    | LevelMismatch { from_level: Int, to_level: Int };

public fn check_layer_flow(actual: StratifiedUniverse,
                           expected: StratifiedUniverse) -> LayerVerdict;
```

### 2 つの不変条件 {#the-two-invariants}

1. **レイヤーフロー** — `Fibrant ≼ Strict`。Fibrant 宇宙は同じレベルの Strict 宇宙へ強制変換**できます**が、
   逆はできません。`universe_coerces_to` はこれを同一レベル要件付きで強制します
   （レイヤーはレベル分離された列の中に存在し、レイヤー境界でレベルの変化は生じません）。

2. **Strictness の伝播（Strictness contagion）** — 直和／直積／Σ のいずれかの構成要素が
   Strict レイヤーを持つ場合、全体も Strict となります。`layer_mix` は可換であり、
   `Strict > Fibrant` 束における結び（join）を計算します。

### 健全性ゲート {#soundness-gate}

`check_layer_flow(actual, expected)` は、実際の宇宙 `actual` が `expected` の要求される場所に
合法的に出現できる場合にのみ `LayerVerdict.LayerOk` を返します。2 つの失敗モードは別々に報告されるため、
コンパイラ診断は「宇宙レベルの間違い」と「fibrant が要求される箇所で strict 型を使おうとした」ことを
区別できます。

### 典型的な利用例 {#typical-consumers-2}

- **篩型** — 篩述語は Strict レイヤーで評価されます（そのインデックス算術は停止し、
  UIP を満たさなければなりません）。`core.types.two_level` は、コンパイラが篩正規化された
  インデックスをパス多相レイヤーから分離し続けるための仕組みです。
- **立体 HoTT 標準ライブラリ**（`core.math.hott.*`）— パス型、`transport`、`hcomp`、`Glue` は
  完全に Fibrant 内に存在します。決定可能等価性ライブラリ（例：有限集合の補題）からインポートされた
  証明は strict であり、`universe_coerces_to` を通じて強制変換されます。
- **メタプログラミングフェーズ** — ステージングされた `@meta` 式は Strict に属します
  （コンパイル時簡約は UIP を満たします）。展開されたコードをホストする実行時宇宙は Fibrant です。

## 3 つの要素の相互作用 {#how-these-three-interact}

3 つの語彙は意図的に直交しています：

| | カインド（Kind） | 数量（Quantity） | レイヤー（Layer） |
|-|------------------|------------------|-------------------|
| パラメータ化の対象 | 型構成子 | 束縛 | 宇宙 |
| 例 | `*`、`* → *`、`Constraint` | `0`、`1`、`ω`、`AtMost n` | `Fibrant`、`Strict` |
| 検査フェーズ | 型推論 | 使用量走査 | 宇宙フロー検査 |

1 つの束縛がこれら 3 つの注釈をすべて同時に持つことができます。たとえば、fibrant 宇宙内の
篩型付き関数で使用される線形ファイルハンドルは以下を持ちます：

- カインド `*`（その型は通常の値レベルの型である）。
- 数量 `One`（ハンドルは厳密に 1 回使われる — 書き込み後にクローズ）。
- レイヤー `Fibrant`（外側の関数の宇宙がモジュールのホモトピー構造に関与している）。

3 つの検査は独立しており可換です — コンパイラはまずカインド推論（型がそもそも整形式かを決定します）を
実行し、次に QTT 使用量解析、次にレイヤーフローを実行します。どのフェーズでのエラーも
個別の診断として報告されます。

## いつここを参照すべきか {#when-to-reach-here}

アプリケーションコードから参照することはほとんどありません。以下を必要とするライブラリが
これらのモジュールを取り込みます：

- **`Type` 以外のカインドに対する型クラスディスパッチ** — 例：コンテナカインド上で抽象化された
  ジェネリックな `Traversable`。
- **`affine` 型を超えた線形リソース追跡** — 例：状態ごとに厳密に 1 つのメッセージを送信しなければならない
  セッション型付きプロトコル。
- **コンパイル時の値が実行時の値と異なる型を持つステージング計算** — 例：コンパイル済み形式が
  Strict に属し、マッチャーが Fibrant に属するコンパイル済み正規表現。

それ以外の利用者は 1 つ上のレイヤーである `core.base.*` に留まります。

## 関連項目 {#see-also}

- [`language/dependent-types`](/ja/docs/language/dependent-types) — Σ 型、Π 型、パス型がこれらのプリミティブとどう組み合わさるか。
- [`language/linearity`](/ja/docs/language/linearity) — `core.types.qtt` を消費する表層構文。
- [`verification/cubical-hott`](/ja/docs/verification/cubical-hott) — fibrant レイヤーの証明 DSL。
- [`language/meta/overview`](/ja/docs/language/meta/overview) — ステージング／二段階メタプログラミング。
