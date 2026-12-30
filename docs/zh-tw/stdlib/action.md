---
sidebar_position: 25
title: "core.action — DC 端 Diakrisis 施行"
description: "AC/OC 對偶中的依賴中心（Dependency-Centric）半部：ε-原語、闡述、施行、規範正準化、Kleisli 單子、有界互動證明（ludics）與一致性監控。"
status: partial
status_detail: "core.action 的全部 9 個子模組（primitives、articulation、enactments、gauge、verify、effects、ludics、ludics_lazy 與七個單子測試套件：candidates、exception、nondeterm、probability、pure、quantum、writer）皆已通過直譯器一致性測試；gauge 與 verify 亦具備原生 LLVM 驗證證據。monads/io 與 monads/reader_state 仍受阻於函式指標效應約束。"
slug: "/zh-tw/docs/stdlib/action"
locale: "zh-tw"
canonicalId: "stdlib/action"
canonicalSha256: "bd9f2b03483f3c60"
---

# `core.action` — DC 端的 Diakrisis 施行 {#core-action-the-dc-side-diakrisis-enactments}

`core.action` 是 Verum AC/OC 對偶中的**依賴中心（Dependency-Centric, DC）**半部。[`core.math`](./math.md) 定義的是「物件」——闡述（articulation）、定理與數學結構——而 `core.action` 定義的則是「動作」：關於究竟施行了哪些 ε-原語的操作記錄、施行如何在規範（gauge）意義下進行組合與正準化、Kleisli 單子家族如何分類並行一致性，以及有界互動證明（ludics）互動如何判定正交性。

- **Ring 層級：** 位於 `core/rings.toml` 中的 Ring 3（`runtime`）。
- **掛載路徑：** `core.action`（子模組包含 `primitives`、`articulation`、`enactments`、`gauge`、`verify`、`effects`、`ludics`、`ludics_lazy` 與 `monads`）。
- **何時選擇 `core.action` 與替代方案：** 使用 `core.action` 來處理操作性施行記錄、規範等價性、ε-原語稽核、Kleisli 單子定律模型與 ludics 切消（cut-elimination）。若需要應用程式依賴注入請使用 [`core.context`](./context.md)；若需要日常容器與錯誤處理請使用 [`core.base`](./base.md) 中的 `List`、`Maybe` 與 `Result`。

AC/OC 對偶的這兩個半部透過 Diakrisis 定理 108.T（AC/OC Morita 對偶）相連結：每一個 `Articulation` α 都有一個正準語法自我施行 `epsilon(α)`，而每一個 `Enactment` 都攜帶一個透過 `alpha_of(e)` 復原的唯一 `Articulation`。`α ⊣ ε` 的單位恆等式（unit identity）直接成立，而餘單位恆等式（counit identity）則透過 `core.action.gauge` 在規範正準化（gauge canonicalisation）的意義下獲得見證。

關於概念背景，請參閱[驗證 → actic-dual](../verification/actic-dual.md)。

## 選擇 `core.action` 子模組 {#choosing-an-action-submodule}

| 目標 | 建議從以下開始 | 關鍵型別與進入點 |
|---|---|---|
| 記錄 ε-原語、組合施行並驗證規範一致性 | `primitives`、`articulation`、`enactments`、`gauge`、`verify` | `Primitive`、`Articulation`、`Enactment`、`canonicalise`、`gauge_equivalent`、`CoherenceMonitor`、`ConsistencyReport` |
| 分類效應交換性與 Kleisli 單子定律 | `effects`、`monads` | `EffectMonad`、`StrongMonad`、`Commutative`、`EffectKind`、具體 `Pure`/`Reader`/`Writer`/`State`/`Io` 模型 |
| 檢查 Girard 風格的有界 ludics 正交性與切消（cut-elimination） | `ludics`、`ludics_lazy` | `Locus`、`Design`、`LazyDesign`、`bounded_cut_elim`、`OrthogonalityVerdict` |
| 日常應用程式依賴注入或錯誤處理（非 Diakrisis 記錄） | [`core.context`](./context.md) / [`core.base`](./base.md) | `using [...]` / `provide`、`Maybe<T>`、`Result<T, E>` |

## 模組概覽 {#module-overview}

| 子模組 | 角色 |
| --- | --- |
| `core.action.primitives` | 八個 ε-原語（`Primitive`）、正準文字標籤與六個分類述詞 |
| `core.action.articulation` | `Articulation` 記錄、原始 Actic 建構子、結構相等性與格式化 |
| `core.action.enactments` | `Enactment` 組合（`compose`、`enact_then`、`enact_par`）、活化模態、自我生成（autopoiesis）與 `α ⊣ ε` 伴隨運算子 |
| `core.action.gauge` | 規範正準化（`canonicalise`）、等價性測試（`gauge_equivalent`）與冪等性述詞 |
| `core.action.verify` | 稽核裁決（`AuditVerdict`）、批次 `gauge_consistency` 與串流式 `CoherenceMonitor` |
| `core.action.effects` | Kleisli 單子協定（`EffectMonad`、`StrongMonad`、`Commutative`）、`EffectKind`、`EffectEpsilon` 與交換律定理 |
| `core.action.ludics` | Girard 風格的 ludics 協定（`Locus`、`Design`、`Dessein`）、有界切消閘道與正交性定理 |
| `core.action.ludics_lazy` | 餘歸納（coinductive）`LazyDesign`、`CUT_ELIM_DEFAULT_DEPTH`、`bounded_cut_elim` 與三值 `OrthogonalityVerdict` |
| `core.action.monads` | 具體強單子（`Pure`、`Reader`、`Writer`、`State`、`Probability`、`Quantum`、`Exception`、`Nondeterm`、`Io`）及其一階定律模型 |

## 快速入門 {#quick-start}

```verum
mount core.action.primitives.{Primitive};
mount core.action.articulation.{articulation_new};
mount core.action.enactments.{
    alpha_epsilon_alpha_roundtrip,
    compose,
    epsilon,
    is_adjoint,
    primitive_enact,
};
mount core.action.gauge.{canonicalise, gauge_equivalent};
mount core.action.verify.{monitor_is_coherent, monitor_new, monitor_observe, monitor_report};

fn main() {
    // 1. 見證 α ⊣ ε 伴隨來回轉換
    let alpha = articulation_new("lurie_htt", "HTT 6.2.2.7", "descent");
    let self_enacted = epsilon(alpha.clone());
    assert(is_adjoint(alpha.clone(), self_enacted));
    assert(alpha_epsilon_alpha_roundtrip(alpha));

    // 2. 組合原語施行並正準化連續的觀察步驟
    let obs_twice = compose(
        primitive_enact(Primitive.EpsilonObserve),
        primitive_enact(Primitive.EpsilonObserve),
    );
    let obs_once = primitive_enact(Primitive.EpsilonObserve);
    assert(gauge_equivalent(obs_twice.clone(), obs_once.clone()));
    assert_eq(canonicalise(obs_twice.clone()).step_count(), 1);

    // 3. 跨施行串流追蹤規範一致性
    let mut mon = monitor_new(Primitive.EpsilonObserve);
    assert(monitor_observe(&mut mon, obs_twice));
    assert(monitor_observe(&mut mon, obs_once));
    assert(monitor_is_coherent(&mon));
    assert_eq(monitor_report(&mon).consistent_count, 2);
}
```

## 1. 原語與闡述 {#1-primitives-and-articulations}

### `core.action.primitives` {#core-action-primitives}

DC 端辨識八個 ε-原語——七個正準 Diakrisis Actic 原語，加上用於本體分類任務（包含檢查、實例檢查與分類學走訪）的 `EpsilonClassify`。每個變體皆帶有 `Epsilon` 前綴，且必須在窮舉式 `match` 中加以處理：

```verum
@derive(Clone)
public type Primitive is
    EpsilonMath
  | EpsilonCompute
  | EpsilonObserve
  | EpsilonProve
  | EpsilonDecide
  | EpsilonTranslate
  | EpsilonConstruct
  | EpsilonClassify;
```

`Primitive` 實作 `Clone`、`Copy`、`PartialEq`、`Eq`、`Display`（呈現來自 `primitive_as_text` 的正準 ε-標籤）與 `Debug`（呈現變體名稱）。

| 變體 | `primitive_as_text` | 回傳 `true` 的分類述詞 | 角色 |
| --- | --- | --- | --- |
| `Primitive.EpsilonMath` | `"ε_math"` | `is_constructive` | 闡述一個數學命題 |
| `Primitive.EpsilonCompute` | `"ε_compute"` | `is_constructive` | 執行運算 |
| `Primitive.EpsilonObserve` | `"ε_observe"` | `is_observational` | 記錄觀察結果 |
| `Primitive.EpsilonProve` | `"ε_prove"` | `is_proof_producing` | 建構證明 |
| `Primitive.EpsilonDecide` | `"ε_decide"` | `is_decision_point` | 執行演算法決策 |
| `Primitive.EpsilonTranslate` | `"ε_translate"` | `is_translation` | 在表示法之間進行映射 |
| `Primitive.EpsilonConstruct` | `"ε_construct"` | `is_constructive` | 建立明確見證 |
| `Primitive.EpsilonClassify` | `"ε_classify"` | `is_classification` | 在本體或分類學中進行分類 |

| 函式 | 簽章 | 行為 |
| --- | --- | --- |
| `primitive_as_text` | `fn(e: Primitive) -> Text` | 正準 Unicode ε-標籤（`"ε_math"`、`"ε_compute"`、…） |
| `is_observational` | `fn(e: Primitive) -> Bool` | 僅對 `EpsilonObserve` 回傳 `true` |
| `is_constructive` | `fn(e: Primitive) -> Bool` | 對 `EpsilonConstruct`、`EpsilonMath` 與 `EpsilonCompute` 回傳 `true` |
| `is_proof_producing` | `fn(e: Primitive) -> Bool` | 僅對 `EpsilonProve` 回傳 `true` |
| `is_decision_point` | `fn(e: Primitive) -> Bool` | 僅對 `EpsilonDecide` 回傳 `true` |
| `is_translation` | `fn(e: Primitive) -> Bool` | 僅對 `EpsilonTranslate` 回傳 `true` |
| `is_classification` | `fn(e: Primitive) -> Bool` | 僅對 `EpsilonClassify` 回傳 `true` |
| `primitive_eq` | `fn(a: Primitive, b: Primitive) -> Bool` | 透過正準 ε-標籤比較判定相等性 |

CLI 稽核閘道 `verum audit --epsilon` 會列舉每個依原語分組的 `@enact(epsilon = ...)` 標記——即 DC 端對應於 `--framework-axioms` 的對等工具。

### `core.action.articulation` {#core-action-articulation}

`Articulation` 是框架公理或 Actic 原語的執行期語法投射，將框架名稱、引文（citation）與譜系（lineage）配對在一起。它實作 `Clone`、`PartialEq`、`Eq`、`Hash`、`Display`（呈現 `"<framework>:<lineage>"`）與 `Debug`。

```verum
@derive(Clone)
public type Articulation is {
    public framework: Text,
    public citation:  Text,
    public lineage:   Text,
};
```

| 函式 | 簽章 | 行為 |
| --- | --- | --- |
| `articulation_new` | `fn(framework: Text, citation: Text, lineage: Text) -> Articulation` | 直接建構一個闡述 |
| `raw_actic_articulation` | `fn() -> Articulation` | 用於裸施行的中性 Actic 闡述（`framework: "actic.raw"`、`lineage: "actic.raw"`） |
| `primitive_articulation` | `fn(p: Primitive) -> Articulation` | 原始 Actic 闡述，其 `lineage` 為 `primitive_as_text(p)` |
| `articulation_eq` | `fn(a: Articulation, b: Articulation) -> Bool` | 跨 `framework`、`citation` 與 `lineage` 的逐欄位結構相等性 |
| `articulation_as_text` | `fn(a: Articulation) -> Text` | 呈現 `"<framework>:<lineage>"` |
| `is_raw_actic` | `fn(a: Articulation) -> Bool` | 若且唯若 `a.framework == "actic.raw"` 時回傳 `true` |

## 2. 施行與 α ⊣ ε 伴隨 {#2-enactments-and-the-α-ε-adjunction}

`core.action.enactments` 定義了 `Enactment`、其組合與活化運算子、自我生成閉包（autopoietic closure）以及 `α ⊣ ε` 伴隨見證。`Enactment` 實作 `Clone`、`PartialEq`、`Eq`、`Display` 與 `Debug`。

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### `Enactment` 上的方法 {#methods-on-enactment}

| 方法 | 簽章 | 行為 |
| --- | --- | --- |
| `step_count` | `fn(&self) -> Int` | `steps` 中所記錄的原語數量 |
| `step` | `fn(&self, index: Int) -> Maybe<Primitive>` | 以零為起始索引的原語存取子；超出範圍時回傳 `Maybe.None` |
| `activation_rank` | `fn(&self) -> Int` | 目前的活化等級（activation rank） |

### 建構子、組合、活化與伴隨 {#constructors-composition-activation-and-adjunction}

| 項目 | 簽章 | 語意 |
| --- | --- | --- |
| `primitive_enact` | `fn(e: Primitive) -> Enactment` | 等級為 `0` 的單步施行，攜帶 `primitive_articulation(e)` |
| `identity_enact` | `fn() -> Enactment` | 空施行（`name: "id_ε"`、等級 `0`、`raw_actic_articulation()`） |
| `compose` | `fn(a: Enactment, b: Enactment) -> Enactment` | 循序組合（`"a ∘ b"`）：串接 `steps`、取 `activation_rank` 的 `max`，並依下方的吸收規則解析 `articulation` |
| `enact_then` | `fn(a: Enactment, b: Enactment) -> Enactment` | `compose` 的 Diakrisis 拼寫別名 |
| `enact_par` | `fn(a: Enactment, b: Enactment) -> Enactment` | 平行組合（`"a ∥ b"`）：目前將步驟、等級與闡述委派給 `compose`，同時在 `name` 中保留平行語意意圖 |
| `activation` | `fn(e: Enactment) -> Enactment` | 將 `activation_rank` 遞增 `1` |
| `activate` | `fn(e: Enactment) -> Enactment` | `activation` 的別名 |
| `activation_iterate` | `fn(e: Enactment, k: Int) -> Enactment` | 將 `activation_rank` 加上 `k`；當 `k <= 0` 時原封不動回傳 `e.clone()` |
| `activate_n` | `fn(e: Enactment, n: Int) -> Enactment` | `activation_iterate` 的別名 |
| `AUTOPOIETIC_THRESHOLD` | `public let AUTOPOIETIC_THRESHOLD: Int = 64` | 自我生成閉包所需的最低 `activation_rank` |
| `is_autopoietic` | `fn(e: Enactment) -> Bool` | 若且唯若 `e.activation_rank >= AUTOPOIETIC_THRESHOLD` 時為 `true` |
| `autopoiesis` | `fn(e: Enactment) -> Enactment` | 當 `is_autopoietic(e)` 成立時回傳 `e` 的規範正規形式（gauge normal form）；否則原封不動回傳 `e` |
| `epsilon` | `fn(alpha: Articulation) -> Enactment` | 語法自我施行 `ε(α)`，具有空的 `steps`、等級 `0` 與 `articulation: alpha` |
| `alpha_of` | `fn(e: Enactment) -> Articulation` | 回傳 `e.articulation` 的左伴隨 |
| `is_adjoint` | `fn(alpha: Articulation, e: Enactment) -> Bool` | 單位／餘單位見證：若且唯若 `articulation_eq(alpha, alpha_of(e))` 時為 `true` |
| `alpha_epsilon_alpha_roundtrip` | `fn(alpha: Articulation) -> Bool` | 檢查 `articulation_eq(alpha, alpha_of(epsilon(alpha)))` |
| `epsilon_alpha_epsilon_roundtrip_for_auto_induced` | `fn(e: Enactment) -> Bool` | 檢查 `e` 在 `activation_rank` 與 `articulation` 上是否與 `epsilon(alpha_of(e))` 相符 |

**`compose` 與 `enact_par` 中的闡述吸收規則：** 若任一運算元攜帶原始 Actic 闡述（`is_raw_actic`），則已闡述的運算元勝出。若兩個運算元攜帶相同的非原始闡述，則保留該闡述。若兩者攜帶不同的非原始闡述，組合後的施行會重設為 `raw_actic_articulation()` 以標示跨闡述不相符。

## 3. Kleisli 單子目錄（`core.action.effects`） {#3-kleisli-monad-catalogue-core-action-effects}

:::note{title="Kleisli 單子與計算性質的差異"}
Verum **沒有**代數效應（algebraic effects）；編譯器是透過**計算性質（computational properties）**（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`）來追蹤編譯期副作用。`core.action.effects` 是來自 Diakrisis 定理 17.T1 與推論 17.C2 的範疇論 Kleisli 單子目錄，依據張量交換性與 ε-座標為 `@verify(coherent)` 推理對單子家族進行分類。
:::

### 單子協定 {#monad-protocols}

```verum
public type EffectMonad is protocol {
    fn pure<A>(self, a: A) -> Self;
    fn bind<A, B>(self, f: fn(A) -> Self) -> Self;
};

public type StrongMonad is protocol {
    fn strength<A, B>(self, a: A) -> Self;
};

public type Commutative is protocol {};
```

### 執行期分類器型別與函式 {#runtime-classifier-types-and-functions}

`EffectKind` 列舉了八種標準單子家族，並實作 `Clone`、`Copy`、`PartialEq`、`Eq`、`Display` 與 `Debug`。`EffectEpsilon` 將其分類至結構性的 Diakrisis ε-座標區間（`EpsZero`、`EpsOmega` 或 `EpsOmegaPlusOne`）。

| `EffectKind` 變體 | `effect_kind_name` | `Display` | `is_commutative_effect` | `effect_epsilon` | `effect_epsilon_coord` |
| --- | --- | --- | --- | --- | --- |
| `EffectKind.PureEffect` | `"Pure"` | `"pure"` | `true` | `EffectEpsilon.EpsZero` | `"0"` |
| `EffectKind.ReaderEffect` | `"Reader"` | `"reader"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.WriterEffect` | `"Writer"` | `"writer"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ProbabilityEffect` | `"Probability"` | `"probability"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ListEffect` | `"List"` | `"list"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.StateEffect` | `"State"` | `"state"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.ExceptionEffect` | `"Exception"` | `"exception"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.IoEffect` | `"Io"` | `"io"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |

| 函式 | 簽章 | 行為 |
| --- | --- | --- |
| `is_commutative_effect` | `fn(kind: EffectKind) -> Bool` | 對五個可交換家族為 `true`；對 `StateEffect`、`ExceptionEffect` 與 `IoEffect` 為 `false` |
| `effect_epsilon` | `fn(kind: EffectKind) -> EffectEpsilon` | 結構性 ε-座標區間 |
| `effect_epsilon_coord` | `fn(kind: EffectKind) -> Text` | Unicode 字串呈現（`"0"`、`"ω"`、`"ω + 1"`） |
| `effect_kind_name` | `fn(kind: EffectKind) -> Text` | 用於稽核與 JSON-RPC 輸出的正準標題大小寫名稱 |
| `parallel_pair_coherent` | `fn(k1: EffectKind, k2: EffectKind) -> Bool` | 若且唯若 `k1` 與 `k2` 皆具交換性時為 `true` |
| `parallel_coherent` | `fn(kinds: List<EffectKind>) -> Bool` | 若且唯若每個元素皆滿足 `is_commutative_effect` 時為 `true`（空清單回傳 `true`） |

### 已證明的分類定理 {#proved-classification-theorems}

所有逐家族的分類主張與成對並行一致性推論皆已針對 `is_commutative_effect` 及 `effect_epsilon` 完成結構性證明（`proof by auto`），並標記 `@framework(diakrisis, ...)`：

- `effect_pure_is_commutative`（`PureEffect`：可交換、`EpsZero`）
- `effect_reader_is_commutative`（`ReaderEffect`：可交換、`EpsOmega`）
- `effect_writer_commutative_iff_monoid_commutative`（`WriterEffect`：可交換、`EpsOmega`）
- `effect_probability_is_commutative`（`ProbabilityEffect`：可交換、`EpsOmega`）
- `effect_list_is_commutative`（`ListEffect`：可交換、`EpsOmega`）
- `effect_state_is_not_commutative`（`StateEffect`：不可交換、`EpsOmegaPlusOne`）
- `effect_exception_is_not_commutative`（`ExceptionEffect`：不可交換、`EpsOmegaPlusOne`）
- `effect_io_is_not_commutative`（`IoEffect`：不可交換、`EpsOmegaPlusOne`）
- `concurrent_coherence_under_commutativity`（任何可交換配對的對稱 `parallel_pair_coherent`）

## 4. 具體強單子（`core.action.monads`） {#4-concrete-strong-monads-core-action-monads}

`core.action.monads` 為目錄中的每個單子家族以及 `Quantum<A>` 提供了具體資料型別、獨立的 Kleisli 組合子，以及附帶已證明單子定律定理（`proof by auto`）的可判定一階定律模型。

### 具體單子參考 {#concrete-monad-reference}

| 子模組 | 型別與表示法 | 可交換性 / ν | 獨立組合子 | 一階定律模型與已證明定理 |
| --- | --- | --- | --- | --- |
| `monads.pure` | `Pure<A> is Identity(A)` | 是 / `0` | `pure_unit`、`pure_bind`、`pure_strength`、`pure_extract`、`pure_eq` | `PureInt`（`pure_int_unit`、`pure_int_extract`、`pure_int_bind_add`）；`pure_left_identity`、`pure_right_identity`、`pure_associativity`、`pure_commutativity` |
| `monads.reader` | `Reader<R, A> is { run: async fn(R) -> A }` | 是 / `ω` | `reader_unit`、`reader_ask`、`reader_bind`、`reader_strength`、`reader_run`、`reader_local` | `ReaderAffine`（`reader_affine_unit`、`reader_affine_run`、`reader_affine_bind`）；`reader_left_identity`、`reader_right_identity`、`reader_associativity`、`reader_commutativity` |
| `monads.writer` | `Writer<W, A> is { public value: A, public output: W }` | 當 `W` 可交換時 / `ω` | `writer_unit`、`writer_tell`、`writer_bind`、`writer_strength`、`writer_run`、`writer_censor` | `WriterInt`（`writer_int_unit`、`writer_int_bind`）；`writer_left_identity`、`writer_right_identity`、`writer_associativity`、`writer_commutativity_iff_monoid_commutative` |
| `monads.state` | `State<S, A> is { run: async fn(S) -> (A, S) }` | 否 / `ω + 1` | `state_unit`、`state_get`、`state_put`、`state_modify`、`state_bind`、`state_strength`、`state_run`、`state_eval`、`state_exec` | `StateRes`（`state_unit_m`、`state_get_m`、`state_put_m`、`state_bind_shift`）；`state_left_identity`、`state_right_identity`、`state_associativity`、`state_is_not_commutative`、`state_requires_sync_under_parallel` |
| `monads.probability` | `Probability<A> is { support: List<(A, Float)> }` | 是 / `ω` | `prob_unit`、`prob_bernoulli`、`prob_bind`、`prob_strength`、`prob_total_weight`、`prob_float_eq` | 整數基點代數（`prob_unit_weight_bps`、`prob_product_weight_bps`、`prob_mass_mul`）；`prob_left_identity`、`prob_right_identity`、`prob_associativity`、`prob_commutativity`、`prob_normalisation_invariant` |
| `monads.quantum` | `Quantum<A> is { state_tag: Text, value: A }` | 僅量測前 / `ω` 或 `ω + 1` | `quantum_unit`、`quantum_bind`、`quantum_strength` | `QuantumState`（`q_unit_m`、`q_bind_shift`、`q_project_zero`、`q_dagger_m`）；`quantum_left_identity`、`quantum_right_identity`、`quantum_associativity`、`quantum_tensor_commutativity`、`quantum_sequential_non_commutativity`、`quantum_dagger_compact_structure`、`quantum_cptp_factorisation` |
| `monads.exception` | `Exception<E, A> is Throw(E) \| Done(A)` | 否 / `ω + 1` | `exception_unit`、`exception_throw`、`exception_bind`、`exception_strength`、`exception_catch`、`exception_map_err`、`exception_is_done`、`exception_is_throw`、`exception_eq` | `ExcModel`（`exc_unit_m`、`exc_throw_m`、`exc_bind_m`、`exc_catch_m`）；`exception_left_identity`、`exception_right_identity`、`exception_associativity`、`exception_is_not_commutative`、`exception_catch_throw`、`exception_catch_done` |
| `monads.nondeterm` | `Nondeterm<A> is { candidates: List<A> }` | 是（多重集） / `ω` | `nondeterm_unit`、`nondeterm_zero`、`nondeterm_bind`、`nondeterm_strength`、`nondeterm_combine`、`nondeterm_from_list`、`nondeterm_to_list`、`nondeterm_count`、`nondeterm_is_empty`、`nondeterm_guard`、`nondeterm_map`、`nondeterm_count_eq` | 基數模型（`nd_unit_count`、`nd_zero_count`、`nd_bind_count`、`nd_combine_count`）；`nondeterm_left_identity`、`nondeterm_right_identity`、`nondeterm_associativity`、`nondeterm_left_zero`、`nondeterm_combine_zero_left`、`nondeterm_combine_zero_right`、`nondeterm_is_commutative` |
| `monads.io` | `Io<A> is { thunk: async fn() -> A }` | 否 / `ω + 1` | `io_unit`、`io_bind`、`io_strength`、`io_map`、`io_then`、`io_defer`、`io_run`、`io_from_thunk` | `IoTraceModel`（`io_unit_m`、`io_emit_m`、`io_seq_m`）；`io_left_identity`、`io_right_identity`、`io_associativity`、`io_is_not_commutative`、`io_then_is_bind_discard` |

### 範例：使用 `State<S, A>` 串連狀態 {#example-threading-state-with-state}

`state_run` 會回傳計算結果及最終狀態。在此範例中，`state_modify` 將輸入遞增，而 `state_bind` 將更新後的狀態傳遞給 `state_get`。呼叫 `value_and_state(18)` 會回傳 `(20, 20)`。

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

### 借用、複製與排序語意 {#borrowing-cloning-and-ordering-semantics}

- `state_get` 會透過其 `Clone` 實作複製傳入的值。複本可以攜帶已儲存於該值內的共享參考。回傳指向狀態內聯欄位的參考會超出該次呼叫的生命週期，因此會遭到拒絕。若將同一個區域計算傳遞給 `state_run` 兩次，第二次呼叫可能會回報潛在寫入；對於可複製的計算，請在第一次呼叫前先繫結其第二份複本。
- `nondeterm_map(m, f)` 會對每個候選項目呼叫 `f` 一次並保留其順序。`nondeterm_bind(m, f)` 會依相同順序串接每次呼叫所回傳的選項，且空選項不會貢獻任何值。兩者皆會從具名函式或閉包推斷可呼叫型別。從輸入或捕捉變數回傳的參考必須比儲存它的結果存活更久。
- `nondeterm_strength` 與 `prob_strength` 會借用其共享輸入（`&A`）並對每個選項呼叫其 `Clone` 實作，同時保留候選順序與機率權重。若複本借用自其來源，請在使用結果期間保持來源存活。
- `prob_bind` 會將每個外層權重乘以對應內層結果的權重，而不會合併重複的值。`prob_bernoulli(p)` 會將 `p` 夾限至 `[0.0, 1.0]`。
- `writer_bind(m, f, combine)` 會將先前的輸出作為第一個引數傳給 `combine`，並將回呼輸出作為第二個引數。

## 5. 互動證明（Ludics）與有界惰性切消 {#5-ludics-and-bounded-lazy-cut-elimination}

`core.action` 提供了由兩部分組成的 **ludics** 層（Girard 基於互動的證明語意），供 `coherent` 驗證策略使用（[漸進式驗證](../verification/gradual-verification.md)）。

### 協定介面（`core.action.ludics`） {#protocol-surface-core-action-ludics}

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};
```

| 項目 | 簽章／種類 | 語意 |
| --- | --- | --- |
| `cut_elim_admits_normal_form_at` | `fn<D: Design>(d: &D, depth_budget: Int{>= 0}) -> Bool` | 檢查設計（design）上的正數預算與軌跡極性（locus polarity） |
| `ludics_budget_admits` | `fn(depth_budget: Int{>= 0}) -> Bool` | `depth_budget > 0` |
| `ludics_pair_orthogonal` | `fn(left_ok: Bool, right_ok: Bool) -> Bool` | 兩個設計之切消閘道的合取 |
| `designs_orthogonal_at` | `fn<D: Design>(d1: &D, d2: &D, depth_budget: Int{>= 0}) -> Bool` | 將 `cut_elim_admits_normal_form_at` 套用至兩個設計 |
| `cut_elim_normal_form_exists` | 已證明 `theorem` | 帶有 `steps_used <= depth_budget` 的正數預算可容許化簡 |
| `cut_elim_commutes_with_composition` | 已證明 `theorem` | 正數預算在維持可容許性的同時以加法方式組合 |
| `orthogonal_iff_cut_succeeds` | 已證明 `theorem` | 左右皆為正數預算即蘊含 `ludics_pair_orthogonal` |
| `ludics_perf_equivalence` | 已證明 `theorem` | 極性對偶具對合性（involutive） |
| `ludics_lazy_evaluation_required` | 已證明 `theorem` | 惰性共不動點（cofix）模式排除及早求值 |

### 有界惰性切消（`core.action.ludics_lazy`） {#bounded-lazy-cut-elimination-core-action-ludicslazy}

由於 ludics 設計可能產生無窮分支，`core.action.ludics_lazy` 透過來自 `core.base.coinductive` 的觀察軌跡（observation trace）與生產性見證來惰性地表示策略。

```verum
@derive(Clone)
public type LazyDesign is {
    public source_locus: Text,
    public target_locus: Text,
    public corec_calls:  List<CorecursiveCall>,
};

public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000;

@derive(Clone)
public type CutElimVerdict is
    | Normalised { public steps_taken: Int }
    | DepthExceeded
    | NotBisimilar;

@derive(Clone)
public type OrthogonalityVerdict is
    | Orthogonal
    | NonOrthogonal
    | DepthBoundReached;
```

`CutElimVerdict` 實作 `Clone`、`PartialEq`、`Eq`、`Display`（`"normalised after <N> steps"`、`"depth-exceeded"`、`"not-bisimilar"`）與 `Debug`。`OrthogonalityVerdict` 實作 `Clone`、`Copy`、`PartialEq`、`Eq`、`Display`（`"orthogonal"`、`"non-orthogonal"`、`"depth-bound-reached"`）與 `Debug`。

| 項目 | 簽章 | 語意 |
| --- | --- | --- |
| `lazy_design` | `fn(source_locus: Text, target_locus: Text, corec_calls: List<CorecursiveCall>) -> LazyDesign` | 建構惰性 ludics 設計 |
| `lazy_design_is_productive` | `fn(d: LazyDesign) -> Bool` | 透過 `core.base.coinductive.check_productivity` 檢查 `corec_calls` 的受保護性 |
| `CUT_ELIM_DEFAULT_DEPTH` | `public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000` | 預設的有界化簡深度 |
| `bounded_cut_elim` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> CutElimVerdict` | 受生產性閘控的切消：若任一設計不具生產性則立即回傳 `DepthExceeded`；否則執行 `bisimilar_up_to(trace1, trace2, depth_bound)` |
| `orthogonal` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> OrthogonalityVerdict` | 將 `Normalised` 映射至 `Orthogonal`、`NotBisimilar` 至 `NonOrthogonal`，以及 `DepthExceeded` 至 `DepthBoundReached` |
| `verdict_is_decided` | `fn(v: OrthogonalityVerdict) -> Bool` | 對 `Orthogonal` 與 `NonOrthogonal` 為 `true`；對 `DepthBoundReached` 為 `false` |
| `verdict_is_depth_bound` | `fn(v: OrthogonalityVerdict) -> Bool` | 僅對 `DepthBoundReached` 為 `true` |

`core.action.ludics_lazy` 中已證明的定理（`proof by auto`）：`bounded_cut_elim_sound`、`depth_bound_reached_distinct_from_non_orthogonal` 與 `productivity_gate_necessary`。

## 6. 規範正準化（`core.action.gauge`） {#6-gauge-canonicalisation-core-action-gauge}

正準化會將每段連續的 `EpsilonObserve` 步驟替換為單一次觀察，並保留所有其他原語的順序。空的施行會成為其原本闡述的零等級恆等式（`name: "id_ε"`）；非空的施行則保留其活化等級與闡述，且 `name: "ε_canonical"`。

`gauge_equivalent` 會比較兩個正準形式的活化等級與已排序原語序列。使用 `activation_rank()` 讀取等級、使用 `step_count()` 讀取長度，並使用 `step(index)` 讀取個別原語（以零為起始索引；超出範圍會回傳 `Maybe.None`）。

| 函式 | 簽章 | 語意 |
| --- | --- | --- |
| `canonicalise` | `fn(e: Enactment) -> Enactment` | 將 `e` 化簡至其規範正規形式 |
| `gauge_equivalent` | `fn(a: Enactment, b: Enactment) -> Bool` | 若且唯若 `canonicalise(a)` 與 `canonicalise(b)` 具有相同的等級與原語序列時為 `true` |
| `canonical_size` | `fn(e: Enactment) -> Int` | `canonicalise(e)` 的步驟數 |
| `is_canonical` | `fn(e: Enactment) -> Bool` | 若且唯若 `e` 在等級與步驟序列上已等於其正準形式時為 `true` |
| `canonicalise_idempotent` | `fn(e: Enactment) -> Bool` | 執行期檢查，驗證 `canonicalise(canonicalise(e))` 與 `canonicalise(e)` 相符 |

稽核閘道 `verum audit --round-trip` 會走訪每個定理的 `α ⊣ ε` 來回轉換，並回報規範正準等價類的成員資格。

## 7. 稽核裁決與一致性監控（`core.action.verify`） {#7-audit-verdicts-and-coherence-monitoring-core-action-verify}

`core.action.verify` 提供單一施行的 ε-檢查、批次規範一致性報告以及串流式 `CoherenceMonitor`。

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

public type ConsistencyReport is {
    public epsilon:          Text,
    public declared_count:   Int,
    public consistent_count: Int,
    public divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,
    consistent:     Int,
    divergent:      Int,
};
```

| 函式 | 簽章 | 語意 |
| --- | --- | --- |
| `verdict_as_text` | `fn(v: AuditVerdict) -> Text` | 呈現 `"consistent"`、`"too-weak"`、`"too-strong"` 或 `"gauge-mismatch"` |
| `verify_epsilon` | `fn(declared: Primitive, observed: Enactment) -> AuditVerdict` | 正準化 `observed` 並依據 `declared` 進行驗證（見下方規則） |
| `gauge_consistency` | `fn(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport` | 透過 `gauge_equivalent` 將 `observed` 中的每個項目與正準化後的第一個項目比較 |
| `autopoietic_flag` | `fn(e: Enactment) -> Bool` | 委派給 `is_autopoietic(e)` |
| `monitor_new` | `fn(epsilon: Primitive) -> CoherenceMonitor` | 建立一個帶有 `representative: Maybe.None` 與零計數的空監控器 |
| `monitor_observe` | `fn(m: &mut CoherenceMonitor, e: Enactment) -> Bool` | 第一次觀察會設定 `representative` 並回傳 `true`；後續觀察則遞增 `consistent`（`true`）或 `divergent`（`false`） |
| `monitor_report` | `fn(m: &CoherenceMonitor) -> ConsistencyReport` | 將監控器快照為 `ConsistencyReport` |
| `monitor_is_coherent` | `fn(m: &CoherenceMonitor) -> Bool` | 若且唯若 `m.divergent == 0` 時為 `true`（空監控器時亦無條件為 `true`） |

**`verify_epsilon` 所強制執行的規則：**

- `Primitive.EpsilonObserve`：若正準化後的施行中有任何非觀察性步驟，回傳 `AuditVerdict.TooWeak`；否則回傳 `Consistent`。
- `Primitive.EpsilonProve`：若沒有步驟滿足 `is_proof_producing`，回傳 `AuditVerdict.TooStrong`；否則回傳 `Consistent`。
- `Primitive.EpsilonConstruct`：若正準化後的施行非空且不包含任何滿足 `is_constructive` 的步驟，回傳 `AuditVerdict.TooStrong`；否則回傳 `Consistent`。
- `EpsilonMath`、`EpsilonCompute`、`EpsilonDecide`、`EpsilonTranslate` 與 `EpsilonClassify`：回傳 `AuditVerdict.Consistent`。

`ConsistencyReport` 與 `CoherenceMonitor` 皆不會跨多個原語彙總：兩者各自限定於單一 `epsilon`、以 `Int` 欄位統計一致與分歧的施行數，並僅保留第一個正準化後的施行作為 `representative`。

:::tip{title="避免 verdict_as_text 的同名衝突"}
`core.theory_interop.coord` 亦為 `TranslationVerdict` 定義了一個名為 `verdict_as_text` 的公開函式。在同一個檔案中同時匯入兩個模組時，請加上完整路徑限定呼叫（`core.action.verify.verdict_as_text`）或僅匯入所需的變體。
:::

## 目前限制 {#current-limitations}

- **結構性平行組合：** `enact_par` 目前與 `compose` 以完全相同的方式合併步驟與活化等級；尚未實作區隔交錯或程序演算（process-calculus）的規範正準化。
- **具體單子載體：** `Quantum<A>` 目前包裝的是不透明的 `state_tag: Text` 與值載體 `A`，而非複數希爾伯特空間（Hilbert-space）振幅向量、邏輯閘或物理量測原語。`Probability<A>` 僅模型化有限離散支撐集（不支援連續分布；參考測度密度請參閱 `core.math.giry`）。
- **一階單子定律模型：** `core.action.monads.*` 中已證明的單子定律定理是在可判定的高階載體外的一階載體模型（`PureInt`、`ReaderAffine`、`WriterInt`、`StateRes`、基點質量、`QuantumState`、`ExcModel`、候選計數、`IoTraceModel`）上進行卸載，而非高階外延函式相等性（extensional function equality）。
- **有界互動證明：** `core.action.ludics_lazy` 中的切消與正交性運作於受 `depth_bound` 限制的有限深度觀察軌跡上。當任一設計未通過生產性閘道（`!lazy_design_is_productive(...)`）時會回報 `DepthExceeded` / `DepthBoundReached`；在 `depth_bound` 深度內一致的具生產性軌跡則會回傳 `Normalised { steps_taken: depth_bound }`（`Orthogonal`）。

## 狀態 {#status}

| 子模組 | 狀態 | 一致性測試套件 |
| --- | --- | --- |
| `primitives.vr` | **partial** | [core-tests/action/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/action/primitives) |
| `articulation.vr` | **partial** | [core-tests/action/articulation](https://github.com/verum-lang/verum/tree/main/core-tests/action/articulation) |
| `enactments.vr` | **partial** | [core-tests/action/enactments](https://github.com/verum-lang/verum/tree/main/core-tests/action/enactments) |
| `gauge.vr` | **partial** | [core-tests/action/gauge](https://github.com/verum-lang/verum/tree/main/core-tests/action/gauge) |
| `verify.vr` | **partial** | [core-tests/action/verify](https://github.com/verum-lang/verum/tree/main/core-tests/action/verify) |
| `effects.vr` | **partial** | [core-tests/action/effects](https://github.com/verum-lang/verum/tree/main/core-tests/action/effects) |
| `ludics.vr` | **partial** | [core-tests/action/ludics](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics) |
| `ludics_lazy.vr` | **partial** | [core-tests/action/ludics_lazy](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics_lazy) |
| `monads/` | **partial** | [core-tests/action/monads](https://github.com/verum-lang/verum/tree/main/core-tests/action/monads)（`candidates`、`exception`、`nondeterm`、`probability`、`pure`、`quantum` 與 `writer` 於直譯器下通過；`io` 與 `reader_state` 仍未驗證） |

## 另請參閱 {#see-also}

- [驗證 → actic-dual](../verification/actic-dual.md) — AC/OC 對偶定理。
- [驗證 → gradual-verification](../verification/gradual-verification.md) — `coherent_static`、`coherent_runtime` 與 `coherent` 驗證策略。
- [驗證 → coherence](../verification/coherence.md) — 操作性一致性保證。
- [工具 → CLI](../tooling/cli.md#audit-subcommands) — `--epsilon`、`--round-trip` 與 `--coherent` 稽核閘道。
- [Stdlib → math](./math.md) — 施行所針對的 OC 端物件配套模組。
- [Stdlib → theory interop](./theory-interop.md) — `oc_dc_bridge` 來回橋接與 MSFS 座標。
