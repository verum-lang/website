---
sidebar_position: 12
title: "模態時序架構演算 (MTAC)"
description: "針對架構決策「何時」制定、「由誰」觀察以及在「何種模態」下成立進行推理。包含六種 MAL 算子、五種標準觀察者與六種反模式。"
slug: "/zh-tw/docs/architecture-types/mtac"
locale: "zh-tw"
canonicalId: "architecture-types/mtac"
canonicalSha256: "af567a88650a1e97"
---

# 模態時序架構演算 (MTAC) {#modal-temporal-architectural-calculus-mtac}

靜態架構型別回答了*當下允許什麼*。然而真實系統還需要回答：*這是何時決定的？*、*由誰觀察？*，以及*它在哪種模態下成立？* **模態時序架構演算（MTAC）**是 ATS-V 向分支時間、架構決策、米田（Yoneda）觀察者與模態／時序限定詞延伸的擴充。

古典靜態記法將架構視為形狀空間中的單一點。MTAC 則將架構視為函子（functor）：

```text
arch_type<C>: TimeCategory × DecisionCategory × ObserverCategory → ShapeCategory
```

MTAC 在 `core.architecture.mtac` 中新增原語（對應 `crates/verum_kernel/src/arch_mtac.rs`），強制執行一類專屬的反模式檢查——針對涉及*何時*、*在哪個決策分支下*與*對哪位觀察者而言*，而非僅止於*是什麼*的缺陷。六項 MTAC 反模式（`AP-027` .. `AP-032`）皆位於此層。

本頁涵蓋其原語、五種標準觀察者、六種模態架構邏輯（MAL）算子，以及稽核關卡如何使用它們。

## 1. 為何需要時序 / 模態層？ {#1-why-a-temporal-modal-layer}

有三類具體錯誤是純靜態型別無法捕捉的：

### 1.1 時序不一致 {#1-1-temporal-inconsistency}

某個 cog 的架構屬性未能在取樣時間點之間保持穩定。在 `t₀` 成立的條件到了 `t₁` 便發生漂移。

範例：某個 cog 的 `temporal_samples` 在 `TimePoint.Now` 記錄了 `Foundation.Hott`，卻在 `TimePoint.Future(...)` 記錄了 `Foundation.Cubical`，且未具備明確的基礎橋接——導致 `Always(FoundationStable)` 不變量在時間軌跡上失效。

這即是 [`AP-027 TemporalInconsistency`](./anti-patterns/mtac.md#ap-027)。

### 1.2 反事實脆弱性 {#1-2-counterfactual-brittleness}

宣告了反事實決策對，卻未附帶明確的穩定性不變量（`stability_invariants: []`），或者穩定性不變量僅在交換的其中一個分支中成立（`HoldsBaseOnly` / `HoldsAltOnly`）。

範例：評估在兩種傳輸或基礎選擇之間切換時，未宣告哪些 `ArchProposition`（例如 `PublicApiUnchanged` 或 `FoundationStable`）必須在切換後持續成立，形同從缺乏證據中宣稱穩定性。

這即是 [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028)。

### 1.3 泛性質違反 {#1-3-universal-property-violation}

提出了泛性質唯一性（universal-property uniqueness）宣告，卻未提供唯一性見證（`claimed_universal_property` 已設定而 `uniqueness_witness: None`）。若未展現該見證，此 cog 便無法作為米田標準模型。

範例：某個 cog 宣稱某個分解（factorisation）具備泛性質唯一性保證，卻未提供用以履行唯一性的 `uniqueness_witness` 識別碼。

這即是 [`AP-030 UniversalPropertyViolation`](./anti-patterns/mtac.md#ap-030)。

## 2. MTAC 原語集 {#2-the-mtac-primitive-set}

Verum 的 `core.architecture.mtac` 模組（對應 `verum_kernel::arch_mtac`）定義了標準 MTAC 型別：

```verum
public type TimePoint is
    | Past(Int)              // Unix 紀元秒數（具體過去時間）
    | Now                    // 當前時刻
    | Future(Int)            // 預測時間戳記
    | Counterfactual(Text);  // 替代歷史分支標籤

public type DecisionOption is {
    name: Text,
    description: Text,
};

public type Decision is {
    name: Text,
    options: List<DecisionOption>,
    chosen: Maybe<DecisionOption>,
    depends_on: List<Text>,
};

public type Observer is
    | EndUser(Text)          // kind
    | PeerCog(Text)          // module_path
    | Stakeholder(Text)      // role
    | Auditor(Text)          // audit_kind
    | Adversary(Text);       // threat_model

public type ArchProposition is
    | HasCapability(Text)    // capability_tag
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);

public type ModalAssertion is
    | Necessity(ArchProposition)                             // □ A
    | Possibility(ArchProposition)                           // ◇ A
    | Eventually(ArchProposition)                            // ◇F A
    | Always(ArchProposition)                                // □G A
    | Until(ArchProposition, ArchProposition)                // A U B
    | CounterfactualImpl(ArchProposition, ArchProposition);  // A ⇨ B

public type ComplexityClass is
    | Trivial
    | Linear
    | Quadratic
    | ArchitecturalRedesign
    | Rewrite;

public type Reversibility is
    | AdjointReversible
    | Irreversible
    | BoundedReversible(Int);  // window_seconds

public type ArchEvolution is {
    trigger: Text,
    expected_time: TimePoint,
    cost_class: ComplexityClass,
    reversibility: Reversibility,
};

public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};

public type AdjunctionWitness is {
    forward_name: Text,
    backward_name: Text,
    preserved: List<ArchProposition>,
    gained: List<ArchProposition>,
};
```

`TimePoint` 構成一個非線性的偏序（而非嚴格全序）：`time_point_precedes` 將時間排序為 `Past(a) <= Past(b) < Now < Future(c) <= Future(d)`，而不同的 `Counterfactual(branch)` 標籤彼此之間不可比較（`time_counterfactual_branches_isolated()`）。

在核心端（`verum_kernel::arch_mtac`），`ModalAssertion::Counterfactual` 與 `ArchProposition::Custom` 使用具備相同標籤（`"counterfactual"` 與 `"custom"`）的具名結構欄位，並由 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 在雙端之間鎖定對齊。

## 3. 五元標準觀察者清單 {#3-the-five-roster-observer-set}

MTAC 的五種標準觀察者種類是窮盡的，並由 `observer_full_canonical_roster()` 傳回（其數量由 `observer_roster_size_invariant()` 鎖定為 5）。依據套用於架構上的演算法米田引理（algorithmic Yoneda lemma），一個 cog 的 `ModuleShape` 可由它對這五種觀察者的投影唯一刻畫（請見 `core.architecture.yoneda.ShapeObservation`）：

| 觀察者 | 標籤 | 投影介面 |
|--------|------|----------|
| **`EndUser(kind)`** | `end_user` | 公開介面：`exposes` + `lifecycle`。 |
| **`PeerCog(module_path)`** | `peer_cog` | 成員組合關係 + 邊界能力（`requires`、`exposes`）。 |
| **`Stakeholder(role)`** | `stakeholder` | 部署層級設定檔：`at_tier`、`foundation`、`lifecycle`、持久化能力。 |
| **`Auditor(audit_kind)`** | `auditor` | 完整的 `ModuleShape` 投影（最嚴格的觀察者）。 |
| **`Adversary(threat_model)`** | `adversary` | 攻擊面：`exposes` + 對外網路／執行能力。 |

這些觀察者*並非*執行時期的權限系統——它們是用於米田等價性與稽核歸屬的可表示函子（representable-functor）投影。唯有當完整 5 元清單中的每位觀察者皆達成一致時，重構才具備米田等價性（`AT-3` 閉包 `kernel_arch_yoneda_canonical_roster_complete` 會拒絕經刻意挑選的子集）。

稽核編年史文字中的觀察者語域錯置會由 CVE-AH 群組的 [`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036) 捕捉，當觀察者角色以衝突的語域提出宣告時即觸發（例如 `EndUser` 觀察卻以稽核員或架構法則語域發表聲明）。這不同於 [`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029)，後者係針對未宣告反向伴隨而進行的架構重構觸發。

## 4. 六種模態算子 {#4-the-six-modal-operators}

六種 `ModalAssertion` 算子共同構成**模態架構邏輯（MAL）**——結合兩種 S4/S5 模態算子、三種 LTL 時序算子與一種反事實條件句：

| 算子 | 記號 | 分類 | 操作語意 |
|------|------|------|----------|
| `Necessity(A)` | `□ A` | 模態（`modal_is_modal`） | `A` 必須在每一個可能的未來／決策分支中成立。 |
| `Possibility(A)` | `◇ A` | 模態（`modal_is_modal`） | `A` 至少在一個可能的未來／決策分支中成立。 |
| `Eventually(A)` | `◇F A` | 時序（`modal_is_temporal`） | `A` 將於某個未來的 `TimePoint` 成立。 |
| `Always(A)` | `□G A` | 時序（`modal_is_temporal`） | `A` 在每一個未來的 `TimePoint` 皆成立。 |
| `Until(A, B)` | `A U B` | 時序（`modal_is_temporal`） | `A` 持續成立直到 `B` 成立。 |
| `CounterfactualImpl(A, B)` | `A ⇨ B` | 反事實（既非模態亦非時序） | 若 `A` 在替代決策下成立，則 `B` 亦會成立；銜接至[反事實引擎](./counterfactual.md)。 |

健全性鎖定 `modal_temporal_disjoint()` 強制確保 `modal_is_modal` 與 `modal_is_temporal` 在所有六個變體之間嚴格互斥，而 `CounterfactualImpl` 則佔據其獨立分支。

## 5. 診斷上下文 {#5-the-diagnostic-context}

核心的 `verum_kernel::arch_anti_pattern::DiagnosticContext` 帶有供套件包階段檢查器取用的 MTAC 輸入槽位：

| `DiagnosticContext` 中的欄位 | 型別（核心） | 追蹤內容 |
|------------------------------|--------------|----------|
| `temporal_samples` | `Vec<(TimePoint, Shape)>` | 跨時間點取樣的形狀，用於檢查時序穩定性。 |
| `counterfactual_pairs` | `Vec<CounterfactualPair>` | 決策交換及其宣告的 `stability_invariants`。 |
| `refactorings_without_adjoint` | `Vec<String>` | 宣告時未附帶反向伴隨見證的重構。 |
| `claimed_universal_property` | `Option<String>` | 附加於 cog 上的泛性質唯一性宣告。 |
| `uniqueness_witness` | `Option<String>` | 履行 `claimed_universal_property` 的見證項。 |
| `declared_evolutions` | `Vec<ArchEvolution>` | 已宣告的未來演化及其觸發字串。 |
| `yoneda_observer_diff` | `Vec<(Observer, bool)>` | 宣稱米田等價重構的各觀察者一致旗標。 |

每項 MTAC 反模式皆取用其專屬槽位，而 CVE-AH 群組中的 `AP-036` 則取用 `observer_role_register_mismatches`：

| 反模式 | 取用欄位 |
|--------|----------|
| AP-027 TemporalInconsistency | `temporal_samples` |
| AP-028 CounterfactualBrittleness | `counterfactual_pairs` |
| AP-029 MissedAdjoint | `refactorings_without_adjoint` |
| AP-030 UniversalPropertyViolation | `claimed_universal_property`, `uniqueness_witness` |
| AP-031 PhantomEvolution | `declared_evolutions` |
| AP-032 YonedaInequivalentRefactor | `yoneda_observer_diff` |
| AP-036 ObserverImpersonation (CVE-AH) | `observer_role_register_mismatches` |

## 6. 伴隨（Adjunctions）— 作為具型別轉換的重構 {#6-adjunctions-refactoring-as-typed-transformation}

`AdjunctionWitness` 是進入[伴隨分析器](./adjunctions.md)的切入點，該分析器可辨識**四種標準架構伴隨關係**（加上 `CustomAdjunction(Text)`），並回報其保留／增益清單：

- **Inline ⊣ Extract**（`InlineExtract`） — 將模組／輔助函式行內展開（左伴隨）vs 將其萃取為獨立的 cog（右伴隨）。
- **Specialise ⊣ Generalise**（`SpecialiseGeneralise`） — 將泛型介面具體化（左）vs 將具體介面提升為泛型（右）。
- **Decompose ⊣ Compose**（`DecomposeCompose`） — 將一個 cog 拆分為子 cog（左）vs 將子 cog 合併為單一 cog（右）。
- **Strengthen ⊣ Weaken**（`StrengthenWeaken`） — 收緊 `preserves` 中的邊界不變量（左）vs 放寬該等不變量（右）。

針對每組辨識出的配對，分析器會驗證鏡像對稱性（`adjunction_witness_is_adjoint_of(f, g)`）並輸出**保留／增益清單**（`PreservedCoverage` 與 `GainedCoverage`）。稽核編年史會封存這些清單，使專案自身的架構演化歷史同樣具備可稽核性。

## 7. MTAC 反模式群組 {#7-the-mtac-anti-pattern-band}

六項 MTAC 反模式（`AP-027` .. `AP-032`）皆在**套件包階段（bundle phase）**觸發——它們需要跨越專案圖譜提供的多點時間取樣、決策對、重構見證或觀察者投影，而非僅靠單一靜態模組 AST。

摘要如下：

- **AP-027 TemporalInconsistency** — 基礎（foundation）在 `temporal_samples` 中的兩個或多個取樣時間點之間發生漂移（error）。
- **AP-028 CounterfactualBrittleness** — `CounterfactualPair` 宣告了空的 `stability_invariants` 清單（warning）。
- **AP-029 MissedAdjoint** — 宣告了重構卻缺少其反向伴隨配對（warning）。
- **AP-030 UniversalPropertyViolation** — 提出泛性質唯一性宣告卻設定 `uniqueness_witness: None`（error）。
- **AP-031 PhantomEvolution** — 已宣告的 `ArchEvolution` 具有空字串或 `"never"` 觸發條件（warning）。
- **AP-032 YonedaInequivalentRefactor** — 宣稱具備米田等價性的重構在 `yoneda_observer_diff` 中改變了至少一項觀察者投影（error）。

稽核編年史文字中的觀察者角色語域錯置係由 CVE-AH 群組的 [`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036) 捕捉，而非 MTAC 反模式。

每項皆完整規範於[模態時序反模式](./anti-patterns/mtac.md)。

## 8. 實戰範例 — 演化與模態承諾 {#8-worked-example-evolution-and-modal-commitments}

直接在 Verum 程式碼中使用 `core.architecture.mtac` 資料型別，以宣告一項已定案的金鑰輪替決策、一條可逆演化路徑以及一個反事實穩定性配對：

```verum
mount core.architecture.mtac.{
    ArchEvolution,
    ArchProposition,
    ComplexityClass,
    CounterfactualPair,
    Decision,
    DecisionOption,
    Reversibility,
    TimePoint,
};

public fn key_rotation_evolution() -> ArchEvolution {
    ArchEvolution {
        trigger:       "key_age_exceeds_90_days",
        expected_time: TimePoint.Future(90 * 86400),
        cost_class:    ComplexityClass.Linear,
        reversibility: Reversibility.BoundedReversible(3600),
    }
}

public fn rotation_counterfactual() -> CounterfactualPair {
    let opt_90d = DecisionOption {
        name:        "rotate_90d",
        description: "Rotate signing keys every 90 days",
    };
    let opt_30d = DecisionOption {
        name:        "rotate_30d",
        description: "Rotate signing keys every 30 days",
    };
    CounterfactualPair {
        name: "rotation_cadence",
        base: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_90d),
            depends_on: [],
        },
        alternative: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_30d),
            depends_on: [],
        },
        stability_invariants: [
            ArchProposition.FoundationStable,
            ArchProposition.PublicApiUnchanged,
        ],
    }
}
```

MTAC 檢查對此資料驗證的項目如下：

- `trigger` 非空且不為 `"never"`（`"key_age_exceeds_90_days"`）—— 不會觸發 `AP-031 PhantomEvolution`。
- `stability_invariants` 非空（`FoundationStable`、`PublicApiUnchanged`）—— 不會觸發 `AP-028 CounterfactualBrittleness`。
- 兩個 `Decision` 值皆解析至已宣告的選項（`decision_is_resolved` 傳回 `true`）。

在屬性層級上，`verum_kernel::arch_parse::parse_mtac_decision` 亦會使用無參數變體名稱（`TimePoint.Now`、五種 `Observer` 名稱中的任一種、`ArchProposition.FoundationStable` / `PublicApiUnchanged`，以及六種 MAL 模態中的任一種）來解析輔助的 `@mtac_decision(...)` 形式：

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Always,
)
public fn rotate_signing_keys() -> Result<(), Text>;
```

## 9. 為何 MTAC 屬於 ATS-V 而非屬性系統？ {#9-why-mtac-is-part-of-ats-v-not-the-property-system}

一個自然的問題：*為何 MTAC 屬於架構層級，而非單一函式層級？* 原因有二：

1. **粒度（Granularity）。** MTAC 追蹤跨越*專案整個生命週期*的決策與演化路徑——在 v1.0 做出的基礎或組合決策到了 v3.5 可能依然舉足輕重。逐函式的模態註解會成倍增加註解負擔，卻無法提升精確度。
2. **觀察者投影。** 五元標準觀察者清單（`EndUser`、`PeerCog`、`Stakeholder`、`Auditor`、`Adversary`）投影的是 cog 的 `ModuleShape`（`exposes`、`requires`、`foundation`、`at_tier`、`lifecycle`、`composes_with`）。這些投影本質上即屬於 cog 層級與語料庫層級。

因此，MTAC 位於架構介面中，在此處針對形狀檢查決策、演化與觀察者等價性，並記錄於稽核編年史中。

## 10. 交叉參考 {#10-cross-references}

- [MTAC 反模式（AP-027 .. AP-032）](./anti-patterns/mtac.md)
- [反事實推理](./counterfactual.md) — 對 `CounterfactualPair` 與 `InvariantStatus` 求值的引擎。
- [伴隨關係](./adjunctions.md) — 四種標準架構伴隨關係。
- [稽核協定](./audit-protocol.md) — 取用 MTAC 原語的關卡（`--counterfactual`、`--adjunctions`、`--yoneda`、`--bundle`）。
- [操作化](./operationalisation.md) — `core.architecture.mtac` 中的純資料 MTAC 輔助函式與健全性鎖定。
- [三個正交軸](./orthogonality.md) — 為何 MTAC 屬於架構層級，而非單一函式層級。
