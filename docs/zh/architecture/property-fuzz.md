---
sidebar_position: 13
title: "基于属性的模糊测试"
description: "针对规范测试集种子列表的基于变异与生成式的属性模糊测试。每次迭代选取一个种子，采样 1–3 个元素的变异链并应用，然后通过默认内核注册表（Slot A / B / C）运行变异体。出现分歧时会自动缩减至最小失败用例；并通过按变异、按种子以及链长分布的覆盖率插桩来暴露采样偏差。"
locale: "zh"
canonicalId: "architecture/property-fuzz"
canonicalSha256: "2cc10259523cf037"
slug: "/zh/docs/architecture/property-fuzz"
---

# 基于属性的模糊测试 {#property-fuzz}

> 状态：承重型 CI 门禁。每次发布执行 500 次模糊测试迭代。
> 出现分歧时会自动缩减至最小失败用例以便分诊；
> 当门禁通过时，覆盖率插桩会暴露采样偏差。

## 快速上手 {#quick-start}

运行一个确定性的代数对合性质（`reverse(reverse(xs)) == xs`），它代表了 Verum 的属性测试与模糊测试不变量：

```verum
/// Deterministic property invariant: reversing a list twice restores the original sequence.
fn reverse_ints(xs: &List<Int>) -> List<Int> {
    let mut out: List<Int> = List.new();
    let mut i = xs.len();
    while i > 0 {
        i = i - 1;
        out.push(xs[i]);
    }
    out
}

fn main() {
    let orig: List<Int> = [3, 1, 4, 1, 5];
    let rev = reverse_ints(&orig);
    let twice = reverse_ints(&rev);
    assert_eq(twice, orig);
    print(f"property-fuzz involution ok: len={twice.len()}");
}
```

## 1. 为何设置此门禁 {#1-why-this-gate-exists}

24 个证书组成的规范测试集覆盖了人工精选的表面——即内核作者能想到的那些形态。但一个内核完全可能在所有精选证书上表现一致，却在策划者未曾考虑到的边界情况上产生分歧。两个在算法上截然不同的内核若共享一条快速拒绝路径，便是最典型的盲区：两者在面对同一类畸形项时都会提前拒绝，表面看起来毫无二致，却在接近良类型的形态上存在细微差异。

**基于属性的模糊测试（Property fuzz）**正是面向长尾分布的补充机制：它以规范测试集中处于接受路径的证书作为**种子**，施加结构化变异（每次迭代 1–3 次），并将每个变异体送入所有已注册的内核运行。其属性不变量为：

> *对于每一个变异体，所有已注册的内核必须得出相同的判定结果（接受或拒绝）。*

一旦出现分歧，即触发审计失败信号——这正是内核实现存在缺陷的典型情况。全部 500 次迭代均纯进程内执行，无任何外部依赖，从而保持该门禁在 CI 中的轻量化。

该门禁与
[`--differential-kernel`](./three-kernel-differential.md)（通过同一注册表运行*精选*规范测试集）
以及 [`--differential-lean-checker`](./differential-lean-checker.md)（跨语言 Rust↔Lean 运行精选测试集）形成互补。

## 2. 架构 {#2-architecture}

```
        seed_certificates()（15 个接受路径规范证书 +
                             1 个手工构建的 K 组合子深层种子 = 16 个种子）
                       ↓
     [第 N 次迭代 — seed[N % seeds.len()]]
                       ↓
     sample_mutation_chain(rng, MAX_MUTATION_CHAIN_LEN=3)
                       ↓
        chain = [m₁, m₂, m₃]    ← 从 11 种变异文法中抽取 1–3 个变异
                       ↓
     apply_mutation_chain(seed, chain)
                       ↓
     mutant : Certificate
                       ↓
     KernelRegistry::default().verify_all(&mutant)
                       ↓
        MultiVerdict { agreement: Incomplete|Unanimous|UnanimousReject|Disagreement }
                       ↓
     ┌── Unanimous → 覆盖率++ ────────────────────────────┐
     ├── UnanimousReject → 覆盖率++ ──────────────────────┤
     └── Disagreement → 缩减 (SHRINK) ───────────────────►│
                       ↓                                   │
            shrink_disagreement(registry, seed, chain)     │
                       ↓                                   │
            ShrinkReport { minimal_chain, steps_taken }    │
                       ↓                                   │
                       └───────────────────────────────────┘
                       ↓
     FuzzCampaignReport（判定结果 + 缩减报告 + 覆盖率）
```

## 3. 种子列表 {#3-seed-roster}

种子集来源于**规范测试集的接受路径证书**——即所有已注册内核均予以接受的那 15 个证书。这使得它与 `--differential-kernel` 共享同一套种子列表：任一门禁中的回归测试都会锤炼相同的项表面。

在此基础上额外增补了一个手工构建的种子——**K 组合子**（`λA. λB. λa. λ_. a`，类型为 `ΠA. ΠB. Πa. Π_. A`）——它具有 4 层绑定器嵌套，深度超过规范测试集中的任何用例。这为变异链留出了充足空间，以触及浅层规范种子无法单独产生的新颖形态。

总计：16 个种子。向规范测试集中新增一个接受路径证书时，它会自动加入模糊测试种子列表。

## 4. 变异文法 {#4-mutation-grammar}

共 11 种变异操作覆盖内核的关键承重边界：

| 变异操作 | 作用 | 典型效果 |
|----------|------|----------|
| `LiftAllUniverses { delta }` | 同时向项与类型中的每个 `Universe(level)` 加上 `delta`，遍历 `Level::Succ`/`Max` 的 `Concrete` 求和项 | 通常保持可类型化性（累积性测试） |
| `LiftTermUniversesOnly { delta }` | 仅提升项一侧的宇宙层级 | 通常破坏类型匹配——两个内核必须一致拒绝 |
| `LiftClaimedTypeUniversesOnly { delta }` | 仅提升类型一侧的宇宙层级 | 通常破坏类型匹配——同上 |
| `ReplaceTermWithUniverseZero` | 将项替换为 `Universe(Concrete(0))` | 通常破坏类型匹配 |
| `ReplaceClaimedTypeWithUniverseZero` | 将类型替换为 `Universe(Concrete(0))` | 通常破坏类型匹配 |
| `ReplaceTermWithFreeVariable { idx }` | 将项替换为 `Var(idx)`（在空上下文中为自由变量） | 必须以 `UnboundVariable` 拒绝 |
| `AppToNonFunction` | 将项包装为 `App(term, Universe(0))` | 必须拒绝（对非函数执行应用） |
| `WrapTermInExtraLam { domain }` | 为项外层包裹额外的 lambda 抽象层 | 通常破坏类型匹配（项的类型发生改变） |
| `SwapTermAndType` | 交换 `term` 与 `claimed_type` 字段 | 通常破坏类型匹配 |
| `PiDomainToUniverseZero` | 将最外层 Pi 绑定器的定义域替换为 `Universe(0)` | 常破坏函数体兼容性 |
| `LamDomainToUniverseZero` | 将最外层 Lam 绑定器的定义域替换为 `Universe(0)` | 常破坏兼容性 |

**变异链**指按顺序连续应用的 1–3 个变异。链长 > 3 时会趋于饱和（变异不再产生新颖形态），从而浪费 CI 预算。常量 `MAX_MUTATION_CHAIN_LEN = 3` 对此作出限定。

## 5. 确定性与可复现性 {#5-determinism-reproducibility}

伪随机数生成器（PRNG）采用以活动的 `base_seed` 常量（`0xA174_F022_5EE7_DEAD`）为种子的 xorshift64*。不依赖 `rand` crate——内核将依赖面控制在最小范围。

**相同种子 → 相同变异体序列。** 在 CI 中发现的任何分歧均可通过使用记录的种子在本地重跑来进行二分定位；审计报告中的精确三元组 `(iteration, seed_index, chain_tags)` 唯一标识了触发失败的变异体。

## 6. 缩减 {#6-shrinking}

当发现分歧时，测试框架会**自动将变异链缩减**至最小失败用例。

算法：贪心单元素移除，迭代至不动点。每一步尝试从链中移除一个变异（遍历每个位置），并通过注册表重新运行。第一个能够*保留*分歧的移除结果将成为新链，然后继续迭代。当没有任何单元素移除能够保留分歧时终止。

对于 `MAX_MUTATION_CHAIN_LEN = 3`，每次缩减至多只需 6 次注册表调用——相对于 CI 运行时预算而言开销微乎其微。

缩减为空链属于最高优先级的缺陷类别：仅凭种子本身即产生分歧，意味着在*未变异的*精选测试面上就已经存在内核实现漂移。此类情况会在审计输出中予以单独报告。

## 7. 覆盖率插桩 {#7-coverage-instrumentation}

每次测试活动都会记录三个覆盖率维度：

* **`per_mutation_hits`**——每种变异标签的命中次数。在 500 次迭代中若某个变异命中为零则十分可疑（很可能是 `sample_mutation` 缺陷或标签重命名所致）。
* **`per_seed_hits`**——每个种子索引的命中次数。在针对 16 个种子的 500 次迭代活动中，每个种子都应有约 31 次命中（轮询调度）。
* **`chain_length_distribution`**——观测到的链长直方图。索引 `i` 保存链长为 `i+1` 的迭代次数。在 1..=`MAX_MUTATION_CHAIN_LEN` 范围内分布应大致均匀。

当门禁**通过**时，这些信息会呈现在纯文本格式输出中——以便在采样偏差掩盖内核缺陷之前及早捕获它。

## 8. 该门禁旨在捕获的缺陷 {#8-defects-this-gate-is-designed-to-catch}

该门禁能够捕获而 `--differential-kernel`（精选测试集）无法捕获的缺陷类别包括：

* **某个内核中错误的 de Bruijn 移位**——一种能够自洽但与基于闭包的内核产生分歧的移位。深度提升宇宙层级的变异链能够充分触发此类移位级联。
* **宇宙算术中的差一错误**——每条以 `LiftAllUniverses` 开头的变异链都会探测宇宙阶梯。
* **η 等价性漂移**——`WrapTermInExtraLam` 会生成 η-归约式形态；缺少 η 等价性支持的内核会产生分歧。
* **遮蔽绑定器上的替换捕获**——链式定义域重写（先 `PiDomainToUniverseZero` 再 `WrapTermInExtraLam`）会构造出变量遮蔽模式。

## 9. 本地运行 {#9-running-locally}

```bash
verum audit --differential-kernel-fuzz

# JSON 输出（完整的分歧详情 + 覆盖率矩阵）。
verum audit --differential-kernel-fuzz --format json
```

输出（节选——门禁通过时）：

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

作为 `verum audit --bundle` 的一部分。无任何外部依赖——完全在 Rust 进程内运行。

```yaml
- name: 对内核注册表执行基于属性的模糊测试
  run: verum audit --differential-kernel-fuzz
```

## 11. 维护 {#11-maintenance}

**添加种子**：向规范测试集追加一个接受路径证书。模糊测试种子列表会自动将其纳入。

**添加变异**：

1. 向差分模糊测试模块中的 `Mutation` 枚举添加一个变体。
2. 实现其 `apply_mutation` 分支。
3. 扩展该变体的稳定诊断标签。
4. 扩展 `sample_mutation` 使其能抽取该变异。
5. 运行 `verum audit --differential-kernel-fuzz`；新标签应当以非零命中数出现在覆盖率矩阵中。

**分诊分歧**：

1. 从审计报告中读取分歧详情与缩减后的最小变异链。
2. 将最小变异链应用到 `seed_certificates()[seed_index]` 以重构变异体。
3. 独立单步调试产生分歧的各个内核——根据 `crates/verum_kernel/src/proof_tree.rs` 和 `crates/verum_proof/src/proof_checker.rs` 中的定型规则给出错误判定的那个内核即为缺陷所在。
4. 向规范测试集添加一个镜像该最小变异体的回归证书，确保该缺陷绝不会静默复发。

## 12. 交叉引用 {#12-cross-references}

- [可信内核](./trusted-kernel.md)——Slot A。
- [三内核差分测试](./three-kernel-differential.md)——精选测试集姊妹门禁（同一注册表，不同输入分布）。
- [差分 Lean 检查器](./differential-lean-checker.md)——跨语言互补门禁。
- [`verum audit` CLI 接口](../tooling/cli.md#kernel-soundness-band-13-gates)——完整审计标志表。
