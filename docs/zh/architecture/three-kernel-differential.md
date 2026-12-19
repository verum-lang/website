---
sidebar_position: 12
title: 三内核差分验证
description: "针对规范 24 项证书测试集的 N 路一致性门禁：Slot A（proof_checker 双向类型检查 + WHNF）、Slot B（proof_checker_nbe 按值求值规范化）、Slot C（kernel_v0 清单驱动验证器）。对两种项检查算法与一个直接检查器策略包装器进行逐证书比对；任何不一致都将导致审计失败。"
locale: "zh"
canonicalId: "architecture/three-kernel-differential"
canonicalSha256: "60e4adbfc1c0e050"
slug: "/zh/docs/architecture/three-kernel-differential"
---

# 三内核差分验证 {#three-kernel-differential}

> 状态：承重型 CI 门禁。每次发布都会通过三个已注册的进程内验证槽位运行这套包含 24 项证书的规范测试集；任意两两之间的判定不一致都会导致审计失败。

## 1. 为何设立此门禁 {#1-why-this-gate-exists}

内核模式审计清点了 38 条规则。外部回放检查每个所选证明器编码的子集。[外部证明器验证](./external-prover-verification.md)

差分 Lean 检查器门禁通过**跨语言方式对照独立的 Lean 重新实现**检查**运行时内核判定**（[差分 Lean 检查器](./differential-lean-checker.md)）。

这两者都没有检查以下问题：

> *多个进程内内核实现彼此之间是否一致？*

可信基（[`proof_checker.rs`](./trusted-kernel.md)）执行带显式替换 + WHNF（弱首范式）的双向类型检查。注册表中还包含两个验证槽位：

* **`proof_checker_nbe.rs`** — 按值求值规范化（Normalisation by Evaluation）。基于闭包的语义求值 + 层级索引回引（level-indexed quote）。算法不同，但输入/输出关系相同。
* **`kernel_v0` 清单验证器** — 锚定在可信基的结构判定上，然后执行**正交的**元可靠性检查：每条 `kernel_v0` 规则必须满足审计洁净，元可靠性足迹必须适配 `ZFC + 2 strongly-inaccessibles`，且每条逐规则的严格内建原语必须通过规范注册表正向分派。

由于 Slot B 的求值算法不同，它可以暴露出 Slot A 中的项检查缺陷。Slot C 会先调用 Slot A 再添加策略检查，因此它会继承该次调用的项判定结果。于是，三个槽位之间达成一致并不等同于三个完全独立的推导。此外，这些项算法还共享语法和宇宙层级辅助函数。

关于此设计旨在发现的代表性缺陷类别，请参见[第 4 节](#4-bug-class-this-gate-is-designed-to-catch)。

## 2. 三个内核 {#2-the-three-kernels}

| 槽位 | 算法 |
|------|-----------|
| **A** | 带显式替换 + WHNF 的双向类型检查（`proof_checker.rs`）。可信基。 |
| **B** | 基于闭包 + 层级索引回引的按值求值规范化（`proof_checker_nbe.rs`）。结构上独立于 Slot A。 |
| **C** | 清单驱动的元可靠性验证器（`kernel_v0`）。锚定在 Slot A 的结构判定上，然后遍历引导规则注册表，断言审计洁净性 + 元可靠性足迹 + 严格内建原语分派。 |

默认的 `KernelRegistry` 会注册全部三个槽位。新的槽位必须先说明其演算系统、信任依赖和完备行为，才有意义地加入比较。

## 3. 规范测试集 {#3-the-canonical-battery}

单一的 24 项证书库——即规范测试集注册表——是**所有**内核差分审计的唯一事实来源。本门禁和 `--differential-lean-checker` 均使用它；前者通过 Slot A / B / C 运行，后者通过 Rust 内核 + Lean ReferenceChecker 可执行文件运行。同一套测试集，两道门禁，形成互补覆盖。

该测试集覆盖：

| 部分 | 证书 ID | 涉及的内核规则 |
|---------|----------|------------------------|
| 宇宙形成 | `univ-0-in-1`, `univ-5-in-6`, `univ-mismatch` | T-Univ + 宇宙塔顶边界 |
| 变量查找 | `var0-empty-ctx-fails` | T-Var（反例） |
| 恒等函数 | `id-at-univ0`, `id-at-univ0-wrong-claim`, `id-at-univ3`, `id-arrow` | T-Lam-Intro + T-Var |
| 多态恒等函数 | `poly-id-shape`, `nested-lam-correct` | T-Lam-Intro + T-Var（深度 2） |
| Pi 形成 | `pi-univ-univ`, `pi-takes-max`, `high-pi`, `nested-pi` | T-Pi-Form |
| 函数应用 | `app-domain-mismatch`, `app-non-function`, `nested-app-domain-mismatch` | T-App-Elim |
| 宇宙溢出边界 | `defect-2-univ-max-overflows`, `defect-2-univ-max-minus-one-ok` | `Universe(u32::MAX)` 拒绝 + 塔顶逃生出口 |
| 声明类型校验 | `defect-4-claimed-is-value` | `claimed_type` 本身必须是类型 |
| 常函数 | `const-fn` | T-Lam-Intro 深度 2 |
| 深层绑定器 | `deep-var` | T-Var 深度 3 |
| η-归约项 | `eta-via-id-application` | 经由 η 的 T-Conv |
| 类型不匹配 | `id-claimed-as-universe` | T-Conv（反例） |

总计：24 项证书。新增条目会为每个内核锁定一条回归用例——该证书会自动流经 Slot A / B / C 以及 Lean ReferenceChecker。

## 4. 此门禁旨在捕获的缺陷类别 {#4-bug-class-this-gate-is-designed-to-catch}

差分模式能够捕获仅当两个结构不同的内核在同一输入上产生分歧时才会暴露的算法缺陷。该门禁捕获的两个典型案例如下：

1. **塔顶处的宇宙溢出。** NbE 内核（Slot B）曾接受 `Universe(u32::MAX) : Universe(0)`，因为其 `Term::Universe(n)` 分支使用了朴素的 `n + 1` 算术，在 release 构建中回绕为 0——而双向检查内核（Slot A）则正确地予以拒绝。现在两个内核均经由 `Level::checked_succ` 路由，当具体载体触及 `u32::MAX` 时返回 `None`（→ `UniverseOverflow`）。符号载体（`Var`/`Succ`/`Max`）是无界的，因此在构造上不可能溢出。

2. **非函数头上的应用。** NbE 内核曾接受 `App(Universe(MAX-1), x) ≡ Universe(MAX-1)`，因为 `apply_value` 的回退分支静默丢弃了该应用。Slot A 通过 `NotAFunction` 拒绝；而 Slot B 的静默坍缩导致了错误接受。该问题通过引入 `Neutral::NStuck(Box<Value>)` 修复：非函数头被包装为 `NApp(NStuck(f), x)`，从而使 `def_eq` 在结构上看到该应用，绝不会将 `App(stuck, x)` 与裸 `stuck` 等同。同一门禁现在也会对非规范的审查对象（scrutinee）包装 `Fst`/`Snd` 和 `J(_, _, scrutinee)`。

在这两个案例中，缺陷原本都会在 NbE 的 release 构建中静默进入发布。差分门禁在首次针对规范测试集运行时就捕获了它们；这两个边界情形现均已固化为回归测试 + 属性模糊测试不变量。

## 5. 本地运行 {#5-running-locally}

```bash
# 默认模式 —— 运行全部三个内核，打印逐证书判定矩阵。
verum audit --differential-kernel

# 面向机器消费的 JSON 输出。报告写入
# target/audit-reports/differential-kernel.json。
verum audit --differential-kernel --format json
```

无外部依赖——全部三个内核均为进程内 Rust 实现。在规范测试集上运行耗时约 5ms。

## 6. CI 集成 {#6-wiring-in-ci}

作为 `verum audit --bundle`（总括审计）的一部分。

```yaml
- name: Three-kernel differential
  run: verum audit --differential-kernel
```

CI 失败模式：报告会列出每项产生分歧的证书，以及哪些内核接受了、哪些内核拒绝了。调试排查步骤：

1. 从内核侧测试集（规范测试集注册表）中读取该证书的 `term` 与 `claimed_type`。
2. 独立单步调试出现分歧的内核。每个内核都有各自的 `verify` 入口；标出失败的归约步骤。
3. 根据类型规则（`docs/research/proof-tree-formalization.md`）产生*错误*判定的内核即为缺陷所在。

## 7. 维护 {#7-maintenance}

向规范测试集**添加证书**时：

1. 向规范测试集注册表追加一条 `CanonicalCert::accept(id, term, claimed_type)`（或 `::reject(...)`）。每项证书都通过 `expected_outcome: bool` 字段携带其预期结果，因此无需同步维护另一份判定表。
2. 在合并前运行 `verum audit --differential-kernel` 和 `verum audit --differential-lean-checker`。两道门禁都必须达成完全一致，并且各个内核的健全性测试必须与 `cert.expected_outcome` 一致。

**发现内核分歧**时：

1. 审计报告以确认是*哪个*槽位出现了分歧。
2. 将 Slot A 的判定与类型规则进行交叉核对——Slot A 是可信基，除非类型规则本身发生了变化，否则它应当是正确的。
3. 修复行为异常的槽位。在审计台账（`docs/architecture/verum-kernel-audit.md` — 尚未撰写）中记录该缺陷。
4. 确认分歧状态翻转为完全一致。

## 8. 交叉引用 {#8-cross-references}

- [可信内核](./trusted-kernel.md) — Slot A。
- [差分 Lean 检查器](./differential-lean-checker.md) — 跨语言互补门禁（基于同一规范测试集的可信基内核 ↔ Lean ReferenceChecker）。
- 有关导出规则模式的逐后端覆盖范围，请参见[外部证明器验证](./external-prover-verification.md)。
- [`verum audit` CLI 接口](../tooling/cli.md#kernel-soundness-band-13-gates) — 完整审计标志表。
