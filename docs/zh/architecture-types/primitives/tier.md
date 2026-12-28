---
sidebar_position: 7
title: "Tier——执行位置"
description: "Tier 原语：cog 代码的运行位置（Interp、Aot、Gpu、Check、MultiTier）。未显式桥接的层级不匹配会触发 AP-004。"
slug: "/zh/docs/architecture-types/primitives/tier"
locale: "zh"
canonicalId: "architecture-types/primitives/tier"
canonicalSha256: "9feb6f6d317f5531"
---

# Tier——执行位置 {#tier-execution-placement}

ATS-V 中的 **tier（层级）** 指 cog 代码的执行位置：运行时究竟在何处执行字节码？Verum 的执行模型包含多个执行层级，它们共享 VBC 字节码作为规范中间表示（IR），但在编译与派发方式上各不相同：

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
- **Gpu**——经由 GPU 降级后端（GPU lowering backend）实现的 GPU 目标编译。
- **Check**——仅进行类型检查与静态分析；不生成可执行代码。
- **MultiTier(...)**——同时面向所列多个执行层级的代码。

cog 通过 `@arch_module(at_tier: Tier.Aot)` 声明其执行层级。不兼容的层级组合与跨层级调用会触发 [`AP-004 TierMixing`](../anti-patterns/classical.md#ap-004)。

:::note{title="跨侧对齐"}
仅检查变体在 `core.architecture.types.Tier` 与 `verum_kernel::arch::Tier::Check` 中均拼写为 `Tier.Check`，并由 `verum_kernel::arch_parse::parse_tier` 解析。任何无法识别的变体名称都会以 `ArchParseError.UnknownVariant` 解析失败。有关对齐规范，请参阅[跨侧锁定测试](../cross-side-pin.md)。
:::

## 1. 执行层级概览 {#1-the-execution-tier-landscape}

Verum 的运行时路径共享 VBC 字节码作为规范中间表示：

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
 (tier 0)  (tier 1)  (GPU)      (无执行)
```

字节码表示是共享的，但派发方式、启动延迟与运行时特征因后端而异。有关当前各后端的执行边界以及已知的解释器/AOT 对等性差异，请参阅[运行时层级与配置档](../../architecture/runtime-tiers.md)。

## 2. `Tier.Interp`——解释器 {#2-tier-interp-the-interpreter}

Tier 0 解释器直接执行 VBC 字节码：

- **启动：** 即时启动，无需 LLVM 编译步骤。
- **稳态速度：** 解释器吞吐量，适合交互式工作。
- **使用场景：** 开发迭代、REPL、脚本以及快速反馈循环。

声明为 `Tier.Interp` 的 cog 明确表明解释执行是其架构上的执行位置。

## 3. `Tier.Aot`——AOT 编译器 {#3-tier-aot-the-aot-compiler}

Tier 1 路径将 VBC 字节码降级为 LLVM IR 并生成原生二进制文件：

- **启动：** 预先进行 LLVM 编译，可通过增量构建摊销开销。
- **稳态速度：** 以与原生 C 持平（1× 基准线）为目标。
- **使用场景：** 生产二进制文件、长期运行的服务以及性能敏感代码。

未注解的 cog 默认采用 `Tier.MultiTier([Tier.Interp, Tier.Aot])`（与 `shape_default_for_unannotated()` 一致），而绝不可回退至解释执行的生产模块则会显式锁定为 `Tier.Aot`。AOT 运行时必须遵守[无 libc 契约](/zh/docs/architecture/no-libc-architecture)：在 Linux/FreeBSD 上使用直接系统调用，在 macOS 上使用 `libSystem`，在 Windows 上使用 `kernel32`/`ntdll`，在嵌入式目标上使用裸机设施。选择 `Tier.Aot` 本身并不证明符合该契约：运行时与链接器层面仍存在缺口，生成的制品仍需接受检查。

## 4. `Tier.Gpu`——GPU 降级 {#4-tier-gpu-gpu-lowering}

GPU 层级指定面向 GPU 的编译与执行：

- **启动：** GPU 后端编译耗时。
- **稳态：** 并行、向量化、GPU 原生执行。
- **使用场景：** 张量运算、并行仿真以及数据并行工作负载。

GPU 层级支持 VBC 操作的一个子集。在 Tier 0 解释器中，`GpuSubOpcode::Launch` 与 `GpuSubOpcode::LaunchCooperative` 作为返回 `0` 的 CPU 回退桩（stub）运行，`GpuSubOpcode::LaunchMultiDevice` 运行 CPU 线程模拟器，而未知 GPU 子操作码返回 `NotImplemented`；原生 GPU 工作负载则通过 AOT/GPU 后端路径（`verum run --aot --gpu` 或 `verum build`）进行编译。

## 5. `Tier.Check`——仅抽象解释 {#5-tier-check-abstract-interpretation-only}

Check 层级仅对 cog 进行静态检查而不生成可执行代码。适用于：

- 职责为记录接口或理论的规范 cog。
- 等待运行时实现的桩（stub）cog。
- 从不在运行时执行的静态验证脚手架。

`Tier.Check` cog 在检查与审计阶段是可容许的，但不会产出运行时制品。由于 `tier_compatible_with(Tier.Check, other)` 对所有可执行层级（`Interp`、`Aot`、`Gpu`）均返回 `false`，将 `Tier.Check` cog 与可执行 cog 组合会触发 `AP-004`。

## 6. `Tier.MultiTier([...])`——多层级目标 {#6-tier-multitier-multi-tier-targets}

合理面向多个执行层级的 cog——例如同时用于 Tier 0（REPL 求值）与 Tier 1（生产环境）的数学库——可声明 `Tier.MultiTier([Tier.Interp, Tier.Aot])`。

根据 `tier_compatible_with`（以及内核侧的 `verum_kernel::arch::Tier::compatible_with`），`MultiTier` cog 可以直接与任意位于其允许列表中的层级 cog 组合，而不会触发 `AP-004`。当两个 `MultiTier` Shape 在 `A ⊗ B` 下组合时，它们的允许层级列表取交集。

## 7. 层级混用检查 {#7-the-tier-mixing-check}

当处于层级 `T1` 的 cog 依赖或组合了处于不兼容层级 `T2` 的 cog（即 `!tier_compatible_with(T1, T2)`）时，会触发 `AP-004 TierMixing`（`ATS-V-AP-004`）：

```verum
@arch_module(at_tier: Tier.Aot)
module my_app.production;

mount my_app.repl_helpers;

fn process(tx: Text) -> () {
    repl_helpers.dump(tx);    // 当 repl_helpers 为 Tier.Interp 时触发 AP-004
}
```

当 `AP-004` 触发时，可通过以下方式解决不匹配：

1. 移除跨层级依赖（生产代码不应依赖仅限解释器使用的辅助模块）。
2. 当两个层级均确实受支持时，将被调用的 cog 提升为 `Tier.MultiTier([Tier.Interp, Tier.Aot])`。
3. 使用 `@bridge_tier(...)` 记录显式桥接边界（关于当前编译器接入状态，请参阅下文 §8）。

## 8. `@bridge_tier(...)` 属性 {#8-the-bridgetier-attribute}

当跨层级边界是刻意为之时，Verum 识别带类型的属性 `@bridge_tier(from: ..., to: ...)`：

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump(tx: Text) -> () {
    print(tx);
}
```

属性解析器（`verum_kernel::arch_parse::parse_bridge_tier`）会对照 `Tier` 校验两个必填命名参数（`from` 与 `to`），并生成 `verum_kernel::arch::BridgeTier` 值（当前仅在内核单元测试中使用，尚无编译器或 CLI 调用方）。

:::caution{title="当前限制"}
`parse_bridge_tier` 尚未接入编译器或 CLI 驱动器，编译器不会在调用点自动合成运行时的 AOT 到解释器转换跳板（thunk），并且 `check_tier_mixing` 会基于声明的模块 Shape 与解析出的对端 `callee_tiers` 执行 `verum_kernel::arch::Tier::compatible_with` 检查，而不会查阅 `@bridge_tier(...)`。对于需要在解释器与原生构建间共享的代码，建议优先使用 `Tier.MultiTier([Tier.Interp, Tier.Aot])`。
:::

## 9. Tier 与 CVE Lifecycle 的交互 {#9-tier-and-cve-lifecycle-interaction}

`Tier.Check` 不生成可执行代码，而 `Lifecycle.Theorem(...)` 承诺在全部三个维度——可构造性（`C`）、可验证性（`V`）与可执行性（`E`）——上达成完整的 CVE+ 闭包。

两项独立检查共同强制维护这一边界：

- **`AP-004 TierMixing`：** `Tier.Check` 与 `Tier.Interp`、`Tier.Aot` 及 `Tier.Gpu` 均不兼容，从而防止仅检查规范模块静默进入可执行组合中。
- **`AP-010 CveIncomplete`（`check_theorem_cve_required_v`）：** 无论 `strict` 标志为何，任何声明 `Lifecycle.Theorem(...)` 的 cog 都必须提供全部三个 CVE 维度（`constructive`、`verifiable_strategy` 与 `executable`）。

因此，不含可执行制品的仅检查规范模块应使用 `Lifecycle.Definition` 或 `Lifecycle.Postulate(...)`：

```verum
@arch_module(
    at_tier:   Tier.Check,
    lifecycle: Lifecycle.Definition,
)
module my_app.spec_only;
```

## 10. Tier 与 Foundation 的正交性 {#10-tier-and-foundation-orthogonality}

Tier 与 [Foundation](./foundation.md) 彼此正交——任意组合均可容许：

| Foundation | Tier | 典型用途 |
|------------|------|----------|
| ZfcTwoInacc | Aot | 生产代码 |
| ZfcTwoInacc | Interp | 开发脚本 |
| Hott | Check | 纯定理研究 |
| Cic | Aot | 经验证的生产代码 |
| Cubical | Interp | Cubical 求值器 REPL |

Foundation 与 Tier 的兼容性表彼此独立。位于 `(Foundation.Hott, Tier.Aot)` 的 cog 受 HoTT 的 AOT 提取限制约束（构造性片段支持提取）。生成的 AOT 运行时所需满足的无 libc 契约是一项额外的实现与制品要求；仅靠类型检查本身并不能证明链接后的输出满足该契约。

## 11. 交叉引用 {#11-cross-references}

- [Stratum 原语](./stratum.md)——由 `AP-011 AbsoluteBoundaryAttempt`（以及 `CorpusInvariant.NoLAbsClaim`）强制执行的逻辑可容许分层。
- [Lifecycle 原语](./lifecycle.md)——与 Tier 交互的 CVE 七符号分类体系。
- [Foundation 原语](./foundation.md)——与 Tier 正交的元理论画像。
- [反模式 AP-004 TierMixing](../anti-patterns/classical.md#ap-004)。
- [架构 → 运行时层级](../../architecture/runtime-tiers.md)——各层级的实现级细节。
- [架构 → VBC 字节码](../../architecture/vbc-bytecode.md)——共享的中间表示。
