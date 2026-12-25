---
sidebar_position: 25
title: "core.action — DC 端 Diakrisis 施行"
description: "AC/OC 對偶中的依賴中心（Dependency-Centric）半部。闡述、施行、ε-原語、單子、互動證明理論（ludics）與規範正準化。"
status: regression-only
slug: "/zh-tw/docs/stdlib/action"
locale: "zh-tw"
canonicalId: "stdlib/action"
canonicalSha256: "4d1dee639d8c8bf5"
---

# `core.action` — DC 端的 Diakrisis 施行 {#core-action-the-dc-side-diakrisis-enactments}

`core.action` 模組是 Verum AC/OC 對偶中的**依賴中心（Dependency-Centric, DC）**半部。`core.math` 提供的是「物件」——闡述（articulation）、定理與數學結構——而 `core.action` 提供的是「動作」：針對每一個闡述究竟啟動了「哪一個 ε-原語」的操作記錄。

這兩個半部透過 Diakrisis 定理 108.T（AC/OC Morita 對偶）連結：每一個闡述 `α` 都有一個正準施行 `ε(α)`，而每一個施行都攜帶一個唯一的闡述。α ⊣ ε 伴隨關係在 Verum 中是透過 `epsilon` / `alpha_of` 運算子對來實現的，其單位恆等式由核心強制執行，而餘單位恆等式則在規範正準化（gauge canonicalisation）的意義下獲得見證。

關於概念層面的說明，請參閱[驗證 → actic-dual](../verification/actic-dual.md)。本頁記錄實際的標準程式庫介面。

## 1. 八個 ε-原語 {#1-the-eight-ε-primitives}

DC 端辨識八個 ε-原語——七個正準 Diakrisis Actic 原語加上用於本體分類的 `EpsilonClassify`：

```verum
public type Primitive is
    EpsilonMath        // 闡述一個數學命題
  | EpsilonCompute     // 執行計算
  | EpsilonObserve     // 記錄觀察結果
  | EpsilonProve       // 建構證明
  | EpsilonDecide      // 做出決策（演算法層面）
  | EpsilonTranslate   // 在不同表示法之間映射
  | EpsilonConstruct   // 建立見證
  | EpsilonClassify;   // 將事物置入分類學中
```

每個變體都帶有 `Epsilon` 前綴，總共有八個——在窮舉的 `match` 中，必須將 `EpsilonClassify` 與七個經典原語一併處理。

系統中的每一個動作都會提升（lift）至「恰好一個」原語。稽核閘道 `verum audit --epsilon` 會依原語分組列舉每一個 `@enact(epsilon = ...)` 標記——即 `--framework-axioms` 在 DC 端的對應物。

## 2. 四個核心型別 {#2-the-four-core-types}

除了上述的 `Primitive`，`core.action` 還定義了三個核心資料型別——`Enactment`（`core.action.enactments`）、`Articulation`（`core.action.articulation`）與 `EffectKind`（`core.action.effects`）：

```verum
// 施行（enactment）是一組具名的原語序列，帶有啟動階數（activation rank）
// 及其所施行的闡述（articulation）。
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};

public type Articulation is {
    framework: Text,                // 例如 "lurie_htt"
    citation:  Text,                // 例如 "HTT 6.2.2.7"
    lineage:   Text,
};

// 八種效果，依各自所指涉的單子家族命名。
public type EffectKind is
    PureEffect
  | ReaderEffect
  | WriterEffect
  | ProbabilityEffect
  | ListEffect
  | StateEffect
  | ExceptionEffect
  | IoEffect;
```

`Enactment` 將 `Articulation`（所宣稱的內容）與其有序的 `steps: List<Primitive>`（如何施行）及 `activation_rank: Int` 配對起來。餘單位恆等式的規範正準化則由 `core.action.gauge.canonicalise` 另行提供。

## 3. 單子協定 — 範疇論基礎設施 {#3-monad-protocols-the-categorical-infrastructure}

`core.action.effects` 提供 Kleisli 效果目錄所使用的三個單子協定：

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

具體的單子資料型別與獨立運算子位於 `core/action/monads/`：

| 檔案 | 型別 | 功能說明 |
|------|------|--------------|
| `monads/pure.vr` | `Pure<A>` | 單位單子 `Identity(A)`（可交換） |
| `monads/reader.vr` | `Reader<R, A>` | 將唯讀環境 `R` 貫穿傳遞至各施行（可交換） |
| `monads/writer.vr` | `Writer<W, A>` | 在施行鏈上累積么半群輸出 `W`（當 `W` 可交換時即為可交換） |
| `monads/state.vr` | `State<S, A>` | 將型別為 `S` 的狀態從一個計算傳遞至下一個計算，並產生型別為 `A` 的值（不可交換） |
| `monads/probability.vr` | `Probability<A>` | 加權有限離散分佈（在獨立張量積下可交換） |
| `monads/quantum.vr` | `Quantum<A>` | 振幅加權量子效果單子 |
| `monads/nondeterm.vr` | `Nondeterm<A>` | 依序枚舉有限的替代選項（可交換） |
| `monads/exception.vr` | `Exception<E, A>` | 短路失敗單子 `Throw(E) \| Done(A)`（不可交換） |
| `monads/io.vr` | `Io<A>` | 延遲執行階段 I/O 效果（不可交換） |

`state_run` 會傳回計算結果值，接著是最終狀態。在此範例中，`state_modify` 會遞增輸入，而 `state_bind` 會將更新後的狀態傳遞給 `state_get`。呼叫 `value_and_state(18)` 會傳回 `(20, 20)`。

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

`state_get` 會透過其 `Clone` 實作複製傳入的值。複製結果可能會攜帶已儲存於該值中的共享參考。若傳回指向狀態內嵌欄位的參考，其生命週期將會超過該次呼叫，因此會被拒絕。如果將同一個區域計算兩次傳遞給 `state_run`，第二次呼叫可能會回報潛在的寫入衝突。對於可複製的計算，請在第一次呼叫前先繫結其第二份副本。

`nondeterm_map(m, f)` 會對每個候選項呼叫 `f` 一次並保留其順序。`nondeterm_bind(m, f)` 會以相同順序串接每次呼叫傳回的替代選項。空的替代選項不會貢獻任何值。這兩個函式都能從具名函式或閉包推斷可呼叫型別。從輸入或擷取環境傳回的參考，其生命週期必須長於儲存該參考的結果。

`nondeterm_strength` 與 `prob_strength` 會借用其共享輸入，並為每個替代選項呼叫其 `Clone` 實作。這些替代選項會保留原本的順序，且每個機率值都會保留其權重。如果複本包含指向其來源的參考，請在使用結果期間維持來源存活。`prob_bind` 會將每個外層權重乘以對應內層結果的權重。`writer_bind` 會依序將先前的輸出與回呼的輸出結合。

## 4. 互動證明理論（Ludics）— 互動式證明結構 {#4-ludics-interactive-proof-structure}

`core.action` 提供了 **ludics** 層（Girard 以互動為基礎的證明論），將「博弈（games）」作為一等物件呈現：

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};

// 兩個位置（loci）以及生產力檢查所走訪的共遞迴呼叫點。
public type LazyDesign is {
    source_locus: Text,
    target_locus: Text,
    corec_calls:  List<CorecursiveCall>,
};
```

`core.action.ludics_lazy` 中的兩個有限深度判定結果：

| 判定結果 | 變體與意義 |
|---------|--------------------|
| `CutElimVerdict` | `Normalised { steps_taken: Int }` / `DepthExceeded` / `NotBisimilar` — `bounded_cut_elim` 的結果（預設深度 `CUT_ELIM_DEFAULT_DEPTH = 1000`）。 |
| `OrthogonalityVerdict` | `Orthogonal` / `NonOrthogonal` / `DepthBoundReached` — `orthogonal` 的結果。 |

ludics 層由 `coherent` 驗證策略（[漸進式驗證](../verification/gradual-verification.md)）使用，用以辨識 α/ε 雙向博弈。

## 5. 規範正準化 — 餘單位見證 {#5-gauge-canonicalisation-the-counit-witness}

正準化會將每一段連續的 `EpsilonObserve` 步驟替換為單一次觀察，並保留其他原語的順序。空的施行會成為其原始闡述的零階單位元。非空的施行則會保留其階數與闡述。

`gauge_equivalent` 會比較兩個正準形式的啟動階數與有序原語序列。使用 `activation_rank()` 讀取階數、使用 `step_count()` 讀取長度，並使用 `step(index)` 讀取個別原語。索引從零開始。超出序列範圍的索引會傳回 `Maybe.None`。

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
public fn is_canonical(e: Enactment) -> Bool;
public fn canonical_size(e: Enactment) -> Int;
public fn canonicalise_idempotent(e: Enactment) -> Bool;
```

稽核閘道 `verum audit --round-trip` 會走訪每個定理的 α ⊣ ε 來回轉換，並回報其規範正準等價類的所屬成員關係。

## 6. AuditVerdict、ConsistencyReport 與 CoherenceMonitor {#6-auditverdict-consistencyreport-and-coherencemonitor}

`core.action.verify` 提供 DC 端的「稽核（audit）」層：

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

// 兩者皆限定於單一 epsilon，且皆採用計數而非收集清單。
public type ConsistencyReport is {
    epsilon:          Text,
    declared_count:   Int,
    consistent_count: Int,
    divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,   // 第一個一致的施行
    consistent:     Int,
    divergent:      Int,
};

public fn verify_epsilon(declared: Primitive, observed: Enactment)
    -> AuditVerdict;
public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>)
    -> ConsistencyReport;
public fn monitor_new(epsilon: Primitive) -> CoherenceMonitor;
public fn monitor_observe(m: &mut CoherenceMonitor, e: Enactment) -> Bool;
public fn monitor_report(m: &CoherenceMonitor) -> ConsistencyReport;
public fn monitor_is_coherent(m: &CoherenceMonitor) -> Bool;
```

這兩個型別皆不會跨原語聚合：每份報告僅針對單一 ε（記錄於其 `epsilon` 欄位中），且計數欄位皆為 `Int`，而非各原語或各框架的統計清單。其中沒有 `gauge_violations` 清單——每次分歧僅會遞增 `divergent_count`，而唯一保留下來的施行是 `representative`，即作為其餘施行評判基準的第一個一致施行。

## 7. 交叉參考 {#7-cross-references}

- [驗證 → actic-dual](../verification/actic-dual.md) — 對偶定理。
- [驗證 → gradual-verification](../verification/gradual-verification.md) — 取用 `core.action` 的 `coherent_static` / `coherent_runtime` / `coherent` 策略。
- [工具 → CLI](../tooling/cli.md#audit-subcommands) — `--epsilon` 與 `--coherent` 稽核閘道。
- [驗證 → coherence](../verification/coherence.md) — 操作性一致性層。
- [標準程式庫 → math](./math.md) — AC 端的對應模組（施行所針對的「物件」）。
