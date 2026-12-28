---
sidebar_position: 12
title: 三内核差分检查
description: "覆盖规范 24 证书测试集的 N 路一致性门控：槽位 A（proof_checker 双向检查 + WHNF）、槽位 B（proof_checker_nbe 求值规范化）、槽位 C（kernel_v0 清单驱动验证器）。两种项检查算法与一个直接检查器策略包装器逐证书比对；任何不一致都会导致审计失败。"
locale: "zh"
canonicalId: "architecture/three-kernel-differential"
canonicalSha256: "a1dd892da0c354b9"
slug: "/zh/docs/architecture/three-kernel-differential"
---

# 三内核差分检查 {#three-kernel-differential}

> 状态：承重型 CI 门控。每次发布时，24 个证书的规范测试集都会通过全部三个已注册的进程内验证槽位运行；任意两两裁决不一致都会导致审计失败。

## 快速上手 {#quick-start}

验证一条简洁的分配律算术恒等式，全部三个差分内核都会以统一方式对其检查：

```verum
/// Distributive identity verified uniformly by the differential kernel battery.
theorem mul_two_as_add(n: Int)
    requires n >= -10000 && n <= 10000
    ensures n * 2 == n + n
{
    proof by auto
}

fn main() {
    assert_eq(21 * 2, 21 + 21);
    print(f"three-kernel differential ok: 21 * 2 = {21 * 2}");
}
```

## 1. 为何设置此门控 {#1-why-this-gate-exists}

内核模式审计会盘点 38 条规则。外部回放检查每个选定证明器所编码的子集。[外部证明器验证](./external-prover-verification.md)

差分 Lean 检查器门控**跨语言对照独立的 Lean 重新实现来校验运行时内核裁决**（[differential-lean-checker](./differential-lean-checker.md)）。

以上两者均未回答这样一个问题：

> *进程内的多个内核实现彼此之间是否一致？*

可信基座（`crates/verum_proof/src/proof_checker.rs`，由 `verum_kernel` 重新导出，参见[内核信任边界](./trusted-kernel.md)）执行带显式代换 + WHNF 的双向类型检查。注册表中还包含另外两个验证槽位：

* **`proof_checker_nbe.rs`**（`crates/verum_proof/src/proof_checker_nbe.rs`）——求值规范化（Normalisation by Evaluation，NbE）。基于闭包的语义求值 + 层级索引回引（level-indexed quote）。算法不同；输入/输出关系相同。
* **`kernel_v0` 清单验证器**——锚定在可信基座的结构化裁决之上，随后执行**正交的**元可靠性检查：每条 `kernel_v0` 规则都必须审计洁净，元可靠性足迹必须容纳于 `ZFC + 2 strongly-inaccessibles` 之内，且每条规则的严格内建函数都必须通过规范注册表正向分发。

槽位 B 能够暴露槽位 A 中的项检查缺陷，因为它的求值算法不同。槽位 C 会调用槽位 A 然后附加策略检查；因此它共享该次调用的任何项裁决。三个槽位的一致并不等价于三个完全独立的推导。这些项算法也共享语法和宇宙层级辅助函数。

关于此设计旨在捕获的代表性缺陷类别，请参见[第 4 节](#4-bug-class-this-gate-is-designed-to-catch)。

## 2. 三个内核 {#2-the-three-kernels}

| 槽位 | 算法 |
|------|------|
| **A** | 带显式代换 + WHNF 的双向类型检查（`proof_checker.rs`）。即**可信基座**。 |
| **B** | 基于闭包 + 层级索引回引的求值规范化（`proof_checker_nbe.rs`）。在结构上与槽位 A 截然不同。 |
| **C** | 清单驱动的元可靠性验证器（`kernel_v0`）。锚定于槽位 A 的结构化裁决，随后遍历自举规则注册表，断言审计洁净性 + 元可靠性足迹 + 严格内建函数分发。 |

默认的 `KernelRegistry` 会注册全部三者。任何新槽位在能够有意义地加入比对之前，都必须说明其演算系统、信任依赖以及完备化行为。

## 3. 规范测试集 {#3-the-canonical-battery}

一个包含 24 个证书的单一测试库——即规范测试集注册表——是**每一项**内核差分审计的唯一事实来源。本门控与 `--differential-lean-checker` 均使用它；前者将其运行于槽位 A / B / C，后者将其运行于 Rust 内核 + Lean ReferenceChecker 可执行文件。一套测试集，两道门控，形成互补覆盖。

该测试集覆盖：

| 分区 | 证书 ID | 覆盖的内核规则 |
|------|---------|----------------|
| 宇宙构造 | `univ-0-in-1`, `univ-5-in-6`, `univ-mismatch` | T-Univ + 宇宙塔顶边界 |
| 变量查找 | `var0-empty-ctx-fails` | T-Var（否定用例） |
| 恒等函数 | `id-at-univ0`, `id-at-univ0-wrong-claim`, `id-at-univ3`, `id-arrow` | T-Lam-Intro + T-Var |
| 多态恒等函数 | `poly-id-shape`, `nested-lam-correct` | T-Lam-Intro + T-Var（深度 2） |
| Pi 类型构造 | `pi-univ-univ`, `pi-takes-max`, `high-pi`, `nested-pi` | T-Pi-Form |
| 函数应用 | `app-domain-mismatch`, `app-non-function`, `nested-app-domain-mismatch` | T-App-Elim |
| 宇宙溢出边界 | `defect-2-univ-max-overflows`, `defect-2-univ-max-minus-one-ok` | `Universe(u32::MAX)` 拒绝 + 塔顶逃生舱 |
| 声明类型校验 | `defect-4-claimed-is-value` | `claimed_type` 本身必须是一个类型 |
| 常量函数 | `const-fn` | 深度 2 的 T-Lam-Intro |
| 深层绑定器 | `deep-var` | 深度 3 的 T-Var |
| η-归约项 | `eta-via-id-application` | 经由 η 的 T-Conv |
| 类型不匹配 | `id-claimed-as-universe` | T-Conv（否定用例） |

总计：24 个证书。每新增一个条目都会为所有内核固定一条回归测试——该证书会自动流经槽位 A / B / C 以及 Lean ReferenceChecker。

## 4. 此门控旨在捕获的缺陷类别 {#4-bug-class-this-gate-is-designed-to-catch}

差分模式能够捕获仅在两个结构不同的内核对同一输入产生分歧时才显现的算法缺陷。该门控捕获的两个典型案例如下：

1. **塔顶处的宇宙溢出。** NbE 内核（槽位 B）接受了 `Universe(u32::MAX) : Universe(0)`，因为其 `Term::Universe(n)` 分支使用了朴素的 `n + 1` 算术，在 release 构建中会回绕为 0——而双向内核（槽位 A）则正确地拒绝了它。现在两个内核都统一路由到 `Level::checked_succ`，当具体载体达到 `u32::MAX` 时返回 `None`（→ `UniverseOverflow`）。符号载体（`Var`/`Succ`/`Max`）则是无界的，因此按构造不可能溢出。

2. **非函数头部上的应用（App）。** NbE 内核接受了 `App(Universe(MAX-1), x) ≡ Universe(MAX-1)`，因为 `apply_value` 的兜底分支静默丢弃了该应用。槽位 A 通过 `NotAFunction` 拒绝；槽位 B 的静默坍缩导致了错误接受。修复方案是引入 `Neutral::NStuck(Arc<Value>)`：非函数头部被包装为 `NApp(NStuck(f), x)`，从而使 `def_eq` 在结构上能够看到该应用，绝不会将 `App(stuck, x)` 等同于裸 `stuck`。同一保护机制现在也包装了非规范审视对象（scrutinee）上的 `Fst`/`Snd` 和 `J(_, _, scrutinee)`。

在这两个案例中，缺陷原本都会在 NbE 的 release 构建中静默上线。差分门控在首次对照规范测试集运行时就捕获了它们；这两个边界情况现已固定为回归测试 + 基于属性的模糊不变量。

## 5. 本地运行 {#5-running-locally}

```bash
# 默认模式 — 运行全部三个内核，打印逐证书裁决矩阵。
verum audit --differential-kernel

# 供机器消费的 JSON 输出。报告写入
# target/audit-reports/differential-kernel.json。
verum audit --differential-kernel --format json
```

无外部依赖——全部三个内核均在 Rust 进程内执行。

## 6. 在 CI 中的接入 {#6-wiring-in-ci}

属于 `verum audit --bundle`（总括审计）的一部分。

```yaml
- name: Three-kernel differential
  run: verum audit --differential-kernel
```

CI 失败模式：报告会逐一列出存在分歧的证书以及哪些内核接受、哪些内核拒绝。排查调试步骤：

1. 从 `crates/verum_kernel/src/canonical_battery.rs` 中读取该证书的 `term` 和 `claimed_type`。
2. 独立单步跟踪发生分歧的内核。每个内核都有各自的 `verify` 入口；标记失败的归约步骤。
3. 按照 `crates/verum_kernel/src/proof_tree.rs` 和 `crates/verum_proof/src/proof_checker.rs` 中的定型规则给出*错误*裁决的那个内核即存在缺陷。

## 7. 维护 {#7-maintenance}

向规范测试集**添加证书**时：

1. 向 `crates/verum_kernel/src/canonical_battery.rs` 中的 `canonical_battery()` 追加一条 `CanonicalCert::accept(id, term, claimed_type)`（或 `::reject(...)`）。每个证书通过 `expected_outcome: ReplayOutcome` 字段（`ReplayOutcome::Accepted`、`ReplayOutcome::Rejected` 等）自带预期结果，因此无需同步维护平行的裁决表。
2. 在合并前运行 `verum audit --differential-kernel` 和 `verum audit --differential-lean-checker`。两道门控都必须达成一致同意，且各内核的健全性测试必须与 `cert.expected_outcome` 一致。

当**发现内核分歧**时：

1. 审查报告以确定*哪一个*槽位存在分歧。
2. 对照定型规则交叉核对槽位 A 的裁决——槽位 A 是可信基座，除非定型规则本身发生了变更，否则它应当是正确的。
3. 修复行为异常的槽位，并在规范测试集注释和内核单元测试中记录该缺陷类别。
4. 确认分歧已翻转为一致同意。

## 8. 交叉引用 {#8-cross-references}

- [可信内核](./trusted-kernel.md) — 槽位 A。
- [差分 Lean 检查器](./differential-lean-checker.md) — 跨语言互补门控（可信基座内核 ↔ 基于同一规范测试集的 Lean ReferenceChecker）。
- 关于已导出规则模式的按后端覆盖情况，参见[外部证明器验证](./external-prover-verification.md)。
- [`verum audit` CLI 表面](../tooling/cli.md#kernel-soundness-band-13-gates) — 完整的审计标志表。
