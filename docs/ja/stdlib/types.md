---
sidebar_position: 46
title: "core.types — 高度な型システムプリミティブ"
description: "多相カインド、量的型理論（QTT）、および二段階型理論（2LTT）— 検証レイヤーや高カインドライブラリが基盤とする研究水準の語彙。"
status: partial
status_detail: "core-tests/types/poly_kinds はインタプリタ下で完了（complete）しています。core-tests/types/qtt および core-tests/types/two_level は QTT および 2LTT データサーフェスに対する部分的なインタプリタカバレッジを持ちます。ネイティブ AOT パリティは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/types"
canonicalSha256: "b463d3c505de41b8"
slug: "/ja/docs/stdlib/types"
---

# `core.types` — 高度な型システムプリミティブ {#core-types-advanced-type-system-primitives}

このモジュールは、コンパイラの高度な型システム機構をユーザー向けに公開するインターフェースです。互いに直交する 3 つの語彙を公開しています：

| サブモジュール | 理論 | 主な参考文献 |
|----------------|------|--------------|
| `core.types.poly_kinds` | 多相カインド + カインド単一化 | Weirich, Hsu, Eisenberg. *System FC with Explicit Kind Equality*. ICFP 2013. |
| `core.types.qtt` | 量的型理論（リソース認識） | Atkey. *Syntax and Semantics of Quantitative Type Theory*. LICS 2018. |
| `core.types.two_level` | 二段階型理論（フェーズ分離） | Annenkov, Capriotti, Kraus, Sattler. *Two-Level Type Theory and Applications*. MSCS 2023. |

`core.types` はさらに、コンパイラが注入する短縮形のプリミティブ別名（`U8`、`I32`、`F64` など）とあわせて、これら 3 つのサブモジュールから精選した主要な型と関数をトップレベルで再エクスポートしています（したがって `mount core.types.{Kind, Quantity, Layer};` がそのまま動作します）。

ほとんどのアプリケーションコードはこれらのモジュールに直接触れることはありません — これらは形式検証拡張、リソース認識ライブラリ、および多段階評価（staged-evaluation）マクロの作者が用いる語彙です。それ以外の利用者は、1 つ上のレイヤーである `core.base.*` に留まり、`Maybe`、`Result`、`List`、`Iterator`、`Heap`、および `Shared` が提供する使いやすいインターフェースを利用します。

## 型理論サブモジュールの選択 {#choosing-a-type-theory-submodule}

| 用途 | 使用するもの | 主なサーフェス |
| --- | --- | --- |
| 高カインドプロトコル推論およびカインド単一化（`*`、`* → *`、`Constraint`） | `core.types.poly_kinds` | `Kind`, `KindSubst`, `kind_unify`, `apply_args`, `free_vars` |
| コンパイル時のリソース多重度、線形リーク、およびエイリアシング検査 | `core.types.qtt` | `Quantity`, `UsageMap`, `merge_sequential`, `check_binding`, `check_usage` |
| 立体／HoTT の fibrant 型と strict UIP / `@meta` ステージのフェーズ分離 | `core.types.two_level` | `Layer`, `StratifiedUniverse`, `layer_mix`, `universe_coerces_to`, `check_layer_flow` |
| 日常的なアプリケーションデータ構造および所有権 | [`core.base`](/ja/docs/stdlib/base) | `Maybe`, `Result`, `Heap`, `Shared`, `Iterator` |
| カーネル検証済みの証明証書および立体 HoTT 構成 | [`core.proof`](/ja/docs/stdlib/proof), [`core.math`](/ja/docs/stdlib/math) | `ProofCertificate`, `core.math.hott`, `core.math.cubical` |

## クイックスタート {#quick-start}

`core.types.qtt` を使用してリソース多重度ルールを直接検査します：

```verum
mount core.types.qtt.{
    Quantity, allows, add_quantity, usage_empty, record_use, usage_of, check_binding,
};

fn main() {
    assert(allows(Quantity.One, 1));
    assert(!allows(Quantity.One, 2));
    assert(allows(add_quantity(Quantity.One, Quantity.One), 2));

    let mut usage = usage_empty();
    record_use(&mut usage, "token");
    assert_eq(usage_of(&usage, "token"), 1);
    assert(check_binding("token", Quantity.One, 1) is Maybe.None);
    assert(check_binding("token", Quantity.One, 2) is Maybe.Some(_));
}
```

## コンパイラとの関係 {#relationship-to-the-compiler}

`core.types.*` の各サブモジュールは、`verum_types` 内の対応するコンパイラモジュールの**ソースレベルミラー**であり、ユーザー空間のツール群（マクロライブラリ、型付き DSL、証明足場）がコンパイラの強制するのとまったく同じ代数を用いて推論できるよう、API を並行に保っています：

```text
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.poly_kinds   │      │  verum_types             │
│  (Kind ADT, unifier)     │─────▶│  ::poly_kinds            │
│                          │      │  (型検査時の             │
│                          │      │   カインド推論)          │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.qtt          │      │  verum_types             │
│  (Quantity, UsageMap,    │─────▶│  ::qtt_usage             │
│   check_usage, violation)│      │  ::qtt_walker            │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.two_level    │      │  verum_types             │
│  (Layer, Stratified      │─────▶│  ::two_level             │
│   Universe, flow rules)  │      │  (ステージング分離)      │
└──────────────────────────┘      └──────────────────────────┘
```

## `core.types.poly_kinds` — 多相カインド {#core-types-polykinds-polymorphic-kinds}

カインドレベルの Hindley-Milner 体系です：カインド変数、3 つのカインド構成子（`Type`、`Constraint`、`→`）、および出現検査（occurs-check）付きの Robinson 1 階カインド単一化を備えます。ユーザー宣言のジェネリック型、プロトコル、および高カインドパラメータのカインドを推論する `verum_types::poly_kinds` をミラーリングします。

### API サーフェス {#surface}

```verum
public type affine Kind is
    | KType                                                                   // *
    | KConstraint                                                             // プロトコル制約のカインド
    | KArrow { public domain: Shared<Kind>, public codomain: Shared<Kind> }   // K₁ → K₂
    | KVar { public name: Text };                                             // κ、量化可能

public type KindError is
    | Mismatch        { public lhs: Kind, public rhs: Kind }
    | OccursCheck     { public var: Text, public in_kind: Kind }
    | OverApplication { public kind: Kind, public arg: Kind };

public type KindSubst is { public entries: Map<Text, Kind> };

public type KindApplication is {
    public result: Kind,
    public bindings: KindSubst,
};

public fn k_type() -> Kind;
public fn k_constraint() -> Kind;
public fn k_arrow(a: Kind, b: Kind) -> Kind;
public fn k_var(name: Text) -> Kind;

public fn subst_empty() -> KindSubst;
public fn subst_single(name: Text, kind: Kind) -> KindSubst;
public fn subst_lookup(s: &KindSubst, var_name: Text) -> Maybe<Kind>;
public fn subst_size(s: &KindSubst) -> Int;
```

`Kind` は `Clone`、`PartialEq`、`Eq`、`Display`、および `Debug` を実装しています。`KindError` は `PartialEq`、`Eq`、`Display`、および `Debug` を実装しています。

### 単一化 {#unification}

完全な Robinson スタイルの 1 階単一化器がこのモジュールに含まれており、`Result<KindSubst, KindError>` を返します — `a ≡ b` を成り立たせる最汎代入を保持する `Result.Ok(subst)`、あるいは構造化された `KindError`（`Mismatch` または `OccursCheck`）のいずれかです：

```verum
public fn kind_unify(a: Kind, b: Kind) -> Result<KindSubst, KindError>;
public fn kind_apply(s: &KindSubst, k: Kind) -> Kind;
public fn kind_compose(s1: &KindSubst, s2: &KindSubst) -> KindSubst;
public fn kind_occurs(k: Kind, var_name: Text) -> Bool;
```

出現検査は、無限カインドへ展開されてしまうような `α ~ * → α` の循環を排除します。`kind_apply` はカインドを走査して `s` に存在するすべての `KVar` を置換します（代入が正規形に達していればべき等です）。また、`kind_compose(s1, s2)` は `s2 ∘ s1`（まず `s1` を適用し、次に `s2` を適用）を計算します。

```verum
mount core.types.poly_kinds.{
    k_type, k_arrow, k_var, kind_unify, subst_lookup,
};

// (α → *) ~ (* → β) ⇒ α ↦ *, β ↦ *
let lhs = k_arrow(k_var("α"), k_type());
let rhs = k_arrow(k_type(), k_var("β"));
match kind_unify(lhs, rhs) {
    Result.Ok(subst) => {
        let alpha = subst_lookup(&subst, "α");
        let beta = subst_lookup(&subst, "β");
        assert(alpha.is_some() && beta.is_some());
    },
    Result.Err(err) => panic(f"{err}"),
}
```

### 便利なヘルパー {#convenience-helpers}

```verum
public fn is_concrete(k: Kind) -> Bool;
public fn kind_arity(k: Kind) -> Int;
public fn apply_args(k: Kind, args: List<Kind>) -> Result<KindApplication, KindError>;
public fn free_vars(k: Kind) -> Set<Text>;
```

- `is_concrete` — すべての葉が `KType` / `KConstraint` であり、`KVar` がどこにもないこと。推論完了後の製品形状です。
- `kind_arity` — 右スパイン上の `KArrow` 段数。`Type` のアリティは 0、`Type → Type → Type` のアリティは 2 です。
- `apply_args` — 矢印スパインを通じて引数カインドのリストを連鎖単一化し、`Result.Ok(KindApplication { result, bindings })`、あるいは `Result.Err(KindError.OverApplication { .. })` や単一化エラーを返します。
- `free_vars` — `k` 内のすべての自由な `KVar` 名を重複除去した `Set<Text>` として収集します。

### 典型的な利用例 {#typical-consumers}

- **高カインドプロトコル**：`type Functor is protocol { type F<_>; … };` — `F<_>` 型パラメータはカインド `* → *` として推論されます。
- **型構成子に対するプロトコル階層**：たとえば、`Applicative<M<_>>` を拡張する `Monad<M<_>>` は両方の `M` がカインド `* → *` であることを要求します。
- **異種コンテナ**：`HList` / `HMap` は要素カインドリストをカインドレベルで符号化し、コンテナが要素上で写像する際、各要素カインドを `* → *` に対して単一化します。

## `core.types.qtt` — 量的型理論 {#core-types-qtt-quantitative-type-theory}

すべての束縛は*数量（quantity）* — 有界なアフィン回数 `AtMost { n }` で拡張されたリソース半環 `{0, 1, ω}`（消去／線形／無制限／最大 `n` 回）の元 — を持ちます。型システムはコンパイル時にこれらのカウントを強制し、*リソースリーク*（線形束縛が 0 回しか使われない）および*エイリアシング違反*（線形束縛が 2 回使われる）を防ぎます。

### API サーフェス {#surface-1}

```verum
public type Quantity is
    | Zero                            // 消去（コンパイル時のみ）
    | One                             // 実行時に厳密に 1 回
    | Many                            // 無制限の再利用
    | AtMost { public n: Int{>= 0} }; // アフィン（最大 n 回使用）

public const QTT_SATURATION: Int = 1 << 30;

public fn normalize_quantity(q: Quantity) -> Quantity;
public fn allows(q: Quantity, uses: Int{>= 0}) -> Bool;

// 逐次合成（`let` シーケンス全体での使用回数の和）。
public fn add_quantity(a: Quantity, b: Quantity) -> Quantity;

// 乗法的合成（λ 束縛子のもとでのスケーリング）。
public fn mul_quantity(a: Quantity, b: Quantity) -> Quantity;

// サブ数量順序：Zero ≤ One ≤ AtMost(n) ≤ Many（n >= 1 のとき）。
public fn is_sub(a: Quantity, b: Quantity) -> Bool;
public fn quantity_eq(a: Quantity, b: Quantity) -> Bool;
public fn top_quantity() -> Quantity;        // Many
public fn bottom_quantity() -> Quantity;     // Zero
```

代数構造：

| 演算 | 単位元 | 吸収元 | 備考 |
|------|--------|--------|------|
| `add_quantity` | `Zero` | `Many` | 逐次 `let` フロー（`QTT_SATURATION` で飽和） |
| `mul_quantity` | `One` | `Zero` / `Many` | λ 下でのスケーリング（`Many × Zero == Zero`） |
| `is_sub` | 反射的・反対称的・推移的 | — | 数量強制変換を駆動 |

`normalize_quantity` は `AtMost { n: 0 }` を `Zero` に、`m > QTT_SATURATION` となる `AtMost { n: m }` を `Many` に折り畳みます。一方で `AtMost { n: 1 }` は `One` と区別して保持します（`AtMost { n: 1 }` は 0 回使用を許容しますが、`One` は厳密に 1 回を要求するためです）。

`add_quantity` は逐次合成です：束縛が 2 つの逐次ステップを流れると、観測された使用量が合算されます。`mul_quantity` は束縛子の下でスケーリングします：仮引数が本体で `outer` 回使われ、束縛された値が数量 `inner` を持つ場合、呼び出し箇所あたりの実効使用量は `outer × inner` となります。どちらの演算も `QTT_SATURATION`（`1 << 30`）で `Many` へ飽和するため、`AtMost.n` 上の `Int{>= 0}` 篩がオーバーフローすることはありません。

### 使用量追跡 {#usage-tracking}

```verum
public type UsageCount is { public runtime: Int{>= 0} };
public type TrackedBinding is { public name: Text, public declared: Quantity };
public type UsageMap is { public counts: Map<Text, Int> };

public fn usage_empty() -> UsageMap;
public fn record_use(usage: &mut UsageMap, name: Text);
public fn usage_of(usage: &UsageMap, name: Text) -> Int;
public fn merge_sequential(a: &UsageMap, b: &UsageMap) -> UsageMap;
public fn merge_branches_max(a: &UsageMap, b: &UsageMap) -> UsageMap;

public type QttViolation is
    | OverUse  { public binding: Text, public observed: Int, public declared: Quantity }
    | UnderUse { public binding: Text, public declared: Quantity }
    | ErasedUsedAtRuntime { public binding: Text };

public fn check_binding(
    name: Text,
    declared: Quantity,
    observed: Int{>= 0},
) -> Maybe<QttViolation>;

public fn check_usage(
    bindings: List<TrackedBinding>,
    usage: &UsageMap,
) -> List<QttViolation>;
```

`Quantity`、`UsageCount`、`TrackedBinding`、および `QttViolation` は `PartialEq`、`Eq`、`Clone`、`Display`、および `Debug` を実装しています（`UsageCount` はさらに `Copy` も実装しています）。`UsageMap` はマップエントリの反復に標準順序がないため、意図的に `Eq` と `Display` を省略しています — カウントの検査には `usage_of` を使用してください。

- `merge_sequential` は逐次文（`stmt1; stmt2`）全体で使用量カウントを点ごとに合算します。
- `merge_branches_max` は代替制御フロー分岐（`if`/`else`、`match` アーム）間で点ごとの最大値をとります。
- `check_binding` は 1 つの束縛を観測カウントと照合し、`check_usage` はスコープ全体の `List<TrackedBinding>` を `UsageMap` と照合して、すべての違反を宣言順に返します。

`check_binding` はまず宣言された数量を正規化し、次に以下を適用します：

| 宣言値 | 観測値 | 判定 |
|---|---|---|
| `Zero` | `> 0` | `ErasedUsedAtRuntime` — 消去された束縛が実行時に到達した |
| `One` | `0` | `UnderUse` |
| `One` | `> 1` | `OverUse` |
| `AtMost { n }` | `> n` | `OverUse` |
| `Many` | 任意 | `None` |

`observed != 1` の場合の `One` は 2 つの異なる違反を生み出します：0 回使用は `UnderUse`、2 回以上は（観測カウントを保持する）`OverUse` となります。

### 典型的な利用例 {#typical-consumers-1}

- **ファイルハンドル、ソケット、チャネル** — 線形束縛により use-after-close、二重クローズ、およびクローズ漏れを防ぎます。
- **ワンショットチャネル**（`oneshot.Sender`）— `send` 操作が数量 `One` で送信側を消費します。
- **ケイパビリティトークン** — シークレット、セッションスコープの認可、暗号ノンス；`Zero` 数量により、証明専用トークンを検証後に消去可能にします。

QTT の上に構築される表層構文（`affine` および `linear` 型修飾子）については、[`language/linearity`](/ja/docs/language/linearity) を参照してください。

## `core.types.two_level` — 2LTT フェーズ分離 {#core-types-twolevel-2ltt-phase-separation}

Voevodsky および Annenkov–Capriotti–Kraus–Sattler グループは、宇宙（universe）を 2 つのレイヤーに層別化します：

- **Fibrant** — HoTT / 立体型理論（cubical type theory）をサポートします。UIP（同一性証明の一意性）は成り立ち**ません**。パスが第一級オブジェクトとなります。
- **Strict** — 同一性証明の一意性原理（UIP）を満たします。等価性は決定可能であり、パスの計算はありません。

標準ライブラリのこのインターフェースは `verum_types::two_level` をミラーリングしており、ツール群が宇宙レイヤーをモデル化して一方向の強制変換規則を強制できるようにします。

### API サーフェス {#surface-2}

```verum
public type Layer is
    | Fibrant                         // HoTT / cubical — UIP は不成立
    | Strict;                         // UIP 成立 — 決定可能な等価性

public fn layer_flows_to(lo: Layer, hi: Layer) -> Bool;    // Fib ≼ Strict
public fn layer_mix(a: Layer, b: Layer) -> Layer;          // strictness の伝播
public fn layer_mix_all(layers: List<Layer>) -> Layer;     // 単位元 Fibrant で畳み込み

public type StratifiedUniverse is {
    public layer: Layer,
    public level: Int{>= 0},
};

public fn stratified_fibrant(level: Int{>= 0}) -> StratifiedUniverse;
public fn stratified_strict(level: Int{>= 0}) -> StratifiedUniverse;

public fn universe_coerces_to(from: StratifiedUniverse,
                              to:   StratifiedUniverse) -> Bool;

public type LayerVerdict is
    | LayerOk
    | StrictInFibrant { public universe: StratifiedUniverse }
    | LevelMismatch { public from_level: Int, public to_level: Int };

public fn check_layer_flow(actual: StratifiedUniverse,
                           expected: StratifiedUniverse) -> LayerVerdict;
```

`Layer`、`StratifiedUniverse`、および `LayerVerdict` は `PartialEq`、`Eq`、`Clone`、`Display`、および `Debug` を実装しています。`Layer` はさらに `Copy` および `Ord` も実装しています（`layer_flows_to` に一致する `Layer.Fibrant < Layer.Strict`）。

### 2 つの不変条件 {#the-two-invariants}

1. **レイヤーフロー** — `Fibrant ≼ Strict`。Fibrant 宇宙は同じレベルの Strict 宇宙へ強制変換**できます**が、逆はできません。`universe_coerces_to` はこれを同一レベル要件付きで強制します（レイヤー境界をまたぐレベル変化は生じません）。
2. **Strictness の伝播（Strictness contagion）** — 直和／直積／Σ のいずれかの構成要素が `Strict` レイヤーを持つ場合、全体も `Strict` となります。`layer_mix` は可換であり、`Strict > Fibrant` 束における結び（join）を計算します。`layer_mix_all` は単位元 `Layer.Fibrant` を用いてレイヤーのリストを畳み込みます。

### 健全性ゲート {#soundness-gate}

`check_layer_flow(actual, expected)` は、実際の宇宙が `expected` の要求される場所に合法的に出現できる場合にのみ `LayerVerdict.LayerOk` を返します。2 つの失敗モードは別々に報告されるため、診断は「宇宙レベルの間違い」（`LevelMismatch`）と「fibrant 型が要求される箇所で strict 型を使おうとした」（`StrictInFibrant`）ことを区別できます。

### 典型的な利用例 {#typical-consumers-2}

- **篩型** — 篩述語は `Strict` レイヤーで評価されます（インデックス算術は停止し、UIP を満たします）。Fibrant の値は `universe_coerces_to` を通じて同一レベルの `Strict` コンテキストへ強制変換できる一方で、`check_layer_flow` が strict 専用の等価性が fibrant のパス計算へ逆流するのを防ぎます。
- **立体 HoTT 標準ライブラリ**（`core.math.hott`、`core.math.cubical`）— パス型、`transport`、`hcomp`、`Glue` は `Fibrant` に属します。fibrant 定義の中に `Strict` 型を混入させると `StrictInFibrant` として捕捉されます。
- **メタプログラミングフェーズ** — ステージングされた `@meta` の簡約は `Strict`（決定可能なコンパイル時等価性）で動作し、fibrant の実行時コードやパス多相コードから明確に分離されます。

## 3 つの要素の相互作用 {#how-these-three-interact}

3 つの語彙は意図的に直交しています：

| | カインド（Kind） | 数量（Quantity） | レイヤー（Layer） |
|-|------------------|------------------|-------------------|
| パラメータ化の対象 | 型構成子 | 束縛 | 宇宙 |
| 例 | `*`、`* → *`、`Constraint` | `0`、`1`、`ω`、`AtMost n` | `Fibrant`、`Strict` |
| 検査フェーズ | 型推論 | 使用量走査 | 宇宙フロー検査 |

1 つの束縛がこれら 3 つの注釈をすべて同時に持つことができます。たとえば、fibrant 宇宙内の篩型付き関数で使用される線形ファイルハンドルは以下を持ちます：

- カインド `*`（その型は通常の値レベルの型である）。
- 数量 `One`（ハンドルは厳密に 1 回使われる — 書き込み後にクローズ）。
- レイヤー `Fibrant`（外側の関数の宇宙がモジュールのホモトピー構造に関与している）。

3 つの検査は独立しており可換です — コンパイラはまずカインド推論（型が整形式かを決定します）を実行し、次に QTT 使用量解析、次にレイヤーフローを実行します。どのフェーズでのエラーも個別の診断として報告されます。

## いつここを参照すべきか {#when-to-reach-here}

アプリケーションコードから参照することはほとんどありません。以下を必要とするライブラリがこれらのモジュールを取り込みます：

- **`Type` 以外のカインドに対する高カインドプロトコルディスパッチ** — 例：コンテナカインド上で抽象化されたジェネリックな `Traversable`。
- **`affine` 型を超えた線形リソース追跡** — 例：状態ごとに厳密に 1 つのメッセージを送信しなければならないセッション型付きプロトコル。
- **コンパイル時の値が fibrant 型とは異なる宇宙レイヤーを持つステージング計算** — 例：コンパイル時表現が `Strict` に属し、実行時インターフェースがレイヤーフローによって分離されたコンパイル済み正規表現。

それ以外の利用者は 1 つ上のレイヤーである `core.base.*` に留まります。

## 関連項目 {#see-also}

- [`language/dependent-types`](/ja/docs/language/dependent-types) — Σ 型、Π 型、パス型がこれらのプリミティブとどう組み合わさるか。
- [`language/linearity`](/ja/docs/language/linearity) — `core.types.qtt` を消費する表層構文。
- [`verification/cubical-hott`](/ja/docs/verification/cubical-hott) — fibrant レイヤーの証明 DSL。
- [`language/meta/overview`](/ja/docs/language/meta/overview) — ステージング／二段階メタプログラミング。
