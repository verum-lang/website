---
sidebar_position: 32
title: "verify（验证）"
description: "渐进式验证级别、证明尝试策略分派、证书信封检查、AC/OC 一致性证书以及内核健全性清单。"
status: partial
status_detail: "解释器一致性测试已在 core-tests/verify/{level, attempt, certificate, coherence}、core-tests/verify/kernel_soundness/{judgment, model, rules, theorem, theorems} 以及 core-tests/verify/kernel_v0/{context, core_term, judgment, soundness, rules/*, lemmas/*} 全面通过，涵盖全部十二个 VerificationLevel 变体、ProofAttempt 策略分派、CertificateSummary 校验、AC/OC 一致性证书、抽象内核健全性模式，以及自举 kernel_v0 的项、推导、定型规则和消除引理辅助函数。内核消除公理模块与原生 AOT 对等性将另行跟踪。"
locale: "zh"
canonicalId: "stdlib/verify"
canonicalSha256: "02c8947f3f10c25f"
slug: "/zh/docs/stdlib/verify"
---

# `core.verify` — 验证策略、证书与健全性清单 {#core-verify-verification-policy-certificates-and-soundness-inventories}

`core.verify` 是 `core/rings.toml` 中 Ring 4（`language-services`）标准库内与 Verum 编译器所拥有验证流水线配套的模块。它清晰地划分为两个接口面：

1. **面向用户的策略与证书接口面** —— 在 `core.verify.*` 伞状根目录重导出：
   - `core.verify.level`：12 级渐进式验证阶梯、序数投影及能力谓词。
   - `core.verify.attempt`：`ProofAttempt` 与 `VerificationOutcome` 策略分派，与编译器的检查消除表相匹配。
   - `core.verify.certificate`：只读的 `CertificateSummary` 信封检查与模式校验。
   - `core.verify.coherence`：操作层面的 α-cert ⟺ ε-cert 一致性证书（`CoherenceCert`、`CoherenceVerdict`、`RoundTripWitness`、`IdentityCoherenceCert`）。
2. **元理论与健全性认证接口面** —— 通过限定路径显式挂载，以保持面向用户的命名空间整洁：
   - `core.verify.kernel_soundness`：38 条规则的抽象内核模式清单。
   - `core.verify.kernel_v0`：自举构造演算（CoC）模型与 10 条规则的审计名册。
   - `core.verify.kernel_self_soundness`：直谓反射塔（predicative reflection-tower）消除公理。
   - `core.verify.codegen_soundness`：六趟编译器模拟消除公理。
   - `core.verify.separation_soundness`：分离逻辑接口对齐消除公理。

## 选择验证模块 {#choosing-a-verification-module}

| 需求 | 使用 | 模块 |
| --- | --- | --- |
| 解析、比较并渲染 12 个渐进式验证级别（`Runtime`..`Synthesize`） | `VerificationLevel`、`parse_level`、`nu_render`、`is_stricter_than` | `core.verify.level`（在 `core.verify` 重导出） |
| 针对目标级别求值 `ProofAttempt` 的检查消除策略 | `ProofAttempt`、`VerificationOutcome`、`evaluate_attempt`、`requires_runtime_check` | `core.verify.attempt`（在 `core.verify` 重导出） |
| 检查并对已发出的证明证书信封执行模式校验 | `CertificateSummary`、`validate_schema`、`CERTIFICATE_SCHEMA_VERSION_MAX` | `core.verify.certificate`（在 `core.verify` 重导出） |
| 验证操作层面的 α-cert ⟺ ε-cert 一致性见证 | `CoherenceCert`、`CoherenceVerdict`、`RoundTripWitness`、`IdentityCoherenceCert` | `core.verify.coherence`（在 `core.verify` 重导出） |
| 审计内核规则名册、CoC 自举项或消除公理 | `kernel_soundness`、`kernel_v0`、`kernel_self_soundness`、`codegen_soundness`、`separation_soundness` | 限定路径 `core.verify.*` 子模块 |
| 直接编写形式化定理、证明项或逻辑组合子 | [`core.proof`](./proof) 或 [`core.logic`](./logic) | 同级形式化方法模块 |

## 将验证级别映射到属性与 CLI 模式 {#level-attribute-mapping}

| `@verify(...)` 注解 | `core.verify.level.VerificationLevel` | `verum verify --mode` | 保证强度 |
|---|---|---|---|
| `@verify(runtime)` | `Runtime` | `runtime` | 仅运行时断言检查 |
| `@verify(static)` | `Static` | `proof` | 无需重型 SMT 的快速语法 / 数据流消解 |
| `@verify(fast)` / `@verify(formal)` | `Fast` / `Formal` | `proof`（默认） | 精化类型与契约的标准 SMT 验证 |
| `@verify(proof)` / `@verify(thorough)` | `Proof` / `Thorough` | `proof` / `thorough` | 延长超时、多策略竞争、终止性与不变量验证 |
| `@verify(reliable)` / `@verify(certified)` | `Reliable` / `Certified` | `certified` | 交叉验证证明义务 + 经内核复核的证明证书 |
| `@verify(coherent_static)` / `@verify(coherent_runtime)` / `@verify(coherent)` | `CoherentStatic` / `CoherentRuntime` / `Coherent` | `proof` | AC/OC 操作一致性（α-cert ⟺ ε-cert 符号化/运行时/双向） |
| `@verify(synthesize)` | `Synthesize` | `proof` | 见证合成（模态正交上界） |

:::note{title="策略与认证接口，而非运行时求解器"}
SMT 求解、证明提取、内核回放与证书签名均由编译器负责。`core.verify` 中的函数仅操作传递给库代码的纯策略与元数据值：调用 `evaluate_attempt`、`validate_schema` 或 `verify_alpha_epsilon_correspondence` 并不会调用 SMT 求解器，也不会伪造经内核检查的证明轨迹。
:::

## 快速开始 {#quick-start}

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

## 模块地图 {#module-map}

| 子模块 | 是否在 `core.verify` 重导出？ | 职责 |
|---|---|---|
| `core.verify.level` | 是 | 12 变体 `VerificationLevel`、序数投影、解析及能力谓词 |
| `core.verify.attempt` | 是 | `ProofAttempt`、`VerificationOutcome`、`evaluate_attempt` 与结果谓词 |
| `core.verify.certificate` | 是 | `CERTIFICATE_SCHEMA_VERSION_MAX`、`CertificateSummary`、`validate_schema`、元数据查找 |
| `core.verify.coherence` | 是 | α-cert ⟺ ε-cert 一致性协议、`CoherenceVerdict`、`RoundTripWitness`、`IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | 否（限定挂载） | 38 条规则的 `KernelRule` 清单、`LemmaStatus` 分类及普查查询 |
| `core.verify.kernel_v0` | 否（限定挂载） | 自举 5 构造器 CoC 模型（`CoreTerm`、`Context`、`Derivation`、`DefinitionalEquality`）与 `soundness_roster()` |
| `core.verify.kernel_self_soundness` | 否（限定挂载） | 直谓反射塔 `@kernel_discharge` 公理 |
| `core.verify.codegen_soundness` | 否（限定挂载） | 六趟代码生成模拟 `@kernel_discharge` 公理 |
| `core.verify.separation_soundness` | 否（限定挂载） | 分离逻辑 `.vr` ↔ 内核接口对齐 `@kernel_discharge` 公理 |

---

## 验证级别 {#verification-levels}

`core.verify.level` 定义了沿可数序数阶梯 $\nu = \omega \cdot c + k$ 严格排序的十二种消除策略。不存在 `Off` 级别：`Runtime`（$\nu = 0$）即为下界并保留动态检查。`Refinement` 与 `Termination` 并非独立级别——精化检查从 `Static` 开始，而终止性与不变量义务从 `Thorough` 进入。

```verum
public type VerificationLevel is
    | Runtime          // ν = 0     — 动态检查
    | Static           // ν = 1     — 数据流 / CBGR / 常量折叠
    | Fast             // ν = 2     — 有界单求解器 SMT
    | Formal           // ν = ω     — 完整 SMT 组合求解
    | Proof            // ν = ω+1   — 策略证明 + 内核重检
    | Thorough         // ν = ω·2   — 形式化 + 不变量义务
    | Reliable         // ν = ω·2+1 — 彻底验证 + 跨求解器一致性
    | Certified        // ν = ω·2+2 — 可靠验证 + 证书导出
    | CoherentStatic   // ν = ω·2+3 — α-cert + 符号化 ε-声明
    | CoherentRuntime  // ν = ω·2+4 — α-cert + 运行时 ε-监控
    | Coherent         // ν = ω·2+5 — α/ε 双向检查
    | Synthesize;      // ν ≤ ω·3+1 — 跨综合空间的逆向搜索
```

`VerificationLevel` 实现了 `PartialEq`、`Eq`、`Clone`、`Copy`、`Display`（输出规范注解字符串）与 `Debug`（输出变体名称）。

### 序数阶梯与能力矩阵 {#ordinal-ladder-and-capability-matrix}

| 变体 | `to_annotation` | `nu_omega_coeff` | `nu_finite_offset` | `nu_render` | `requires_smt` | `allows_runtime_fallback` | `emits_certificate` | `requires_coherence_checker` |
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

### 级别查询函数 {#level-query-functions}

项目的验证级别通过 `Verum.toml` 或 `@verify(<strategy>)` 属性配置，而非从环境全局状态读取；`core.verify.level` 针对传入的 `VerificationLevel` 暴露以下纯函数：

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

- `parse_level` 区分大小写，对无法识别的字符串返回 `Maybe.None`。
- `is_stricter_than(a, b)` 按字典序比较序数对 `(nu_omega_coeff, nu_finite_offset)`。
- `allows_runtime_fallback` 仅对 `Runtime` 与 `Static` 返回 `true`；`Fast` 及所有更高级别均要求证明成功。

---

## 证明尝试分派（`core.verify.attempt`） {#proof-attempt-dispatch-core-verify-attempt}

`core.verify.attempt` 镜像了 `verum_verification::level`，使工具链与用户库能够应用与编译器完全一致的检查消除与失败策略。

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

### 策略决策表 {#policy-decision-table}

| `level` | `ProofAttempt.Proven` | `ProofAttempt.Failed(reason)` | `ProofAttempt.Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning("SMT not attempted (e.g. --no-smt)")` |
| `Fast` 至 `Synthesize`（含一致性策略） | `ElideCheck` | `HardFail(reason)` | `HardFail("Proof-level obligation requires SMT; none was attempted (is the solver disabled?)")` |

- `requires_runtime_check` 对 `EmitRuntimeCheck` 与 `FallbackWithWarning(_)` 返回 `true`，对 `ElideCheck` 与 `HardFail(_)` 返回 `false`。
- `is_hard_failure` 仅对 `HardFail(_)` 返回 `true`。
- `is_warning` 仅对 `FallbackWithWarning(_)` 返回 `true`。
- `ProofAttempt` 与 `VerificationOutcome` 均实现了 `PartialEq`、`Eq`、`Clone` 与 `Debug`。

---

## 证书信封摘要（`core.verify.certificate`） {#certificate-envelope-summary-core-verify-certificate}

`core.verify.certificate` 暴露内核 SMT 证书信封（`verum_kernel::SmtCertificate`）的精简只读视图。构造包含证明轨迹字节的完整可回放证书仅限内核自身，从而防止用户代码伪造轨迹。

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

- `validate_schema` 当且仅当 `0 <= cert.schema_version && cert.schema_version <= CERTIFICATE_SCHEMA_VERSION_MAX` 时返回 `true`（版本 `0` 为兼容历史无版本信封而接受）。
- `get_metadata` 按插入顺序扫描 `cert.metadata`；若同一键出现多次，则取首个匹配值。
- `metadata_count` 返回 `cert.metadata.len()`。
- `has_metadata` 按引用检查键是否存在，而不消耗 `cert`。
- `CertificateSummary` 实现了 `PartialEq`、`Eq`、`Clone` 与 `Debug`。
- 关于 VBC 归档内证明对象的内容寻址包存储，请参阅 [`core.proof.pcc`](/zh/docs/stdlib/proof#proof-carrying-code-pcc-vr)。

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

## 操作一致性（`core.verify.coherence`） {#operational-coherence-core-verify-coherence}

`core.verify.coherence` 定义了 **AC/OC 操作一致性**的标准库见证接口——用于在 `@verify(coherent)` 策略下检查阐述证书（$\alpha$-cert，经由 `core.action.articulation.Articulation`）与实施证书（$\varepsilon$-cert，经由 `core.action.enactments.Enactment`）之间的对应关系。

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

### 函数与参考实例 {#functions-and-reference-instance}

| 符号 | 签名 / 职责 |
|---|---|
| `coherence_verdict_is_decidable` | `pure fn(v: CoherenceVerdict) -> Bool` —— 仅对 `CoherenceVerdict.Decidable` 返回 `true` |
| `coherence_verdict_tag` | `pure fn(v: CoherenceVerdict) -> Text` —— 返回 `"Decidable"`、`"SemiDecidable"` 或 `"Undecidable"` |
| `verify_alpha_epsilon_correspondence` | `pure fn<C: CoherenceCert>(cert: &C) -> CoherenceVerdict` —— 读取证书的可判定性裁决 |
| `cert_is_production_ready` | `pure fn<C: CoherenceCert>(cert: &C) -> Bool` —— 当且仅当 `cert.is_round_trip_id()` 且 `coherence_verdict_is_decidable(cert.verdict())` 时返回 `true` |
| `IdentityCoherenceCert` | `CoherenceCert` 的具体 `@derive(Clone)` 实现，适用于 $\alpha$-cert 与 $\varepsilon$-cert 重合的平凡一致定理（`round_trip_witness` 返回 `Maybe.Some(RoundTripWitness.Identity)`，`verdict` 返回 `CoherenceVerdict.Decidable`） |
| `identity_coherence_cert` | `fn(theorem_identifier: Text, articulation: Articulation, enactment: Enactment) -> IdentityCoherenceCert` |

`CoherenceVerdict` 实现了 `PartialEq`、`Eq`、`Display`（输出 `"decidable"`、`"semi-decidable (<bound>)"`、`"undecidable: <reason>"`）与 `Debug`。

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

## 元理论与健全性认证接口 {#meta-theoretic-and-soundness-attestation-surface}

以下五个模块**不**从 `core.verify` 根目录通配导出。在编写审计遍历器、元理论检查工具或引用内核消除边界的证明语料库时，请通过限定路径挂载它们。

### 内核规则健全性清单（`core.verify.kernel_soundness`） {#kernel-rule-soundness-inventory-core-verify-kernelsoundness}

`core.verify.kernel_soundness` 镜像了与 `crates/verum_kernel/` 共享的 38 个规则标识符（`KERNEL_RULE_COUNT = 38`），跨越七个 `RuleCategory` 片段（`CatStructural`、`CatCubical`、`CatRefinement`、`CatQuotient`、`CatInductive`、`CatSmtAxiom`、`CatDiakrisis`）。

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

#### 如实的逐规则分类 {#honest-per-rule-classification}

该清单有意区分抽象模式分类、缺失的模型判定、可执行拒绝以及外部框架引用：

| 分类 | 数量 | 规则 | 含义 |
|---|---:|---|---|
| `Proved` | 21 | `KVar`、`KUniv`、`KQuotElim`、`KUniverseAscent`、`KRefine`、`KEpsilonOf`、`KAlphaOf`、`KModalBigAnd`、`KModalBox`、`KModalDiamond`、`KShape`、`KFlat`、`KSharp`、`KPathTyForm`、`KPathOverForm`、`KTransp`、`KReflIntro`、`KRefineErase`、`KRefineIntro`、`KQuotForm`、`KQuotIntro` | 在**抽象规则模式**中归类为已证明；仍需对应性证明将可执行检查器的判定与该模型绑定起来 |
| `ModelUnavailable` | 5 | `KRefineOmega`、`KInductive`、`KPos`、`KElim`、`KFwAx` | 可执行内核检查，其判定（模态深度不等式、声明注册表、严格正性、分支定型、权威公理查找）无法在抽象导出中表达 |
| `Unsupported` | 5 | `KHComp`、`KGlue`、`KSmt`、`KEpsMu`、`KRoundTrip` | 被可执行内核显式**拒绝**（不同于直接采纳的假设） |
| `UnverifiedFrameworkReference` | 7 | `KPiForm`、`KLamIntro`、`KAppElim`、`KSigmaForm`、`KPairIntro`、`KFstElim`、`KSndElim` | 保留路由至 `core.verify.kernel_v0.lemmas.*` 的未验证上游 `mathlib4` 或 `zfc` 引用 |
| `Admitted` | 0 | （无） | 清单中存在零项显式假设采纳 |

#### 公开 API {#public-api}

| 模块 / 重导出 | 符号 |
|---|---|
| `core.verify.kernel_soundness.model` | `UniverseLevel`（`Concrete`、`Variable`、`Succ`、`Max`、`Prop`）、`universe_is_prop`、`universe_concrete_level`、`FrameworkId`、`SmtCertificateRef`、`CoreTerm`、`CoreType`、`core_term_head`、`CORE_TERM_VARIANT_COUNT`（`31`）、`CORE_TYPE_VARIANT_COUNT`（`8`） *（记录/变体字段为私有）* |
| `core.verify.kernel_soundness.judgment` | `Context`（`new`、`bind`）、`context_lookup`、`context_length`、`Judgment`、`SideCondition`、`Derivation`、`KernelRule`、`kernel_rule_name`、`KERNEL_RULE_COUNT` *（记录/变体字段为私有）* |
| `core.verify.kernel_soundness.rules` | `RuleCategory`、`rule_category(r: KernelRule) -> RuleCategory` |
| `core.verify.kernel_soundness.theorems` | `LemmaStatus`、`lemma_status`、`lemma_is_proved`、`lemma_admit_reason`、`lemma_unsupported_reason`、`lemma_framework_reference`、`lemma_model_unavailable_reason`、`lemma_name` |
| `core.verify.kernel_soundness.theorem` | `Tuple2<A, B>`、`CorpusRow`、`corpus_row`、`corpus_rows`、`proved_rule_count`、`admitted_rule_count`、`admitted_lemma_iou_list`、`unverified_framework_rule_count`、`unsupported_rule_count`、`unsupported_lemma_list`、`model_unavailable_rule_count`、`corpus_has_only_structural_lemmas`、`corpus_admit_count` |

### 自举 CoC 模型（`core.verify.kernel_v0`） {#bootstrap-coc-model-core-verify-kernelv0}

`core.verify.kernel_v0` 定义了一个极简的 5 构造器 de Bruijn 构造演算（CoC）项语言与 10 规则推导模型。请注意，`kernel_v0`、`kernel_v0/lemmas`、`kernel_self_soundness`、`codegen_soundness` 与 `separation_soundness` 下的伞形 `mod.vr` 文件不会公开重导出其子模块；请直接挂载叶级子模块（例如 `core.verify.kernel_v0.soundness.soundness_roster`）。`kernel_v0.soundness` 中的 `RuleSoundnessRecord` 与 `LemmaStatus` 字段为便于审计检查而公开，而更底层的项/上下文/推导字段仍保持模块私有（请使用提供的构造器与访问器）：

- **`CoreTerm`**（`core.verify.kernel_v0.core_term`）：`Var`、`Universe`、`Pi`、`Lam`、`App`，配有构造器 `variable`、`universe`、`type_universe`、`product`、`abstraction`、`application`，以及 `same_term`、`substitute`、`is_strictly_positive` 和 `occurs_in`。
- **`Context` 与 `Judgment`**（`core.verify.kernel_v0.{context, judgment}`）：de Bruijn 类型栈（`empty`、`depth`、`extend_context`、`lookup`、`lookup_shifted`）、`ForwardAxiomWitness` 与定型判定 `Judgment`。
- **`Derivation` 与 `DefinitionalEquality`**：10 分支 `Derivation`（`Var`、`Univ`、`FwAx`、`Pos`、`PiForm`、`LamIntro`、`AppElim`、`BetaConv`、`EtaConv`、`Sub`）、`DefinitionalEquality`（`Refl`、`Beta`、`Eta`、`Trans`，配有构造器 `reflexivity`、`beta_step`、`eta_step`、`then_step`）、`term_of`、`type_of`，以及 `core.verify.kernel_v0.rules.*` 下的规则构造器。
- **审计名册（`core.verify.kernel_v0.soundness.soundness_roster()`）**：返回 10 条带有 `LemmaStatus.{Proved, Admitted, DischargedByFramework}` 的 `RuleSoundnessRecord` 记录——4 条规则（`T-Var`、`T-Univ`、`T-FwAx`、`T-Pos`）标记为 `Proved`，其余 6 条规则（`T-Pi-Form`、`T-Lam-Intro`、`T-App-Elim`、`T-Beta`、`T-Eta`、`T-Sub`）指向 `core.verify.kernel_v0.lemmas.*` 下叶级文件中的五条 `@framework` 引理声明（`subst_preserves_typing`、`cartesian_closure_for_pi`、`church_rosser_confluence`、`function_extensionality`、`cumulative_universe_inclusion`）。

:::warning{title="自举模型与生产级原生内核的区别"}
`core.verify.kernel_v0` 是 Verum 侧的自举模型，**不同于 `crates/verum_kernel/` 中的生产级原生检查器**。`core.verify.kernel_v0.lemmas/` 中的五条声明属于引用外部文献（`mathlib4` / `zfc`）的 `@framework` 公理，而非独立的机器检查 Verum 证明。切勿将 `kernel_v0` 视为可执行检查器的独立健全性证明。
:::

### 健全性认证模块（`@kernel_discharge` 公理） {#soundness-attestation-modules-kerneldischarge-axioms}

三个专门的子模块声明了配对有 `@framework(...)` 引文的 `@kernel_discharge(...)` 公理，使证明语料库与审计子命令能够显式引用元理论和编译器边界：

| 模块 | 声明的 `@kernel_discharge` 公理 | 范围与信任说明 |
|---|---|---|
| `core.verify.kernel_self_soundness` (`predicative_reflection`) | `kernel_reflection_tower_base`、`kernel_reflection_tower_stable`、`kernel_reflection_tower_omega_bounded`、`kernel_reflection_tower_absolute_boundary` | 记录 `ZFC + 2-inacc` 下的元理论反射塔边界（显式承认哥德尔不完备性，而非宣称内部自洽性） |
| `core.verify.codegen_soundness` | `kernel_vbc_lowering_preserves_semantics`、`kernel_ssa_construction_preserves_semantics`、`kernel_register_allocation_preserves_semantics`、`kernel_linear_scan_regalloc_preserves_semantics`、`kernel_llvm_emission_preserves_semantics`、`kernel_machine_code_emission_preserves_semantics` | 镜像 `verum audit --codegen-attestation` 追踪的六趟编译器流水线；目前以已发表的模拟图引文采纳，尚未机械化为 Verum 模拟证明 |
| `core.verify.separation_soundness` | `kernel_separation_logic_alignment_is_sound` | 认证 `core.logic.separation`（`HeapPredicate`、`HoareTriple`、`Capability`）与 `crates/verum_kernel/` 之间的结构对齐 |

---

## 一致性状态 {#conformance-status}

| 子模块 | 状态 | 一致性测试套件与备注 |
|---|---|---|
| `core.verify`（`mod.vr`） | **partial** | 已验证策略与证书子模块的伞状重导出 |
| `core.verify.level` | **partial** | [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) — 12 个级别、解析、序数投影、能力谓词 |
| `core.verify.attempt` | **partial** | [core-tests/verify/attempt](https://github.com/verum-lang/verum/tree/main/core-tests/verify/attempt) — 策略分派（`evaluate_attempt`）、结果谓词与 `Clone`/`Eq`/`Debug` |
| `core.verify.certificate` | **partial** | [core-tests/verify/certificate](https://github.com/verum-lang/verum/tree/main/core-tests/verify/certificate) — `CertificateSummary`、`validate_schema`、元数据查找、`has_metadata` 与 `Clone`/`Eq`/`Debug` |
| `core.verify.coherence` | **partial** | [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) — α/ε 一致性协议与 `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | **partial** | [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) — 抽象判定模式、宇宙模型层级、规则类别、定理语料库清单与 `LemmaStatus` 分类（`judgment`、`model`、`rules`、`theorem`、`theorems`） |
| `core.verify.kernel_v0` | **partial** | [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) — `CoreTerm` 语法/替换、de Bruijn `Context`、`Derivation`/`DefinitionalEquality`、可执行定型规则（`k_var`、`k_univ`、`k_pi_form`、`k_lam_intro`、`k_app_elim`、`k_beta`、`k_eta`、`k_sub`、`k_pos`）、消除引理辅助函数（`beta`、`cartesian`、`eta`、`sub`、`subst`）以及 10 规则 `soundness_roster()` |
| `core.verify.kernel_self_soundness` | **undocumented** | 反射塔 `@kernel_discharge` 公理 |
| `core.verify.codegen_soundness` | **undocumented** | 代码生成趟模拟 `@kernel_discharge` 公理 |
| `core.verify.separation_soundness` | **undocumented** | 分离逻辑对齐 `@kernel_discharge` 公理 |

## 编译器侧实现 {#compiler-side-implementation}

支撑这些声明的编译器验证流水线位于：

- `crates/verum_smt/` —— 求解器无关的形式化验证分派
- `crates/verum_kernel/` —— 可信证明检查器与证书验证
- `crates/verum_verification/` —— 验证条件生成与级别投影
- `crates/verum_compiler/src/phases/verification_phase.rs` —— 编译器流水线集成

## 另请参阅 {#see-also}

- **[验证 → 渐进式验证](/zh/docs/verification/gradual-verification)** —— `@verify(...)` 级别如何驱动编译。
- **[验证 → 一致性](/zh/docs/verification/coherence)** —— 操作层面 α/ε 一致性语义。
- **[验证 → 可信内核](/zh/docs/verification/trusted-kernel)** —— 原生证明检查器架构。
- **[验证 → 内核 v0](/zh/docs/verification/kernel-v0)** —— 自举 CoC 规范。
- **[验证 → 代码生成认证](/zh/docs/verification/codegen-attestation)** —— 编译器趟模拟认证。
- **[验证 → 反射塔](/zh/docs/verification/reflection-tower)** —— 直谓反射边界。
- **[标准库 → proof](/zh/docs/stdlib/proof)** —— 证明包、精化反射、契约、策略与内核桥接。
- **[标准库 → logic](/zh/docs/stdlib/logic)** —— Kripke 模态、线性与分离逻辑代数。
