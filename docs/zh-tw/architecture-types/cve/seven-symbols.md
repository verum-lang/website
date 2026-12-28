---
sidebar_position: 4
title: "CVE — 七個標準符號"
description: "用以分類每一個 Verum 產物的七符號分類法：[T] [D] [C] [P] [H] [I] [✗]。"
slug: "/zh-tw/docs/architecture-types/cve/seven-symbols"
locale: "zh-tw"
canonicalId: "architecture-types/cve/seven-symbols"
canonicalSha256: "3ae3b2ad64344617"
---

# CVE — 七個標準符號 {#cve-seven-canonical-symbols}

## 文件 CVE 自我套用 {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "canonical glyph-by-glyph specification of the seven-symbol status taxonomy",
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

`Lifecycle`：`[D]` 定義（此處定義了七個符號；下游位置使用這些定義）。跨端釘選測試：`crates/verum_kernel/tests/k_arch_v_alignment.rs` 中的 `pin_lifecycle_variants_aligned`。

每一個 Verum 產物皆攜帶七個標準 CVE 狀態中的恰一個，並以精簡的符號（glyph）呈現。這些符號廣泛用於稽核報告、[`Lifecycle`](../primitives/lifecycle.md) ATS-V 原語，以及編譯器、靜態分析器（linter）與 LSP 所發出的診斷訊息中。

這七個符號涵蓋了 [CVE 真值表](./seven-configurations.md) 中*每一個*具生產力的格點。未列於表中的組態並非遭到遺漏——它們在實務上要麼屬於過渡狀態，要麼不可達（例如「可驗證但不可構造」的宣稱並不穩定）。

## 1. 分類法一覽 {#1-the-taxonomy-at-a-glance}

| 符號 | 變體名稱 | C | V | E | 一行摘要 |
|---|---|---|---|---|---|
| `[T]` | Theorem（定理） | 存在 | 存在 | 存在 | 完全閉包 — 已證明、可執行、最強的宣稱。 |
| `[D]` | Definition（定義） | 存在 | 平庸 | 存在 | 以律令劃定邊界；無須證明。 |
| `[C]` | Conditional（條件式） | 條件 | 條件 | 條件 | 在所列假設下獲得證明。 |
| `[P]` | Postulate（公設） | 存在 | 外部 | 存在 | 透過外部引用加以接納。 |
| `[H]` | Hypothesis（假說） | 部分 | 缺席 | 缺席 | 具推測性，附帶成熟化計畫。 |
| `[I]` | Interpretation（詮釋） | 缺席 | 缺席 | 缺席 | 僅具描述性；過渡性狀態。 |
| `[✗]` | Retracted（撤回） | 不適用 | 不適用 | 不適用 | 已撤銷；保留記錄作為負面範例。 |

此外另保留一個遺留狀態 `Obsolete`（由 `lifecycle_cve_glyph` 呈現為 `"O"`），代表「已棄用，預定移除」。它比 `[✗]` 撤回更*寬鬆*：該產物仍可運作，但預期將被取代。新程式碼對於刻意撤銷應優先使用 `[✗]`。

### 1.1. E（可執行性）的三種意義 {#three-senses-of-e}

CVE-E 軸線釐清了「可執行」的三種在操作上截然不同的意義——標準消歧義請參閱[三軸 §3.0](./three-axes.md#three-senses)：

| 意義 | 含義 | 是否為 E 的標準意義？ |
|---|---|---|
| **結構就緒性（Structural readiness）** | 產物具備一個可部署於適當環境的可運作表示 | 是 — 這正是 E 軸的內涵 |
| **當下執行（Current execution）** | 產物目前正在正式環境中運行 | 更強 — 刻畫 L0 成熟度，而非 E 軸 |
| **事後編年史（Post-factum chronicle）** | 累積的過往執行歷史 | §15 反脆弱編年史的材料，而非 E 軸 |

Verum 端的 `ExecutabilitySense` 列舉（`core.architecture.types.ExecutabilitySense`）公開了這三者；健全性釘選測試 `executability_sense_canonical_unique`（`core/architecture/types.vr`）強制只有唯一一項（`StructuralReadiness`）能錨定 CVE-E。混用這些意義屬於語域衝突（register collision），並會產生靜默的稽核編年史缺陷（稽核讀起來像是「可執行」，但該產物實際上無法部署，反之亦然）。

七符號分類法係以**結構就緒性**的意義來處理 E：`[T]` 定理要求產物必須是可部署的，而不僅僅是「今天正在跑」或「昨天跑過」。

## 2. Lifecycle 偏序集 {#2-the-lifecycle-poset}

這七個符號（加上遺留的 `Plan` 與 `Obsolete`）在 `rank` 下構成一個偏序集（poset）。[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) 反模式利用此偏序關係，拒絕從高階產物指向嚴格低階產物的引用。

```text
  rank 6  [T] Theorem ───────────────────────────────────────────┐
                                                                 │
  rank 5  [D] Definition ── [C] Conditional ── (同階)            │
                                                                 │
  rank 4  [P] Postulate                                          │
                                                                 │
  rank 3  Plan (ATS-V 遺留 — 已承諾但尚未建置)                   │
                                                                 │
  rank 2  [H] Hypothesis                                         │
                                                                 │
  rank 1  [I] Interpretation                                     │
                                                                 │
  rank 0  [✗] Retracted ── [O] Obsolete ── (同階)                │
                                                                 │
   ↑ 高階產物「可以」引用高階產物 ───────────────────────────────┘
   ↓ 高階產物「絕不可」引用低階產物
```

此偏序並非全序——`[D]` 與 `[C]` 為同階（rank 5），而 `[✗]` 與 `[O]` 為同階（rank 0）。此偏序關係會跨越 `import`、`mount` 以及 `composes_with` 邊界而保持不變。當一個 `[T]` cog 引用一個 `[H]` cog 時，編譯時期會產生 `LifecycleRegression` 診斷訊息，列出引用方 cog 的名稱、被引用方 cog 的名稱以及階層差。

## 3. 逐符號規格說明 {#3-glyph-by-glyph-specification}

### 3.1 `[T]` 定理（Theorem）— 完整 CVE 閉包 {#3-1-t-theorem-full-cve-closure}

**變體：** `Lifecycle.Theorem(since)`

**CVE：** C ∧ V ∧ E — 三條軸線皆為正向。

**構造子：** 明確、可計算、一等公民。
**檢查：** 演算法性、有界、可由核心檢查。
**可執行性：** 可萃取為無需執行時期驗證後備方案的可執行程式碼。

**使用時機：** 產物已完全獲得證明、該證明已由可信核心重新檢查，且執行時期行為與規格相符。這是 Verum 所能做出的最強宣稱。`Theorem` cog *可以*被任何其他生命週期引用、可以萃取至任何目標平台，且是唯一適合標記為「安全關鍵（safety-critical）」的生命週期。

**實務範例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    cve_closure_C: "my_app.crypto.aead.encrypt",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum test",
)
@verify(certified)
module my_app.crypto.aead;

public fn encrypt(key: Key32, nonce: Nonce, plaintext: &Bytes)
    -> Bytes
    where ensures (decrypt(key, nonce, result) == Maybe.Some(plaintext))
{ … }
```

`@verify(certified)` 修飾會以交叉驗證的驗證引擎消解後置條件（post-condition）、匯出證明憑證，並透過核心重新檢查。`Lifecycle.Theorem("v1.0")` 標註（連同其依 AT-2 / `AP-010` 強制規定的 CVE 閉包欄位）會在架構層釘選這項事實。

### 3.2 `[D]` 定義（Definition）— 以律令劃定邊界 {#3-2-d-definition-boundary-by-fiat}

**變體：** `Lifecycle.Definition`

**CVE：** C ∧ 平庸 ∧ E — 構造子存在、檢查平庸（定義沒有待驗證的命題內容），且在平庸意義下可執行（定義化約為自身）。

**使用時機：** 產物建立了一道*邊界*——例如型別宣告、權能本體（capability ontology）條目或基礎常數。沒有待證明的定理；定義*本身*即為內容。

**實務範例：**

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.config.types;

public type DatabaseUrl is Text { self.starts_with("postgres://") };
```

`DatabaseUrl` 定義了在此程式碼庫中何謂資料庫 URL。定義本身沒有需要證明的定理；產生 `DatabaseUrl` 的下游程式碼必須滿足該精化，但此定義的 CVE 狀態為 `[D]`。

### 3.3 `[C]` 條件式（Conditional）— 在假設下成立之證明 {#3-3-c-conditional-proven-under-hypotheses}

**變體：** `Lifecycle.Conditional(conditions: List<Text>)`

**CVE：** C ∧ V ∧ E — *相對於所列條件*。在這些條件之外，產物是未定義的；在條件之內，它可視同 `[T]` 定理。

**使用時機：** 證明依賴於產物本身並未消解的假設——通常是權能限制、環境不變量或外部健全性宣稱。條件會逐字列出，以便下游稽核員在呼叫端驗證它們。

**實務範例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Conditional([
        "host platform is POSIX-compliant",
        "fs.realpath returns a canonical path",
    ]),
)
@verify(formal)
module my_app.fs.canonical;

public fn canonicalise(path: &Text) -> Result<Text, Error>
    where ensures (result is Result.Ok(c) => is_absolute(c) && no_dotdot(c))
{ … }
```

該函式的正確性以 `fs.realpath` 回傳標準路徑為條件——這是外圍作業系統必須對程式履行的屬性。稽核員從外部驗證這些條件；該產物本身則為 `[C]`。

### 3.4 `[P]` 公設（Postulate）— 透過引用接受 {#3-4-p-postulate-accepted-via-citation}

**變體：** `Lifecycle.Postulate(citation: Text)`

**CVE：** C ∧ 外部 ∧ E — 構造子存在、檢查委派給外部可信基礎，且可執行。

**使用時機：** 產物在*無*內部證明的情況下，憑藉外部引用的強度獲得接納：例如同儕審查論文、已發表的證明語料庫，或核心消解公理。引用為必填且須可機讀。

**實務範例：**

```verum
@arch_module(
    lifecycle: Lifecycle.Postulate(
        "verum_internal · core/proof/kernel_bridge · K-Universe-Ascent"
    ),
)
module my_app.universe.bridge;

@framework(verum_internal_meta, "K-Universe-Ascent (kernel rule)")
public axiom k_universe_ascent_admitted() -> Bool;
```

此 cog 宣告其內容奠基於核心的 `K-Universe-Ascent` 規則，而該規則本身已為可信基礎所接納。請注意，`@framework(...)` 必須附掛在模組內部的 `axiom` / `theorem` / `lemma` / `corollary` 宣告上（而非 `module` 標頭本身），`verum audit --framework-axioms` 才會枚舉每一個被引用的項目。

### 3.5 `[H]` 假說（Hypothesis）— 附帶計畫的推測 {#3-5-h-hypothesis-speculative-with-a-plan}

**變體：** `Lifecycle.Hypothesis(confidence: ConfidenceLevel)`

**CVE：** C-部分 ∧ V-缺席 ∧ E-缺席 — 表述可能存在，但既無檢查也無可執行形式。

**使用時機：** 該產物是團隊正在進行的一項*賭注（bet）*——已經表述、附有信心等級分級（`Low` / `Medium` / `High`），但既未證明也未實作。`[H]` 產物會搭配成熟化計畫；在核心目錄中，沒有計畫的假說會觸發 [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034)。（在目前的剖析器／編譯器階段中，`@plan(...)` 尚未接線至 `DiagnosticContext.has_plan_attribute`，因此 `AP-034` 目前會在每個 `Lifecycle.Hypothesis` cog 上觸發；`parse_lifecycle` 亦會將 `Hypothesis(...)` 正規化為 `ConfidenceLevel.Medium`、將 `Conditional(...)` 正規化為空的條件串列，並將 `Retracted(...)` 正規化為 `replacement: Maybe.None`。）

**實務範例：**

```verum
@arch_module(lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.Medium))
@plan(target: "v0.5", milestones: ["spec drafted", "POC built", "verified"])
module my_app.experimental.zk_proof;
```

此 cog 處於積極設計階段。正式環境程式碼絕不可引用它：從 `[T]` 定理（rank 6）或任何更高階的 cog 引用 `[H]`（rank 2）會觸發 `AP-009 LifecycleRegression`（而多跳鏈則會觸發 `AP-024 TransitiveLifecycleRegression`）。

### 3.6 `[I]` 詮釋（Interpretation）— 僅具描述性 {#3-6-i-interpretation-descriptive-only}

**變體：** `Lifecycle.Interpretation(reason: Text)`

**CVE：** C-缺席 ∧ V-缺席 ∧ E-缺席 — 三條軸線皆不存在。該產物*僅*作為描述性散文存在。

**使用時機：** *過渡性* — 產物已被寫下，但尚未以任何更高階的狀態重新表述。成熟的語料庫必須包含零個 `[I]` 條目。[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) 會標記出在 `strict: true` 模式或成熟語料庫中宣告的任何 `[I]` 標註；該診斷訊息會迫使作者要麼升級它（附帶計畫的 `[H]`、附帶條件的 `[C]` 或更高），要麼移除該標註。

**為何它完全存在：** 在早期的架構探索期間，部分產物會在任何 C/V/E 機制實現之前就被寫下。將此狀態命名為 `[I]` 而非「待辦（todo）」，能迫使團隊明確地使其成熟或明確地撤回——不存在從 `[I]` 悄悄進入「正式環境」的路徑。

### 3.7 `[✗]` 撤回（Retracted）— 已撤銷 {#37-retracted--withdrawn}

**變體：** `Lifecycle.Retracted(reason: Text, replacement: Maybe<Text>)`

**CVE：** 不適用 — 該產物已被撤銷。

**使用時機：** 先前宣告的產物已遭反駁、棄用或取代。其記錄會作為*負面範例*保留在稽核編年史中，但任何作用中的 cog 都不可引用 `[✗]`。

`[✗]` 標註必須攜帶：

1. `reason` — 為何撤回？（遭反駁、已被取代、自範圍移除等）
2. 選用的 `replacement` — 若有，取代它的標準產物名稱為何。

從作用中的生命週期引用 `[✗]` cog 會產生編譯時期錯誤（[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033)）。

## 4. 遺留的 `Plan` 與 `Obsolete` 變體 {#4-the-legacy-plan-and-obsolete-variants}

為了向下相容，另存在兩個 `Lifecycle` 變體：

- **`Plan(target_completion: Text)`** — ATS-V 遺留變體，代表「已承諾但尚未實作」。有別於 `[P]` 公設；`lifecycle_cve_glyph` 會回傳字面字串 `"Plan"`（位於七符號字母表之外）。新程式碼應優先使用 `[H]` 假說（搭配成熟化計畫；注意 `@plan(...)` 尚未接線至 `has_plan_attribute`），或帶有存根實作的 `[D]` 定義。
- **`Obsolete(reason: Text, replacement: Maybe<Text>)`** — 代表「已棄用，預定移除」的遺留變體（由 `lifecycle_cve_glyph` 呈現為 `"O"`；核心欄位為 `deprecation_reason`）。有別於 `[✗]` 撤回：該產物仍可運作，但預期將被取代。歷史產物保留此變體；新的棄用應優先使用 `[✗]`。

七個標準符號是*主要的*分類法；遺留變體僅為遷移目的而存在。

## 5. 各介面上的符號呈現方式 {#5-glyph-rendering-across-surfaces}

| 介面 | `[T]` 定理的呈現方式 |
|---|---|
| 原始碼（Verum） | `Lifecycle.Theorem("v1.0")` |
| 診斷訊息 | `[T]` |
| 核心 `verum_kernel::arch::Lifecycle::meta()` | `tag = "theorem"`, `cve_glyph = "T"`, `rank = 6` |
| 稽核語料庫 JSON（`--arch-corpus`） | `"lifecycle_tag": "theorem"` |
| LSP 懸停提示（`verum_lsp/src/hover.rs`） | 尚未呈現（LSP 懸停提示目前僅顯示項目型別／文件，尚未顯示 `@arch_module` / `Lifecycle` 符號） |

`verum export` 僅支援 `typed-ir` 與 `owl2-fs`，並會以結束碼 `106` 採安全失敗（fail-closed）方式拒絕外部證明輔助工具定理匯出（`coq`、`lean`、`agda`、`dedukti`、`metamath`）；僅有抽象的核心規則綱要目錄會由 `verum audit --kernel-soundness` 另行輸出。

呈現方式在各版本之間維持穩定。標準符號權杖為 `"T"`、`"D"`、`"C"`、`"P"`、`"H"`、`"I"`、`"✗"`（Unicode ballot X，U+2717），外加遺留 `Obsolete` 的 `"O"` 與遺留 `Plan` 的 `"Plan"`。

## 6. 透過程式存取 cog 的 CVE 符號 {#6-programmatic-access-to-a-cog-s-cve-glyph}

在 **Rust 核心端**，`verum_kernel::arch::Lifecycle` 公開了 `.cve_glyph() -> &'static str`、`.tag() -> &'static str` 以及 `.rank() -> u8`（皆為 `verum_kernel::arch::Lifecycle::meta()` 上的精簡投影）。

在 **Verum 標準程式庫端**，`core.architecture.types` 公開了對應的純資料函式 `lifecycle_cve_glyph`、`lifecycle_tag` 以及 `lifecycle_rank`，作用於 `ModuleShape.lifecycle`：

```verum
mount core.architecture.types.{lifecycle_cve_glyph, lifecycle_tag};

let lifecycle = shape.lifecycle;
print(f"status: {lifecycle_cve_glyph(lifecycle)} ({lifecycle_tag(lifecycle)})");
// status: T (theorem)
```

工具鏈與 Verum 端的使用者應呼叫這些標準存取子（accessor），而非從變體名稱重新推導符號。完整的 `Lifecycle` 型別宣告與輔助函式清單請參閱 [`core.architecture.types.Lifecycle`](../primitives/lifecycle.md)。

## 7. 交互參照 {#7-cross-references}

關係標記依[三軸 §5](./three-axes.md#5-cross-references) 所引入之慣例：

- *frame:* [三軸](./three-axes.md) — 其組態產生這七個符號的正交 C/V/E 軸線。
- *frame:* [七種組態](./seven-configurations.md) — 每個符號背後的真值表語意。
- *refinement:* [七個層級](./seven-layers.md) — CVE 框架跨物件／證明／方法／基礎／形態／溝通／框架的分層應用。
- *refinement:* [表達衛生](./articulation-hygiene.md) — CVE-L6 自我套用的語域禁止規範。
- *operationalisation:* [primitives/lifecycle](../primitives/lifecycle.md) — 承載這些符號的 ATS-V `Lifecycle` 原語。
- *operationalisation:* [`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) 與 [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) — 消費此生命週期排序的反模式。
