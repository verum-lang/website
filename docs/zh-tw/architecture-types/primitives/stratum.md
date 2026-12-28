---
sidebar_position: 8
title: "Stratum — 邏輯可允許性階層"
description: "MsfsStratum 原語：cog 的邏輯可允許性設定檔（LFnd / LCls / LClsTop / LAbs —— 建構性 / 古典 / 古典+反射 / 絕對）。依據 AFN-T α（AP-011），LAbs 無條件不允許使用。"
slug: "/zh-tw/docs/architecture-types/primitives/stratum"
locale: "zh-tw"
canonicalId: "architecture-types/primitives/stratum"
canonicalSha256: "32ffea82b3b72ca3"
---

# Stratum — 邏輯可允許性階層 {#stratum-logical-admissibility-stratum}

在 ATS-V 中，**階層（stratum）**是 cog 的**邏輯可允許性設定檔（logical-admissibility profile）**：其內容被允許使用哪些推理原則，以及如何在階層格（stratum lattice）中進行組合。Stratum 原語回答的問題是：*「這個 cog 承載了多少邏輯承諾？」*

:::info{title="名稱借用——並非 𝔐 的 MSFS 分層"}
變體名稱 `LFnd` / `LCls` / `LClsTop` / `LAbs` 借用自 MSFS（[Sereda 2026, DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)），但 ATS-V 的 stratum 衡量的是**不同的事物**。在正統 MSFS 中，各階層是**依角色**對模空間 `𝔐` 的物件進行分類——`L_Fnd` = 豐富基礎（R1）–（R5）、`L_Cls` = *分類器*（M1）–（M5）（諸如 ∞-cosmoi 或單價基礎等後設框架，而非「古典系統」）、`L_Cls^⊤` = 極大分類器——而 ATS-V 的 stratum 則是用來分級 cog 的*推理承諾*：建構性 → 古典 → 古典 + 反射 → 絕對。這兩道階梯僅在頂端交會：`LAbs` 在此不被允許，正是*因為* AFN-T 在該處證明了 `L_Abs = ∅`。若要查閱忠於論文的定理 MSFS 座標，請參閱 [MSFS 座標](../../verification/msfs-coord.md)。
:::

```verum
public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;
```

四個階層依邏輯承諾遞增排序：

| 階層 | 標籤（`stratum_tag`） | 意義 | 可允許性（`stratum_is_admissible`） |
|------|------------------------|------|--------------------------------------|
| **`LFnd`** | `"l_fnd"` | 基礎層級——建構性基底內容 | `true`（預設值） |
| **`LCls`** | `"l_cls"` | 古典層級——古典推理原則 | `true` |
| **`LClsTop`** | `"l_cls_top"` | 古典頂層——帶有頂層反射的古典推理 | `true` |
| **`LAbs`** | `"l_abs"` | 絕對層級——絕對／反射量化 | `false` —— 依據 AFN-T α（MSFS Theorem 5.1）**無條件不允許** |

## 1. 為何需要分層？ {#1-why-a-stratification}

MSFS 紀律處理了形式基礎中的一個根本問題：當你提升證明論強度時，你獲得了更強的推理原則，但同時也承擔了更強的後設理論承諾。明確的分層能讓強內容保持*可定址性（addressable）*，同時防止未經限定的主張觸及不可能的絕對邊界。

Verum 的 `MsfsStratum` 將這套分層設計為一級（first-class）機制。cog 的階層在 `@arch_module(stratum: ...)` 中宣告，並由 [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011) 與語料庫不變量 [`NoLAbsClaim`](./corpus.md#2-3-nolabsclaim) 強制執行。

## 2. 四個階層詳解 {#2-the-four-strata-in-detail}

### 2.1 `LFnd` —— 基礎層級 {#2-1-lfnd-foundational}

最基底的層級。此處的內容：

- 使用不含古典公理（LEM、AC）的建構性推理。
- 在所有 `Foundation` 設定檔下皆可允許。

這是 `shape_default_for_unannotated()` 中的預設階層。絕大多數應用程式與標準程式庫 cog 都維持在 `LFnd`。

### 2.2 `LCls` —— 古典層級 {#2-2-lcls-classical}

古典層級。此處的內容：

- 可使用古典原則（例如 LEM 或 AC）。
- 自然配對古典基礎（`ZfcTwoInacc`、`Cic`）。
- 在純建構性基礎（`Hott`、`Cubical`）下，古典假設應隔離為明確的條件或橋接。

### 2.3 `LClsTop` —— 帶有頂層反射的古典層級 {#2-3-lclstop-classical-with-top-level-reflection}

古典頂層在可允許階梯的頂端加入了頂層反射——對反射原則進行推理：

- 將古典原則與反射塔履行（reflection-tower discharge）結合（請參閱[反射塔](../../verification/reflection-tower.md)）。
- 是 ATS-V 中最高的可允許階層（`stratum_is_admissible(LClsTop) == true`）。

### 2.4 `LAbs` —— 絕對層級 {#2-4-labs-absolute}

絕對層級代表無限制的絕對量化，AFN-T α（MSFS Theorem 5.1）已證明其一致為空（`L_Abs = ∅`）：

- `stratum_is_admissible(MsfsStratum.LAbs)` 無條件回傳 `false`（由 `core.architecture.types` 中的 `stratum_l_abs_unique_inadmissible()` 與 `verum_kernel::arch` 中的 `msfs_stratum_l_abs_is_inadmissible` 所釘選）。
- 宣告 `stratum: MsfsStratum.LAbs` 將無條件在 `Error` 嚴重性下觸發 [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011) 與語料庫不變量 [`CorpusInvariant.NoLAbsClaim`](./corpus.md#2-3-nolabsclaim)。

`MsfsStratum` 之所以保留這個變體，正是為了讓企圖宣稱絕對邊界的行為可以被表示、被剖析，並由檢查器確定性地拒絕，而非被靜默忽略。

## 3. 階層可允許性檢查 {#3-the-stratum-admissibility-check}

每當 cog 宣告 `stratum: MsfsStratum.LAbs` 時，[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)（`verum_kernel::arch_anti_pattern::check_stratum_admissible`）便會在 `Error` 嚴重性下觸發：

```verum
// ERROR: 觸發 ATS-V-AP-011 AbsoluteBoundaryAttempt (stratum = l_abs)
@arch_module(stratum: MsfsStratum.LAbs)
module my_app.invalid_absolute;
```

診斷摘要：

```text
error: [ATS-V ATS-V-AP-011] AbsoluteBoundaryAttempt (in `my_app.invalid_absolute`): Inadmissible MSFS stratum: l_abs
note: MSFS Theorem 5.1 (AFN-T α) proves L_Abs is empty. No cog can legitimately declare stratum = LAbs.
note: Suggested fix: Choose stratum from {LFnd, LCls, LClsTop}.
```

修正方式永遠是從 `{MsfsStratum.LFnd, MsfsStratum.LCls, MsfsStratum.LClsTop}` 中選擇符合該 cog 實際推理紀律的可允許階層。

## 4. 為何 `LAbs` 沒有覆寫機制——輔助函式與組合 {#4-why-labs-has-no-override-helpers-and-composition}

不同於跨層級呼叫（`@bridge_tier`）或跨基礎接縫（`@framework(bridge_corpus, ...)`），`MsfsStratum.LAbs` **不允許任何**覆寫屬性或憑證逃生門：AFN-T α 證明了該階層為空集合，因此單一 cog 檢查（`AP-011`）與全語料庫檢查（`CorpusInvariant.NoLAbsClaim`）皆無條件將其拒絕。

在 `verum_kernel::arch_composition` 的成對組合 `compose(A, B)` 中：

- 若 `A.stratum` 或 `B.stratum` 其中之一為 `LAbs`，該組合將以 `AP-011 AbsoluteBoundaryAttempt` 遭拒。
- 否則，組合後的形狀會在可允許鏈 `LFnd < LCls < LClsTop` 上取**交（meet）**（`min`）：例如，將 `LFnd` 的 cog 與 `LCls` 的 cog 組合會得到 `LFnd`。

`core.architecture.types` 中的純資料輔助函式（鏡像自 `verum_kernel::arch::MsfsStratum`）：

- `stratum_tag(s: MsfsStratum) -> Text` —— `"l_fnd"`、`"l_cls"`、`"l_cls_top"`、`"l_abs"`。
- `stratum_is_admissible(s: MsfsStratum) -> Bool` —— `LAbs` 回傳 `false`，`LFnd`、`LCls`、`LClsTop` 回傳 `true`。
- `stratum_l_abs_unique_inadmissible() -> Bool` —— 健全性釘選函式，斷言 `LAbs` 是唯一不被允許的變體。

## 5. MSFS 座標與基礎對齊稽核 {#5-the-msfs-coordinate-and-foundation-alignment-audits}

ATS-V 的單一 cog `(Foundation, MsfsStratum)` 宣告與 Verum 定理層級的 MSFS 座標機制協同運作：

- **`verum audit --arch-corpus`** 會遍歷每一個已標註的 cog，回報各 cog 的 `foundation` 與 `stratum` 標籤，並執行已接線至語料庫的反模式檢查——包含 [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)（不允許的 `LAbs`）以及 [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) / [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)（跨 cog 基礎不匹配）。主體對照宣告基礎之檢查 [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026) 則在編譯器的 `phase_ats_v` 中執行（請注意 `verum audit --arch-corpus` 會將 `foreign_foundation_constructs` 保留為空）。
- **`verum audit --coord`**、**`--coord-consistency`** 與 **`--no-coord`** 則會計算並驗證證明項（proof term）上定理層級的 MSFS 座標 `(Framework, ν, τ)`（請參閱 [MSFS 座標](../../verification/msfs-coord.md)）。

建議的 `(Foundation, Stratum)` 配對紀律：

| Foundation | Stratum | 典型生命週期 |
|------------|---------|--------------|
| `ZfcTwoInacc` | `LFnd` | 任何可允許狀態（`Definition`、`Conditional`、`Postulate`、具備 CVE 封閉的 `Theorem`） |
| `ZfcTwoInacc` | `LCls` | 帶有明確古典假設的 `Definition` / `Conditional` / `Theorem` |
| `ZfcTwoInacc` | `LClsTop` | 處於反射塔履行下的 `Postulate` / `Conditional` |
| `Hott` / `Cubical` | `LFnd` | 建構性單價／立方內容 |
| 任意 | `LAbs` | **禁止使用**（`AP-011` 與 `CorpusInvariant.NoLAbsClaim`） |

## 6. Stratum 與語域混用模式 {#6-stratum-and-the-register-mixing-pattern}

Stratum（`MsfsStratum`）與 [`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006) 是各自獨立且互補的檢查：

- **`MsfsStratum`** 分級 cog 的*邏輯推理承諾*（`LFnd` / `LCls` / `LClsTop` / 禁止使用的 `LAbs`），由 `AP-011` 與 `CorpusInvariant.NoLAbsClaim` 強制執行。
- **`AP-006 RegisterMixing`** 強制執行 CVE L6 反哲學語域禁令（`verum_kernel::arch_anti_pattern::check_register_mixing`）：無論 cog 佔據哪一個可允許階層，形式定理皆不得引用被禁止的認識論語域（`ForbiddenRegisterKind`：`AuthoritativeAppeal`、`Phenomenological`、`Traditional`、`Interpretive`、`OntologicalDeclaration`）作為具承載力的論證依據。

即使在 `LCls` 或 `LClsTop` 階層，具承載力的論證依據仍必須保持結構性、由可信核心履行，或透過 `@framework(...)` 正式引用。

## 7. 預設階層行為 {#7-default-stratum-behaviour}

未明確指定 `stratum:` 欄位的 cog 會透過 `shape_default_for_unannotated()` 預設為 `MsfsStratum.LFnd`。這是最保守的可允許層級——讓 cog 預設保持建構性，並在必要時才明確選擇進入 `LCls` 或 `LClsTop`。

## 8. 實作範例——多階層專案 {#8-worked-example-multi-stratum-project}

```verum
// LFnd 階層：正式環境程式碼，建構性基底
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.production.payment;

// LCls 階層：用於古典定理中的古典內容
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Conditional(["LEM admitted at this stratum"]),
)
module my_app.classical.continuum_proof;

// LClsTop 階層：帶有頂層反射的古典內容
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LClsTop,
    lifecycle:  Lifecycle.Postulate("Pohlers 2009 · iterated reflection"),
)
module my_app.advanced.reflection_proofs;
```

語料庫稽核會遍歷每一個已標註的 cog，並印出其基礎設定檔、階層、掛載數量與違規次數：

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum    Mounts   Violations
  ────────────────────────────────────────  ──────────────  ─────────  ───────  ──────────
  my_app.production.payment                 zfc_two_inacc   l_fnd      0        0
  my_app.classical.continuum_proof          zfc_two_inacc   l_cls      0        0
  my_app.advanced.reflection_proofs         zfc_two_inacc   l_cls_top  0        0
```

每個 cog 佔一列，其中 `Stratum` 欄位顯示規範標籤（`l_fnd`、`l_cls`、`l_cls_top`）。傳入 `--format json` 即可從 `target/audit-reports/arch-corpus.json` 以程式化方式檢視或彙總 `stratum` 欄位。

將大多數 cog 保持在 `LFnd` 是健康的基準線；往 `LCls` 或 `LClsTop` 攀升則應是深思熟慮且明確的決定。

## 9. 交叉參考 {#9-cross-references}

- [Foundation 原語](./foundation.md) —— 與 Stratum 配對的後設理論設定檔。
- [Lifecycle 原語](./lifecycle.md) —— CVE 七符號分類法。
- [Composition 原語](./composition.md) —— `LFnd < LCls < LClsTop` 上的交（meet）語意。
- [Corpus 原語](./corpus.md) —— `CorpusInvariant.NoLAbsClaim`。
- [反模式 AP-006 RegisterMixing](../anti-patterns/classical.md#ap-006) —— CVE L6 禁止的認識論語域引用。
- [反模式 AP-011 AbsoluteBoundaryAttempt](../anti-patterns/articulation.md#ap-011) —— 規範性階層可允許性檢查（`stratum ≠ LAbs`）。
- [反模式 AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026) —— 主體與所宣告基礎設定檔之間的對齊檢查。
- [Verification → MSFS coord](../../verification/msfs-coord.md) —— 定理層級的 `(Framework, ν, τ)` MSFS 座標機制。
- [Verification → reflection tower](../../verification/reflection-tower.md) —— 反射塔診斷資訊。
