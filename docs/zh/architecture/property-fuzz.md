---
sidebar_position: 13
title: 属性模糊测试（Property Fuzz）
description: "基于变异与生成式的属性模糊测试，作用于规范测试集种子列表。每次迭代选取一个种子，采样 1–3 元变异链并应用，再将变异体送入默认内核注册表（Slot A / B / C）运行。出现分歧时自动缩减为最小失败用例；通过按变异、按种子和链长分布的覆盖率插桩观测采样偏差。"
locale: "zh"
canonicalId: "architecture/property-fuzz"
canonicalSha256: "3a512a5c00f4e72e"
slug: "/zh/docs/architecture/property-fuzz"
---

# 属性模糊测试（Property Fuzz） {#property-fuzz}

> 状态：核心 CI 门禁。每次发布执行 500 次模糊测试迭代。
> 出现分歧时自动缩减为最小失败用例以便分诊；
> 门禁通过时通过覆盖率插桩暴露采样偏差。

## 1. 为什么设立该门禁 {#1-why-this-gate-exists}

规范 24 份证书测试集覆盖的是人工精选的表面——即内核作者想到的测试形状。但某个内核完全可能在每份精选证书上都表现一致，却在策展人未曾考虑到的边界情况上出现分歧。两个算法截然不同的内核共享一条快速拒绝路径，是最经典的盲区：它们在同一个良构外畸形项族上同样提前拒绝，表面看起来完全一致，但在接近良类型的形状上却存在细微差异。

**属性模糊测试**正是这种长尾分布的补充：它以接受路径上的规范证书作为**种子（seeds）**，对其施加结构变异（每次迭代 1–3 个），并将每个变异体送入所有已注册的内核运行。其属性不变量为：

> *对于每个变异体，所有已注册的内核都必须得出相同的判定（接受或拒绝）。*

分歧就是审计失败信号——内核实现中的缺陷恰好就表现为这种情形。500 次迭代耗时约 50ms；CI 成本极低，且缺陷检出密度高。

该门禁与 [`--differential-kernel`](./three-kernel-differential.md)（在同一个注册表上运行*精选的*规范测试集）以及 [`--differential-lean-checker`](./differential-lean-checker.md)（跨语言 Rust↔Lean 运行精选测试集）形成互补。

## 2. 架构 {#2-architecture}

```
        seed_certificates() (16 accept-path canonical certs +
                             1 hand-built K-combinator deeper seed)
                       ↓
     [iteration N — seed[N % seeds.len()]]
                       ↓
     sample_mutation_chain(rng, MAX_MUTATION_CHAIN_LEN=3)
                       ↓
        chain = [m₁, m₂, m₃]    ← 1–3 mutations from grammar of 11
                       ↓
     apply_mutation_chain(seed, chain)
                       ↓
     mutant : Certificate
                       ↓
     KernelRegistry::default().verify_all(&mutant)
                       ↓
        MultiVerdict { agreement: Unanimous|UnanimousReject|Disagreement }
                       ↓
     ┌── Unanimous → coverage++  ─────────────────────────┐
     ├── UnanimousReject → coverage++  ───────────────────┤
     └── Disagreement → SHRINK ──────────────────────────►│
                       ↓                                   │
            shrink_disagreement(registry, seed, chain)     │
                       ↓                                   │
            ShrinkReport { minimal_chain, steps_taken }    │
                       ↓                                   │
                       └───────────────────────────────────┘
                       ↓
     FuzzCampaignReport (verdicts + shrink reports + coverage)
```

## 3. 种子列表 {#3-seed-roster}

种子集合来源于**规范测试集的接受路径证书**——即所有已注册内核都会接受的那 15 份证书。这使得它与 `--differential-kernel` 共享同一套种子列表：任一门禁中的回归都会锤炼同一片项表面。

在此基础上额外补充了一枚手工构造的种子——**K 组合子**（`λA. λB. λa. λ_. a`，类型为 `ΠA. ΠB. Πa. Π_. A`）——它具有 4 层绑定器嵌套，深于规范测试集中的任何一项。这为变异链留出了空间，使其能够触及浅层规范种子单独无法生成的新颖形状。

总计：16 个种子。向规范测试集中新增接受路径证书时，模糊测试种子列表会自动将其纳入。

## 4. 变异文法 {#4-mutation-grammar}

11 种变异覆盖了内核的各个核心关键边界：

| 变异 | 作用 | 典型效果 |
|----------|--------------|----------------|
| `LiftAllUniverses { delta }` | 向项和类型中的每一个 `Universe(level)` 加上 `delta`，遍历 `Level::Succ`/`Max` 的 `Concrete` 加数 | 通常保持可类型化性（累积性测试） |
| `LiftTermUniversesOnly` | 仅提升项侧的宇宙层级 | 通常破坏合法性——所有内核必须一致拒绝 |
| `LiftClaimedTypeUniversesOnly` | 仅提升类型侧的宇宙层级 | 通常破坏合法性——同上 |
| `ReplaceTermWithUniverseZero` | 将项替换为 `Universe(Concrete(0))` | 通常破坏合法性 |
| `ReplaceClaimedTypeWithUniverseZero` | 将类型替换为 `Universe(Concrete(0))` | 通常破坏合法性 |
| `ReplaceTermWithFreeVariable { idx }` | 将项替换为 `Var(idx)`（在空上下文中为自由变量） | 必须以 `UnboundVariable` 拒绝 |
| `AppToNonFunction` | 将项包装为 `App(term, Universe(0))` | 必须拒绝（对非函数执行 App） |
| `WrapTermInExtraLam { domain }` | 将项包装在额外一层 lambda 中 | 通常破坏合法性（项类型改变） |
| `SwapTermAndType` | 交换 `term` 与 `claimed_type` 字段 | 通常破坏合法性 |
| `PiDomainToUniverseZero` | 将顶层 Pi 绑定器的定义域替换为 `Universe(0)` | 常常破坏体部兼容性 |
| `LamDomainToUniverseZero` | 将顶层 Lam 绑定器的定义域替换为 `Universe(0)` | 常常破坏合法性 |

一条**变异链**由依次施加的 1–3 个变异组成。长度大于 3 的链会趋于饱和（变异不再产生新形状）并浪费 CI 预算。`MAX_MUTATION_CHAIN_LEN = 3` 即为此常量。

## 5. 确定性与可复现性 {#5-determinism-reproducibility}

PRNG 采用由战役常量 `base_seed`（`0xA174_F022_5EE7_DEAD`）初始化的 xorshift64*。不依赖 `rand` crate——内核保持最小依赖面。

**相同种子 → 相同变异体序列。** 在 CI 中发现的分歧可以通过在本地使用记录的种子重新运行来二分定位；审计报告中记录的精确三元组 `(iteration, seed_index, chain_tags)` 唯一标识了失败的变异体。

## 6. 缩减（Shrinking） {#6-shrinking}

当发现分歧时，测试框架会**自动将变异链缩减**为最小失败用例。

算法：贪心单元素移除，迭代至不动点。每一步尝试从链中移除一个变异（尝试每一个位置），并重新在注册表上运行。第一个*保留*该分歧的移除结果成为新的变异链；继续迭代。当没有任何单元素移除能保留分歧时终止。

对于 `MAX_MUTATION_CHAIN_LEN = 3`，每次缩减最多需要 6 次注册表调用——与 CI 运行时间预算相比开销微不足道。

缩减至空链属于最高优先级的缺陷类别：仅凭种子本身就会产生分歧，意味着内核实现漂移存在于*未经变异的*精选表面上。这类情况会在审计输出中单独报告。

## 7. 覆盖率插桩 {#7-coverage-instrumentation}

每次模糊测试战役都会记录三个维度的覆盖率：

* **`per_mutation_hits`** —— 按变异标签统计的命中次数。在 500 次迭代中若某个变异命中次数为零，则值得怀疑（很可能是 `sample_mutation` 的 bug 或标签重命名所致）。
* **`per_seed_hits`** —— 按种子索引统计的命中次数。在基于 16 个种子的 500 次迭代战役中，每个种子应有 ≈ 31 次命中（轮询调度）。
* **`chain_length_distribution`** —— 观测到的链长直方图。索引 `i` 保存链长为 `i+1` 的迭代计数。在 1..=`MAX_MUTATION_CHAIN_LEN` 上分布应大致均匀。

当门禁**通过**时，这些信息会直接呈现在纯文本格式输出中——从而在采样偏差掩盖内核缺陷之前将其捕获。

## 8. 该门禁旨在捕获的缺陷 {#8-defects-this-gate-is-designed-to-catch}

该门禁能够捕获 `--differential-kernel`（精选测试集）无法覆盖的几类缺陷：

* **单个内核中的错误 de Bruijn 位移** —— 某种在自身内部自洽但与基于闭包的内核不一致的位移。深度提升宇宙的变异链会充分触发位移级联。
* **宇宙算术中的差一错误（Off-by-one）** —— 每条以 `LiftAllUniverses` 为首的链都会探测宇宙阶梯。
* **η-等价性漂移** —— `WrapTermInExtraLam` 会构造出 η-可约式形状；缺失 η-等价性的内核就会产生分歧。
* **被遮蔽绑定器上的替换捕获（Substitution-capture）** —— 链式定义域重写（先 `PiDomainToUniverseZero` 再 `WrapTermInExtraLam`）会构建出变量遮蔽模式。

## 9. 本地运行 {#9-running-locally}

```bash
verum audit --differential-kernel-fuzz

# JSON 输出（完整分歧详情 + 覆盖率矩阵）。
verum audit --differential-kernel-fuzz --format json
```

输出（节选——通过门禁）：

```
Differential-kernel fuzz — mutation-based property testing
──────────────────────────────────────────────────────────
Iterations:            500
Base seed:             0xa174f0225ee7dead
Registered kernels:    proof_checker, proof_checker_nbe, kernel_v0
Unanimous accept:      X
Unanimous reject:      Y
✓ Disagreements:       0

Mutation coverage:
  app_to_non_function                       ~45
  lam_domain_to_universe_zero               ~45
  lift_all_universes                        ~45
  lift_claimed_type_universes_only          ~45
  ... (11 mutations, all > 0)

Chain-length distribution: len=1 → 167  len=2 → 167  len=3 → 166
```

## 10. 接入 CI {#10-wiring-in-ci}

属于 `verum audit --bundle` 的一部分。无外部依赖——完全为进程内 Rust 实现。

```yaml
- name: Property fuzz over kernel registry
  run: verum audit --differential-kernel-fuzz
```

## 11. 维护 {#11-maintenance}

**添加种子**：向规范测试集追加一条接受路径证书，模糊测试种子列表会自动纳入它。

**添加变异**：

1. 在差分模糊测试模块的 `Mutation` 枚举中添加一个变体。
2. 实现其 `apply_mutation` 分支。
3. 扩展该变体的稳定诊断标签。
4. 扩展 `sample_mutation` 以抽取该变异。
5. 运行 `verum audit --differential-kernel-fuzz`；新标签应出现在覆盖率矩阵中且命中数大于零。

**分诊分歧**：

1. 从审计报告中读取分歧详情以及缩减后的最小变异链。
2. 将最小变异链应用到 `seed_certificates()[seed_index]` 以重建该变异体。
3. 独立单步跟踪存在分歧的各个内核——根据定型规则（`docs/research/proof-tree-formalization.md`）给出错误判定的内核即为存在缺陷的内核。
4. 向规范测试集中添加一条镜像该最小变异体的回归证书，确保该缺陷绝不会静默复发。

## 12. 交叉引用 {#12-cross-references}

- [可信内核](./trusted-kernel.md) —— Slot A。
- [三内核差分测试](./three-kernel-differential.md) —— 针对精选测试集的姊妹门禁（相同注册表，不同输入分布）。
- [Lean 差分检查器](./differential-lean-checker.md) —— 跨语言互补门禁。
- [`verum audit` CLI 表面](../tooling/cli.md#kernel-soundness-band-13-gates) —— 完整审计标志表。
