---
title: 操作一致性（VVA-6 标准库接口）
sidebar_position: 20
description: "α-cert / ε-cert 操作一致性的标准库载体、三值可判定性裁决以及验证级别。"
locale: "zh"
canonicalId: "verification/coherence"
canonicalSha256: "907b665d379d99b5"
slug: "/zh/docs/verification/coherence"
---

# 操作一致性（VVA-6 标准库接口） {#operational-coherence-vva-6-stdlib-surface}

VVA Part B 的 **VVA-6** 章节规范了一种操作一致性纪律，用于关联 α-证书（α-certificates）与 ε-证书（ε-certificates）（即 MSFS §10 与 Diakrisis 18.T₁ / 18.T₂ / 18.T₃ 中的 AC/OC 对偶性）。在完整的内核级判定规则尚待落地期间，标准库提供了由用户代码和审计遍历器共同消费的类型化载体协议、往返见证表示、三值可判定性裁决以及验证级别接口。

## 快速开始 {#quick-start}

在 `@verify(formal)` 下证明多子句后置条件（`result >= a`、`result >= b`、`result >= 0`），使同一契约能够跨验证策略一致地消解：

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

## 验证阶梯上的一致性策略 {#coherent-strategies-on-the-verification-ladder}

三种操作一致性策略由编译器 AST（`verum_ast::attr::VerificationMode`）与标准库（`core.verify.level.VerificationLevel`）共同提供：

| 策略 | ν | 行为 |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + 符号化 ε-声明。多项式时间；CI 预算 ≤ 60 s |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + 运行时 ε-监视器。迹有界（trace-bounded）；≤ 5 min |
| `@verify(coherent)` | ω·2+5 | α/ε 双向检查（严格）。单指数时间；≤ 30 min |

`core.verify.level.VerificationLevel` 公开了 12 个变体（`Runtime`、`Static`、`Fast`、`Formal`、`Proof`、`Thorough`、`Reliable`、`Certified`、`CoherentStatic`、`CoherentRuntime`、`Coherent`、`Synthesize`），而编译器 AST `verum_ast::attr::VerificationMode` 定义了 14 个变体（除上述 12 个外，还包含用于 `@verify(complexity_typed)` 的 `ComplexityTyped` 以及用于 `@verify(assume)` 的 `Assume`）。

谓词 `requires_coherence_checker(level)` 当且仅当 `level` 为三个 Coherent 变体之一时返回 `true`，从而使验证调度能够将操作一致性验证义务与标准 SMT 组合调度器区分开来。

## `core/verify/coherence.vr` — 标准库接口 {#core-verify-coherence-vr-stdlib-surface}

`core.verify.coherence` 模块导出了往返见证、裁决分类器、双向载体协议、辅助投影函数以及恒等参考实例：

```verum
mount core.verify.coherence;

// Diakrisis 108.T 往返恒等式的构造性见证
// α → ε(α) → α(ε(α)) ≃ α 及对偶 ε → α(ε) → ε(α(ε)) ≃ ε。
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

// 用于 α-cert ⟺ ε-cert 对应关系的三值分类器。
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

`CoherenceVerdict` 同时实现了 `PartialEq`、`Eq`、`Display` 与 `Debug`。

### `RoundTripWitness` 变体 {#roundtripwitness-variants}

* **`RoundTripWitness.Identity`** —— 当 α-cert 与 ε-cert 在构造上自然重合时（例如自动诱导的 `epsilon(α)` 施行）的平凡构造性恒等见证。
* **`RoundTripWitness.Explicit { alpha_tag, epsilon_tag }`** —— 携带成对表述标签与施行标签的显式见证，用于确立往返等价性。

### `CoherenceVerdict` 变体 {#coherenceverdict-variants}

* **`CoherenceVerdict.Decidable`** —— 有限公理化定理；依据 Diakrisis 18.T₂，α/ε 均在单指数时间内终止。这是生产就绪型一致性条目所期望的裁决结果。
* **`CoherenceVerdict.SemiDecidable { bound }`** —— 存在半判定过程，但没有统一的终止界（例如跨越不可达基数的框架公理化，如 Lurie HTT 或 Schreiber DCCT）。`bound` 携带描述半判定过程形态的引用文本。
* **`CoherenceVerdict.Undecidable { reason }`** —— 一般情况下，α-cert / ε-cert 对应关系不可判定（例如涉及分类栈的 MSFS 定理，其中规范等价检查器属于余递归可枚举 co-RE）。

`coherence_verdict_is_decidable` 仅对 `CoherenceVerdict.Decidable` 返回 `true`。`coherence_verdict_tag` 则输出 `"Decidable"`、`"SemiDecidable"` 或 `"Undecidable"`，供结构化审计输出使用。

### `CoherenceCert` 访问器 {#coherencecert-accessors}

每个访问器都借用该证书；对其表述（articulation）和施行（enactment）的引用均绑定到该借用生命周期上。具体证书类型与借用的 `dyn CoherenceCert` 值均支持分类操作。实现必须保证 `round_trip_witness`、`is_round_trip_id` 与 `verdict` 为纯函数（`pure`）。

`verify_alpha_epsilon_correspondence` 返回证书所声明的裁决结果；而 `cert_is_production_ready` 则要求同时具备存在的往返见证（`is_round_trip_id()`）以及 `CoherenceVerdict.Decidable` 裁决结果。

| 访问器 | 返回值 | 证明内容 |
|---|---|---|
| `theorem_identifier()` | `Text` | 被证明定理的稳定标识符（供审计遍历器进行交叉引用） |
| `articulation_witness()` | `&Articulation` | AC 侧的 α-cert 投影（框架与引用） |
| `enactment_witness()` | `&Enactment` | DC 侧的 ε-cert 投影（推断出的 α 与 ε） |
| `round_trip_witness()` | `Maybe<RoundTripWitness>` | `α(ε(α)) ≃ α` 且 `ε(α(ε)) ≃ ε` 的构造性见证；未确立往返见证时为 `Maybe.None` |
| `is_round_trip_id()` | `Bool` | 派生查询：当且仅当 `round_trip_witness()` 为 `Maybe.Some(_)` 时返回 `true` |
| `verdict()` | `CoherenceVerdict` | 三值可判定性分类 |

## 具体参考实例 {#concrete-reference-instance}

`IdentityCoherenceCert` 是面向平凡一致恒等情形的开箱即用实例——即那些 α-cert 与 ε-cert 重合的定理（例如依据 VVA §11.3，其 ε 为自动诱导的 `epsilon(α)` 的定理，此时 `α(epsilon(α)) = α` 即为 Diakrisis 108.T 自动诱导往返关系）：

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

`IdentityCoherenceCert` 从 `round_trip_witness()` 返回 `Maybe.Some(RoundTripWitness.Identity)`，从 `is_round_trip_id()` 返回 `true`，并从 `verdict()` 返回 `CoherenceVerdict.Decidable`。

## 审计遍历器与内核规则边界 {#audit-walker-and-kernel-rule-boundary}

`verum audit --coherent`（以及 `--format json`）会扫描项目声明中的 `@verify(coherent)`、`@verify(coherent_static)` 与 `@verify(coherent_runtime)` 注解。在内核级双向对应规则尚待完成期间，审计遍历器会将每个匹配的声明列为 `"status": "Pending"`：

```bash
verum audit --coherent
verum audit --coherent --format json
```

当前用户代码已可通过 `core.verify.coherence` 构造具体的 `CoherenceCert` 实例，而 `verify_alpha_epsilon_correspondence` 则提供了内核重新校验对应关系检查未来接入的稳定调用点签名。

## `core/verify/level.vr` — `VerificationLevel` {#core-verify-level-vr-verificationlevel}

`core.verify.level.VerificationLevel` 按单调 ν-序数次序公开了全部 12 种验证策略：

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

`core/verify/level.vr` 中的所有投影辅助函数（`parse_level`、`to_annotation`、`nu_omega_coeff`、`nu_finite_offset`、`nu_render`、`requires_smt`、`allows_runtime_fallback`、`emits_certificate`、`requires_coherence_checker` 与 `is_stricter_than`）均已覆盖全部 12 个变体：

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

* `VerificationLevel.Coherent` 返回 `true`（它会产出 `CoherenceCert` 双向见证）。
* `VerificationLevel.CoherentStatic` 与 `VerificationLevel.CoherentRuntime` 返回 `false`（仅产出符号化 SMT 裁决或运行时迹有界监视）。

## 相关文档 {#related-surfaces}

* **[渐进式验证](./gradual-verification.md)** —— 包含 Coherent 变体在内的完整验证策略阶梯。
* **[审计协议](../architecture-types/audit-protocol.md)** —— 包括 `verum audit --coherent` 在内的 `verum audit` 门控目录。
* **[AC/OC 对偶层](./actic-dual.md)** —— 支撑双向见证的 `core.action.*` Articulation / Enactment 载体。
* **[MSFS 坐标](./msfs-coord.md)** —— 带有 Coherent 验证级别的定理所对应的 `(Framework, ν, τ)` 投影。
