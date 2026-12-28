---
title: "操作相干性（VVA-6 標準程式庫介面）"
sidebar_position: 20
description: "用於 α-cert / ε-cert 操作相干性的標準程式庫承載層、三值可判定性判定與驗證層級。"
locale: "zh-tw"
canonicalId: "verification/coherence"
canonicalSha256: "907b665d379d99b5"
slug: "/zh-tw/docs/verification/coherence"
---

# 操作相干性（VVA-6 標準程式庫介面） {#operational-coherence-vva-6-stdlib-surface}

VVA Part B 的 **VVA-6** 章節規範了一套關聯 α-憑證與 ε-憑證的操作相干性紀律（來自 MSFS §10 與 Diakrisis 18.T₁ / 18.T₂ / 18.T₃ 的 AC/OC 對偶性）。在完整核心層級判定規則仍待實作的同時，標準程式庫已提供使用者程式碼與稽核走訪器皆會取用的具型別承載協定、往返見證表示法、三值可判定性判定與驗證層級介面。

## 快速開始 {#quick-start}

在 `@verify(formal)` 下證明多子句後置條件（`result >= a`、`result >= b`、`result >= 0`），使同一份合約能在各驗證策略之間相干地解除（discharge）：

```verum
@verify(formal)
fn max_non_neg(a: Int, b: Int) -> Int
    where ensures result >= a,
          ensures result >= b,
          ensures result >= 0
{
    let m = if a >= b { a } else { b };
    if m < 0 { 0 } else { m }
}

fn main() {
    assert_eq(max_non_neg(-5, -2), 0);
    assert_eq(max_non_neg(3, 9), 9);
    print(f"coherence ok: {max_non_neg(3, 9)}");
}
```

## 驗證階梯上的相干性策略 {#coherent-strategies-on-the-verification-ladder}

這三種操作相干性策略由編譯器 AST（`verum_ast::attr::VerificationMode`）與標準程式庫（`core.verify.level.VerificationLevel`）共同採用：

| 策略 | ν | 行為 |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert ＋ 符號式 ε-斷言。多項式時間；CI 預算 ≤ 60 秒 |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert ＋ 執行期 ε-監控器。軌跡有界；≤ 5 分鐘 |
| `@verify(coherent)` | ω·2+5 | α/ε 雙向檢查（嚴格）。單指數時間；≤ 30 分鐘 |

`core.verify.level.VerificationLevel` 公開 12 個變體（`Runtime`、`Static`、`Fast`、`Formal`、`Proof`、`Thorough`、`Reliable`、`Certified`、`CoherentStatic`、`CoherentRuntime`、`Coherent`、`Synthesize`），而編譯器 AST 的 `verum_ast::attr::VerificationMode` 則定義了 14 個變體（相同的 12 個加上對應 `@verify(complexity_typed)` 的 `ComplexityTyped` 與對應 `@verify(assume)` 的 `Assume`）。

述詞 `requires_coherence_checker(level)` 若且唯若 `level` 為三個 Coherent 變體之一時回傳 `true`，讓驗證分派層能將操作相干性義務與標準 SMT 組合（portfolio）區分開來。

## `core/verify/coherence.vr` — 標準程式庫介面 {#core-verify-coherence-vr-stdlib-surface}

`core.verify.coherence` 模組匯出往返見證、判定分類器、雙向承載協定、輔助投影函式以及恆等參考實例：

```verum
mount core.verify.coherence;

// Diakrisis 108.T 往返恆等式的建構性見證：
// α → ε(α) → α(ε(α)) ≃ α 與對偶 ε → α(ε) → ε(α(ε)) ≃ ε。
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

// 用於 α-cert ⟺ ε-cert 對應的三值分類器。
public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public pure fn coherence_verdict_is_decidable(v: CoherenceVerdict) -> Bool;
public pure fn coherence_verdict_tag(v: CoherenceVerdict) -> Text;

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn round_trip_witness(&self) -> Maybe<RoundTripWitness>;
    pure fn is_round_trip_id(&self) -> Bool {
        self.round_trip_witness() is Maybe.Some(_)
    }
    pure fn verdict(&self) -> CoherenceVerdict;
};

public pure fn verify_alpha_epsilon_correspondence<C: CoherenceCert>(
    cert: &C,
) -> CoherenceVerdict;

public pure fn cert_is_production_ready<C: CoherenceCert>(cert: &C) -> Bool;
```

`CoherenceVerdict` 亦實作了 `PartialEq`、`Eq`、`Display` 與 `Debug`。

### `RoundTripWitness` 變體 {#roundtripwitness-variants}

* **`RoundTripWitness.Identity`** —— 當 α-cert 與 ε-cert 因建構方式而一致時的極簡建構性恆等見證（例如自動誘導的 `epsilon(α)` 演行）。
* **`RoundTripWitness.Explicit { alpha_tag, epsilon_tag }`** —— 攜帶成對的表述與演行標籤以確立往返等價關係的明確見證。

### `CoherenceVerdict` 變體 {#coherenceverdict-variants}

* **`CoherenceVerdict.Decidable`** —— 有限公理化的定理；依 Diakrisis 18.T₂，α/ε 兩者皆於單指數時間內終止。這是可用於生產環境的相干性列所預期的判定。
* **`CoherenceVerdict.SemiDecidable { bound }`** —— 存在半判定程序，但無統一的終止上界（例如框架公理化跨越不可達基數，如 Lurie HTT 或 Schreiber DCCT）。`bound` 攜帶描述該半判定程序形態的引用文字。
* **`CoherenceVerdict.Undecidable { reason }`** —— α-cert / ε-cert 對應關係在一般情況下不可判定（例如具分類堆疊感知的 MSFS 定理，其規範等價檢查屬於反遞迴可枚舉 co-RE）。

`coherence_verdict_is_decidable` 僅對 `CoherenceVerdict.Decidable` 回傳 `true`。`coherence_verdict_tag` 則會輸出 `"Decidable"`、`"SemiDecidable"` 或 `"Undecidable"`，供結構化稽核輸出使用。

### `CoherenceCert` 存取子 {#coherencecert-accessors}

每個存取子皆借用該憑證；指向其表述與演行的參考仍繫結於該次借用。具體憑證與借用的 `dyn CoherenceCert` 值皆支援分類。各實作必須保持 `round_trip_witness`、`is_round_trip_id` 與 `verdict` 為純函式（`pure`）。

`verify_alpha_epsilon_correspondence` 回傳憑證所宣告的判定，而 `cert_is_production_ready` 則同時要求存在往返見證（`is_round_trip_id()`）以及 `CoherenceVerdict.Decidable` 判定。

| 存取子 | 回傳型別 | 認證內容 |
|---|---|---|
| `theorem_identifier()` | `Text` | 受認證定理的穩定識別碼（供稽核走訪器交叉參照使用） |
| `articulation_witness()` | `&Articulation` | AC 端 α-cert 投影（框架 ＋ 引用） |
| `enactment_witness()` | `&Enactment` | DC 端 ε-cert 投影（推論出的 α ＋ ε） |
| `round_trip_witness()` | `Maybe<RoundTripWitness>` | `α(ε(α)) ≃ α` 與 `ε(α(ε)) ≃ ε` 的建構性見證；未建立往返見證時為 `Maybe.None` |
| `is_round_trip_id()` | `Bool` | 衍生查詢：當且僅當 `round_trip_witness()` 為 `Maybe.Some(_)` 時為 `true` |
| `verdict()` | `CoherenceVerdict` | 三值可判定性分類 |

## 具體參考實例 {#concrete-reference-instance}

`IdentityCoherenceCert` 是適用於極簡相干恆等情況的隨插即用實例——亦即 α-cert 與 ε-cert 一致的定理（例如依 VVA §11.3，其 ε 為自動誘導的 `epsilon(α)` 之定理，此時 `α(epsilon(α)) = α` 即為 Diakrisis 108.T 的自動誘導往返）：

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

`IdentityCoherenceCert` 會從 `round_trip_witness()` 回傳 `Maybe.Some(RoundTripWitness.Identity)`、從 `is_round_trip_id()` 回傳 `true`，並從 `verdict()` 回傳 `CoherenceVerdict.Decidable`。

## 稽核走訪器與核心規則邊界 {#audit-walker-and-kernel-rule-boundary}

`verum audit --coherent`（以及 `--format json`）會掃描專案宣告中的 `@verify(coherent)`、`@verify(coherent_static)` 與 `@verify(coherent_runtime)` 標註。在核心層級的雙向對應規則仍待實作期間，稽核走訪器會將每個符合的宣告列為 `"status": "Pending"`：

```bash
verum audit --coherent
verum audit --coherent --format json
```

使用者程式碼目前已可透過 `core.verify.coherence` 建構具體的 `CoherenceCert` 實例，而 `verify_alpha_epsilon_correspondence` 則提供了穩定的呼叫點簽章，讓經核心重新檢查的對應關係檢查可對接其上。

## `core/verify/level.vr` — `VerificationLevel` {#core-verify-level-vr-verificationlevel}

`core.verify.level.VerificationLevel` 依單調 ν-序數順序列出全部 12 種驗證策略：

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
    | CoherentStatic   // ν = ω·2+3
    | CoherentRuntime  // ν = ω·2+4
    | Coherent         // ν = ω·2+5
    | Synthesize;      // ν ≤ ω·3+1
```

`core/verify/level.vr` 中的所有投影輔助函式（`parse_level`、`to_annotation`、`nu_omega_coeff`、`nu_finite_offset`、`nu_render`、`requires_smt`、`allows_runtime_fallback`、`emits_certificate`、`requires_coherence_checker` 與 `is_stricter_than`）皆處理全部 12 個變體：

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

在 `emits_certificate` 中：

* `VerificationLevel.Coherent` 回傳 `true`（會發出 `CoherenceCert` 雙向見證）。
* `VerificationLevel.CoherentStatic` 與 `VerificationLevel.CoherentRuntime` 回傳 `false`（僅產生符號式 SMT 判定或執行期軌跡有界監控）。

## 相關介面 {#related-surfaces}

* **[漸進式驗證](./gradual-verification.md)**——包含 Coherent 變體在內的完整驗證策略階梯。
* **[稽核協定](../architecture-types/audit-protocol.md)**——涵蓋 `verum audit --coherent` 的 `verum audit` 閘門目錄。
* **[AC/OC 對偶層](./actic-dual.md)**——支撐雙向見證的 `core.action.*` Articulation / Enactment 承載層。
* **[MSFS 座標](./msfs-coord.md)**——攜帶 Coherent 驗證層級之定理的 `(Framework, ν, τ)` 投影。
