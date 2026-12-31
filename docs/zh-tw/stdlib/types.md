---
sidebar_position: 46
title: "core.types — 進階型別系統原語"
description: "多型種類、定量型別理論（QTT）與雙層型別理論（2LTT）—— 驗證層與高階種類程式庫所建構於上的研究級詞彙。"
status: partial
status_detail: "core-tests/types/poly_kinds 在直譯器下為完整狀態；core-tests/types/qtt 與 core-tests/types/two_level 在 QTT 與 2LTT 資料介面上具備 partial 直譯器涵蓋率；原生 AOT 對等性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/types"
canonicalSha256: "b463d3c505de41b8"
slug: "/zh-tw/docs/stdlib/types"
---

# `core.types` — 進階型別系統原語 {#core-types-advanced-type-system-primitives}

此模組是編譯器進階型別系統機制的使用者端公開介面，暴露三個正交的詞彙體系：

| 子模組 | 理論 | 主要文獻 |
|-----------|--------|------------------|
| `core.types.poly_kinds` | 多型種類（Polymorphic kinds）與種類合一化 | Weirich, Hsu, Eisenberg. *System FC with Explicit Kind Equality*. ICFP 2013. |
| `core.types.qtt` | 定量型別理論（資源感知） | Atkey. *Syntax and Semantics of Quantitative Type Theory*. LICS 2018. |
| `core.types.two_level` | 雙層型別理論（階段分離） | Annenkov, Capriotti, Kraus, Sattler. *Two-Level Type Theory and Applications*. MSCS 2023. |

`core.types` 亦在頂層重新匯出這三個子模組中精選的核心型別與函式（因此 `mount core.types.{Kind, Quantity, Layer};` 可直接使用），同時提供編譯器注入的精簡原語別名（`U8`、`I32`、`F64` 等）。

大多數應用程式程式碼不會直接接觸這些模組 —— 它們是形式驗證擴充套件、資源感知程式庫與分階段求值巨集作者所使用的詞彙。一般開發者只需停留在上一層的 `core.base.*`，該處的 `Maybe`、`Result`、`List`、`Iterator`、`Heap` 與 `Shared` 已提供完整且符合人體工學的介面。

## 選擇型別理論子模組 {#choosing-a-type-theory-submodule}

| 需求 | 使用項目 | 主要介面 |
| --- | --- | --- |
| 高階種類協定推論與種類合一化（`*`、`* → *`、`Constraint`） | `core.types.poly_kinds` | `Kind`、`KindSubst`、`kind_unify`、`apply_args`、`free_vars` |
| 編譯時期資源多重性、線性洩漏與別名檢查 | `core.types.qtt` | `Quantity`、`UsageMap`、`merge_sequential`、`check_binding`、`check_usage` |
| 立方／HoTT 纖維型別與嚴格 UIP／`@meta` 階段之間的階段分離 | `core.types.two_level` | `Layer`、`StratifiedUniverse`、`layer_mix`、`universe_coerces_to`、`check_layer_flow` |
| 日常應用程式資料結構與所有權 | [`core.base`](/zh-tw/docs/stdlib/base) | `Maybe`、`Result`、`Heap`、`Shared`、`Iterator` |
| 經核心驗證的證明憑證與立方 HoTT 建構 | [`core.proof`](/zh-tw/docs/stdlib/proof)、[`core.math`](/zh-tw/docs/stdlib/math) | `ProofCertificate`、`core.math.hott`、`core.math.cubical` |

## 快速入門 {#quick-start}

直接使用 `core.types.qtt` 檢查資源多重性（multiplicity）規則：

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

## 與編譯器的關係 {#relationship-to-the-compiler}

`core.types.*` 中的每個子模組皆是對應 `verum_types` 編譯器模組的**原始碼層級鏡像**，兩者維持 API 平行，讓使用者空間工具（巨集程式庫、具型別 DSL、證明鷹架）能使用與編譯器所強制執行完全相同的代數結構進行推理：

```text
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.poly_kinds   │      │  verum_types             │
│  (Kind ADT, unifier)     │─────▶│  ::poly_kinds            │
│                          │      │  （型別檢查期間的        │
│                          │      │   種類推論）             │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.qtt          │      │  verum_types             │
│  (Quantity, UsageMap,    │─────▶│  ::qtt_usage             │
│   check_usage, violation)│      │  ::qtt_walker            │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.two_level    │      │  verum_types             │
│  (Layer, Stratified      │─────▶│  ::two_level             │
│   Universe, flow rules)  │      │  （分階段分離）          │
└──────────────────────────┘      └──────────────────────────┘
```

## `core.types.poly_kinds` — 多型種類 {#core-types-polykinds-polymorphic-kinds}

種類層級的 Hindley-Milner：種類變數、三個種類建構子（`Type`、`Constraint`、`→`），以及帶有出現檢查（occurs-check）的 Robinson 一階種類合一化。此模組鏡像 `verum_types::poly_kinds`，後者負責為使用者宣告的泛型型別、協定與高階種類參數推論種類。

### 公開介面 {#surface}

```verum
public type affine Kind is
    | KType                                                                   // *
    | KConstraint                                                             // 協定約束種類
    | KArrow { public domain: Shared<Kind>, public codomain: Shared<Kind> }   // K₁ → K₂
    | KVar { public name: Text };                                             // κ，可量化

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

`Kind` 實作了 `Clone`、`PartialEq`、`Eq`、`Display` 與 `Debug`。
`KindError` 實作了 `PartialEq`、`Eq`、`Display` 與 `Debug`。

### 合一化 {#unification}

此模組提供完整的 Robinson 風格一階合一化器，回傳 `Result<KindSubst, KindError>` — 成功時回傳 `Result.Ok(subst)`，攜帶使 `a ≡ b` 成立的最一般代換；失敗時則回傳結構化的 `KindError`（`Mismatch` 或 `OccursCheck`）：

```verum
public fn kind_unify(a: Kind, b: Kind) -> Result<KindSubst, KindError>;
public fn kind_apply(s: &KindSubst, k: Kind) -> Kind;
public fn kind_compose(s1: &KindSubst, s2: &KindSubst) -> KindSubst;
public fn kind_occurs(k: Kind, var_name: Text) -> Bool;
```

出現檢查（occurs-check）會排除如 `α ~ * → α` 這類會展開成無窮種類的循環。`kind_apply` 會走訪種類並代換所有出現在 `s` 中的 `KVar`（一旦代換處於正規形式即具備冪等性），而 `kind_compose(s1, s2)` 則計算 `s2 ∘ s1`（先套用 `s1`，再套用 `s2`）。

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

### 便利輔助函式 {#convenience-helpers}

```verum
public fn is_concrete(k: Kind) -> Bool;
public fn kind_arity(k: Kind) -> Int;
public fn apply_args(k: Kind, args: List<Kind>) -> Result<KindApplication, KindError>;
public fn free_vars(k: Kind) -> Set<Text>;
```

- `is_concrete` — 每個葉節點皆為 `KType` / `KConstraint`；任何位置皆無 `KVar`。即推論完成後的正式產出形態。
- `kind_arity` — 計算右側主幹（right spine）上 `KArrow` 的層數。`Type` 的元數為 0；`Type → Type → Type` 的元數為 2。
- `apply_args` — 沿著箭頭主幹串聯合一化一組引數種類，回傳 `Result.Ok(KindApplication { result, bindings })` 或 `Result.Err(KindError.OverApplication { .. })` / 合一化錯誤。
- `free_vars` — 收集 `k` 中所有自由 `KVar` 名稱並去除重複，形成 `Set<Text>`。

### 典型使用情境 {#typical-consumers}

- **高階種類協定**：`type Functor is protocol { type F<_>; … };`
  — 型別參數 `F<_>` 會被推論為種類 `* → *`。
- **型別建構子上的協定階層**：例如 `Monad<M<_>>` 延伸自 `Applicative<M<_>>`，要求兩者的 `M` 皆具備 `* → *` 種類。
- **異質容器**：`HList` / `HMap` 在種類層級編碼其元素種類清單，並在容器對其元素進行映射時，將每個元素的種類與 `* → *` 進行合一化。

## `core.types.qtt` — 定量型別理論 {#core-types-qtt-quantitative-type-theory}

每個繫結（binding）皆帶有一個*數量（quantity）* — 屬於資源半環 `{0, 1, ω}` 並以有界仿射計數 `AtMost { n }` 擴充的元素（分別代表已抹除／線性／無限制／至多 `n` 次）。型別系統會在編譯時期強制執行這些計數，以防止*資源洩漏*（線性繫結使用了零次）與*別名違規*（線性繫結使用了兩次）。

### 公開介面 {#surface-1}

```verum
public type Quantity is
    | Zero                            // 已抹除（僅限編譯時期）
    | One                             // 執行時期恰一次
    | Many                            // 無限制重用
    | AtMost { public n: Int{>= 0} }; // 仿射（至多 n 次使用）

public const QTT_SATURATION: Int = 1 << 30;

public fn normalize_quantity(q: Quantity) -> Quantity;
public fn allows(q: Quantity, uses: Int{>= 0}) -> Bool;

// 循序組合（跨越 `let` 序列化時的使用次數總和）。
public fn add_quantity(a: Quantity, b: Quantity) -> Quantity;

// 乘法組合（在 λ-繫結器下的縮放）。
public fn mul_quantity(a: Quantity, b: Quantity) -> Quantity;

// 子數量偏序：Zero ≤ One ≤ AtMost(n) ≤ Many（其中 n >= 1）。
public fn is_sub(a: Quantity, b: Quantity) -> Bool;
public fn quantity_eq(a: Quantity, b: Quantity) -> Bool;
public fn top_quantity() -> Quantity;        // Many
public fn bottom_quantity() -> Quantity;     // Zero
```

此代數結構：

| 運算 | 單位元素 | 吸收元素 | 備註 |
|-----------|----------|-----------|------|
| `add_quantity` | `Zero` | `Many` | 循序 `let`-資料流（在 `QTT_SATURATION` 處飽和） |
| `mul_quantity` | `One` | `Zero` / `Many` | λ 下的縮放（`Many × Zero == Zero`） |
| `is_sub` | 自反、反對稱、遞移 | — | 驅動數量強制轉型 |

`normalize_quantity` 會將 `AtMost { n: 0 }` 收斂為 `Zero`，並將 `m > QTT_SATURATION` 的 `AtMost { n: m }` 收斂為 `Many`，同時保留 `AtMost { n: 1 }` 與 `One` 的區別（因為 `AtMost { n: 1 }` 允許使用零次，而 `One` 要求恰使用一次）。

`add_quantity` 為循序組合：當一個繫結依序流經兩個步驟時，觀察到的使用量會相加。`mul_quantity` 則在繫結器下進行縮放：若某個參數在函式主體中使用了 `outer` 次，而繫結值本身帶有的數量為 `inner`，則每次呼叫點的等效使用量即為 `outer × inner`。這兩種運算都會在 `QTT_SATURATION`（`1 << 30`）處飽和為 `Many`，以確保 `AtMost.n` 上的 `Int{>= 0}` 精化約束永遠不會溢位。

### 使用量追蹤 {#usage-tracking}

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

`Quantity`、`UsageCount`、`TrackedBinding` 與 `QttViolation` 實作了 `PartialEq`、`Eq`、`Clone`、`Display` 與 `Debug`（`UsageCount` 亦實作 `Copy`）。`UsageMap` 刻意省略 `Eq` 與 `Display`，因為映射表項目的疊代順序並不具標準順序 — 請透過 `usage_of` 檢視計數。

- `merge_sequential` 會逐點加總跨越循序陳述式（`stmt1; stmt2`）的使用計數。
- `merge_branches_max` 會取跨越替代控制流分支（`if`/`else`、`match` 分支）的逐點最大值。
- `check_binding` 針對觀察到的計數檢查單一繫結；`check_usage` 則針對 `UsageMap` 檢查整個作用域的 `List<TrackedBinding>`，並依宣告順序回傳所有違規項目。

`check_binding` 會先正規化所宣告的數量，接著套用下列規則：

| 宣告數量 | 觀察次數 | 判定結果 |
|---|---|---|
| `Zero` | `> 0` | `ErasedUsedAtRuntime` — 已抹除的繫結觸及了執行時期 |
| `One` | `0` | `UnderUse` |
| `One` | `> 1` | `OverUse` |
| `AtMost { n }` | `> n` | `OverUse` |
| `Many` | 任意值 | `None` |

`One` 若遇到 `observed != 1` 會產生兩種截然不同的違規：零次使用產生 `UnderUse`，兩次或以上則產生 `OverUse`（攜帶觀察到的計數）。

### 典型使用情境 {#typical-consumers-1}

- **檔案控制代碼、Socket、通道** — 線性繫結可防止關閉後使用（use-after-close）、重複關閉與未關閉洩漏。
- **一次性通道**（`oneshot.Sender`） — `send` 操作會以 `One` 數量消耗發送端。
- **權能權杖** — 機密資料、作用域限定的工作階段授權、密碼學隨機數（nonce）；`Zero` 數量使僅供證明使用的權杖能在驗證後被抹除。

建構於 QTT 之上的表層語法（`affine` 與 `linear` 型別修飾詞）請參閱 [`language/linearity`](/zh-tw/docs/language/linearity)。

## `core.types.two_level` — 2LTT 階段分離 {#core-types-twolevel-2ltt-phase-separation}

Voevodsky 與 Annenkov–Capriotti–Kraus–Sattler 研究團隊將宇宙分層為兩個層級：

- **Fibrant（纖維層）** — 支援 HoTT / 立方型別理論；UIP（識別證明唯一性）*不*成立；路徑是一等物件。
- **Strict（嚴格層）** — 滿足識別證明唯一性（UIP）原則；相等性可判定；沒有路徑計算。

標準程式庫介面鏡像 `verum_types::two_level`，讓工具能夠對宇宙層級建模並強制執行單向強制轉型規則。

### 公開介面 {#surface-2}

```verum
public type Layer is
    | Fibrant                         // HoTT / 立方 — UIP 不成立
    | Strict;                         // UIP 成立 — 可判定相等性

public fn layer_flows_to(lo: Layer, hi: Layer) -> Bool;    // Fib ≼ Strict
public fn layer_mix(a: Layer, b: Layer) -> Layer;          // 嚴格性傳染
public fn layer_mix_all(layers: List<Layer>) -> Layer;     // 以 Fibrant 為單位元素進行摺疊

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

`Layer`、`StratifiedUniverse` 與 `LayerVerdict` 實作了 `PartialEq`、`Eq`、`Clone`、`Display` 與 `Debug`。`Layer` 亦實作了 `Copy` 與 `Ord`（`Layer.Fibrant < Layer.Strict`，與 `layer_flows_to` 一致）。

### 兩個不變量 {#the-two-invariants}

1. **層級流向** — `Fibrant ≼ Strict`。在同一層級（level）下，纖維宇宙可以強制轉型*進入*嚴格宇宙，但反之則不行。`universe_coerces_to` 搭配等層級要求來強制執行此規則（跨越層級邊界時不會改變宇宙階級）。
2. **嚴格性傳染** — 若和型別／積型別／Σ 型別的任何組成部分帶有 `Strict` 層級，則整體皆帶有 `Strict`。`layer_mix` 具備交換律，並在 `Strict > Fibrant` 晶格中計算上界（join）；`layer_mix_all` 則以 `Layer.Fibrant` 為單位元素摺疊層級清單。

### 可靠性閘門 {#soundness-gate}

`check_layer_flow(actual, expected)` 僅在實際宇宙可以合法地出現於預期需要 `expected` 的位置時，才會回傳 `LayerVerdict.LayerOk`。兩種失敗模式會分別呈現，使診斷訊息能明確區分「宇宙階級錯誤」（`LevelMismatch`）與「試圖在需要纖維型別之處使用嚴格型別」（`StrictInFibrant`）。

### 典型使用情境 {#typical-consumers-2}

- **精化型別** — 精化述詞於 `Strict` 層中求值（索引算術保證終止並遵守 UIP）。纖維值可在同一階級下透過 `universe_coerces_to` 強制轉型至 `Strict` 上下文，而 `check_layer_flow` 則可防止僅限嚴格層的相等性洩漏回纖維路徑計算中。
- **立方 HoTT 標準程式庫**（`core.math.hott`、`core.math.cubical`） — 路徑型別、`transport`、`hcomp` 與 `Glue` 位於 `Fibrant`；將 `Strict` 型別混入纖維定義會被攔截為 `StrictInFibrant`。
- **後設程式設計階段** — 分階段 `@meta` 化簡在 `Strict` 中運作（可判定的編譯時期相等性），與纖維執行時期程式碼或路徑多型程式碼清楚分離。

## 這三者如何互動 {#how-these-three-interact}

這三個詞彙體系在設計上是刻意保持正交的：

| | Kind（種類） | Quantity（數量） | Layer（層級） |
|-|------|----------|-------|
| 所參數化的對象 | 型別建構子 | 繫結 | 宇宙 |
| 範例 | `*`、`* → *`、`Constraint` | `0`、`1`、`ω`、`AtMost n` | `Fibrant`、`Strict` |
| 檢查時機 | 型別推論 | 使用量走訪 | 宇宙流向檢查 |

一個繫結可以同時攜帶這三種標註。例如，一個在纖維宇宙的精化型別函式中使用的線性檔案控制代碼具有：

- 種類 `*`（該型別是一般的值層級型別）。
- 數量 `One`（該控制代碼恰被使用一次 — 寫入後關閉）。
- 層級 `Fibrant`（外圍函式的宇宙參與了該模組的同倫結構）。

這三項檢查彼此獨立且可交換順序 — 編譯器會先執行種類推論（決定型別是否良構），接著進行 QTT 使用量分析，最後進行層級流向檢查。任一階段的錯誤都會作為獨立的診斷訊息回報。

## 何時需要用到這裡 {#when-to-reach-here}

在應用程式程式碼中幾乎不會用到。只有當程式庫需要下列功能時才會引入這些模組：

- **針對非 `Type` 種類的高階種類協定派送** — 例如抽象於容器種類之上的泛型 `Traversable`。
- **超越 `affine` 型別的線性資源追蹤** — 例如工作階段型別（session-typed）協定，要求每個狀態必須恰傳送一則訊息。
- **分階段計算**，其中編譯時期值與纖維型別具有不同的宇宙層級 — 例如已編譯的正規表示式，其編譯時期表示法位於 `Strict`，而執行時期介面則透過層級流向加以隔離。

一般情況下，請停留在上一層的 `core.base.*`。

## 延伸閱讀 {#see-also}

- [`language/dependent-types`](/zh-tw/docs/language/dependent-types) — Σ、Π 與路徑型別如何與這些原語組合。
- [`language/linearity`](/zh-tw/docs/language/linearity) — 使用 `core.types.qtt` 的表層語法。
- [`verification/cubical-hott`](/zh-tw/docs/verification/cubical-hott) — 纖維層證明 DSL。
- [`language/meta/overview`](/zh-tw/docs/language/meta/overview) — 分階段／雙層後設程式設計。
