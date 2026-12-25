---
title: "操作相干性（VVA-6 標準程式庫預覽）"
sidebar_position: 20
description: "Verum 說明文件：操作相干性（VVA-6 標準程式庫預覽）。"
locale: "zh-tw"
canonicalId: "verification/coherence"
canonicalSha256: "26eb6cd71c3339b1"
slug: "/zh-tw/docs/verification/coherence"
---

# 操作相干性（VVA-6 標準程式庫預覽，M4.E） {#operational-coherence-vva-6-stdlib-preview-m4-e}

VVA Part B 的 **VVA-6** 章節要求一條核心規則，用以判定 α-cert ⟺ ε-cert 的對應關係（來自 MSFS §10 ＋ Diakrisis 18.T₁ / 18.T₂ / 18.T₃ 的 AC/OC 對偶性）。完整的核心規則在核心層仍受預印本阻擋；**M4.E** 先行交付標準程式庫端的介面，待該核心規則落地後即可直接對接。

## 三策略驗證階梯 {#three-strategy-verify-ladder}

對應的 `@verify(...)` 策略已落地於 Rust 端（`verum_ast::attr::VerificationMode`），並已鏡像至 Verum 標準程式庫（`core/verify/level.vr::VerificationLevel`）：

| 策略 | ν | 行為 |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert ＋ 符號式 ε-斷言。多項式時間；CI 預算 ≤ 60 秒 |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert ＋ 執行期 ε-監控器。軌跡有界；≤ 5 分鐘 |
| `@verify(coherent)` | ω·2+5 | α/ε 雙向檢查（嚴格）。單指數時間；≤ 30 分鐘 |

在 M4.E 之前，標準程式庫 `VerificationLevel` 僅有 9 個基礎策略；這組 Coherent 三元策略僅存在於 Rust 端，造成了標準程式庫與 Rust 端之間的落差。在 M4.E 之後，兩端在 12 個變體上達成一致（Runtime / Static / Fast / Formal / Proof / Thorough / Reliable / Certified / **CoherentStatic / CoherentRuntime / Coherent** / Synthesize）。

新的述詞 `requires_coherence_checker(level)` 僅當層級為三個 Coherent 變體之一時回傳 `true`——由 SMT 分派分支 `verum_smt::coherence` 用於將任務路由至操作相干性檢查器，而非標準的策略組合（portfolio）。

## `core/verify/coherence.vr` — 標準程式庫介面 {#core-verify-coherence-vr-stdlib-surface}

該模組提供：

```verum
mount core.verify.coherence;

// 用於 α-cert ⟺ ε-cert 對應的三值分類器。
public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn is_round_trip_id(&self) -> Bool;
    pure fn verdict(&self) -> CoherenceVerdict;
};

public pure fn verify_alpha_epsilon_correspondence<C: CoherenceCert>(
    cert: &C,
) -> CoherenceVerdict;

public pure fn cert_is_production_ready<C: CoherenceCert>(cert: &C) -> Bool;
```

### `CoherenceVerdict` 變體 {#coherenceverdict-variants}

* **`Decidable`**——有限公理化的定理；依 Diakrisis 18.T₂，α/ε 兩者皆於單指數時間內終止。這是語料庫 `audit-reports/round-trip.json` 針對「可用於生產環境（ready for production）」列所預期的判定。
* **`SemiDecidable { bound }`**——存在半判定程序，但無統一的終止上界。常見情況：框架公理化跨越了不可達基數（Lurie HTT、Schreiber DCCT）。`bound` 為描述該半判定程序形態的引用文字。
* **`Undecidable { reason }`**——α-cert / ε-cert 對應關係在一般情況下不可判定。常見情況：具分類堆疊感知的 MSFS 定理，其規範等價檢查器屬於反遞迴可枚舉（co-RE）。

### `CoherenceCert` 存取子 {#coherencecert-accessors}

每個存取子皆借用該憑證。指向其表述與演行的參考仍繫結於該次借用。具體憑證與借用的 `dyn CoherenceCert` 皆支援分類。各實作必須保持 `is_round_trip_id` 與 `verdict` 為純函式（`pure`）。第一個驗證函式回傳憑證所宣告的判定；就緒檢查則同時要求往返恆等與可判定結果。

| 存取子 | 回傳型別 | 認證內容 |
|---|---|---|
| `theorem_identifier()` | `Text` | 受認證定理的穩定識別碼（供稽核走訪器交叉參照使用） |
| `articulation_witness()` | `&Articulation` | AC 端 α-cert 投影（框架 ＋ 引用） |
| `enactment_witness()` | `&Enactment` | DC 端 ε-cert 投影（推論出的 α ＋ ε） |
| `is_round_trip_id()` | `Bool` | 當且僅當 `α(ε(α)) ≃ α` 且 `ε(α(ε)) ≃ ε` 時為 `true`（Diakrisis 16.T₁₀ ＋ 108.T） |
| `verdict()` | `CoherenceVerdict` | 三值可判定性分類 |

## 具體參考實例 {#concrete-reference-instance}

`IdentityCoherenceCert` 是適用於極簡相干恆等情況的隨插即用實例——亦即 α-cert 與 ε-cert 相同的定理（例如依 VVA §11.3，其 ε 為自動誘導的 `epsilon(α)` 之定理，此時 `α(epsilon(α)) = α` 即為 Diakrisis 108.T 的自動誘導往返）：

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

此實例一律回傳 `is_round_trip_id() == true` 與 `verdict() == Decidable`——依 Diakrisis 18.T₂，自動誘導的演行皆為有限公理化的。

## 架構說明 — 核心規則對接 {#architectural-note-kernel-rule-docking}

在 M4.E 之前，MSFS / Diakrisis 語料庫中對應的 `@verify(coherent)` 標記透過 `verum audit --coherent` 分派後，每一列都會回報 `Status::Pending`——稽核介面早於標準程式庫承載層先行交付。在 M4.E 之後：

1. 承載協定已就位。
2. 使用者程式碼可建構具體實例。
3. 待核心規則落地時，稽核走訪器即可正確分類可判定性。

當 VVA-6 的完整核心規則落地後（受預印本相依性影響），`verify_alpha_epsilon_correspondence` 純函式將成為經核心重新檢查的判斷。在規則落地前，它是供稽核走訪器分派使用的標準程式庫介面；在規則落地後，它仍是同一個函式，但每個呼叫點皆會經過核心重新檢查。

## `core/verify/level.vr` — 擴充後的 VerificationLevel {#core-verify-level-vr-extended-verificationlevel}

Verum 標準程式庫的 `VerificationLevel` 列舉在 M4.E 中從 9 個變體擴充為 12 個：

```verum
public type VerificationLevel is
    | Runtime          // ν = 0
    | Static           // ν = 1
    | Fast             // ν = 2
    | Formal           // ν = ω
    | Proof            // ν = ω+1
    | Thorough         // ν = ω·2
    | Reliable         // ν = ω·2+1
    | Certified        // ν = ω·2+2
    | CoherentStatic   // ν = ω·2+3  (M4.E 新增)
    | CoherentRuntime  // ν = ω·2+4  (M4.E 新增)
    | Coherent         // ν = ω·2+5  (M4.E 新增)
    | Synthesize;      // ν ≤ ω·3+1
```

`level.vr` 中的所有 `match` 區塊皆已重新窮舉（`parse_level`、`to_annotation`、`nu_omega_coeff`、`nu_finite_offset`、`emits_certificate`）。新的述詞 `requires_coherence_checker` 會對三個 Coherent 變體回傳 `true`：

```verum
public fn requires_coherence_checker(level: VerificationLevel) -> Bool {
    match level {
        VerificationLevel.CoherentStatic  => true,
        VerificationLevel.CoherentRuntime => true,
        VerificationLevel.Coherent        => true,
        _                                 => false,
    }
}
```

`emits_certificate` 亦已更新——`Coherent` 現會回傳 `true`（會發出 `CoherenceCert`）；`CoherentStatic` / `CoherentRuntime` 則回傳 `false`（僅產生 SMT 判定／軌跡有界結果）。

## 相關介面 {#related-surfaces}

* **[漸進式驗證](./gradual-verification.md)**——完整的 9 策略階梯參考（現已透過 Coherent 變體擴充至 12 個）。
* **[`verum audit --coherent`](./actic-dual)**——操作相干性稽核走訪器（`CoherenceCert` 的取用端）。
* **[AC/OC 對偶層](./actic-dual)**——支撐雙向見證的 `core.action.*` Articulation / Enactment 承載層。
* **[MSFS 座標](./msfs-coord)**——攜帶 Coherent 驗證層級之定理的 `(Framework, ν, τ)` 投影。
