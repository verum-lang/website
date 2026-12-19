---
sidebar_position: 32
title: "verify（验证）"
description: "面向用户代码的一等验证 API —— 将编译器内置验证机制作为符合人体工程学的类型、宏与查询嵌入 Verum 程序。"
status: regression-only
locale: "zh"
canonicalId: "stdlib/verify"
canonicalSha256: "6264fef8580c511a"
slug: "/zh/docs/stdlib/verify"
---

# `core.verify` —— 验证嵌入 API {#core-verify-verification-embedding-api}

`core.verify` 是将验证能力嵌入 Verum 程序的用户侧入口点。它是编译器内部验证流水线（SMT 调度、证明提取、可信内核回放、证书导出）在标准库中的配套接口。

## 设计理念 {#design-philosophy}

编译器负责运行验证流水线；本模块在其上暴露了一组精简且符合人体工程学的 API，使用户代码能够：

1. **在值级调用验证** —— `assert_verified!(x > 0)` 在 `@verify(proof)` 语义下于编译期完成检查。
2. **在类型中携带验证状态见证（witness）** —— `Verified<T>` / `Proven<P>` 注解用于编码“该值已被证明满足 P”。
3. **查询当前的验证级别 / 策略** —— 需要在证明级与运行时级采取不同行为的库代码可以据此进行分支。
4. **在值位置附加验证指令** —— 可在用户代码中组合使用的 `@verify(strategy)` / `@trigger(pattern)` / 属性注解。

## 模块布局 {#layout}

| 文件 | 内容说明 |
|---|---|
| `mod.vr` | 重导出与面向用户的接口表面 |
| `level.vr` | `VerificationLevel` 枚举与级别感知谓词 |
| `attempt.vr` | `ProofAttempt` / `VerificationOutcome` 以及策略分派与结果谓词 |
| `certificate.vr` | 证明证书（`Certificate`、`SerializedCertificate`） |
| `coherence.vr` | 实现融贯性检查（重叠规则、孤儿规则） |
| `kernel_v0/` | 自举规则声明与受检推导构造器 |
| `kernel_soundness/` | 元定理注册表 —— 内核规则自身的健全性证明 |
| `codegen_soundness/` | 元定理注册表 —— 代码生成遍的健全性证明 |
| `separation_soundness/` | 元定理注册表 —— 分离逻辑的健全性 |
| `kernel_self_soundness/` | 元定理注册表 —— 内核的自健全性 |
| `proof_term_examples/` | 规范证明项语料库 |

## 验证级别 {#verification-levels}

```verum
// 十二个级别排列在同一个序数阶梯上，而非四个。不存在 `Off`：
// `Runtime` (ν = 0) 是最低底线，它依然会执行检查——以动态方式。
public type VerificationLevel is
    | Runtime          // ν = 0     — 动态检查
    | Static           // ν = 1     — 数据流 / CBGR / 常量折叠
    | Fast             // ν = 2     — 有界单求解器 SMT
    | Formal           // ν = ω     — 完整 SMT 求解器组合
    | Proof            // ν = ω+1   — 策略证明 + 可信内核重检
    | Thorough         // ν = ω·2   — 形式化验证 + 不变量义务
    | Reliable         // ν = ω·2+1 — 彻底验证 + 跨求解器交叉印证
    | Certified        // ν = ω·2+2 — 可靠验证 + 证书导出
    | CoherentStatic   // ν = ω·2+3 — α-证书 + 符号 ε-断言
    | CoherentRuntime  // ν = ω·2+4 — α-证书 + 运行时 ε-监视器
    | Coherent         // ν = ω·2+5 — α/ε 双向检查
    | Synthesize;      // ν ≤ ω·3+1 — 跨 𝔐 的逆向综合搜索
```

`Refinement` 与 `Termination` 并非独立级别——精化检查从 `Static` 起向上启用，而停机义务随 `Thorough` 一并引入。

验证级别在清单（manifest）层配置（`[verification].level = "proof"`）。用户代码中没有用于回读它的 `current_level()`；`core.verify.level` 改为提供一组作用于传入库代码的级别值的谓词：

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(a: VerificationLevel, b: VerificationLevel) -> Bool;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;   // 序数表示，
public fn nu_finite_offset(level: VerificationLevel) -> Int; // 形如 ω·c + k
public fn nu_render(level: VerificationLevel) -> Text;
```

`allows_runtime_fallback(level)` 对 `Runtime` 与 `Static` 返回 `true`。`Fast`、`Formal`、`Proof` 以及其他所有证明级或融贯级策略均要求证明必须成功。`is_stricter_than` 用于比较序数等级；而要决定特定证明结果允许采取何种处理动作，请使用 `evaluate_attempt`。

## 类型级见证 {#type-level-witnesses}

### `Verified<T, P>` {#verified}

```verum
public type Verified<T, P: Predicate<T>> is { value: T };

public fn verified_value<T, P: Predicate<T>>(v: &Verified<T, P>) -> &T;
public fn try_verify<T, P: Predicate<T>>(v: T) -> Maybe<Verified<T, P>>;
```

`Verified<Int, IsPositive>` 编码“一个已被证明 `> 0` 的 `Int`”。该见证通过 `try_verify` 构造，在 `@verify(proof)` 下会调度至 SMT 后端。消费 `Verified<...>` 参数的程序可以**跳过**冗余的运行时检查，因为类型本身已见证了该性质。

### `Proven<P: Proposition>` {#proven}

```verum
public type Proven<P: Proposition> is { };

public fn proof_term<P: Proposition>(p: &Proven<P>) -> ProofTerm;
public fn replay<P: Proposition>(p: &Proven<P>) -> Result<(), KernelError>;
```

`Proven<P>` 是一个幽灵见证，表明命题 `P` 拥有一个证明。底层的证明项保存在证书缓存中；`proof_term` 可将其取出以便进一步组合；`replay` 则直接在可信内核中重新核验该证明项（即证明回放），无需再次运行 SMT 求解器。

## 验证尝试 API {#verification-attempt-api}

```verum
// 证明器得到的结果：
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

// 编译器应当采取的动作。并非泛型，也不是证明报告——而是最终决策。
public type VerificationOutcome is
    | ElideCheck                    // 已证明；消除运行时检查
    | EmitRuntimeCheck              // 未证明；保留检查
    | FallbackWithWarning(Text)     // 未证明；保留检查并发出警告
    | HardFail(Text);               // 未证明，且当前级别禁止回退

public fn evaluate_attempt(level: VerificationLevel, attempt: ProofAttempt)
    -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

这些类型与函数通过 `core.verify` 及 `core.verify.attempt` 提供。`ProofAttempt` 记录证明器的结果；`evaluate_attempt` 将该结果与传入的验证级别映射为一个决策结果。

| 级别 | `Proven` | `Failed(reason)` | `Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning(…)` |
| 其余所有策略（含 `Fast` 与融贯模式） | `ElideCheck` | `HardFail(reason)` | `HardFail(…)` |

失败的证明会保留其传入的失败原因。未尝试的证明会收到一条诊断信息，说明未曾调用过求解器。该策略函数本身不会调用求解器或核验任何证明；由调用方提供尝试结果。

## 实现融贯性 {#coherence}

```verum
public fn check_overlap(impl_a: ImplId, impl_b: ImplId)
    -> Result<(), CoherenceError>;
public fn check_orphan(impl_id: ImplId) -> Result<(), CoherenceError>;
```

这些接口镜像了编译器的融贯性强制检查，并暴露给需要查询同一套注册表的工具链（lint 规则、IDE 集成）。

## 证书缓存 {#certificate-cache}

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

证书以其证明项的哈希值进行内容寻址，并序列化用于归档与跨机器证明回放。`load_certificate + Proven::replay` 是在部署阶段无需重新运行 SMT 求解器即可重新核验某条证明的规范做法。

## 状态 {#status}

| 文件 | 状态 | 说明 |
|---|---|---|
| `mod.vr` | **undocumented** | 重导出 —— 尚无一致性测试套件 |
| `level.vr` | **regression-only** | 级别感知谓词 —— [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) |
| `attempt.vr` | **undocumented** | `attempt_verify` 已稳定；重试辅助函数待定 —— 尚无一致性测试套件 |
| `certificate.vr` | **undocumented** | 完整的保存/加载 + 内容寻址 —— 尚无一致性测试套件 |
| `coherence.vr` | **unverified** | 重叠与孤儿检查 —— [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) |
| `kernel_v0/` | **unverified** | 带有不透明推导的自举规则模型 —— [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) |
| `kernel_soundness/` | **unverified** | 元定理注册表（全部健全性证明均已注册）—— [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) |
| `codegen_soundness/` | **undocumented** | 元定理注册表 —— 尚无一致性测试套件 |
| `separation_soundness/` | **undocumented** | 元定理注册表 —— 尚无一致性测试套件 |
| `kernel_self_soundness/` | **undocumented** | 自健全性证明 —— 尚无一致性测试套件 |
| `proof_term_examples/` | **undocumented** | 规范语料库 —— 尚无一致性测试套件 |

## 编译器侧参考 {#compiler-side-reference}

`core.verify` 在编译器验证流水线之上暴露了符合人体工程学的类型与宏。流水线本身实现于以下模块：

  * `crates/verum_smt/` —— SMT 求解器调度（Z3 后端）
  * `crates/verum_kernel/` —— 用于证明回放的最小可信内核
  * `crates/verum_verification/` —— 验证条件 (VC) 生成与可信内核编排
  * `crates/verum_compiler/src/phases/verification_phase.rs` —— 编译流水线集成

完整规范参见 `docs/verification/`；`core.verify` 是该流水线在运行时与标准库中可见的投影接口。
