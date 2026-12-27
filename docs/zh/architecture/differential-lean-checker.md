---
sidebar_position: 11
title: 差分 Lean 检查器
description: "Verum 可信基内核与独立 Lean 可执行程序（verum_replay_checker）之间的逐证书一致性门禁。由 24 个证书组成的规范测试组会同时通过两者运行；逐证书判定结果必须一致。三证明器回放检查的是可靠性导出的元理论形状，而本门禁检查的则是操作内核本身——确保其与独立重实现给出完全相同的接受/拒绝判定。"
locale: "zh"
canonicalId: "architecture/differential-lean-checker"
canonicalSha256: "2e7fe02fbe49530e"
slug: "/zh/docs/architecture/differential-lean-checker"
---

# 差分 Lean 检查器 {#differential-lean-checker}

> 状态：核心承载型 CI 门禁。每次发布都会将 24 证书规范测试组同时送入可信基内核与 Lean ReferenceChecker 运行；任何逐证书判定不一致都将导致审计失败。

## 快速上手 {#quick-start}

运行一个有界结合律定理，由独立证明检查器及其运行时检查以完全一致的方式完成验证：

```verum
/// Arithmetic symmetry law checked uniformly across independent kernel backends.
theorem add_assoc_bounded(a: Int, b: Int, c: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000 && c >= 0 && c <= 1000
    ensures (a + b) + c == a + (b + c)
{
    proof by auto
}

fn main() {
    let lhs = (11 + 22) + 33;
    let rhs = 11 + (22 + 33);
    assert_eq(lhs, rhs);
    print(f"differential-lean add_assoc verified: {lhs} == {rhs}");
}
```

## 1. 为何设置此门禁 {#1-why-this-gate-exists}

模式审计检查已声明的规则清单并导出抽象的类型判定。Lean 与 Coq 可以回放受支持的规则模式。Isabelle 检查结构性片段。Agda 记录规则清单。[外部证明器验证](./external-prover-verification.md)

差分检查器验证的问题是：原生检查器与其 Lean 对应实现是否会接受或拒绝同一份证书。

任一内核中若存在未表现为元理论形状不匹配的缺陷——例如错误的 de Bruijn 移位、遗漏的 eta 情况、不正确的替换或宇宙算术中的差一错误（off-by-one）——恰恰是元理论检查器无法捕获的那类缺陷。解决这一问题的核心方法就是**将同一份证书同时送入两个实现运行并比对判定结果**。

这就是 `--differential-lean-checker` 的作用。关于这一设计模式所捕获的代表性缺陷类别，请参见 [§5](#5-bug-class-this-gate-is-designed-to-catch)。

## 2. 两个内核 {#2-the-two-kernels}

| 内核 | 实现 |
|--------|----------------|
| **可信基内核** | 内核基于 de Bruijn `Term` 演算的双向类型检查器。作为判定的权威基准。 |
| **Lean 参考实现** | 在 Lean 4 中基于结构完全一致的 `Term` ADT 进行的独立重实现（`verification/external/lean/VerumExternalReplay/ReferenceChecker.lean`）。镜像了四项加固后的内核不变量：η 完备性、宇宙溢出保护、WHNF fuel 上限以及声明类型的校验。 |

这两个实现分别依据同一份类型规则规范（`crates/verum_kernel/src/proof_tree.rs` 与 `crates/verum_proof/src/proof_checker.rs`）独立编写——它们仅在其中一方存在缺陷时才会出现判定分歧。

## 3. 24 证书规范测试组 {#3-the-24-cert-canonical-battery}

该测试组（位于 `crates/verum_kernel/src/canonical_battery.rs` 的 `canonical_battery()`）经过手工精心构建，以覆盖每条关键内核路径，并作为单一事实来源保存在内核 crate 中：相同的 24 个证书既流经本门禁（Rust ↔ Lean 跨语言），**也**流经进程内 N 内核门禁（[三内核差分检查](./three-kernel-differential.md)）。编辑测试组只需在一处修改，两个门禁都会自动获得新的覆盖。

### 接受路径证书（15 个证书——两个内核必须均接受） {#accept-path-certificates-15-certs-both-kernels-must-accept}

| 证书 ID | 项（Term） | 声明类型（Claimed type） | 覆盖的内核规则 |
|---|---|---|---|
| `univ-0-in-1` | `Universe(0)` | `Universe(1)` | 最低宇宙层级处的 T-Univ |
| `univ-5-in-6` | `Universe(5)` | `Universe(6)` | 中间宇宙塔处的 T-Univ |
| `id-at-univ0` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | `U(0)` 处的 T-Lam-Intro + T-Var |
| `id-at-univ3` | `λ(_:U(3)). 0` | `Π(_:U(3)). U(3)` | `U(3)` 处的 T-Lam-Intro + T-Var |
| `poly-id-shape` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | 多态恒等函数（深度 2） |
| `pi-univ-univ` | `Π(_:U(0)). U(0)` | `Universe(1)` | T-Pi-Form |
| `pi-takes-max` | `Π(_:U(2)). U(5)` | `Universe(6)` | T-Pi-Form（定义域/值域取 `max`） |
| `defect-2-univ-max-minus-one-ok` | `Universe(u32::MAX - 1)` | `Universe(u32::MAX)` | 宇宙塔顶边界 |
| `const-fn` | `λ(_:U(0)). λ(_:U(0)). 1` | `Π(_:U(0)). Π(_:U(0)). U(0)` | T-Lam-Intro + 外层绑定变量查找 |
| `high-pi` | `Π(_:U(2)). U(7)` | `Universe(8)` | 更高宇宙层级处的 T-Pi-Form |
| `id-arrow` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | `U(0)` 处的恒等箭头 |
| `deep-var` | `λ(A:U(0)). λ(_:A). λ(x:A). x` | `Π(A:U(0)). Π(_:A). Π(_:A). A` | 深层绑定变量查找（深度 3） |
| `eta-via-id-application` | `λ(x:U(0)). (λ(y:U(0)). y) x` | `Π(_:U(0)). U(0)` | 经由 β/η 归约的 T-Conv |
| `nested-pi` | `Π(_:U(0)). Π(_:U(0)). U(0)` | `Universe(1)` | 嵌套 T-Pi-Form（深度 2） |
| `nested-lam-correct` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | 嵌套 T-Lam-Intro（深度 2） |

### 拒绝路径证书（9 个证书——两个内核必须均拒绝） {#reject-path-certificates-9-certs-both-kernels-must-reject}

| 证书 ID | 项（Term） | 声明类型（Claimed type） | 拒绝原因 |
|---|---|---|---|
| `univ-mismatch` | `Universe(0)` | `Universe(2)` | 违反 T-Univ（跳过了宇宙层级） |
| `var0-empty-ctx-fails` | `Var(0)` | `Universe(0)` | 空上下文中出现未绑定变量 T-Var |
| `id-at-univ0-wrong-claim` | `λ(_:U(0)). 0` | `Universe(0)` | T-Conv 不匹配（函数被声明为 `U(0)`） |
| `app-domain-mismatch` | `(λ(_:U(0)). 0) U(5)` | `Universe(0)` | T-App-Elim 定义域不匹配（`U(5)` 与 `U(0)`） |
| `app-non-function` | `U(0) U(0)` | `Universe(0)` | 将 T-App-Elim 应用于非函数 |
| `defect-2-univ-max-overflows` | `Universe(u32::MAX)` | `Universe(0)` | 精确宇宙后继决不能回绕至 `0` |
| `defect-4-claimed-is-value` | `λ(_:U(0)). 0` | `λ(_:U(0)). 0` | `claimed_type` 校验：声明类型本身必须是类型 |
| `nested-app-domain-mismatch` | `(λ(_:U(0)). 0) ((λ(_:U(0)). 0) U(0))` | `Universe(0)` | 嵌套 T-App-Elim 定义域不匹配 |
| `id-claimed-as-universe` | `λ(_:U(0)). 0` | `Universe(1)` | T-Conv 不匹配（函数被声明为 `U(1)`） |

总计：24 个证书（15 个接受 + 9 个拒绝）。该测试组在回归意义下保持封闭——针对内核发现的每一个新缺陷都会向 `canonical_battery()` 添加一条回归测试条目。

## 4. 协议流程 {#4-the-protocol}

```
    ┌──────────────────────────────────────────────────────────┐
    │   verum audit --differential-lean-checker                │
    └────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
        ┌──────────────────────────────────┐
        │  canonical_battery()             │
        │  → 24 条 CanonicalCert           │
        └────────────────────┬─────────────┘
                             │
            ┌────────────────┴────────────────┐
            │                                 │
            ▼                                 ▼
  ┌────────────────────┐           ┌────────────────────┐
  │ 可信基内核          │           │ 序列化测试组         │
  │                    │           │ → JSON 文件         │
  │ Certificate::      │           └─────────┬──────────┘
  │ verify(cert)       │                     │
  │ 对每个证书执行       │                     ▼
  │                    │           ┌────────────────────┐
  │ → Vec<Verdict>     │           │ lake build         │
  └─────────┬──────────┘           │ verum_replay_      │
            │                      │ checker (Lean exe) │
            │                      └─────────┬──────────┘
            │                                │
            │                                ▼
            │                      ┌────────────────────┐
            │                      │ 运行 Lean 可执行程序 │
            │                      │ .lake/build/bin/   │
            │                      │ verum_replay_      │
            │                      │ checker <json>     │
            │                      │ → JSON 判定结果     │
            │                      └─────────┬──────────┘
            │                                │
            └───────────────┬────────────────┘
                            ▼
                 ┌──────────────────────┐
                 │ 交叉检查              │
                 │ 逐证书 ok 字段一致性   │
                 └──────────┬───────────┘
                            │
                            ▼
               ┌──────────────────────────┐
               │ Total: 24, Agreements:   │
               │ 24, Disagreements: 0     │
               └──────────────────────────┘
```

Lean 可执行程序（`verum_replay_checker`）是定义在 `verification/external/lean/lakefile.toml` 中的一个 Lake 目标。Rust 审计测试框架（位于 `crates/verum_cli/src/commands/audit.rs` 的 `load_differential_battery()`）会按需构建该可执行程序（首次构建后会被缓存），然后将其测试组 JSON 路径作为第一个命令行参数来调用它。从 stdout 读取输出并解析，随后与 Rust 的判定结果进行交叉对比。

判定结果仅按 `ok : Bool` 字段进行比较——错误标签会保存起来用于诊断阅读，但**不**要求不同实现之间完全一致（不同的错误分类属于实现选择，而非正确性声明）。

## 5. 本门禁旨在捕获的缺陷类别 {#5-bug-class-this-gate-is-designed-to-catch}

差分模式捕获的是仅当两个结构不同的内核在同一输入上产生分歧时才会暴露的算法差异。回归测试组中的一个代表性案例是：宇宙塔顶边界。当内核的证书验证器推导 `claimed_type` 的 kind 时，`Universe(u32::MAX)` 会在求后继时触发 `UniverseOverflow`——尽管该 `claimed_type` 处于宇宙塔顶端时*确实*是一个合法类型。Lean 的 `Nat` 是无界的，因此朴素的 Lean 实现会接受该证书，而可信基内核则会正确地拒绝。

Verum 的解决方案是：证书验证将来自 kind 检查步骤的 `UniverseOverflow` 视为“`claimed_type` 位于宇宙塔顶端——仍然是一个类型”。随后对推导类型与声明类型进行的定义等价性（definitional-equality）检查会在下游捕获任何真正的类型不匹配。该边界证书（`defect-2-univ-max-minus-one-ok`）已永久纳入回归测试组。

## 通用轨迹证书 {#general-trace-certificates}

可移植检查器支持完整的一阶数据类型声明、自有构造子、依赖构造子字段、索引族（indexed families）、依赖归纳以及经检查的局部定义。索引域构成一个依赖望远镜（dependent telescope）；构造子结果索引与递归字段索引必须据此进行检查。`verification/certificates/check_indexed_induction.py` 会回放一个通用的带索引向量长度定理，并拒绝被篡改的索引或归纳证据。独立的 Lean 参考检查器消费同一份序列化证书；它不会根据定理名称或元数据来选择证明规则。

`verification/certificates/generate_conservative_refinement.py` 构造关于有限执行与观测保持的封闭通用证明。这些证明对状态类型与动作类型、转移函数、依赖于状态的动作提升以及投影进行全称量化。在每一个已执行的容许动作处都要求满足步进交换律（step commutation）。结论保留所访问的状态以及可区分的继续、停止与拒绝结果，包括终止载荷与拒绝载荷。观测保持还额外要求逐点观测交换律。

从 Verum 仓库根目录运行验收检查：

```bash
cargo build --release -p verum_proof --features process --bin verum-proof
(cd verification/external/lean && lake build verum_replay_checker)
python3 verification/certificates/check_conservative_refinement.py \
  --native target/release/verum-proof \
  --lean verification/external/lean/.lake/build/bin/verum_replay_checker \
  --report conservative-refinement-acceptance.json
```

该运行器使用实际的有界原生进程与独立的 Lean 回放。对照组会修改延续状态、结果分类、载荷、递归容许性以及观测证据，同时保留原始形式化陈述。拒绝必须到达证明检查阶段；解码错误或耗尽资源预算不计作成功的负向对照。

这些证明属于条件执行定律。它们并不确立学习、搜索或选择质量、初始提升状态的普遍可用性，也不确立特定运行时对转移与投递前提的实现。独立参考检查器的一致性也不构成对 Rust 检查器实现正确性的证明。

## 6. 本地运行 {#6-running-locally}

在 Verum 仓库根目录下运行以下命令。`verification/external/lean/lean-toolchain` 指定了精确的 Lean 版本；请在本地检查和 CI 中使用该固定版本，而不要维护第二个版本。

```bash
# 默认模式 —— 运行可信基内核 + Lean 可执行程序，报告逐证书判定结果。
verum audit --differential-lean-checker

# 供机器消费的 JSON 输出。测试组 + Rust 判定结果保存至
# target/audit-reports/differential-lean/battery.json；
# Lean 判定结果与最终判定结果输出至 stdout。
verum audit --differential-lean-checker --format json
```

前置要求：
- 通过 elan 安装 Lean 4：<https://leanprover.github.io/get_started/>
- Lake 构建步骤是增量的：首次构建会编译 `verum_replay_checker`，后续运行则会复用已缓存的二进制文件。

## 7. 在 CI 中接入 {#7-wiring-in-ci}

该门禁是 `verum audit --bundle`（综合审计）的一部分。可将其与三证明器回放一起添加到 GitHub Actions 矩阵中：

```yaml
- name: Differential Lean checker
  run: |
    # elan + lake（两个门禁均需要）
    curl -sSf https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh \
      | sh -s -- -y --default-toolchain "$(cat verification/external/lean/lean-toolchain)"
    source $HOME/.elan/env
    verum audit --differential-lean-checker
```

CI 失败模式：如果有任何证书出现判定分歧，测试框架将以非零状态退出，并打印出存在分歧的证书 ID 及双方的判定结果。调试排查模式如下：

1. 从测试组 JSON 中读取该证书的 `term` 与 `claimed_type`。
2. 对两个实现分别单步排查（原生检查器通过 `cargo test -p verum_proof` 与 `cargo test -p verum_kernel canonical_battery -- --nocapture`；Lean 通过对 `ReferenceChecker.lean` 运行 `lake env lean`）。
3. 按照 `crates/verum_kernel/src/proof_tree.rs` 与 `crates/verum_proof/src/proof_checker.rs` 中的类型规则，给出*错误*判定结果的那个内核即存在缺陷。

## 8. 维护 {#8-maintenance}

向测试组**添加新证书**时：

1. 向 `crates/verum_kernel/src/canonical_battery.rs` 中的 `canonical_battery()` 追加一条 `CanonicalCert::accept(...)` 或 `CanonicalCert::reject(...)` 条目。请使用稳定的 kebab-case ID 以供后续回归引用；`crates/verum_cli/src/commands/audit.rs` 中的 `load_differential_battery()` 会直接从这一唯一事实来源投影生成数据。
2. 运行 `verum audit --differential-lean-checker` 与 `verum audit --differential-kernel`。更新后的测试组在合并前必须达成一致通过。

当**发现内核分歧**（即门禁失败）时：

1. 向 `canonical_battery()` 添加一条最小化失败回归证书。
2. 修复存在异常行为的内核，并在规范测试组注释及内核单元测试中记录该缺陷类别。
3. 确认该证书在所有检查器上转为一致通过。

## 9. 交叉引用 {#9-cross-references}

- 所生成规则模式的适用范围与假设说明见[外部证明器验证](./external-prover-verification.md)。
- [可信内核](./trusted-kernel.md) —— 本门禁作为差分二次验证层所校验的 TCB。
- [`verum audit` CLI 接口](../tooling/cli.md#kernel-soundness-band-13-gates) —— 完整的审计标志表。
