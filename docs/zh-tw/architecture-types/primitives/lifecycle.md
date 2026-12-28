---
sidebar_position: 5
title: "Lifecycle — CVE 7 符號分類體系"
description: "Verum 如何為每個架構製品編碼成熟度：九個變體對應至七個標準 CVE 符號。"
slug: "/zh-tw/docs/architecture-types/primitives/lifecycle"
locale: "zh-tw"
canonicalId: "architecture-types/primitives/lifecycle"
canonicalSha256: "0c6d6c7dab331a46"
---

# Lifecycle — CVE 7 符號分類體系 {#lifecycle-cve-7-symbol-taxonomy}

每個 Verum cog 都會宣告其 `ModuleShape.lifecycle`（核心中的 `Shape.lifecycle`）— 該製品在 [CVE 七符號分類體系](../cve/seven-symbols.md)中的位置。這項宣告會由稽核機制、linter、編譯器的反模式目錄，以及分別呈現開發者視角與稽核者視角的雙受眾介面所讀取。

本頁是操作參考手冊。關於七個符號背後的概念故事，請閱讀 [CVE — Constructive / Verifiable / Executable](../cve/overview.md)；關於標準符號表，請閱讀 [CVE — 七個標準符號](../cve/seven-symbols.md)。本頁假設讀者已讀過該兩份文件。

## 1. Lifecycle 變體 {#1-the-lifecycle-variant}

```verum
public type ConfidenceLevel is
    | Low | Medium | High;

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

共有九個變體 — 其中七個對應至標準 CVE 符號；另外兩個（`Plan` 與 `Obsolete`）是為了向後相容而保留的 ATS-V 舊版變體。

| 變體 | CVE 符號（`lifecycle_cve_glyph`） | 標籤（`lifecycle_tag`） | 等級（`lifecycle_rank`） | 成熟語料庫可容許？ |
|---------|-----------------------------------|-----------------------|-------------------------|---------------------------|
| `Theorem(since)` | `[T]`（`"T"`） | `"theorem"` | 6 | 是（需要完整的 CVE 閉包） |
| `Definition` | `[D]`（`"D"`） | `"definition"` | 5 | 是 |
| `Conditional(conditions)` | `[C]`（`"C"`） | `"conditional"` | 5 | 是 |
| `Postulate(citation)` | `[P]`（`"P"`） | `"postulate"` | 4 | 是 |
| `Plan(target_completion)` | `"Plan"`（舊版） | `"plan"` | 3 | 未註記時的舊版預設值 |
| `Hypothesis(confidence)` | `[H]`（`"H"`） | `"hypothesis"` | 2 | 核心要求 `@plan(...)`（`AP-034`，目前在編譯器／CLI 中會無條件觸發） |
| `Interpretation(reason)` | `[I]`（`"I"`） | `"interpretation"` | 1 | 否 — 在 `strict: true` 下禁止（`AP-035`；語料庫旗標尚未接線） |
| `Retracted(reason, repl)` | `[✗]`（`"✗"`） | `"retracted"` | 0 | 否 — 引用將產生 `AP-033` |
| `Obsolete(reason, repl)` | `[O]`（`"O"`，舊版） | `"obsolete"` | 0 | 否 — 移除前須先替換 |

## 2. 宣告位置 {#2-declaration-sites}

一個 cog 只在其 `module …;` 陳述句上的 `@arch_module(...)` 屬性中宣告一次 Lifecycle：

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
)
module my_app.checkout;
```

兩項推論：

1. **每個 cog 一個 Lifecycle。** Lifecycle 是模組層級的聲明，而非個別函式的屬性。函式層級的驗證粒度透過 `@verify(strategy)`（驗證階梯）來表達。（在 `verum_kernel::arch_parse::parse_lifecycle` 中，`Hypothesis(...)` 目前會正規化為 `ConfidenceLevel.Medium`，`Conditional(...)` 會將其條件清單正規化為空，`Retracted(...)` 會將 `replacement` 正規化為 `Maybe.None`；而 `@plan(...)` 尚未剖析至 `DiagnosticContext.has_plan_attribute`。）
2. **預設值與嚴格性。** 當 `@arch_module(...)` 省略 `lifecycle` 時，`shape_default_for_unannotated()` 會將其預設為 `Lifecycle.Plan("unspecified")`。當設定 `strict: true` 時，解析器要求具備完整的 CVE 閉包（`cve_closure` 或三個平面化的 `cve_closure_*` 欄位），`AP-035` 會拒絕 `Lifecycle.Interpretation`，`AP-037` 要求 `declarations.purpose`，且對於 `Lifecycle.Theorem(...)`，`AP-038` 要求 `declarations.substrate`。

## 3. Lifecycle 排序與引用紀律 {#3-lifecycle-ordering-and-citation-discipline}

`Lifecycle` 上的偏序（poset）在架構檢查器中是*關鍵支撐*。[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) 在每條直接引用上強制執行一條嚴格的等級不等式：

> 等級為 `R` 的 Lifecycle cog 僅能引用等級 `≥ R` 的 Lifecycle cog（只要 `citing.lifecycle.rank() > cited.lifecycle.rank()` 就會觸發違規）。

等級排序如下：

```text
Theorem(6) > {Definition, Conditional}(5) > Postulate(4) > Plan(3)
  > Hypothesis(2) > Interpretation(1) > {Retracted, Obsolete}(0)
```

此等級偏序的後果如下：

- `[T]` `Theorem` cog（等級 6）可以引用 `[T]` cog（等級 6）；引用任何等級嚴格較低的 cog（例如等級 5 的 `[D]`/`[C]`、等級 4 的 `[P]`，或等級 2 的 `[H]`）會觸發 `AP-009`。
- `[D]` `Definition` 或 `[C]` `Conditional` cog（等級 5）可以引用 `[T]`（6）、`[D]`（5）或 `[C]`（5），但不能引用 `[P]`（4）、`Plan`（3）、`[H]`（2）、`[I]`（1）或 `[✗]`/`[O]`（0）。
- `[P]` `Postulate` cog（等級 4）可以引用等級 `≥ 4` 者，依此類推沿著偏序往下。

一個常見陷阱是*遞移性*的生命週期退化（transitive lifecycle regression）：cog `A`（等級 6）引用 cog `B`（等級 6），而 `B` 又引用 cog `C`（等級 2 `[H]`）。直接邊 `A → B` 滿足 `AP-009`，但這條 2 跳鏈 `A → B → C` 會透過 `verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions` 觸發 [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)。

## 4. 逐變體操作指南 {#4-variant-by-variant-operational-guide}

每個變體都有一套建議的紀律，說明*何時使用它*、*應附加哪些屬性*，以及*如何使其成熟*。

### 4.1 `Theorem(since: Text)` — `[T]` {#4-1-theorem-since-text-t}

**適用時機：** 該 cog 已完全證明完成，其驗證聲明已在所宣告的 `VerifyStrategy` 下履行，且三個 CVE 軸（Constructive、Verifiable、Executable）皆已閉合。

**配套屬性：** 公開函式上的 `@verify(certified)`（或其他高強度策略）、完整的 `cve_closure`（記錄形式 `cve_closure: CveClosure { ... }` 或平面欄位 `cve_closure_C` / `cve_closure_V_strategy` / `cve_closure_E`），以及用於標記所引用外部成果的選填 `@framework(...)`。在**嚴格模式**下，該 cog 還必須宣告：

- `declarations.purpose: Maybe.Some(Purpose { ... })` — 界定稽核範圍的已宣告門檻（[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)）。
- `declarations.substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional)` — 認知基底揭露（[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)）。
- `declarations.anchoring: Maybe.Some(...)` — 每當 `Foundation` 位於六種 CHL 領域設定檔 `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}` **之外**時即須具備（[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)）。

**E 軸的意義。** 根據 [CVE 三軸 §3.0](../cve/three-axes.md#three-senses)，`[T]` Theorem 要求 E 具備 **`StructuralReadiness`** 的意義。「目前正在正式環境中運行」（`CurrentExecution`）與「過去曾運行」（`PostFactumChronicle`）是不同的概念；將它們與結構就緒混為一談屬於語域衝突（register collision）。

**強制執行。** 在沒有完整閉合 CVE 三元組的情況下宣告 `Lifecycle.Theorem(...)`，會在 `verum_kernel::arch_anti_pattern`（AT-2 閉包 `check_theorem_cve_required_v`）中**無論 `strict` 旗標為何**皆以 `Error` 嚴重度觸發 [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010)。由於 `CveIncomplete` 被歸類為未履行義務（`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`），一般編譯會將其顯示為帶有 `ATS-V-AP-010` 的警告，使證明債務不會沿著相依者連鎖擴散；而 `verum arch check --strict` 與 `verum audit` 則會將其視為失敗錯誤（且 `strict: true` 在解析階段即要求全部三個 CVE 欄位）。這也是為何標準程式庫標頭預設使用 `Lifecycle.Definition`：一個僅定義介面而未聲稱具備定理的模組，應誠實宣告如此，並在備妥其 CVE 閉包時一併升級為 `Theorem`。

**成熟路徑：** 無 — `[T]` 為終端狀態。若要*撤回*一個 `[T]`，請轉換為 `Lifecycle.Retracted(reason, Maybe.Some(replacement))`。

**範例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v2.1"),
    cve_closure: CveClosure {
        constructive:        Maybe.Some("my_app.crypto.poly1305.mac"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "AEAD primitive: integrity + confidentiality for the payment cog graph",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict: true,
)
module my_app.crypto.poly1305;

@verify(certified)
public fn mac(key: Key32, msg: &Bytes) -> Tag16
    where ensures (verify_mac(key, msg, result) == true);
```

### 4.2 `Definition` — `[D]` {#4-2-definition-d}

**適用時機：** 該 cog 建立一個*邊界* — 型別、權能本體項目（capability ontology entries）、組態常數。此處沒有需要證明的定理；這些定義本身即為內容。

**配套屬性：** 用於協定推導的 `@derive(...)`、用於涉及 FFI 之記錄的 `@repr(C)`。

**成熟路徑：** 無 — `Definition` 為終端狀態。若該邊界日後增添了需要形式化履行的定理，請連同完整的 CVE 閉包一併升級為 `Conditional` 或 `Theorem`。

**範例：**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
public type Port        is Int { 1 <= self && self <= 65535 };
public type MaxRetries  is Int { 0 <= self && self <= 100 };
```

### 4.3 `Conditional(conditions: List<Text>)` — `[C]` {#4-3-conditional-conditions-list-c}

**適用時機：** 該 cog 是*在所列假設條件下*完成證明的。在這些假設之外，該 cog 的聲明不適用。當證明依賴於外部不變量（作業系統保證、硬體行為或明確的協定前置條件）時特別有用。

**配套屬性：** 在履行條件性質的函式上標註 `@verify(formal)`（或更高強度）。

**成熟路徑：** 履行這些條件（移至 `[T]`），或在條件無法滿足時降級為 `[H]`。

**範例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
        "process has CWD permissions on the target tree",
    ]),
)
module my_app.fs.canonical;
```

*（注意：`parse_lifecycle` 目前接受 `Lifecycle.Conditional(...)`，並在剖析後的 `Shape` 中儲存空的條件清單。）*

### 4.4 `Postulate(citation: Text)` — `[P]` {#4-4-postulate-citation-text-p}

**適用時機：** 該 cog 在*沒有*內部證明的情況下，憑藉外部引用的強度而被接受：例如經過同儕審查的論文、已發表的證明語料庫，或核心履行公理（kernel discharge axiom）。

**配套屬性：** 在假定公理（postulated axioms）上標註 `@framework(name, "citation")` 或 `@kernel_discharge("...")`，以便 `verum audit --framework-axioms` 與 `verum audit --arch-discharges` 能將其列舉出來。

**成熟路徑：** 通常為終端狀態。若要將一項假定內部化（以內部證明取代外部信任），請升級至 `[C]` 或 `[T]`，並移除框架公理引用。

**範例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "Joux 2009 · 'Algorithmic Cryptanalysis' · Theorem 4.2"
    ),
)
module my_app.crypto.security_arguments;

@framework(joux_2009, "Theorem 4.2 — generic group lower bound")
public axiom generic_group_lower_bound() -> Bool;
```

### 4.5 `Plan(target_completion: Text)` — *（舊版）* {#4-5-plan-targetcompletion-text-legacy}

**適用時機：** 已承諾投入的工作，但尚未實作。有別於 `[P]` Postulate（其具備外部引用支撐）。同時也是 `shape_default_for_unannotated()` 中 `lifecycle` 的預設值（`Lifecycle.Plan("unspecified")`）。

**保留原因：** 現有的 `@arch_module(lifecycle: Lifecycle.Plan(...))` 宣告仍維持向後相容支援。

**替代指引：** 新程式碼應優先使用 `Lifecycle.Hypothesis(ConfidenceLevel.Medium)` 搭配明確的成熟計畫（須注意 `@plan(...)` 尚未接線至 `DiagnosticContext.has_plan_attribute`）；有引用的假設請用 `Postulate`；條件證明請用 `Conditional`。

**稽核處理方式：** `Plan` 具有等級 `3`（高於等級 2 的 `Hypothesis`，低於等級 4 的 `Postulate`），以及標籤 `"plan"` / 符號 `"Plan"`。它本身不會觸發錯誤，但較高等級的 cog（`Theorem`、`Definition`、`Conditional`、`Postulate`）若引用 `Plan` cog 將會觸發 `AP-009 LifecycleRegression`。

### 4.6 `Hypothesis(confidence: ConfidenceLevel)` — `[H]` {#4-6-hypothesis-confidence-confidencelevel-h}

**適用時機：** 尚無證明或測試的推測或積極設計階段。在核心述詞 `check_hypothesis_without_maturation_plan` 中，缺少 `ctx.has_plan_attribute` 的 `[H]` cog 會觸發 [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034)（嚴格模式下為 `Error`，軟性模式下為 `Warning`）。在目前的編譯器與 CLI 階段中，`@plan(...)` 尚未剖析至 `has_plan_attribute`，因此每個 `Lifecycle.Hypothesis` cog 都會觸發 `AP-034`（且 `parse_lifecycle` 會將剖析後的信心水準正規化為 `ConfidenceLevel.Medium`）。

**配套屬性：** `@plan(target: "...", milestones: [...])`（在接線至 `has_plan_attribute` 之前僅作為文件慣例）。

**成熟路徑：** 隨著該 cog 逐漸成熟，可轉換至：

- `Conditional(...)`（當已存在於明確假設下的證明時），
- `Theorem(...)`（當已存在無條件證明且具備完整 CVE 閉包時），或
- `Retracted(...)`（若該假設被放棄或遭反駁）。

**範例：**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(
    target:     "v0.5",
    milestones: ["spec drafted", "POC built", "verified", "shipped"],
)
module my_app.experimental.zk_proof;
```

### 4.7 `Interpretation(reason: Text)` — `[I]` {#4-7-interpretation-reason-text-i}

**適用時機：** 該 cog 已寫下，但三個 CVE 軸皆付之闕如，且沒有成熟計畫。*僅供過渡時期使用*。一個成熟的語料庫包含零個 `[I]` 項目 — 每個 Interpretation 在發佈前都必須成熟為更高狀態，或被移除。

在 `strict: true` 模式下（或在核心檢查中設定 `ctx.in_mature_corpus` 時——`phase_ats_v` 與 `verum audit --arch-corpus` 目前均將 `in_mature_corpus` 保留為 `false`，因此在編譯器／CLI 路徑上僅 `strict: true` 會觸發它），宣告 `Lifecycle.Interpretation(...)` 會觸發 [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)（`Error`），且 `lifecycle_is_mature_corpus_forbidden` 僅對 `Interpretation` 回傳 `true`。

**成熟路徑：** 予以證明（`→ [T]` / `[C]`）、附上計畫並降級（`→ [H]` + `@plan(...)`），或予以刪除。

### 4.8 `Retracted(reason: Text, replacement: Maybe<Text>)` — `[✗]` {#4-8-retracted-reason-text-replacement-maybe}

**適用時機：** 該製品已被刻意撤回 — 遭到反駁、棄用或自範疇中移除。該紀錄會作為*反面教材*保留在稽核編年史中。

從任何非撤回（non-retracted）的 lifecycle 引用 `[✗]` cog 時，無論引用者本身的等級為何，都會以 `Error` 嚴重度觸發 [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)。（一個 `[✗]` cog 引用另一個 `[✗]` cog 則允許用於編年史連結。）

**範例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Retracted(
        "weak primitive — deprecated by NIST SP 800-131A",
        Maybe.Some("my_app.crypto.aes256_gcm"),
    ),
)
module my_app.crypto.des_legacy;
```

*（注意：`parse_lifecycle` 目前擷取第一個字串引數作為 `reason`，並將 `replacement` 設為 `Maybe.None`。）*

### 4.9 `Obsolete(reason: Text, replacement: Maybe<Text>)` — *（舊版）* {#4-9-obsolete-reason-text-replacement-maybe-legacy}

**適用時機：** 已棄用並排定移除。相較於 `[✗]` Retracted 較不嚴格：在呼叫端遷移期間該製品仍能運作，且引用它不會觸發 `AP-033`（不過較高等級的 cog 引用等級 0 的 `Obsolete` cog 仍會觸發 `AP-009 LifecycleRegression`）。

**替代指引：** 新程式碼應優先使用 `Lifecycle.Retracted(reason, Maybe.Some(replacement))` 進行明確撤回，並使用 `Lifecycle.Definition` 標註 `[D]` 邊界模組。

## 5. 編譯期檢查摘要 {#5-compile-time-checks-summary}

架構型別檢查器在 `verum_kernel::arch_anti_pattern` 與 `verum_kernel::arch_parse` 中強制執行以下與 Lifecycle 相關的檢查：

| 檢查項目 | 代碼 / 錯誤 | 觸發時機 |
|-------|--------------|---------------|
| 引用者 cog 具有嚴格高於被引用 cog 的等級 | [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009)（`ATS-V-AP-009`） | 直接引用 |
| 遞移鏈（`depth ≥ 2`）抵達較低等級的 cog | [`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)（`ATS-V-AP-024`） | 遞移對等節點走訪 |
| `Lifecycle.Theorem(...)` 缺乏完整 CVE 閉包（或 `strict: true` 缺少 CVE 軸） | [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010)（`ATS-V-AP-010`） / `ArchParseError.MissingRequired` | 宣告 / arch-check |
| 活躍 cog 引用 `[✗]` `Retracted` cog | [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)（`ATS-V-AP-033`） | 直接引用 |
| `[H]` `Hypothesis` 缺少 `has_plan_attribute` | [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034)（`ATS-V-AP-034`） | 宣告位置（`@plan` 尚未接線，故目前對所有 `Hypothesis` cog 皆會觸發） |
| 在 `strict: true`（或核心 `in_mature_corpus`）中出現 `[I]` `Interpretation` | [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)（`ATS-V-AP-035`） | 宣告位置（編譯器／CLI 中為 `strict: true`） |
| 嚴格 `[T]` `Theorem` 缺少 `declarations.substrate` | [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)（`ATS-V-AP-038`） | 宣告位置 |
| 非 CHL 基礎下的 `[T]` `Theorem` 缺少 `declarations.anchoring` | [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)（`ATS-V-AP-039`） | 宣告位置 |

所有這些檢查皆於編譯期或稽核期靜態執行，具備零執行期開銷。

## 6. 稽核期列舉 {#6-audit-time-enumeration}

`verum audit --arch-corpus` 會走訪每一個已註記的 cog，在整個語料庫上執行全部 46 項反模式檢查、印出每個 cog 的表格，並寫入 `target/audit-reports/arch-corpus.json`（其中記錄每個 cog 的 `lifecycle_tag`、`foundation`、`stratum`、`mount_count` 與 `violations`）：

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  my_app.crypto.poly1305                    zfc_two_inacc   l_fnd     2        0
  my_app.config.types                       zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

傳入 `--format json` 可直接將結構化 JSON 酬載輸出至 stdout，供下游歸檔或生命週期分布查詢使用。

## 7. 程式化存取 {#7-programmatic-access}

兩端皆揭露對齊的純資料存取函式，並由 [`cross-side-pin`](../cross-side-pin.md) 加以釘選：

**Verum 端（`core.architecture.types`）：**

- `lifecycle_tag(lc: Lifecycle) -> Text` — 單一權杖標籤（`"theorem"`、`"definition"`、`"conditional"`、`"postulate"`、`"plan"`、`"hypothesis"`、`"interpretation"`、`"retracted"`、`"obsolete"`）。
- `lifecycle_cve_glyph(lc: Lifecycle) -> Text` — 標準符號（`"T"`、`"D"`、`"C"`、`"P"`、`"Plan"`、`"H"`、`"I"`、`"✗"`、`"O"`）。
- `lifecycle_rank(lc: Lifecycle) -> Int` — `AP-009` 與 `AP-024` 所使用的整數等級 `0..=6`。
- `lifecycle_is_mature_corpus_forbidden(lc: Lifecycle) -> Bool` — 當且僅當為 `Interpretation(_)` 時為 `true`。

**核心端（`verum_kernel::arch::Lifecycle`）：**

- `lifecycle.meta() -> LifecycleMeta` — 回傳 `{ tag, cve_glyph, rank }` 的單一真相來源。
- `lifecycle.tag()`、`lifecycle.cve_glyph()`、`lifecycle.rank()` 與 `lifecycle.is_mature_corpus_forbidden()` — 對 `meta()` 的投影（projections）。

## 8. 交叉參考 {#8-cross-references}

- [CVE 概觀](../cve/overview.md) — 通用正確性框架。
- [CVE — 七個標準符號](../cve/seven-symbols.md) — 符號參考表。
- [CVE — 七層架構](../cve/seven-layers.md) — Lifecycle 在 CVE 分層應用中所處的位置。
- [Shape](./shape.md) — Lifecycle 所屬的彙總載體。
- [反模式 AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)
- [反模式 AP-010 CveIncomplete](../anti-patterns/classical.md#ap-010)
- [反模式 AP-024 TransitiveLifecycleRegression](../anti-patterns/articulation.md#ap-024)
- [反模式 AP-033 RetractedCitationUse](../anti-patterns/articulation.md#ap-033)
- [反模式 AP-034 HypothesisWithoutMaturationPlan](../anti-patterns/articulation.md#ap-034)
- [反模式 AP-035 InterpretationInMatureCorpus](../anti-patterns/articulation.md#ap-035)
