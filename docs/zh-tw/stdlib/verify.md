---
sidebar_position: 32
title: "verify（驗證）"
description: "漸進式驗證層級、證明嘗試策略分派、憑證封套檢視、AC/OC 一致性憑證與核心健全性清單。"
status: partial
status_detail: "直譯器一致性測試已於 core-tests/verify/{level, attempt, certificate, coherence}、core-tests/verify/kernel_soundness/{judgment, model, rules, theorem, theorems} 以及 core-tests/verify/kernel_v0/{context, core_term, judgment, soundness, rules/*, lemmas/*} 全面通過，涵蓋全部十二個 VerificationLevel 變體、ProofAttempt 策略分派、CertificateSummary 驗證、AC/OC 一致性憑證、抽象核心健全性綱要，以及引導式 kernel_v0 的項、推導、型別規則與解除引理輔助函式。核心解除公理模組與原生 AOT 一致性將另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/verify"
canonicalSha256: "02c8947f3f10c25f"
slug: "/zh-tw/docs/stdlib/verify"
---

# `core.verify` — 驗證策略、憑證與健全性清單 {#core-verify-verification-policy-certificates-and-soundness-inventories}

`core.verify` 是 Verum 編譯器所屬驗證管線在 `core/rings.toml` 中 **Ring 4（`language-services`）** 層級的標準程式庫夥伴模組。它清晰地劃分為兩個介面：

1. **面向使用者的策略與憑證介面** —— 在 `core.verify.*` 傘狀根目錄重新匯出：
   - `core.verify.level`：12 階漸進式驗證階梯、序數投影與能力述詞。
   - `core.verify.attempt`：符合編譯器檢查省略表（check-elision table）的 `ProofAttempt` 與 `VerificationOutcome` 策略分派。
   - `core.verify.certificate`：唯讀的 `CertificateSummary` 封套檢視與結構描述驗證。
   - `core.verify.coherence`：操作性 α-cert ⟺ ε-cert 一致性憑證（`CoherenceCert`、`CoherenceVerdict`、`RoundTripWitness`、`IdentityCoherenceCert`）。
2. **後設理論（meta-theoretic）與健全性認證介面** —— 透過限定路徑明確掛載，以保持使用者介面命名空間的整潔：
   - `core.verify.kernel_soundness`：38 條規則的抽象核心綱要清單。
   - `core.verify.kernel_v0`：引導式建構演算（Calculus of Constructions，CoC）模型與 10 條規則稽核名冊。
   - `core.verify.kernel_self_soundness`：述詞式反射塔（predicative reflection-tower）解除公理。
   - `core.verify.codegen_soundness`：六條編譯器 pass 模擬解除公理。
   - `core.verify.separation_soundness`：分離邏輯（separation-logic）介面雙向對齊解除公理。

## 選擇驗證模組 {#choosing-a-verification-module}

| 需求 | 使用項目 | 模組 |
| --- | --- | --- |
| 剖析、比較並呈現 12 個漸進式驗證層級（`Runtime`..`Synthesize`） | `VerificationLevel`、`parse_level`、`nu_render`、`is_stricter_than` | `core.verify.level`（於 `core.verify` 重新匯出） |
| 針對目標層級評估 `ProofAttempt` 的檢查省略策略 | `ProofAttempt`、`VerificationOutcome`、`evaluate_attempt`、`requires_runtime_check` | `core.verify.attempt`（於 `core.verify` 重新匯出） |
| 檢視並對已發出的證明憑證封套執行結構描述驗證 | `CertificateSummary`、`validate_schema`、`CERTIFICATE_SCHEMA_VERSION_MAX` | `core.verify.certificate`（於 `core.verify` 重新匯出） |
| 驗證操作性 α-cert ⟺ ε-cert 一致性見證 | `CoherenceCert`、`CoherenceVerdict`、`RoundTripWitness`、`IdentityCoherenceCert` | `core.verify.coherence`（於 `core.verify` 重新匯出） |
| 稽核核心規則名冊、CoC 引導項或解除公理 | `kernel_soundness`、`kernel_v0`、`kernel_self_soundness`、`codegen_soundness`、`separation_soundness` | 限定路徑 `core.verify.*` 子模組 |
| 直接撰寫形式定理、證明項或邏輯組合子 | [`core.proof`](./proof) 或 [`core.logic`](./logic) | 同層級形式方法模組 |

## 驗證層級、屬性與 CLI 模式對照 {#level-attribute-mapping}

| `@verify(...)` 標註 | `core.verify.level.VerificationLevel` | `verum verify --mode` | 保證程度 |
|---|---|---|---|
| `@verify(runtime)` | `Runtime` | `runtime` | 僅執行期斷言檢查 |
| `@verify(static)` | `Static` | `proof` | 不啟用重度 SMT 的快速語法／資料流解除 |
| `@verify(fast)` / `@verify(formal)` | `Fast` / `Formal` | `proof`（預設） | 針對精化型別與契約的標準 SMT 驗證 |
| `@verify(proof)` / `@verify(thorough)` | `Proof` / `Thorough` | `proof` / `thorough` | 延長逾時、多策略並行競爭（portfolio race）、終止性與不變量 |
| `@verify(reliable)` / `@verify(certified)` | `Reliable` / `Certified` | `certified` | 交叉驗證義務 + 核心重檢的證明憑證 |
| `@verify(coherent_static)` / `@verify(coherent_runtime)` / `@verify(coherent)` | `CoherentStatic` / `CoherentRuntime` / `Coherent` | `proof` | AC/OC 操作性一致性（α-cert ⟺ ε-cert 符號／執行期／雙向） |
| `@verify(synthesize)` | `Synthesize` | `proof` | 見證合成（模態正交上界） |

:::note{title="策略與認證介面，而非執行期求解器"}
SMT 求解、證明擷取、核心重播與憑證簽章皆由編譯器負責。`core.verify` 中的函式僅操作傳遞給程式庫程式碼的純粹策略與中繼資料值：呼叫 `evaluate_attempt`、`validate_schema` 或 `verify_alpha_epsilon_correspondence` 並不會調用 SMT 求解器，也不會偽造經核心檢查的證明軌跡。
:::

## 快速開始 {#quick-start}

```verum
mount core.verify.{
    VerificationLevel, ProofAttempt, VerificationOutcome,
    CertificateSummary,
    parse_level, nu_render, is_stricter_than,
    evaluate_attempt, requires_runtime_check,
    validate_schema,
};
mount core.verify.certificate.CERTIFICATE_SCHEMA_VERSION_MAX;

fn main() {
    let level = parse_level("certified").unwrap();
    assert_eq(nu_render(level), "ω·2+2");
    assert(is_stricter_than(level, VerificationLevel.Formal));

    let outcome = evaluate_attempt(level, ProofAttempt.Proven);
    assert(outcome is VerificationOutcome.ElideCheck);
    assert(!requires_runtime_check(outcome));

    let failed = evaluate_attempt(
        VerificationLevel.Static,
        ProofAttempt.Failed("solver timeout"),
    );
    assert(requires_runtime_check(failed));

    let cert = CertificateSummary {
        schema_version: CERTIFICATE_SCHEMA_VERSION_MAX,
        backend: "verum-native",
        backend_version: "1.0",
        obligation_hash: "sha256:goal-1",
        verum_version: "0.1.0",
        created_at: "2025-01-15T12:00:00Z",
        metadata: [("strategy", "certified"), ("timeout_ms", "30000")],
    };
    assert(validate_schema(cert));
    print(f"verify ok: {nu_render(level)}\n");
}
```

## 模組對照表 {#module-map}

| 子模組 | 是否於 `core.verify` 重新匯出 | 角色 |
|---|---|---|
| `core.verify.level` | 是 | 12 變體 `VerificationLevel`、序數投影、剖析與能力述詞 |
| `core.verify.attempt` | 是 | `ProofAttempt`、`VerificationOutcome`、`evaluate_attempt` 與結果述詞 |
| `core.verify.certificate` | 是 | `CERTIFICATE_SCHEMA_VERSION_MAX`、`CertificateSummary`、`validate_schema`、中繼資料查詢 |
| `core.verify.coherence` | 是 | α-cert ⟺ ε-cert 一致性協定、`CoherenceVerdict`、`RoundTripWitness`、`IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | 否（須限定路徑掛載） | 38 條規則 `KernelRule` 清單、`LemmaStatus` 分類與普查查詢 |
| `core.verify.kernel_v0` | 否（須限定路徑掛載） | 引導式 5 建構子 CoC 模型（`CoreTerm`、`Context`、`Derivation`、`DefinitionalEquality`）與 `soundness_roster()` |
| `core.verify.kernel_self_soundness` | 否（須限定路徑掛載） | 述詞式反射塔 `@kernel_discharge` 公理 |
| `core.verify.codegen_soundness` | 否（須限定路徑掛載） | 六條 codegen-pass 模擬 `@kernel_discharge` 公理 |
| `core.verify.separation_soundness` | 否（須限定路徑掛載） | 分離邏輯 `.vr` ↔ 核心介面對齊 `@kernel_discharge` 公理 |

---

## 驗證層級 {#verification-levels}

`core.verify.level` 定義了十二種沿著可數序數階梯 $\nu = \omega \cdot c + k$ 嚴格排序的證明解除策略（discharge strategies）。此處沒有 `Off` 層級：`Runtime`（$\nu = 0$）即是底線並保留動態檢查。`Refinement` 與 `Termination` 並非獨立層級——精化型別（refinement）檢查從 `Static` 開始，而終止性／不變量義務則於 `Thorough` 納入。

```verum
public type VerificationLevel is
    | Runtime          // ν = 0     — 動態檢查
    | Static           // ν = 1     — 資料流 / CBGR / 常數摺疊
    | Fast             // ν = 2     — 有界單一求解器 SMT
    | Formal           // ν = ω     — 完整 SMT 組合求解
    | Proof            // ν = ω+1   — 策略證明 + 核心重新檢查
    | Thorough         // ν = ω·2   — 形式驗證 + 不變量義務
    | Reliable         // ν = ω·2+1 — 徹底驗證 + 跨求解器一致性
    | Certified        // ν = ω·2+2 — 可信賴 + 憑證匯出
    | CoherentStatic   // ν = ω·2+3 — α-cert + 符號 ε-claim
    | CoherentRuntime  // ν = ω·2+4 — α-cert + 執行期 ε-monitor
    | Coherent         // ν = ω·2+5 — α/ε 雙向檢查
    | Synthesize;      // ν ≤ ω·3+1 — 跨合成空間的反向搜尋
```

`VerificationLevel` 實作了 `PartialEq`、`Eq`、`Clone`、`Copy`、`Display`（呈現標準註記字串）與 `Debug`（呈現變體名稱）。

### 序數階梯與能力矩陣 {#ordinal-ladder-and-capability-matrix}

| 變體 | `to_annotation` | `nu_omega_coeff` | `nu_finite_offset` | `nu_render` | `requires_smt` | `allows_runtime_fallback` | `emits_certificate` | `requires_coherence_checker` |
|---|---|---:|---:|---|---|---|---|---|
| `Runtime` | `"runtime"` | 0 | 0 | `"0"` | `false` | `true` | `false` | `false` |
| `Static` | `"static"` | 0 | 1 | `"1"` | `true` | `true` | `false` | `false` |
| `Fast` | `"fast"` | 0 | 2 | `"2"` | `true` | `false` | `false` | `false` |
| `Formal` | `"formal"` | 1 | 0 | `"ω"` | `true` | `false` | `false` | `false` |
| `Proof` | `"proof"` | 1 | 1 | `"ω+1"` | `true` | `false` | `true` | `false` |
| `Thorough` | `"thorough"` | 2 | 0 | `"ω·2"` | `true` | `false` | `false` | `false` |
| `Reliable` | `"reliable"` | 2 | 1 | `"ω·2+1"` | `true` | `false` | `true` | `false` |
| `Certified` | `"certified"` | 2 | 2 | `"ω·2+2"` | `true` | `false` | `true` | `false` |
| `CoherentStatic` | `"coherent_static"` | 2 | 3 | `"ω·2+3"` | `true` | `false` | `false` | `true` |
| `CoherentRuntime` | `"coherent_runtime"` | 2 | 4 | `"ω·2+4"` | `true` | `false` | `false` | `true` |
| `Coherent` | `"coherent"` | 2 | 5 | `"ω·2+5"` | `true` | `false` | `true` | `true` |
| `Synthesize` | `"synthesize"` | 3 | 1 | `"ω·3+1"` | `true` | `false` | `true` | `false` |

### 層級查詢函式 {#level-query-functions}

專案的驗證層級是在 `Verum.toml` 中設定或透過 `@verify(<strategy>)` 屬性指定，而非從環境全域狀態讀取；`core.verify.level` 針對傳入的 `VerificationLevel` 暴露純函式：

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;
public fn nu_finite_offset(level: VerificationLevel) -> Int;
public fn nu_render(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(level: VerificationLevel, other: VerificationLevel) -> Bool;
```

- `parse_level` 區分大小寫，對無法辨識的字串回傳 `Maybe.None`。
- `is_stricter_than(a, b)` 依字典序比較序數對 `(nu_omega_coeff, nu_finite_offset)`。
- `allows_runtime_fallback` 僅對 `Runtime` 與 `Static` 回傳 `true`；`Fast` 及所有更強的層級皆要求證明成功。

---

## 證明嘗試分派（`core.verify.attempt`） {#proof-attempt-dispatch-core-verify-attempt}

`core.verify.attempt` 鏡像了 `verum_verification::level`，讓工具與使用者程式庫能套用與編譯器完全相同的檢查省略及失敗策略。

```verum
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

public type VerificationOutcome is
    | ElideCheck
    | EmitRuntimeCheck
    | FallbackWithWarning(Text)
    | HardFail(Text);

public fn evaluate_attempt(
    level: VerificationLevel,
    attempt: ProofAttempt,
) -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

### 策略決策表 {#policy-decision-table}

| `level` | `ProofAttempt.Proven` | `ProofAttempt.Failed(reason)` | `ProofAttempt.Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning("SMT not attempted (e.g. --no-smt)")` |
| `Fast` 至 `Synthesize`（包含一致性策略） | `ElideCheck` | `HardFail(reason)` | `HardFail("Proof-level obligation requires SMT; none was attempted (is the solver disabled?)")` |

- `requires_runtime_check` 對 `EmitRuntimeCheck` 與 `FallbackWithWarning(_)` 回傳 `true`，對 `ElideCheck` 與 `HardFail(_)` 回傳 `false`。
- `is_hard_failure` 僅對 `HardFail(_)` 回傳 `true`。
- `is_warning` 僅對 `FallbackWithWarning(_)` 回傳 `true`。
- `ProofAttempt` 與 `VerificationOutcome` 皆實作了 `PartialEq`、`Eq`、`Clone` 與 `Debug`。

---

## 憑證封套摘要（`core.verify.certificate`） {#certificate-envelope-summary-core-verify-certificate}

`core.verify.certificate` 暴露了核心 SMT 憑證封套（`verum_kernel::SmtCertificate`）的精簡唯讀檢視。建構帶有證明軌跡位元組的完整可重播憑證僅限於核心本身，以防止使用者程式碼偽造軌跡。

```verum
public const CERTIFICATE_SCHEMA_VERSION_MAX: Int = 1;

public type CertificateSummary is {
    public schema_version: Int,
    public backend: Text,
    public backend_version: Text,
    public obligation_hash: Text,
    public verum_version: Text,
    public created_at: Text,
    public metadata: List<(Text, Text)>,
};

public fn validate_schema(cert: CertificateSummary) -> Bool;
public fn get_metadata(cert: CertificateSummary, key: Text) -> Maybe<Text>;
public fn metadata_count(cert: CertificateSummary) -> Int;
public fn has_metadata(cert: &CertificateSummary, key: &Text) -> Bool;
```

- `validate_schema` 若且唯若 `0 <= cert.schema_version && cert.schema_version <= CERTIFICATE_SCHEMA_VERSION_MAX` 時回傳 `true`（為支援舊版未帶版本號的封套而接受版本 `0`）。
- `get_metadata` 依插入順序掃描 `cert.metadata`；若某個鍵出現多次，則由第一個相符的值勝出。
- `metadata_count` 回傳 `cert.metadata.len()`。
- `has_metadata` 透過參考檢查鍵是否存在，而不會消耗 `cert`。
- `CertificateSummary` 實作了 `PartialEq`、`Eq`、`Clone` 與 `Debug`。
- 關於 VBC 封存檔內證明物件的內容定址套件儲存，請參閱 [`core.proof.pcc`](/zh-tw/docs/stdlib/proof#proof-carrying-code-pcc-vr)。

```verum
mount core.verify.certificate.{
    CertificateSummary, CERTIFICATE_SCHEMA_VERSION_MAX,
    get_metadata,
};

fn read_strategy_tag() {
    let cert = CertificateSummary {
        schema_version: CERTIFICATE_SCHEMA_VERSION_MAX,
        backend: "verum-native",
        backend_version: "1.0",
        obligation_hash: "sha256:goal-2",
        verum_version: "0.1.0",
        created_at: "2025-01-15T12:00:00Z",
        metadata: [("strategy", "reliable"), ("timeout_ms", "15000")],
    };
    assert_eq(get_metadata(cert, "strategy"), Maybe.Some("reliable"));
}
```

---

## 操作性一致性（`core.verify.coherence`） {#operational-coherence-core-verify-coherence}

`core.verify.coherence` 定義了 **AC/OC 操作性一致性** 的標準程式庫見證介面——在 `@verify(coherent)` 策略下檢查闡明憑證（$\alpha$-cert，經由 `core.action.articulation.Articulation`）與施行憑證（$\varepsilon$-cert，經由 `core.action.enactments.Enactment`）之間的對應關係。

```verum
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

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
```

### 函式與參考實例 {#functions-and-reference-instance}

| 符號 | 簽章／角色 |
|---|---|
| `coherence_verdict_is_decidable` | `pure fn(v: CoherenceVerdict) -> Bool` — 僅於 `CoherenceVerdict.Decidable` 時回傳 `true` |
| `coherence_verdict_tag` | `pure fn(v: CoherenceVerdict) -> Text` — 回傳 `"Decidable"`、`"SemiDecidable"` 或 `"Undecidable"` |
| `verify_alpha_epsilon_correspondence` | `pure fn<C: CoherenceCert>(cert: &C) -> CoherenceVerdict` — 讀取憑證的可判定性判決 |
| `cert_is_production_ready` | `pure fn<C: CoherenceCert>(cert: &C) -> Bool` — 若且唯若 `cert.is_round_trip_id()` 且 `coherence_verdict_is_decidable(cert.verdict())` 時回傳 `true` |
| `IdentityCoherenceCert` | `CoherenceCert` 的具體 `@derive(Clone)` 實作，用於 $\alpha$-cert 與 $\varepsilon$-cert 一致之顯然一致定理（`round_trip_witness` 回傳 `Maybe.Some(RoundTripWitness.Identity)`，`verdict` 回傳 `CoherenceVerdict.Decidable`） |
| `identity_coherence_cert` | `fn(theorem_identifier: Text, articulation: Articulation, enactment: Enactment) -> IdentityCoherenceCert` |

`CoherenceVerdict` 實作了 `PartialEq`、`Eq`、`Display`（`"decidable"`、`"semi-decidable (<bound>)"`、`"undecidable: <reason>"`）與 `Debug`。

```verum
mount core.verify.coherence.{
    CoherenceCert,
    coherence_verdict_is_decidable, coherence_verdict_tag,
    verify_alpha_epsilon_correspondence, cert_is_production_ready,
};

fn check_coherence<C: CoherenceCert>(cert: &C) -> Bool {
    let verdict = verify_alpha_epsilon_correspondence(cert);
    let tag = coherence_verdict_tag(verdict);
    if !coherence_verdict_is_decidable(verdict) {
        print(f"{cert.theorem_identifier()} requires review: {tag}");
        return false;
    }
    cert_is_production_ready(cert)
}
```

---

## 後設理論與健全性認證介面 {#meta-theoretic-and-soundness-attestation-surface}

下方五個模組**不會**從 `core.verify` 以萬用匯出（splat-export）公開。在撰寫稽核走訪器、後設理論檢視或引用核心解除邊界的證明語料庫時，請以限定路徑掛載。

### 核心規則健全性清單（`core.verify.kernel_soundness`） {#kernel-rule-soundness-inventory-core-verify-kernelsoundness}

`core.verify.kernel_soundness` 鏡像了與 `crates/verum_kernel/` 共用的 38 個規則識別碼（`KERNEL_RULE_COUNT = 38`），橫跨七個 `RuleCategory` 片段（`CatStructural`、`CatCubical`、`CatRefinement`、`CatQuotient`、`CatInductive`、`CatSmtAxiom`、`CatDiakrisis`）。

```verum
public type LemmaStatus is
    | Proved
    | Unsupported { public reason: Text }
    | ModelUnavailable { public reason: Text }
    | Admitted { public reason: Text }
    | UnverifiedFrameworkReference {
        public lemma_path: Text,
        public framework: Text,
        public citation: Text,
    };
```

#### 誠實的逐規則分類 {#honest-per-rule-classification}

此清單刻意區分抽象綱要分類、缺少的模型判斷、可執行拒絕以及外部框架引用：

| 分類 | 數量 | 規則 | 意義 |
|---|---:|---|---|
| `Proved` | 21 | `KVar`、`KUniv`、`KQuotElim`、`KUniverseAscent`、`KRefine`、`KEpsilonOf`、`KAlphaOf`、`KModalBigAnd`、`KModalBox`、`KModalDiamond`、`KShape`、`KFlat`、`KSharp`、`KPathTyForm`、`KPathOverForm`、`KTransp`、`KReflIntro`、`KRefineErase`、`KRefineIntro`、`KQuotForm`、`KQuotIntro` | 在**抽象規則綱要**中歸類為已證明；仍需對應性證明來將可執行檢查器的決策繫結至模型 |
| `ModelUnavailable` | 5 | `KRefineOmega`、`KInductive`、`KPos`、`KElim`、`KFwAx` | 屬於可執行核心檢查，但其判斷（模態深度不等式、宣告登錄表、嚴格正性、分支定型、權威公理查詢）無法在抽象匯出中表達 |
| `Unsupported` | 5 | `KHComp`、`KGlue`、`KSmt`、`KEpsMu`、`KRoundTrip` | 被可執行核心明確**拒絕**（與承認的假設不同） |
| `UnverifiedFrameworkReference` | 7 | `KPiForm`、`KLamIntro`、`KAppElim`、`KSigmaForm`、`KPairIntro`、`KFstElim`、`KSndElim` | 保留經由 `core.verify.kernel_v0.lemmas.*` 路由之未驗證上游 `mathlib4` 或 `zfc` 引用 |
| `Admitted` | 0 | （無） | 清單中零筆明確承認（admit） |

#### 公開 API {#public-api}

| 模組／重新匯出 | 符號 |
|---|---|
| `core.verify.kernel_soundness.model` | `UniverseLevel`（`Concrete`、`Variable`、`Succ`、`Max`、`Prop`）、`universe_is_prop`、`universe_concrete_level`、`FrameworkId`、`SmtCertificateRef`、`CoreTerm`、`CoreType`、`core_term_head`、`CORE_TERM_VARIANT_COUNT`（`31`）、`CORE_TYPE_VARIANT_COUNT`（`8`）*（記錄／變體欄位為私有）* |
| `core.verify.kernel_soundness.judgment` | `Context`（`new`、`bind`）、`context_lookup`、`context_length`、`Judgment`、`SideCondition`、`Derivation`、`KernelRule`、`kernel_rule_name`、`KERNEL_RULE_COUNT` *（記錄／變體欄位為私有）* |
| `core.verify.kernel_soundness.rules` | `RuleCategory`、`rule_category(r: KernelRule) -> RuleCategory` |
| `core.verify.kernel_soundness.theorems` | `LemmaStatus`、`lemma_status`、`lemma_is_proved`、`lemma_admit_reason`、`lemma_unsupported_reason`、`lemma_framework_reference`、`lemma_model_unavailable_reason`、`lemma_name` |
| `core.verify.kernel_soundness.theorem` | `Tuple2<A, B>`、`CorpusRow`、`corpus_row`、`corpus_rows`、`proved_rule_count`、`admitted_rule_count`、`admitted_lemma_iou_list`、`unverified_framework_rule_count`、`unsupported_rule_count`、`unsupported_lemma_list`、`model_unavailable_rule_count`、`corpus_has_only_structural_lemmas`、`corpus_admit_count` |

### 引導式 CoC 模型（`core.verify.kernel_v0`） {#bootstrap-coc-model-core-verify-kernelv0}

`core.verify.kernel_v0` 定義了一個極簡的 5 建構子 de Bruijn 建構演算（Calculus of Constructions）項語言與 10 規則推導模型。請注意，`kernel_v0`、`kernel_v0/lemmas`、`kernel_self_soundness`、`codegen_soundness` 與 `separation_soundness` 下的傘狀 `mod.vr` 檔案不會公開重新匯出其子模組；請直接掛載葉子子模組（例如 `core.verify.kernel_v0.soundness.soundness_roster`）。`kernel_v0.soundness` 中的 `RuleSoundnessRecord` 與 `LemmaStatus` 欄位為便於稽核檢視而公開，而較底層的項／上下文／推導欄位仍維持模組私有（請使用提供的建構子與存取子）：

- **`CoreTerm`**（`core.verify.kernel_v0.core_term`）：`Var`、`Universe`、`Pi`、`Lam`、`App`，搭配建構子 `variable`、`universe`、`type_universe`、`product`、`abstraction`、`application`，以及 `same_term`、`substitute`、`is_strictly_positive` 與 `occurs_in`。
- **`Context` 與 `Judgment`**（`core.verify.kernel_v0.{context, judgment}`）：de Bruijn 型別堆疊（`empty`、`depth`、`extend_context`、`lookup`、`lookup_shifted`）、`ForwardAxiomWitness` 與型別判斷 `Judgment`。
- **`Derivation` 與 `DefinitionalEquality`**：10 種情況的 `Derivation`（`Var`、`Univ`、`FwAx`、`Pos`、`PiForm`、`LamIntro`、`AppElim`、`BetaConv`、`EtaConv`、`Sub`）、`DefinitionalEquality`（`Refl`、`Beta`、`Eta`、`Trans`，搭配建構子 `reflexivity`、`beta_step`、`eta_step`、`then_step`）、`term_of`、`type_of`，以及 `core.verify.kernel_v0.rules.*` 下的規則建構子。
- **稽核名冊（`core.verify.kernel_v0.soundness.soundness_roster()`）**：回傳 10 筆帶有 `LemmaStatus.{Proved, Admitted, DischargedByFramework}` 的 `RuleSoundnessRecord` 項目 —— 4 條規則（`T-Var`、`T-Univ`、`T-FwAx`、`T-Pos`）標記為 `Proved`，而 6 條規則（`T-Pi-Form`、`T-Lam-Intro`、`T-App-Elim`、`T-Beta`、`T-Eta`、`T-Sub`）指向 `core.verify.kernel_v0.lemmas.*` 下葉子檔案中的五個 `@framework` 引理宣告（`subst_preserves_typing`、`cartesian_closure_for_pi`、`church_rosser_confluence`、`function_extensionality`、`cumulative_universe_inclusion`）。

:::warning{title="引導式模型與正式環境原生核心之區別"}
`core.verify.kernel_v0` 是 Verum 側的引導式模型，**不同於** `crates/verum_kernel/` 中的正式環境原生檢查器。`core.verify.kernel_v0.lemmas/` 中的五個宣告是引用外部文獻（`mathlib4` / `zfc`）的 `@framework` 公理，而非獨立經過機器檢查的 Verum 證明。切勿將 `kernel_v0` 視為可執行檢查器的獨立健全性證明。
:::

### 健全性認證模組（`@kernel_discharge` 公理） {#soundness-attestation-modules-kerneldischarge-axioms}

三個專門的子模組宣告了 `@kernel_discharge(...)` 公理並搭配 `@framework(...)` 引用，使證明語料庫與稽核子命令能夠明確參考後設理論與編譯器邊界：

| 模組 | 宣告的 `@kernel_discharge` 公理 | 範疇與信任說明 |
|---|---|---|
| `core.verify.kernel_self_soundness`（`predicative_reflection`） | `kernel_reflection_tower_base`、`kernel_reflection_tower_stable`、`kernel_reflection_tower_omega_bounded`、`kernel_reflection_tower_absolute_boundary` | 記錄在 `ZFC + 2-inacc` 下的後設理論反射塔邊界（明確承認 Gödel 不完備定理，而非宣稱內部自洽性） |
| `core.verify.codegen_soundness` | `kernel_vbc_lowering_preserves_semantics`、`kernel_ssa_construction_preserves_semantics`、`kernel_register_allocation_preserves_semantics`、`kernel_linear_scan_regalloc_preserves_semantics`、`kernel_llvm_emission_preserves_semantics`、`kernel_machine_code_emission_preserves_semantics` | 鏡像 `verum audit --codegen-attestation` 所追蹤的六個編譯器 pass；目前附帶已發表的模擬圖引用予以承認，尚非機械化 Verum 模擬證明 |
| `core.verify.separation_soundness` | `kernel_separation_logic_alignment_is_sound` | 認證 `core.logic.separation`（`HeapPredicate`、`HoareTriple`、`Capability`）與 `crates/verum_kernel/` 之間的結構對齊 |

---

## 一致性狀態 {#conformance-status}

| 子模組 | 狀態 | 一致性測試套件與備註 |
|---|---|---|
| `core.verify`（`mod.vr`） | **partial** | 已驗證策略與憑證子模組的傘狀重新匯出 |
| `core.verify.level` | **partial** | [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) — 12 個層級、剖析、序數投影、能力述詞 |
| `core.verify.attempt` | **partial** | [core-tests/verify/attempt](https://github.com/verum-lang/verum/tree/main/core-tests/verify/attempt) — 策略分派（`evaluate_attempt`）、結果述詞與 `Clone`/`Eq`/`Debug` |
| `core.verify.certificate` | **partial** | [core-tests/verify/certificate](https://github.com/verum-lang/verum/tree/main/core-tests/verify/certificate) — `CertificateSummary`、`validate_schema`、中繼資料查詢、`has_metadata` 與 `Clone`/`Eq`/`Debug` |
| `core.verify.coherence` | **partial** | [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) — α/ε 一致性協定與 `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | **partial** | [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) — 抽象判斷綱要、宇宙模型層級、規則類別、定理語料庫清單與 `LemmaStatus` 分類（`judgment`、`model`、`rules`、`theorem`、`theorems`） |
| `core.verify.kernel_v0` | **partial** | [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) — `CoreTerm` 語法／代換、de Bruijn `Context`、`Derivation`/`DefinitionalEquality`、可執行型別規則（`k_var`、`k_univ`、`k_pi_form`、`k_lam_intro`、`k_app_elim`、`k_beta`、`k_eta`、`k_sub`、`k_pos`）、解除引理輔助函式（`beta`、`cartesian`、`eta`、`sub`、`subst`）以及 10 條規則 `soundness_roster()` |
| `core.verify.kernel_self_soundness` | **undocumented** | 反射塔 `@kernel_discharge` 公理 |
| `core.verify.codegen_soundness` | **undocumented** | 程式碼產生 pass 模擬 `@kernel_discharge` 公理 |
| `core.verify.separation_soundness` | **undocumented** | 分離邏輯對齊 `@kernel_discharge` 公理 |

## 編譯器端實作 {#compiler-side-implementation}

支援這些宣告的編譯器驗證管線位於：

- `crates/verum_smt/` — 與求解器無關的形式驗證分派
- `crates/verum_kernel/` — 受信任的證明檢查器與憑證驗證
- `crates/verum_verification/` — 驗證條件產生與層級投影
- `crates/verum_compiler/src/phases/verification_phase.rs` — 編譯器管線整合

## 延伸閱讀 {#see-also}

- **[驗證 → 漸進式驗證](/zh-tw/docs/verification/gradual-verification)** — `@verify(...)` 層級如何驅動編譯。
- **[驗證 → 一致性](/zh-tw/docs/verification/coherence)** — 操作性 α/ε 一致性語意。
- **[驗證 → 受信任核心](/zh-tw/docs/verification/trusted-kernel)** — 原生證明檢查器的架構。
- **[驗證 → 核心 v0](/zh-tw/docs/verification/kernel-v0)** — 引導式 CoC 規格。
- **[驗證 → 程式碼產生認證](/zh-tw/docs/verification/codegen-attestation)** — 編譯器 pass 模擬認證。
- **[驗證 → 反射塔](/zh-tw/docs/verification/reflection-tower)** — 述詞式反射邊界。
- **[標準程式庫 → proof](/zh-tw/docs/stdlib/proof)** — 證明套件、精化反射、合約、策略與核心橋接。
- **[標準程式庫 → logic](/zh-tw/docs/stdlib/logic)** — Kripke 模態、線性與分離邏輯代數。
