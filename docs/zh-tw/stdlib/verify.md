---
sidebar_position: 32
title: "verify（驗證）"
description: "適用於使用者程式碼的第一級驗證 API — 將編譯器內部驗證以符合人體工學的型別、巨集與查詢形式嵌入 Verum 程式中。"
status: regression-only
locale: "zh-tw"
canonicalId: "stdlib/verify"
canonicalSha256: "ba29310b6e06fe1d"
slug: "/zh-tw/docs/stdlib/verify"
---

# `core.verify` — 驗證嵌入 API {#core-verify-verification-embedding-api}

`core.verify` 是將驗證機制嵌入 Verum 程式的使用者端進入點。它是編譯器內部驗證管線（SMT 派送、證明擷取、核心重播、憑證匯出）在標準程式庫中的對應介面。

## 設計哲學 {#design-philosophy}

驗證管線由編譯器負責管理；此模組在其上暴露精簡且符合人體工學的 API，讓使用者程式碼能夠：

1. **在值層級呼叫驗證** — `assert_verified!(x > 0)` 會在 `@verify(proof)` 語意下於編譯時期進行檢查。
2. **在型別中攜帶驗證狀態見證** — `Verified<T>` / `Proven<P>` 標註編碼了「此值已證明滿足 P」的保證。
3. **查詢目前的驗證層級／策略** — 需要依據證明層級與執行時期層級而採取不同行為的程式庫程式碼，可據此進行分支處理。
4. **在值位置附加驗證指示** — 可由使用者程式碼組合的 `@verify(strategy)` / `@trigger(pattern)` / 屬性。

## 模組配置 {#layout}

| 檔案 | 內容 |
|---|---|
| `mod.vr` | 重新匯出與使用者端公開介面 |
| `level.vr` | `VerificationLevel` 列舉與層級感知述詞 |
| `attempt.vr` | `ProofAttempt` / `VerificationOutcome` 與策略派送及結果述詞 |
| `certificate.vr` | 證明憑證（`Certificate`、`SerializedCertificate`） |
| `coherence.vr` | 實作連貫性檢查（重疊檢查、孤兒規則） |
| `kernel_v0/` | 啟動規則宣告與受檢推導建構子 |
| `kernel_soundness/` | 後設定理登錄表 — 核心規則本身的可靠性證明 |
| `codegen_soundness/` | 後設定理登錄表 — 程式碼生成通道的可靠性證明 |
| `separation_soundness/` | 後設定理登錄表 — 分離邏輯的可靠性證明 |
| `kernel_self_soundness/` | 後設定理登錄表 — 核心的自我可靠性證明 |
| `proof_term_examples/` | 標準證明項語料庫 |

## 驗證層級 {#verification-levels}

```verum
// 單一序數階梯上的十二個層級，而非四個。沒有 `Off`：
// `Runtime`（ν = 0）為最低底線，且仍會進行檢查 — 以動態方式。
public type VerificationLevel is
    | Runtime          // ν = 0     — 動態檢查
    | Static           // ν = 1     — 資料流 / CBGR / 常數摺疊
    | Fast             // ν = 2     — 有界單一求解器 SMT
    | Formal           // ν = ω     — 完整 SMT 組合
    | Proof            // ν = ω+1   — 策略證明 + 核心重新檢查
    | Thorough         // ν = ω·2   — 形式驗證 + 不變量義務
    | Reliable         // ν = ω·2+1 — 徹底驗證 + 跨求解器一致性
    | Certified        // ν = ω·2+2 — 可靠驗證 + 憑證匯出
    | CoherentStatic   // ν = ω·2+3 — α-憑證 + 符號 ε-主張
    | CoherentRuntime  // ν = ω·2+4 — α-憑證 + 執行時期 ε-監視器
    | Coherent         // ν = ω·2+5 — α/ε 雙向檢查
    | Synthesize;      // ν ≤ ω·3+1 — 跨 𝔐 空間的反向搜尋
```

`Refinement` 與 `Termination` 並非層級 — 精化檢查從 `Static` 向上皆會進行，而終止性義務則隨 `Thorough` 一同引入。

層級是在清單層（`[verification].level = "proof"`）設定的。使用者程式碼中沒有 `current_level()` 可用來讀回它；`core.verify.level` 所提供的是一組針對函式庫所「接收」之層級值的述詞：

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(a: VerificationLevel, b: VerificationLevel) -> Bool;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;   // 序數，表示為
public fn nu_finite_offset(level: VerificationLevel) -> Int; // ω·c + k 形式
public fn nu_render(level: VerificationLevel) -> Text;
```

`allows_runtime_fallback(level)` 對 `Runtime` 與 `Static` 會回傳 `true`。`Fast`、`Formal`、`Proof` 以及所有其他證明或連貫模式都需要成功的證明。`is_stricter_than` 用於比較序數階級；請使用 `evaluate_attempt` 來決定特定證明結果所允許的處置方式。

## 型別層級見證 {#type-level-witnesses}

### `Verified<T, P>` {#verified}

```verum
public type Verified<T, P: Predicate<T>> is { value: T };

public fn verified_value<T, P: Predicate<T>>(v: &Verified<T, P>) -> &T;
public fn try_verify<T, P: Predicate<T>>(v: T) -> Maybe<Verified<T, P>>;
```

`Verified<Int, IsPositive>` 編碼了「已證明 `> 0` 的 `Int`」。此見證透過 `try_verify` 建構，並在 `@verify(proof)` 下派送至 SMT 後端。接收 `Verified<...>` 引數的程式可以省略冗餘的執行時期檢查，因為型別本身已見證該性質。

### `Proven<P: Proposition>` {#proven}

```verum
public type Proven<P: Proposition> is { };

public fn proof_term<P: Proposition>(p: &Proven<P>) -> ProofTerm;
public fn replay<P: Proposition>(p: &Proven<P>) -> Result<(), KernelError>;
```

`Proven<P>` 是「`P` 擁有證明」的幽靈見證（phantom witness）。底層證明項儲存於憑證快取中；`proof_term` 可將其取回以進行進一步組合；`replay` 則會針對可信核心進行證明重播以重新檢查，無需再次呼叫 SMT 求解器。

## 驗證嘗試 API {#verification-attempt-api}

```verum
// 證明器（PROVER）的結果：
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

// 編譯器（COMPILER）應採取的處置。非泛型，也不是證明的
// 報告 — 它代表最終決策。
public type VerificationOutcome is
    | ElideCheck                    // 已證明；省略執行時期檢查
    | EmitRuntimeCheck              // 未證明；保留檢查
    | FallbackWithWarning(Text)     // 未證明；保留檢查並發出警告
    | HardFail(Text);               // 未證明，且該層級禁止回退

public fn evaluate_attempt(level: VerificationLevel, attempt: ProofAttempt)
    -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

這些型別與函式可透過 `core.verify` 與 `core.verify.attempt` 取得。`ProofAttempt` 記錄證明器的結果；`evaluate_attempt` 則將該結果與所提供的層級對應至最終處置結果。

| 層級 | `Proven` | `Failed(reason)` | `Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning(…)` |
| 所有其他策略，包含 `Fast` 與連貫模式 | `ElideCheck` | `HardFail(reason)` | `HardFail(…)` |

失敗的證明會保留所提供的原因。未嘗試的證明會收到診斷訊息，說明並未進行求解器嘗試。此策略函式本身不會呼叫求解器或驗證證明；由呼叫端提供嘗試結果。

## 連貫性 {#coherence}

```verum
public fn check_overlap(impl_a: ImplId, impl_b: ImplId)
    -> Result<(), CoherenceError>;
public fn check_orphan(impl_id: ImplId) -> Result<(), CoherenceError>;
```

這些函式對應編譯器的實作連貫性強制規則，並提供給需要查詢相同登錄表的工具（lint 規則、IDE 整合）使用。

## 憑證快取 {#certificate-cache}

```verum
public type Certificate is {
    proposition: Proposition,
    proof_term:  ProofTerm,
    strategy:    VerifyStrategy,
    metadata:    CertificateMetadata,
};

public fn save_certificate(c: &Certificate, path: &Text)
    -> Result<(), CertificateError>;
public fn load_certificate(path: &Text)
    -> Result<Certificate, CertificateError>;
```

憑證依據其證明項的雜湊值進行內容定址，並序列化以供封存或跨機器重播。`load_certificate + Proven::replay` 是在部署時期重新驗證證明而不需重新執行 SMT 求解器的標準做法。

## 狀態 {#status}

| 檔案 | 狀態 | 備註 |
|---|---|---|
| `mod.vr` | **尚未文件化**（undocumented） | 重新匯出 — 尚無一致性測試套件 |
| `level.vr` | **僅限回歸測試**（regression-only） | 層級感知述詞 — [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) |
| `attempt.vr` | **尚未文件化**（undocumented） | `attempt_verify` 已穩定；重試輔助函式待定 — 尚無一致性測試套件 |
| `certificate.vr` | **尚未文件化**（undocumented） | 完整儲存／載入與內容定址 — 尚無一致性測試套件 |
| `coherence.vr` | **未驗證**（unverified） | 重疊與孤兒規則檢查 — [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) |
| `kernel_v0/` | **未驗證**（unverified） | 具不透明推導的啟動規則模型 — [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) |
| `kernel_soundness/` | **未驗證**（unverified） | 後設定理登錄表（所有可靠性證明已登錄） — [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) |
| `codegen_soundness/` | **尚未文件化**（undocumented） | 後設定理登錄表 — 尚無一致性測試套件 |
| `separation_soundness/` | **尚未文件化**（undocumented） | 後設定理登錄表 — 尚無一致性測試套件 |
| `kernel_self_soundness/` | **尚未文件化**（undocumented） | 自我可靠性證明 — 尚無一致性測試套件 |
| `proof_term_examples/` | **尚未文件化**（undocumented） | 標準語料庫 — 尚無一致性測試套件 |

## 編譯器端參考 {#compiler-side-reference}

`core.verify` 在編譯器驗證管線之上暴露符合人體工學的型別與巨集。該管線本身實作於：

  * `crates/verum_smt/` — 與求解器無關的形式驗證派送
  * `crates/verum_kernel/` — 用於證明重播的最小可信核心
  * `crates/verum_verification/` — 驗證條件 (VC) 生成、核心編排
  * `crates/verum_compiler/src/phases/verification_phase.rs` — 管線整合

完整規格請參閱 `docs/verification/`；`core.verify` 是該管線在執行時期／程式庫層面的可見投影。
