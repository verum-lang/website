---
sidebar_position: 3
title: "CVE — 七種組態"
description: "C/V/E 軸線上的真值表，恰產生七個標準 CVE 符號；並說明為何其他格點不會映射到穩定狀態。"
slug: "/zh-tw/docs/architecture-types/cve/seven-configurations"
locale: "zh-tw"
canonicalId: "architecture-types/cve/seven-configurations"
canonicalSha256: "d031fc76c6d717e2"
---

# CVE — 七種組態 {#cve-seven-configurations}

## 文件 CVE 自我套用 {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "C/V/E truth-table specification + deciding rule + universal-removal predicate",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`：`[T]` 七格閉包定理（Theorem of seven-cell closure）——在遷移映射（migration map）下，由 $\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$ 所構成的 27 格組態空間 $\mathcal{M}^3$ 會收斂至 §1 的具生產力組態（六個具生產力符號，加上位於 $\mathcal{M}^3$ 之外的 `[✗]` 已撤回後設狀態）。構造性見證：下方 §9 枚舉了全部 27 個格點及其明確的遷移目標。驗證器：`crates/verum_kernel/tests/k_arch_v_alignment.rs` 中的跨端釘選測試 `pin_seven_configurations_closure_exhaustive` 會在測試期間重新執行分案分析。可執行程式：`core/architecture/types.vr` 中的見證函式 `seven_configurations_closure_witness(c, v, e)`（並鏡像於 `crates/verum_kernel/src/arch.rs`）會針對任意輸入格點回傳標準的具生產力符號。

C / V / E 三條軸線各自可取三個值（存在／部分或條件／缺席），構成一個 27 格的空間。在這 27 個格點中，實務上僅有**七個具生產力**——其餘格點要麼彼此矛盾（缺乏構造子的可驗證宣稱屬於退化情形），要麼不夠穩定（缺乏構造子的可執行宣稱在操作上只是一個存根）。

這七個具生產力的格點，正是七種標準 CVE 組態。本頁闡明真值表的語意、說明為何其餘不具生產力的格點會被過濾，並為每一個具生產力的格點提供具體範例。

## 1. 七種具生產力的組態 {#1-the-seven-productive-configurations}

| # | C | V | E | 符號 | 狀態 |
|---|---|---|---|---|---|
| 1 | 存在 | 存在 | 存在 | `[T]` | 定理（Theorem） |
| 2 | 存在 | 平庸 | 存在 | `[D]` | 定義（Definition） |
| 3 | 條件 | 條件 | 條件 | `[C]` | 條件式（Conditional） |
| 4 | 存在 | 外部 | 存在 | `[P]` | 公設（Postulate） |
| 5 | 部分 | 缺席 | 缺席 | `[H]` | 假說（Hypothesis） |
| 6 | 缺席 | 缺席 | 缺席 | `[I]` | 詮釋（Interpretation） |
| 7 | 不適用 | 不適用 | 不適用 | `[✗]` | 撤回（Retracted） |

每一個具生產力的格點皆回答一個獨特的*工程問題*。

## 2. 格點 1 — C∧V∧E = `[T]` 定理 {#2-cell-1-c-v-e-t-theorem}

**問題：** *這個產物是否具備承重能力（load-bearing）？*

`[T]` 定理（Theorem）是最強的狀態。三條軸線皆為正向：構造子存在、檢查存在，且產物可化約為可執行程式碼。定理等級的產物可被任何上下文引用，也可萃取至任何目標平台。

**實務範例：** 一個針對原地或函式式 `List<T>` 反轉的 `@verify(certified)` 實作（例如 `List.reverse` 搭配證明長度保持與元素順序反轉的 `ensures` 合約），且能編譯為同時滿足這兩項屬性的可執行 AOT 二進位檔。

## 3. 格點 2 — C∧trivial(V)∧E = `[D]` 定義 {#3-cell-2-c-trivial-v-e-d-definition}

**問題：** *這是邊界還是定理？*

`[D]` 定義（Definition）以律令（fiat）劃定邊界。此處沒有待證明的定理（V 軸是*平庸的*——產物本身就是自己的檢查）。構造子存在（即定義本身）。E 軸在平庸意義下亦存在（定義會化約為自身）。

**實務範例：** `type Probability is Float { 0.0 <= self && self <= 1.0 };`。該精化建立了一道邊界；在此層級並未斷言任何定理。

V 軸上的「平庸（trivial）」格點正是區分定義與定理的關鍵。定義的驗證器是「定義符合其宣告的形態」——這是一個恆真式（tautology）。而定理的驗證器則是一個非平庸的決策程序。

## 4. 格點 3 — cond(C)∧cond(V)∧cond(E) = `[C]` 條件式 {#4-cell-3-cond-c-cond-v-cond-e-c-conditional}

**問題：** *此產物在什麼假設下成立？*

`[C]` 條件式（Conditional）是*相對於所列假設*而言的 `[T]` 等級產物。在這些假設之外，產物是未定義的；在假設之內，它可視同 `[T]` 定理。

**實務範例：** `fn realpath(path: &Text) -> Result<Text, Error>` 是一個*以主機作業系統滿足 POSIX `realpath(3)` 語意為條件*的定理等級產物。在 POSIX 之外，該產物是未定義的。

稽核編年史會逐字記錄這些條件，因此從外部驗證這些條件的稽核員，可以針對該次稽核的特定範圍，將該 cog 的判定從 `[C]` 提升為 `[T]`。

## 5. 格點 4 — C∧external(V)∧E = `[P]` 公設 {#5-cell-4-c-external-v-e-p-postulate}

**問題：** *這是內部證明的，還是外部引用的？*

`[P]` 公設（Postulate）在 C 與 E 軸上為正向（構造子存在、產物可執行），但 V 軸是*外部的*——驗證透過引用的方式委派給可信的外部基礎。

**實務範例：** 可信基礎核心規則 `K-Universe-Ascent` 是一個透過 `@framework(verum_internal_meta, "K-Universe-Ascent")` 引用的 `[P]` 公設。在此意義下，驗證是*外部的*：該規則的健全性是直接從後設理論中接納的，而非在內部重新推導。

V 軸上內部與外部的區別具有實質意義。透過證明憑證重播（proof-certificate replay）在*內部*驗證的宣稱屬於 `[T]`；透過引用在*外部*驗證的宣稱屬於 `[P]`。兩者在稽核編年史中有不同的處理方式。

## 6. 格點 5 — partial(C)∧absent(V)∧absent(E) = `[H]` 假說 {#6-cell-5-partial-c-absent-v-absent-e-h-hypothesis}

**問題：** *這是推測、草稿，還是正式產品？*

`[H]` 假說（Hypothesis）僅具有*部分的* C——產物已被*表述（formulated）*，但尚未實現。V 軸與 E 軸皆缺席。假說的設計目的即在於攜帶成熟化計畫（[`@plan(...)`](../primitives/lifecycle.md#4-6-hypothesis-confidence-confidencelevel-h)），並由 [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) 檢查。（在目前的編譯器階段中，`@plan(...)` 尚未解析至 `DiagnosticContext.has_plan_attribute`，因此目前無論是否附加 `@plan(...)` 屬性，`AP-034` 皆會在每個 `Lifecycle.Hypothesis` cog 上觸發。）

**實務範例：** 研究性質的 cog `my_app.experimental.zk_proof` 表述了一項未來的零知識證明功能，但目前沒有實作、沒有測試，也沒有證明。此 cog 為 `[H]` `Lifecycle.Hypothesis(ConfidenceLevel.High)`，並附帶其成熟化計畫（`@plan(target: "v0.5", ...)`）。

## 7. 格點 6 — absent(C)∧absent(V)∧absent(E) = `[I]` 詮釋 {#7-cell-6-absent-c-absent-v-absent-e-i-interpretation}

**問題：** *這是否不僅僅是散文？*

`[I]` 詮釋（Interpretation）的*三條軸線皆缺席*。它僅為描述性散文——已被寫下，但尚未實現、驗證或萃取。

`[I]` 詮釋**僅具過渡性質**。成熟的語料庫包含零個 `[I]` 條目；在 `strict: true` 模式或成熟語料庫中，將 cog 宣告為 `[I]` 會觸發 [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)。

**為何此狀態存在：** 在探索階段，部分產物會在任何 C/V/E 機制實現之前就被寫下。將該狀態命名為 `[I]` 而非「待辦（todo）」或「草稿（draft）」，能迫使團隊進行明確的狀態轉換，而非任其悄然腐壞。

## 8. 格點 7 — n/a = `[✗]` 撤回 {#8-cell-7-n-a-retracted}

**問題：** *什麼曾經被嘗試並遭到否決？*

`[✗]` 撤回（Retracted）並非 CVE 組態；它是組態空間的*否定*。該產物已被刻意撤銷——遭到反駁、棄用或自範圍中移除。其記錄會作為*負面範例（negative example）*保留在稽核編年史中。

引用 `[✗]` cog 會觸發 [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)。

**實務範例：** 實作舊式 DES 加密的 cog 被撤回，原因標註為「弱密碼原語 — 已被 NIST SP 800-131A 棄用」，取代方案為 `my_app.crypto.aes256_gcm`。

## 9. 閉包定理 — 窮舉分案分析 {#closure-theorem}

> **定理（CVE 七格閉包）。** 令
> $\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$ 表示單軸模式
> （`CveAxisMode.Positive`、`Partial`、`Absent`）。
> 組態空間 $\mathcal{M}^3$ 共有 27 個格點。在
> `seven_configurations_closure_witness` 的作用下，每個格點皆唯一遷移至
> §1 中的六個具生產力符號之一（`[T]`、`[D]`、`[C]`、`[P]`、`[H]`、`[I]`），
> 而第七個符號 `[✗]` 撤回則作為後設狀態（刻意撤銷）位於 $\mathcal{M}^3$ 之外。

本定理透過對 $\mathcal{M}^3$ 的窮舉分案分析予以證明。
分案模式如下：
- $\checkmark$（`Positive`）—— 軸線為正向（構造子存在、驗證器存在、可執行）；
- $\blacklozenge$（`Partial`）—— 軸線為部分（已表述的見證、條件式驗證、外部委派或依定義為平庸）；
- $\times$（`Absent`）—— 軸線缺席。

此遷移映射具有操作性意義：當產物成熟時（依據[裁決規則 §10](#deciding-rule)），每個格點要麼與某個具生產力的格點*重合*，要麼*遷移*至其中之一。

| # | C | V | E | 見證符號 | 原因 |
|---|---|---|---|---|---|
| 1 | $\checkmark$ | $\checkmark$ | $\checkmark$ | `[T]` 定理 | 完全閉包 — 與 §1 的格點 1 重合 |
| 2 | $\checkmark$ | $\checkmark$ | $\blacklozenge$ | `[C]` 條件式 | 部分 E 在已宣告環境下提升為對 E 具條件性 |
| 3 | $\checkmark$ | $\checkmark$ | $\times$ | `[C]` 條件式 | 紙筆證明；條件記錄了缺失的萃取器 |
| 4 | $\checkmark$ | $\blacklozenge$ | $\checkmark$ | `[C]`（預設；依 V-部分種類特化為 `[D]` 或 `[P]`） | 部分 V 依其部分性種類分流 — 請參閱下方 V-部分子分類 |
| 5 | $\checkmark$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` 條件式 | V 與 E 皆為部分；兩者合取解讀為條件式閉包 |
| 6 | $\checkmark$ | $\blacklozenge$ | $\times$ | `[C]` 條件式 | 記錄 V-部分與 E-缺席狀態的條件式閉包 |
| 7 | $\checkmark$ | $\times$ | $\checkmark$ | `[H]` 假說 | 未經證明即可執行的程式碼 — 降級為附帶成熟化計畫的 `[H]` 直至證明完成 |
| 8 | $\checkmark$ | $\times$ | $\blacklozenge$ | `[H]` 假說 | 構造子存在、無 V、部分 E — 缺乏規格的推測性實作 |
| 9 | $\checkmark$ | $\times$ | $\times$ | `[H]` 假說 | 缺乏 V 與 E 的構造子 — 僅能通過編譯的裸表述 |
| 10 | $\blacklozenge$ | $\checkmark$ | $\checkmark$ | `[C]` 條件式 | 部分 C 解讀為條件式構造（具型別綱要或有界參考實作） |
| 11 | $\blacklozenge$ | $\checkmark$ | $\blacklozenge$ | `[C]` 條件式 | 部分 C 與 E 搭配存在的 V — 條件式閉包 |
| 12 | $\blacklozenge$ | $\checkmark$ | $\times$ | `[C]` 條件式 | 部分 C、存在 V、缺席 E — 無執行的證明 |
| 13 | $\blacklozenge$ | $\blacklozenge$ | $\checkmark$ | `[C]` 條件式 | 部分 C 與 V、存在 E — 在假設下運行的原型 |
| 14 | $\blacklozenge$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` 條件式 | 全部分 — 與 §1 的格點 3 重合 |
| 15 | $\blacklozenge$ | $\blacklozenge$ | $\times$ | `[H]` 假說 | 部分 C+V、無 E — 需要成熟化計畫的賭注 |
| 16 | $\blacklozenge$ | $\times$ | $\checkmark$ | `[H]` 假說 | 部分 C、無 V、存在 E — 無規格但可運行的原型，附帶計畫的賭注 |
| 17 | $\blacklozenge$ | $\times$ | $\blacklozenge$ | `[H]` 假說 | 部分 C、無 V、部分 E — 假說狀態 |
| 18 | $\blacklozenge$ | $\times$ | $\times$ | `[H]` 假說 | 僅有部分 C — 與 §1 的格點 5 重合 |
| 19 | $\times$ | $\checkmark$ | $\checkmark$ | `[I]` 詮釋*（過渡）* | 有 V 與 E 卻無 C 是缺乏構造性見證的執行時期檢查；必須補上 C 見證或移除 |
| 20 | $\times$ | $\checkmark$ | $\blacklozenge$ | `[I]` *（過渡）* | 同格點 19 但 E 更弱 — 必須成熟化或移除 |
| 21 | $\times$ | $\checkmark$ | $\times$ | `[I]` *（過渡）* | 僅有 V 在操作上為空；過渡狀態 |
| 22 | $\times$ | $\blacklozenge$ | $\checkmark$ | `[I]` *（過渡）* | 無 C 的 E 是黑箱產物；必須成熟化為 `[H]`（附帶 C 計畫）或移除 |
| 23 | $\times$ | $\blacklozenge$ | $\blacklozenge$ | `[I]` *（過渡）* | 無 C 的部分 V 與 E — 僅具描述性 |
| 24 | $\times$ | $\blacklozenge$ | $\times$ | `[I]` *（過渡）* | 僅有部分 V — 描述性 |
| 25 | $\times$ | $\times$ | $\checkmark$ | `[I]` *（過渡）* | 無規格也無見證的可執行程式碼 — 必須附帶成熟化計畫（`@plan(...)`）成熟化為 `[H]` |
| 26 | $\times$ | $\times$ | $\blacklozenge$ | `[I]` *（過渡）* | 僅有部分 E — 描述性 |
| 27 | $\times$ | $\times$ | $\times$ | `[I]` 詮釋 | 空值格點 — 與 §1 的格點 6 重合 |
| $\bot$ | 不適用 | 不適用 | 不適用 | `[✗]` 撤回 | 位於 $\mathcal{M}^3$ 之外的後設狀態：刻意撤銷；記錄保留作為負面範例 |

**V-部分子分類（用於格點 4）：**

| V-部分模式 | 遷移目標 |
|---|---|
| `trivial`（以律令定義） | `[D]` 定義（§1 的格點 2） |
| `external`（委派至可信引用） | `[P]` 公設（§1 的格點 4） |
| `conditional`（在所列假設下） | `[C]` 條件式（§1 的格點 3） |

**閉包（證明完畢）。** $\mathcal{M}^3$ 的每一個格點都已指派唯一的具生產力遷移目標。$\mathcal{M}^3$ 中的直接代表為格點 1（`[T]`）、4（依 V-部分種類分別為 `[D]` / `[P]` / `[C]`）、14（`[C]`）、18（`[H]`）以及 27（`[I]`）；其餘所有格點皆為*過渡性*格點，裁決規則（§10）會驅動它們走向某個具生產力的格點（透過行動 A — 補足，或行動 B — 降級），或走向撤銷／移除（行動 C）。連同 `[✗]` 撤回後設狀態，§1 的七種組態正是整個組態空間的**穩定吸引子（stable attractors）**。∎

Verum 端的閉包見證是位於 `core/architecture/types.vr` 的 `seven_configurations_closure_witness(c, v, e)`（針對任何輸入格點回傳最通用的具生產力符號——對於 V-部分回傳 `[C]`），該函式鏡像於 `crates/verum_kernel/src/arch.rs::seven_configurations_closure_witness`，並由 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 中的 `pin_seven_configurations_closure_exhaustive` 進行釘選測試。

## 10. 裁決規則 — 三種處置行動 {#deciding-rule}

當**相對於產物所宣告的目的**發生 CVE 閉包違反時（參閱[稽核終止](./overview.md#purpose-disclosure)），稽核會套用三種裁決行動之一。若已滿足所宣告的目的且相對於該目的不存在任何缺陷，則不套用任何行動——產物維持原狀保留，且稽核就此關閉（即[第四種處置](./overview.md#purpose-disclosure)：維持不變地保留）。

### 行動 A — 補足缺失成分 {#action-a-replenishment-of-the-missing-component}

若缺失的成分能在合理時間內建構完成，則將其建構補足。

- **數學範例。** 在壓縮映射 $\mathcal{T}$ 下，*「存在算子 $\mathcal{T}$ 的不動點」* 滿足 V 軸（巴拿赫不動點定理），但未滿足 C 軸（缺乏明確見證）。補足方式：給出疊代程序 $x_{n+1} = \mathcal{T}(x_n)$ 並證明其收斂性；該極限點即為構造性見證，E 軸亦隨之自動滿足。組態 V → CVE⁺。
- **軟體工程範例。** 一份規格斷言了某個 API，卻沒有參考實作：C 軸遭到違反。補足方式：撰寫參考實作，並透過測試集進行驗證。組態 V → CVE⁺。
- **法律系統範例。** 某部法規宣告了一項權利，卻沒有實現程序：E 軸遭到違反。補足方式：制定申請程序，並經由附屬法規批准生效。組態 CV → CVE⁺。

### 行動 B — 狀態降級 {#action-b-status-downgrade}

若無法在合理時間內補足，則將產物的狀態降級為反映其實際組態的狀態。尚未有證明或反例的假說會進入 `[H]` 狀態（或其領域對應物：待辦清單項目、開放科學問題、待審法案）。

### 行動 C — 刪除 {#action-c-deletion}

若補足與降級皆無法產生合理的結果，則將該產物刪除。典型案例：一句未指明是在哪一個範疇中進行等同判定、且概念之間沒有形式函子的形上學斷言 *「X 即是 Y」*，不具有任何 CVE 組態。予以刪除。

### 全面移除狀態不明確的斷言 {#universal-removal-of-unclear-status-assertions}

每一個宣稱達到 `[T]` 級成熟聚合狀態的 CVE-L5 語料庫，都必須消除**沒有明確 CVE-L0 組態**的斷言。此機制依領域而特化：在數學理論中，具有 `[I]` 狀態的 CVE-L0 斷言會在標準版本定稿前被移除；在軟體工程中，*「TODO: figure out」* 這類註解會在發布前清除；在法律系統中，缺乏明確適用程序的規範會在法典編纂時剔除；在標準制定中，含糊的措辭會在定案時刪除。CVE-L5 成熟度述詞（predicate）為：**語料庫中的每一個 CVE-L0 產物都具有精確判定的 CVE 組態，且由來自[七符號分類法](./seven-symbols.md)的明確狀態所固定**。

### 表格形式的裁決規則 {#solving-rule-in-tabular-form}

依據[稽核協定](../audit-protocol.md#purpose-termination)（其中 `C` 對應於 Verum／核心門檻型別上的 `CveThresholdK`）：

| C / V / E 回答的組態 | 行動 |
|---|---|
| 三者皆為「是」 | CVE 閉合、成熟狀態、保留 |
| 兩個「是」 + 一個「否」或「部分」 | 行動 A（補足）或行動 B（降級） |
| 一個「是」 + 兩個「否」或「部分」 | 行動 B（降級為假說）或行動 C（刪除） |
| 三者皆為「否」 | 行動 C（刪除） |

裁決規則在所有領域皆一致；僅各軸線判斷「是」／「部分」／「否」的標準依領域而異。

## 11. 真值表是*封閉的* {#11-the-truth-table-is-closed}

若要新增一種具生產力的組態，勢必要麼新增一種 C/V/E 模式的組合，要麼在其中一條軸線上新增一種模式（超越現有的存在／部分／條件／外部／缺席）。Verum 的設計約束是這七種組態是*封閉的*：若無對應的 C/V/E 模式擴展，即不接納任何新變體。

這種封閉性正是*框架自身在 L6 上的 C 正向性*——當對 CVE 框架本身發問時，它會回答「真值表中具生產力的格點恰為這七種標準組態」。任何新組態都將否證此一回答。

## 12. 交互參照 {#12-cross-references}

關係標記依[三軸 §5](./three-axes.md#5-cross-references) 所引入之慣例：

- *frame:* [CVE 概觀](./overview.md) — 通用框架。
- *frame:* [三軸](./three-axes.md) — 本頁所枚舉真值表背後的 C / V / E 維度。
- *specialisation:* [七個標準符號](./seven-symbols.md) — 七個格點的符號參考手冊。
- *refinement:* [七個層級](./seven-layers.md) — 透過相同組態進行的 CVE 分層應用。
- *refinement:* [表達衛生](./articulation-hygiene.md) — CVE-L6 語域禁用規範。
- *operationalisation:* [Lifecycle 原語](../primitives/lifecycle.md) — 承載這七個符號的 ATS-V 原語。
