---
sidebar_position: 7
title: "Tier——执行位置"
description: "Tier 原语：cog 代码的运行位置（Interp、Aot、Gpu、Check、MultiTier）。未显式桥接的层级不匹配会触发 AP-004。"
slug: "/zh/docs/architecture-types/primitives/tier"
locale: "zh"
canonicalId: "architecture-types/primitives/tier"
canonicalSha256: "2ec516298c0110b1"
---

# Tier——执行位置 {#tier-execution-placement}

ATS-V 中的 **tier（层级）** 指 cog 代码的执行位置：运行时究竟在何处执行字节码？Verum 的执行模型包含多个执行层级，它们共享同一份 VBC（Verum 字节码），但在编译与派发方式上有所不同：

```verum
public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);
```

五个变体：

- **Interp**——Tier 0 解释器。即时启动，无需编译。
- **Aot**——Tier 1 经由 LLVM 生成的预先编译（AOT）原生二进制文件。
- **Gpu**——经由 MLIR 降级（lowering）生成的 GPU 目标代码。
- **Check**——仅进行抽象解释；不生成代码。
- **MultiTier(...)**——同时面向多个执行层级的代码。

cog 通过 `@arch_module(at_tier: Tier.Aot)` 声明其执行层级。未经显式桥接的层级不匹配会触发 [`AP-004 TierMixing`](../anti-patterns/classical.md#ap-004)。

:::note{title="重命名锁定"}
早期草案曾将仅类型检查的变体命名为 `TierCheck`。如今规范名称为 `Check`——与内核侧的 `verum_kernel::arch::Tier::Check` 以及 `arch_parse::parse_tier` 解析器所接受的名称保持一致。现有源码若仍声明 `Tier.TierCheck`，将因 `UnknownVariant{kind:"Tier", value:"TierCheck"}` 而失败，必须重命名。有关对齐规范，请参阅[跨侧锁定测试](../cross-side-pin.md)。
:::

## 1. 执行层级概览 {#1-the-execution-tier-landscape}

Verum 的运行时拥有三条主要执行路径，全部共享同一份 VBC 字节码：

```text
   .vr 源码
        ↓
     parse → typecheck → ATS-V → verify
        ↓
     VBC 字节码（规范 IR）
        ↓
   ┌────┴────┬─────────┬──────────┐
   │         │         │          │
   ▼         ▼         ▼          ▼
 Interp    Aot       Gpu        Check
 (tier 0)  (tier 1)  (tier 1g)  (无执行)
```

字节码相同；派发方式不同。各路径上的正确性完全一致——一个返回 `42` 的函数在任何层级上都返回 `42`——但性能、启动时间与内存特征差异显著。

## 2. `Tier.Interp`——解释器 {#2-tier-interp-the-interpreter}

Tier 0 解释器直接执行 VBC 字节码：

- **启动：** 即时——无需编译步骤。
- **稳态速度：** 约为原生代码的 10–30%（典型解释器水平）。
- **使用场景：** 开发迭代、REPL、脚本、热重载。

声明为 `Tier.Interp` 的 cog *预期*通过解释器运行。它们仍可在 AOT 下编译（因为字节码相同），但该 cog 的架构意图是解释执行。

## 3. `Tier.Aot`——AOT 编译器 {#3-tier-aot-the-aot-compiler}

Tier 1 路径将 VBC 字节码降级为 LLVM IR 并生成原生二进制文件：

- **启动：** LLVM 编译耗时（大型项目需数秒至数分钟）；增量编译可摊销此开销。
- **稳态速度：** 与原生 C 持平（1× 基准线）。
- **使用场景：** 生产二进制文件、长期运行的服务、性能敏感代码。

声明为 `Tier.Aot` 的 cog 是生产代码的默认选择。AOT 运行时必须遵守[无 libc 契约](/zh/docs/architecture/no-libc-architecture)：在 Linux/FreeBSD 上使用直接系统调用，在 macOS 上使用 libSystem，在 Windows 上使用 kernel32/ntdll，在嵌入式目标上使用裸机设施。选择 `Tier.Aot` 本身并不证明符合该契约：运行时与链接器层面仍可能存在缺口，生成的制品仍需接受检查。

## 4. `Tier.Gpu`——GPU 降级 {#4-tier-gpu-gpu-lowering}

GPU 层级将 VBC 字节码的一个子集降级为 MLIR 以在 GPU 上执行：

- **启动：** MLIR 编译耗时。
- **稳态：** 并行、向量化、GPU 原生执行。
- **使用场景：** 张量运算、并行仿真、受益于并行化的密码学原语。

GPU 层级仅支持 VBC 操作码的*子集*。声明为 `Tier.Gpu` 的 cog 只能使用受支持的子集；不支持的操作会在 GPU 降级阶段被诊断报错。

## 5. `Tier.Check`——仅抽象解释 {#5-tier-check-abstract-interpretation-only}

Check 层级仅对 cog 运行抽象解释而不生成代码。适用于：

- 仅用于记录接口的规范 cog。
- 等待实现的桩（stub）cog。
- 通过静态方式检查行为的测试脚手架。

`Tier.Check` cog 在审计阶段是可容许的，但不会产出运行时制品。未经桥接而将其与 `Tier.Aot` cog 组合会触发 `AP-004`。

## 6. `Tier.MultiTier([...])`——多层级目标 {#6-tier-multitier-multi-tier-targets}

对于合理面向多个执行层级的 cog——例如同时用于 Tier 0（REPL 求值）与 Tier 1（生产环境）的数学库——可声明 `MultiTier([Tier.Interp, Tier.Aot])`。编译器会校验该 cog 主体在所列出的每一个层级下均是可容许的。

带有 `MultiTier(...)` 的 cog 可以无需桥接属性而与任何所列层级的 cog 组合。

## 7. 层级混用检查 {#7-the-tier-mixing-check}

当处于层级 T1 的 cog 在没有显式 `@bridge_tier(...)` 属性的情况下调用处于不同层级 T2 的 cog 时，会触发 `AP-004 TierMixing`：

```verum
@arch_module(at_tier: Tier.Aot)
module my_app.production;

@arch_module(at_tier: Tier.Interp)
module my_app.repl_helpers;

// 在 production.vr 中：
mount my_app.repl_helpers;
fn process(tx: Tx) -> ... {
    repl_helpers.dump(tx)              // <-- 此处触发 AP-004
}
```

诊断信息会定位跨层级调用点，并建议采取以下措施之一：

1. 移除该调用（生产代码不应依赖 REPL 辅助函数）。
2. 在被调用函数上添加 `@bridge_tier(from: Tier.Aot, to: Tier.Interp)` 属性。
3. 将被调用 cog 提升为 `Tier.MultiTier([Tier.Interp, Tier.Aot])`。

## 8. `@bridge_tier(...)` 属性 {#8-the-bridgetier-attribute}

当跨层级调用是刻意为之时，桥接属性使其成为显式受控的边界：

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump(tx: Tx) -> ()
```

该桥接的作用包括：

- 为*当前特定函数*解除架构禁令。
- 在调用点插入运行时层级转换（AOT 调用方通过解释器调用被调用函数）。
- 在审计编年史中记录一次性能边界开销。

审计编年史会记录每一个层级桥接以供审查。

## 9. Tier 与 CVE Lifecycle 的交互 {#9-tier-and-cve-lifecycle-interaction}

`Tier.Check` cog 不能声明 `Lifecycle.Theorem(...)`——由于不生成代码，E 轴缺失，而 Theorem 要求 E 为正。此类 cog 必须声明为 `Lifecycle.Definition` 或 `Lifecycle.Postulate(...)`。

`verum audit --bundle` 的 L4 检查强制执行此规则：

```text
warning[ATS-V-LIFECYCLE-TIER-MISMATCH]: lifecycle exceeds tier strength
  --> src/spec_only.vr:1:1
   |
 1 | @arch_module(
 2 |     at_tier:  Tier.Check,
 3 |     lifecycle: Lifecycle.Theorem("v1.0"),
 4 | )
   |     ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ Theorem requires
   |                                          executable code,
   |                                          but tier is Check.
   |
help: change lifecycle to Definition or Postulate, or
      change tier to Interp / Aot / Gpu.
```

## 10. Tier 与 Foundation 的正交性 {#10-tier-and-foundation-orthogonality}

Tier 与 [Foundation](./foundation.md) 彼此正交——任意组合均可容许：

| Foundation | Tier | 典型用途 |
|------------|------|----------|
| ZfcTwoInacc | Aot | 生产代码 |
| ZfcTwoInacc | Interp | 开发脚本 |
| Hott | Check | 纯定理研究 |
| Cic | Aot | 经 Coq 验证的生产代码 |
| Cubical | Interp | Cubical 求值器 REPL |

Foundation 与 Tier 的兼容性表彼此独立。位于 `(Foundation.Hott, Tier.Aot)` 的 cog 受 HoTT 的 AOT 提取限制约束（构造性片段支持提取）。生成的 AOT 运行时所需满足的无 libc 契约是一项额外的实现与制品要求；仅靠类型检查本身并不能证明链接后的输出满足该契约。

## 11. 交叉引用 {#11-cross-references}

- [Stratum 原语](./stratum.md)——参与 `AP-006 RegisterMixing` 的逻辑可容许分层。
- [Lifecycle 原语](./lifecycle.md)——与 Tier 交互的 CVE 七符号分类体系。
- [Foundation 原语](./foundation.md)——与 Tier 正交的元理论画像。
- [反模式 AP-004 TierMixing](../anti-patterns/classical.md#ap-004)。
- [架构 → 运行时层级](../../architecture/runtime-tiers.md)——各层级的实现级细节。
- [架构 → VBC 字节码](../../architecture/vbc-bytecode.md)——共享的中间表示。
