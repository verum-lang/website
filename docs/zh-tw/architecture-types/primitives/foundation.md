---
sidebar_position: 6
title: "Foundation — 元理論設定檔"
description: "Foundation 原語：ZfcTwoInacc、Hott、Cubical、Cic、Mltt、Eff 與 CustomFoundation — 每個 cog 都須宣告其證明語料庫所依據的基礎設定檔。"
slug: "/zh-tw/docs/architecture-types/primitives/foundation"
locale: "zh-tw"
canonicalId: "architecture-types/primitives/foundation"
canonicalSha256: "aef57ac7ef4c4b2b"
---

# Foundation — 元理論設定檔 {#foundation-meta-theoretic-profile}

在 ATS-V 中，**foundation（基礎）**是指一個 cog 的證明語料庫所依據的元理論設定檔。Verum 的驗證機制允許存在多種基礎，但並非任一對基礎都自動相容 — 若未透過明確的函子橋接（functor-bridge）而組合兩個彼此基礎相互矛盾的 cog，將會觸發 [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005)。

Foundation 原語回答了「*這個 cog 的證明語料庫存於哪個數學宇宙之中？*」這個問題。跨基礎引用與基礎設定檔可透過 `verum audit --framework-axioms`、`verum audit --foundation-profiles`、`verum audit --framework-conflicts` 以及 `verum audit --arch-corpus` 進行稽核。

## 1. Foundation 變體 {#1-the-foundation-variant}

```verum
public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);   // (name, framework_corpus)
```

六種標準設定檔加上一個自訂擴充出口（在核心端對應為 `verum_kernel::arch::Foundation::Custom { name, framework_corpus }`）：

| Foundation | 標籤（`foundation_tag`） | 含義 | 典型用途 |
|------------|------------------------|---------|-------------|
| **`ZfcTwoInacc`** | `"zfc_two_inacc"` | Zermelo-Fraenkel 集合論 + 2 個強不可達基數（strongly inaccessible cardinals） | 預設值。Verum 的核心規則在此設定檔下為健全（sound）。 |
| **`Hott`** | `"hott"` | 同倫型別論（Homotopy Type Theory，單價基礎） | 高階歸納型別（higher inductive types）、等價即相等（equivalences-as-equality）。 |
| **`Cubical`** | `"cubical"` | 立方型別論（Cubical Type Theory） | HoTT 路徑型別（path types）的計算性詮釋。 |
| **`Cic`** | `"cic"` | 歸納構造演算（Calculus of Inductive Constructions） | Coq/Rocq 風格的依賴歸納型別論。 |
| **`Mltt`** | `"mltt"` | Martin-Löf 型別論 | 依賴型別論的直覺主義核心。 |
| **`Eff`** | `"eff"` | 有效拓撲（Effective Topos） | Hyland 的可實現性拓撲（constructive realizability semantics）。 |
| **`CustomFoundation(name, framework_corpus)`** | `"custom"` | 專案特定 | 引用已註冊框架語料庫的使用者自訂基礎。 |

## 2. 預設值 — `ZfcTwoInacc` {#2-the-default-zfctwoinacc}

當 `@arch_module(...)` 未指定 foundation 時，編譯器預設使用 `Foundation.ZfcTwoInacc`。在此基礎下：

- Verum 的核心規則已被證明為健全。
- 可信基底核心（trusted-base kernel）的宇宙階層具有可詮釋性。
- 反射塔（reflection tower）的有限反射診斷得以履行。

### 標籤使用慣例 {#tag-usage-convention}

`Foundation` 變體型別擁有七個建構子，而 `ZfcTwoInacc` 是整個 `core/` 通用（包含 `core/math/hott.vr` 與 `core/math/cubical.vr`）的標準標籤。這些模組雖然*揭露*了 HoTT 與立方（cubical）原語，但其 `.vr` 原始碼本身實作於 Verum 的標準 ZFC 元理論之中。

非 ZFC 的標準變體（`Hott`、`Cubical`、`Cic`、`Mltt`、`Eff`）僅保留給那些自身 `.vr` 語意需要該基礎的公理才能維持健全性的 cog。在 `verum_kernel::arch_anti_pattern` 中，宣稱與所引用公理相矛盾的基礎對應於 [`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023)（目前於核心測試／探針中驅動驗證；`phase_ats_v` 與 `verum audit --arch-corpus` 尚未填入 `foundation_forgeries`）。

## 3. 基礎相容性表 {#3-foundation-compatibility-table}

`foundation_directly_subsumed_by(src, target)`（對應 `verum_kernel::arch::Foundation::directly_subsumed_by`）在沒有明確橋接的情況下，僅承認同一性（identity）與兩項不對稱的標準涵攝關係（inclusion）：

| `src` | `target` | 依據 |
|-------|----------|---------------|
| `F` | `F`（任意標準 `F`） | 同一性（反身性） |
| `Mltt` | `Cic` | CIC 涵攝 Martin-Löf 型別論（MLTT + 歸納族） |
| `Hott` | `Cubical` | 立方型別論涵攝經典書本版 HoTT（Book HoTT） |

`foundation_directly_subsumed_by` 刻意設計為**不對稱**：`foundation_directly_subsumed_by(Cic, Mltt)` 為 `false`，且 `foundation_directly_subsumed_by(Cubical, Hott)` 為 `false`（由 `core.architecture.types` 中的 `foundation_canonical_inclusions_hold()` 鎖定）。

當組合兩個 cog `A` 與 `B` 時，`check_foundation_drift`（`AP-005`）、`compose(A, B)` 與 `CorpusInvariant.FoundationConsistency` 僅在 `A.foundation == B.foundation` 或任一方向成立直接涵攝（`Mltt ↔ Cic`、`Hott ↔ Cubical`）時才接受該配對。所有跨典範配對 — 例如 `ZfcTwoInacc ↔ Hott`、`ZfcTwoInacc ↔ Cic`、`ZfcTwoInacc ↔ Mltt`，或任何涉及 `CustomFoundation` 的配對 — 都需要明確的函子橋接。

## 4. 橋接基礎 — `@framework(bridge_corpus, ...)` 與 `@arch_corpus` {#4-bridging-foundations-framework-bridgecorpus-and-archcorpus}

當分屬不相容基礎的兩個 cog 需要組合時，ATS-V 透過兩個屬性介面記錄跨基礎接縫：

1. **在橋接公理或定理上的引用標記**，透過 `@framework(bridge_corpus, "...")`：

```verum
@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model of UF (Hott → ZfcTwoInacc)")
public axiom lift_hott_to_zfc() -> Bool;
```

2. **語料庫層級的橋接宣告**，透過 `@arch_corpus(foundation_bridges: [...])`（由 `verum_kernel::arch_parse::parse_arch_corpus` 解析，目前在核心單元測試之外尚未有編譯器／CLI 呼叫端）：

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.research.eq_proofs", "hott_to_zfc_simplicial_bridge"),
    ],
)
module my_app.root;
```

關於目前檢查器接線的說明：

- `@framework(bridge_corpus, "...")` 會在 `verum audit --framework-axioms` 與 `verum audit --foundation-profiles` 中呈現，作為專案可機讀可信邊界（trusted boundary）的一部分，為稽核人員明確揭示詮釋定理。
- 目前無論是 `check_foundation_drift`（`AP-005`）還是 `check_foundation_consistency`（`CorpusInvariant.FoundationConsistency`），皆不會依據 `foundation_bridges` 或 `@framework(bridge_corpus, ...)` 來抑制不相容的基礎配對；自動的橋接感知抑制（bridge-aware suppression）尚未接線至編譯器或 CLI。

## 5. 為何基礎至關重要 — 健全性後果 {#5-why-foundations-matter-soundness-consequences}

ATS-V 明確追蹤基礎、而非允許任意跨基礎組合的原因有二：

### 5.1 不同基礎具有不相容的公理 {#5-1-different-foundations-have-incompatible-axioms}

Voevodsky 的單價公理（univalence axiom）在 `Hott` 與 `Cubical` 中成立，但在古典 `MlttUip` / `Cic` 環境下與 UIP（同一性證明的唯一性，uniqueness of identity proofs）不相容。若在沒有隔離或明確橋接的情況下將依賴單價的 cog 與依賴 UIP 的 cog 組合，將會推導出矛盾。

Foundation 原語能防止靜默的跨典範組合：透過 [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) 捕捉直接邊，並透過 [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019) 捕捉多跳鏈（`depth ≥ 2`）。

### 5.2 不同基礎具有不同的宇宙階層 {#5-2-different-foundations-have-different-universe-hierarchies}

`ZfcTwoInacc` 透過兩個強不可達基數（`κ₁ < κ₂`）建構宇宙模型，而 `Cic`、`Mltt` 與 `Hott` 則帶有各自不同的累積性（cumulativity）與宇宙多型（universe-polymorphism）規範。若在沒有明確詮釋的情況下混用跨基礎的宇宙假設，將導致不健全的宇宙層級推理。

## 6. 稽核基礎與框架引用 {#6-auditing-foundations-and-framework-citations}

四個 `verum audit` 旗標可用於檢查專案的基礎介面：

- **`verum audit --framework-axioms`** — 列舉附著於 `axiom`、`theorem`、`lemma` 與 `corollary` 宣告上的所有 `@framework(name, "citation")` 標記，並依框架名稱分組：

```text
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).

  Found 4 marker(s) across 2 framework(s):

  ▸ bridge_corpus (1 marker)
    · axiom lift_hott_to_zfc  —  Voevodsky 2014 — simplicial set model of UF  (src/bridges/hott_to_zfc.vr)

  ▸ lurie_htt (3 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7  (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9  (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2    (src/category.vr)
```

- **`verum audit --foundation-profiles`** — 將每個 `@framework(...)` 引用分類至其底層邏輯基礎（`verum_kernel::foundation_profile` 中的 `FoundationProfile`），印出各基礎的計數與未解析的框架名稱，標記不相容的配對（例如 UIP ⊥ univalence），並寫入 `target/audit-reports/foundation-profiles.json`。
- **`verum audit --framework-conflicts`** — 依據已知的不相容矩陣檢查不同的已引用框架名稱，並在發生衝突時以非零結束碼退出。
- **`verum audit --arch-corpus`** — 在 `target/audit-reports/arch-corpus.json` 中報告每個已註記 cog 所宣告的 `@arch_module(foundation: ...)` 標籤，以及跨 cog 的 `AP-005` / `AP-019` 違規項目。

## 7. 自訂基礎 {#7-custom-foundations}

需要六種標準設定檔以外基礎的專案，可在 Verum 端建構 `Foundation.CustomFoundation(name, framework_corpus)`（在核心端對應 `verum_kernel::arch::Foundation::Custom { name, framework_corpus }`）：

```verum
mount core.architecture.types.{Foundation, foundation_tag};

public fn lambda_pi_foundation() -> Foundation {
    Foundation.CustomFoundation(
        "lambda_pi_modulo",
        "Cousineau-Dowek 2007 — lambda-Pi calculus modulo",
    )
}
```

自訂基礎具備以下特性：

- 同時攜帶人類可讀的 `name` 與 `framework_corpus` 引用，並透過 `foundation_tag` 呈現為標籤 `"custom"`。
- 對 `foundation_directly_subsumed_by` 而言是**不透明的** — 與另一種基礎的任何組合都需要明確的橋接。
- 當與 `Lifecycle.Theorem(...)` 配對卻未明確宣告 `declarations.anchoring` 欄位時，會觸發 [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)（因為自訂基礎位於六種 CHL 領域設定檔之外）。

**解析器限制：** `verum_kernel::arch_parse::parse_foundation` 在 `@arch_module(foundation: ...)` 中僅接受六種標準無參數變體（`ZfcTwoInacc`、`Hott`、`Cubical`、`Cic`、`Mltt`、`Eff`）。在自訂基礎下運作的 cog 除了使用程式化的 `Foundation.CustomFoundation(...)` 值外，也透過 `@framework(<corpus>, "<citation>")` 引用其外部語料庫。

## 8. 基礎反模式 {#8-foundation-anti-patterns}

四種反模式在宣告、主體與跨 cog 圖譜之間強制執行基礎規範：

| 反模式 | 範圍 | 觸發條件 |
|--------------|-------|---------|
| [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) | 直接組合 | 在沒有橋接的情況下組合兩個基礎既不相等、亦不直接涵攝（`Mltt → Cic`、`Hott → Cubical`）的 cog |
| [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019) | 多跳（`depth ≥ 2`） | 遞移性的 `composes_with` 鏈在沒有橋接的情況下抵達不相容的基礎 |
| [`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023) | 宣告 ↔ 引用 | 所宣告的 `Shape.foundation` 與所引用的框架公理相矛盾（核心述詞由測試／探針驅動驗證；`foundation_forgeries` 尚未接線至編譯器／CLI） |
| [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026) | 宣告 ↔ 主體 | 主體引用了不被 `Shape.foundation` 直接涵攝的外部基礎構造 |

此外，[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) 要求任何屬於六種 CHL 領域基礎之外的 `[T]` `Theorem` cog 都必須明確宣告 `declarations.anchoring`。

## 9. 實作範例 — 多基礎專案 {#9-worked-example-multi-foundation-project}

一個結合基於 ZFC 的正式環境 cog、基於 HoTT 的研究 cog，以及明確語料庫橋接的專案：

```verum
// 正式環境 cog — 基於 ZFC
@arch_module(
    lifecycle:  Lifecycle.Definition,
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.production.payment;

// 研究 cog — 基於 HoTT
@arch_module(
    lifecycle:  Lifecycle.Conditional(["univalence axiom admitted"]),
    foundation: Foundation.Hott,
)
module my_app.research.eq_proofs;

// 橋接 cog — 明確框架引用
@arch_module(
    lifecycle:  Lifecycle.Postulate("Voevodsky 2014 · simplicial set model"),
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.bridges.hott_to_zfc;

@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model (Hott → ZfcTwoInacc)")
public axiom interpret_hott_in_zfc() -> Bool;
```

`verum audit --arch-corpus` 會列舉每個 cog 所宣告的基礎（透過 `AP-005` / `AP-019` 標記未橋接的跨基礎同儕），而 `verum audit --framework-axioms` 與 `verum audit --foundation-profiles` 則會呈現關鍵支撐的 `@framework(bridge_corpus, ...)` 引用。（`@arch_corpus(foundation_bridges: ...)` 在核心測試中由 `verum_kernel::arch_parse::parse_arch_corpus` 解析，目前在 CLI 中尚未接線以抑制 `AP-005`。）

## 10. 交叉參考 {#10-cross-references}

- [Lifecycle 原語](./lifecycle.md) — 與 Foundation 並肩組合的 CVE 7 符號分類體系。
- [Stratum 原語](./stratum.md) — 與 Foundation 配對的邏輯可容許性階層。
- [Shape](./shape.md) — 彙總載體。
- [反模式 AP-005 FoundationDrift](../anti-patterns/classical.md#ap-005)。
- [反模式 AP-019 FoundationDowngrade](../anti-patterns/articulation.md#ap-019)。
- [反模式 AP-023 FoundationForgery](../anti-patterns/articulation.md#ap-023)。
- [反模式 AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026)。
- [驗證 → 框架公理](../../verification/framework-axioms.md) — `@framework(...)` 引用與盤點機制。
- [驗證 → 反射塔](../../verification/reflection-tower.md) — Foundation 所參與的元理論層級架構。
