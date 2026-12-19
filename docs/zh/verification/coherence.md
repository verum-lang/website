---
title: 操作一致性（VVA-6 标准库预览）
sidebar_position: 20
description: "Verum 文档：操作一致性（VVA-6 标准库预览）。"
locale: "zh"
canonicalId: "verification/coherence"
canonicalSha256: "26eb6cd71c3339b1"
slug: "/zh/docs/verification/coherence"
---

# 操作一致性（VVA-6 标准库预览，M4.E） {#operational-coherence-vva-6-stdlib-preview-m4-e}

VVA Part B 的 **VVA-6** 章节要求提供一条内核规则，用于判定 α-cert ⟺ ε-cert 的对应关系（即 MSFS §10 与 Diakrisis 18.T₁ / 18.T₂ / 18.T₃ 中的 AC/OC 对偶性）。完整的内核规则在内核层仍受预印本阻塞；**M4.E** 先行交付标准库侧的接口表面，待内核规则落地后即可直接对接。

## 三策略验证阶梯 {#three-strategy-verify-ladder}

对应的 `@verify(...)` 策略已在 Rust 侧（`verum_ast::attr::VerificationMode`）落地，并在 Verum 标准库（`core/verify/level.vr::VerificationLevel`）中提供镜像定义：

| 策略 | ν | 行为 |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + 符号化 ε-声明。多项式时间；CI 预算 ≤ 60 s |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + 运行时 ε-监视器。迹有界（trace-bounded）；≤ 5 min |
| `@verify(coherent)` | ω·2+5 | α/ε 双向检查（严格）。单指数时间；≤ 30 min |

在 M4.E 之前，标准库中的 `VerificationLevel` 仅包含 9 种基础策略；三个 Coherent 策略仅存在于 Rust 侧，造成了标准库与 Rust 侧的不一致。自 M4.E 起，两侧在全部 12 个变体上保持一致（Runtime / Static / Fast / Formal / Proof / Thorough / Reliable / Certified / **CoherentStatic / CoherentRuntime / Coherent** / Synthesize）。

新增的谓词 `requires_coherence_checker(level)` 当且仅当 `level` 为三个 Coherent 变体之一时返回 `true`——SMT 调度分支 `verum_smt::coherence` 借此将验证路由至操作一致性检查器，而非标准组合调度器（portfolio）。

## `core/verify/coherence.vr` — 标准库接口 {#core-verify-coherence-vr-stdlib-surface}

该模块提供以下内容：

```verum
mount core.verify.coherence;

// 用于 α-cert ⟺ ε-cert 对应关系的三值分类器。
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

### `CoherenceVerdict` 变体 {#coherenceverdict-variants}

* **`Decidable`** —— 有限公理化定理；依据 Diakrisis 18.T₂，α/ε 均在单指数时间内终止。这是语料库 `audit-reports/round-trip.json` 中标记为“可投入生产（ready for production）”行所期望的判定结果。
* **`SemiDecidable { bound }`** —— 存在半判定过程，但没有统一的终止界。常见情况：框架公理化跨越不可达基数（Lurie HTT、Schreiber DCCT）。`bound` 是描述半判定过程形态的引用文本。
* **`Undecidable { reason }`** —— 一般情况下，α-cert / ε-cert 对应关系不可判定。常见情况：涉及分类栈（classifying-stack-aware）的 MSFS 定理，其中规范等价检查器属于余递归可枚举（co-RE）。

### `CoherenceCert` 访问器 {#coherencecert-accessors}

每个访问器都借用该证书。对其表述（articulation）和施行（enactment）的引用均绑定到该借用生命周期上。具体证书类型与借用的 `dyn CoherenceCert` 均支持分类操作。实现必须保证 `is_round_trip_id` 与 `verdict` 为纯函数（`pure`）。第一个验证函数返回证书所声明的判定结果；而就绪状态检查（readiness check）则同时要求满足往返恒等性（round-trip identity）以及可判定的（`Decidable`）结论。

| 访问器 | 返回值 | 证明内容 |
|---|---|---|
| `theorem_identifier()` | `Text` | 被证明定理的稳定标识符（供审计遍历器进行交叉引用） |
| `articulation_witness()` | `&Articulation` | AC 侧的 α-cert 投影（框架与引用） |
| `enactment_witness()` | `&Enactment` | DC 侧的 ε-cert 投影（推断出的 α 与 ε） |
| `is_round_trip_id()` | `Bool` | 当且仅当 `α(ε(α)) ≃ α` 且 `ε(α(ε)) ≃ ε` 时为 `true`（Diakrisis 16.T₁₀ + 108.T） |
| `verdict()` | `CoherenceVerdict` | 三值可判定性分类 |

## 具体参考实例 {#concrete-reference-instance}

`IdentityCoherenceCert` 是面向平凡一致恒等情形的开箱即用实例——即那些 α-cert 与 ε-cert 完全相同的定理（例如依据 VVA §11.3，其 ε 为自动诱导的 `epsilon(α)` 的定理，此时 `α(epsilon(α)) = α` 即为 Diakrisis 108.T 自动诱导往返关系）：

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

该实例始终报告 `is_round_trip_id() == true` 与 `verdict() == Decidable`——依据 Diakrisis 18.T₂，自动诱导的施行均属于有限公理化范畴。

## 架构说明 — 内核规则对接 {#architectural-note-kernel-rule-docking}

在 M4.E 之前，MSFS / Diakrisis 语料库中对应的 `@verify(coherent)` 标记通过 `verum audit --coherent` 调度时，每一行都会报告 `Status::Pending`——因为审计接口先于标准库载体（carrier）交付。自 M4.E 起：

1. 载体协议已就位。
2. 用户代码可构造具体实例。
3. 待内核规则落地后，审计遍历器即可正确对可判定性进行分类。

当 VVA-6 的完整内核规则（依赖预印本）落地时，纯函数 `verify_alpha_epsilon_correspondence` 将成为由内核重新校验的判断（kernel-rechecked judgement）。在规则落地前，它是审计遍历器调度所面向的标准库接口表面；规则落地后，函数签名保持不变，但会在每次调用点触发内核重新校验。

## `core/verify/level.vr` — 扩展后的 VerificationLevel {#core-verify-level-vr-extended-verificationlevel}

在 M4.E 中，Verum 标准库的 `VerificationLevel` 枚举从 9 个变体扩展为 12 个变体：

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

`level.vr` 中的所有匹配块均已重新做完穷尽性覆盖（`parse_level`、`to_annotation`、`nu_omega_coeff`、`nu_finite_offset`、`emits_certificate`）。新谓词 `requires_coherence_checker` 对三个 Coherent 变体返回 `true`：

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

`emits_certificate` 也已同步更新——`Coherent` 现报告 `true`（它会产出 `CoherenceCert`）；而 `CoherentStatic` / `CoherentRuntime` 报告 `false`（仅产出 SMT 判定结论或有界迹）。

## 相关文档 {#related-surfaces}

* **[渐进式验证](./gradual-verification.md)** —— 完整的 9 策略阶梯参考（现随 Coherent 变体扩展为 12 个）。
* **[`verum audit --coherent`](./actic-dual)** —— 操作一致性审计遍历器（`CoherenceCert` 的消费端）。
* **[AC/OC 对偶层](./actic-dual)** —— 支撑双向见证的 `core.action.*` Articulation / Enactment 载体。
* **[MSFS 坐标](./msfs-coord)** —— 带有 Coherent 验证级别的定理所对应的 `(Framework, ν, τ)` 投影。
