---
sidebar_position: 11
title: "差分 Lean 检查器"
description: "Verum 可信基内核与独立 Lean 可执行程序（`verum_replay_checker`）之间的逐证书一致性门禁。两者均会运行由 24 项规范证书组成的测试集，每项证书的判定结果必须完全一致。三证明器回放用于检查可靠性导出结果的元理论形态，而该门禁则用于检验可运行内核本身——即验证其接受与拒绝判定是否与独立重实现一致。"
locale: "zh"
canonicalId: "architecture/differential-lean-checker"
canonicalSha256: "af94458ade3c550b"
slug: "/zh/docs/architecture/differential-lean-checker"
---

# 差分 Lean 检查器 {#differential-lean-checker}

> 状态：承重型 CI 门禁。每次发布时，24 项规范证书测试集都会同时通过可信基内核与 Lean ReferenceChecker 运行；任何一项证书的判定结果不一致都会导致审计失败。

## 1. 设立此门禁的原因 {#1-why-this-gate-exists}

模式审计（schema audit）会检查已声明的规则清单并导出抽象类型判定。Lean 和 Coq 可以对受支持的规则模式进行证明回放；Isabelle 检查结构片段；Agda 记录该清单。[外部证明器验证](./external-prover-verification.md)

差分检查器旨在验证原生检查器与其 Lean 对应实现是否会接受或拒绝同一份证书。

两个内核中的任何缺陷，只要未表现为元理论形态不匹配——例如错误的 de Bruijn 位移、遗漏的 eta 情况、错误的替换操作，或宇宙层级算术的差一错误——正是元理论检查器无法捕获的类型。承重型修复方案是**将同一份证书同时送入两个实现运行，并比对判定结果**。

这正是 `--differential-lean-checker` 的职责。有关该设计模式所揭露的代表性缺陷类别，请参见[第 5 节](#5-bug-class-this-gate-is-designed-to-catch)。

## 2. 两个内核 {#2-the-two-kernels}

| 内核 | 实现方式 |
|---|---|
| **可信基内核（Trusted-base）** | 基于 de Bruijn `Term` 演算的内核双向类型检查器，即最终判定的权威依据。 |
| **Lean 参考实现（Lean reference）** | 在 Lean 4 中基于结构完全一致的 `Term` 代数数据类型（ADT）完成的独立重实现（`verification/external/lean/VerumExternalReplay/ReferenceChecker.lean`）。完整镜像了全部四项 DEFECT 修复（η-完备性、宇宙溢出守卫、whnf 燃料上限、声称类型本身为类型的校验）。 |

这两个实现是根据同一份抽象规范（即 `docs/research/proof-tree-formalization.md` 中的类型规则；该文档在任一仓库中均不存在，规范实际由 `crates/verum_kernel/src/proof_tree.rs` 承载）分别编写的——它们仅在其中一方存在缺陷时才会出现判定分歧。

## 3. 24 项规范证书测试集 {#3-the-24-cert-canonical-battery}

该测试集（位于内核 crate 中的 `canonical_battery`）经过手工设计，用于覆盖每一条承重型内核路径，并作为单一事实来源保留在内核 crate 中：这 24 项证书既流经本门禁（Rust↔Lean 跨语言），**也**流经进程内 N 内核门禁（[三内核差分验证](./three-kernel-differential.md)）。只需在一处编辑该测试集，两个门禁便会自动获取新增加的覆盖范围。

它覆盖四个正交维度：

### 结构片段（两个内核都必须接受的部分） {#structural-fragment-the-parts-both-kernels-must-accept}

| 证书 ID | 项（Term） | 声称类型 | 用意 |
|---|---|---|---|
| `univ-0-in-1` | `Universe(0)` | `Universe(1)` | 最低宇宙层级的 T-Univ |
| `univ-3-in-4` | `Universe(3)` | `Universe(4)` | 宇宙塔中段的 T-Univ |
| `id-at-univ0` | `λ.0` | `Π Universe(0). Universe(0)` | 类型 0 上的恒等函数 |
| `id-at-univ1` | `λ.0` | `Π Universe(1). Universe(1)` | 类型 1 上的恒等函数 |
| `polymorphic-id-shape` | `λ. λ. 0` | `Π Universe(0). Π 0. 0` | 多态恒等函数 |
| `pi-form-univ0` | `Π Universe(0). Universe(0)` | `Universe(1)` | T-Pi-Form |
| `app-elim-correct` | `(λ.0) Universe(0)` | `Universe(0)` | 实参正确的 T-App-Elim |
| `nested-binders-deep4` | 4 层嵌套 λ | 对应的 Π 链 | 深层 de Bruijn 位移 |
| `const-function` | `λ. λ. 1` | 常函数类型 | 变量遮蔽 |
| `eta-redex-via-app` | `Π U(0).U(0)` 下的 `(λ.0) (λ.0)` | `λ.0` 形态 | η-等价 |

### 否定用例（两个内核都必须拒绝） {#negative-cases-both-kernels-must-reject}

| 证书 ID | 拒绝原因 |
|---|---|
| `univ-mismatch` | 违反 T-Univ：`Universe(0) : Universe(2)`（跨越了宇宙层级） |
| `app-on-non-function` | 将 T-App 应用于非函数项 |
| `app-elim-domain-mismatch` | 定义域类型错误的 T-App-Elim |
| `unbound-var-deep` | de Bruijn 索引超出 Γ 长度 |
| `claimed-not-a-type` | `claimed_type` 本身不具备宇宙种类（universe kind） |

### 边界固定证书（回归测试集） {#boundary-pin-certs-regression-battery}

| 证书 ID | 所固定的边界条件 |
|---|---|
| `defect-1-mirror` | 依赖陪域中的替换捕获 |
| `defect-2-univ-max-overflows` | `u32::MAX` 处的宇宙溢出 |
| `defect-2-univ-max-minus-one-ok` | 宇宙塔顶边界：接受 `MAX-1 : MAX` |
| `defect-3-mirror` | 未对绑定变量类型做种类检查的 Pi-引入 |
| `defect-4-claimed-is-value` | `claimed_type` 校验：其本身必须是类型 |
| `defect-4-claimed-is-pi-of-value` | `claimed_type` 校验的嵌套情况 |

### 多态 / 跨实例化形态 {#polymorphic-cross-instantiation-shapes}

| 证书 ID | 用意 |
|---|---|
| `polymorphic-id-applied` | 在 `Universe(0)` 处实例化的恒等函数 |
| `polymorphic-id-instantiated-at-univ1` | 在 `Universe(1)` 处实例化的恒等函数 |
| `nested-app-pipeline` | 穿过结构片段的 3 层嵌套 App |

共计 24 项证书。该测试集对回归封闭——针对内核发现的每一个新缺陷都会新增一项 `defect-N-mirror` 证书。

## 4. 协议流程 {#4-the-protocol}

```
    ┌──────────────────────────────────────────────────────────┐
    │   verum audit --differential-lean-checker                │
    └────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
        ┌──────────────────────────────────┐
        │  load_differential_battery()     │
        │  → 24 个 BatteryCert 结构体       │
        └────────────────────┬─────────────┘
                             │
            ┌────────────────┴────────────────┐
            │                                 │
            ▼                                 ▼
  ┌──────────────────┐             ┌────────────────────┐
  │  可信基内核       │             │  序列化测试集         │
  │                  │             │  → JSON 文件        │
  │  Certificate::   │             └─────────┬──────────┘
  │  verify(cert)    │                       │
  │  逐项验证证书     │                       ▼
  │                  │             ┌────────────────────┐
  │  → Vec<Verdict>  │             │  lake build        │
  └────────┬─────────┘             │  verum_replay_     │
           │                       │  checker (Lean exe)│
           │                       └─────────┬──────────┘
           │                                 │
           │                                 ▼
           │                       ┌────────────────────┐
           │                       │  运行 Lean exe      │
           │                       │    可执行路径：     │
           │                       │    .lake/build/    │
           │                       │    bin/verum_      │
           │                       │    replay_checker  │
           │                       │  → JSON 判定结果    │
           │                       └─────────┬──────────┘
           │                                 │
           └─────────────────┬───────────────┘
                             ▼
                  ┌──────────────────────┐
                  │  逐证书交叉比对       │
                  │  ok 字段一致性        │
                  └──────────┬───────────┘
                             │
                             ▼
                ┌──────────────────────────┐
                │  总计: 24, 一致: 24,      │
                │  分歧: 0                  │
                └──────────────────────────┘
```

Lean 可执行程序（`verum_replay_checker`）是定义在 `verification/external/lean/lakefile.toml` 中的一个 Lake 构建目标。Rust 审计测试驱动会按需构建该目标（首次构建后会被缓存），随后以测试集 JSON 路径作为 `argv[0]` 调用它。程序从标准输出读取结果、解析，并与 Rust 的判定结果交叉比对。

判定比对仅比较 `ok : Bool` 字段——错误标签仅保存用于诊断阅读，而**不要求**在两个实现之间保持一致（不同的错误分类属于实现选择，而非正确性声明）。

## 5. 本门禁旨在捕获的缺陷类别 {#5-bug-class-this-gate-is-designed-to-catch}

差分模式专用于捕获只有在两个结构不同的内核面对同一输入产生分歧时才会暴露的算法偏差。回归测试集中的一个代表性案例是宇宙塔顶边界。当内核的证书验证器推导 `claimed_type` 的种类时，`Universe(u32::MAX)` 会在求后继时触发 `UniverseOverflow`——尽管该 `claimed_type` *确实*是位于宇宙塔顶端的有效类型。Lean 的 `Nat` 是无界的，因此朴素的 Lean 实现会接受该证书，而可信基内核则会（错误地或按有界规则）拒绝。

Verum 的解决方案：证书验证将种类检查步骤产生的 `UniverseOverflow` 视作“claimed_type 位于宇宙塔顶端——仍然是一个类型”。随后对推导类型与声称类型进行的概念相等性（definitional-equality）检查会在下游捕获任何真正的类型不匹配。该边界证书（`defect-2-univ-max-minus-one-ok`）已永久纳入回归测试集。

## 通用轨迹证书 {#general-trace-certificates}

可移植检查器支持完整的一阶数据类型声明、自有构造器、依赖构造器字段、索引族、依赖归纳以及受检局部定义。索引域构成一个依赖望远镜（dependent telescope）；构造器结果索引与递归字段索引必须针对该望远镜进行检查。`verification/certificates/check_indexed_induction.py` 会回放一个通用的索引向量长度定理，并拒绝被篡改的索引或归纳证据。独立的 Lean 参考检查器消费同一份序列化证书；它不会根据定理名称或元数据来选择证明规则。

`verification/certificates/generate_conservative_refinement.py` 构造有限执行与观测保持的封闭通用证明。这些证明对状态类型与动作类型、转移函数、依赖状态的动作提升及投影进行全称量化。每一个已执行的容许动作都要求满足步进交换性。结论保持已访问状态以及区分的继续、停止与拒绝结果（包括终止载荷与拒绝载荷）。观测保持还额外要求逐点观测交换性。

从 Verum 仓库根目录运行验收检查：

```bash
cargo build --release -p verum_proof --features process --bin verum-proof
(cd verification/external/lean && lake build verum_replay_checker)
python3 verification/certificates/check_conservative_refinement.py \
  --native target/release/verum-proof \
  --lean verification/external/lean/.lake/build/bin/verum_replay_checker \
  --report conservative-refinement-acceptance.json
```

运行器使用实际的有界原生进程与独立的 Lean 回放。对照组会修改续延状态、结果分类、载荷、递归容许性及观测证据，同时保留原始形式化陈述。拒绝必须真正抵达证明检查阶段；解码错误或资源预算耗尽不计为成功的否定对照。

这些证明是条件执行定律。它们并不确立学习、搜索或选择质量、初始提升状态的普遍可用性，也不确立特定运行时对转移与投递前提的实现。独立参考检查器的一致性也不构成对 Rust 检查器实现正确性的证明。

## 6. 本地运行 {#6-running-locally}

请在 Verum 仓库根目录运行以下命令。`verification/external/lean/lean-toolchain` 指定了精确的 Lean 版本；请在本地检查和 CI 中使用该固定版本，而不要维护第二个版本。

```bash
# 默认模式 —— 运行可信基内核 + Lean 可执行程序，报告逐证书判定结果。
verum audit --differential-lean-checker

# 供机器消费的 JSON 输出。测试集与 Rust 判定结果保存至
# target/audit-reports/differential-lean/battery.json；
# Lean 判定结果与最终判定输出至标准输出。
verum audit --differential-lean-checker --format json
```

前置条件：
- 通过 elan 安装 Lean 4：<https://leanprover.github.io/get_started/>
- Lake 构建步骤是增量的——首次运行约需 30 秒，后续重复运行约需 1 秒。

## 7. 在 CI 中接入 {#7-wiring-in-ci}

该门禁是 `verum audit --bundle`（汇总审计）的一部分。请将其与三证明器回放一并加入 GitHub Actions 矩阵：

```yaml
- name: Differential Lean checker
  run: |
    # elan + lake（两个门禁均需要）
    curl -sSf https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh \
      | sh -s -- -y --default-toolchain "$(cat verification/external/lean/lean-toolchain)"
    source $HOME/.elan/env
    verum audit --differential-lean-checker
```

CI 失败模式：若有任何证书判定不一致，测试驱动将以非零状态码退出，并打印出现分歧的证书 ID 及双方的判定结果。排查定位流程如下：

1. 从测试集 JSON 中读取该证书的 `term` 与 `claimed_type`。
2. 单步调试两个实现（内核通过 `cargo test -p verum_kernel proof_checker -- --nocapture`；Lean 通过在 `ReferenceChecker.lean` 上使用 `lake env lean` REPL）。
3. 依据 `docs/research/proof-tree-formalization.md` 的类型规则产生*错误*判定的那个内核即存在缺陷。

## 8. 维护 {#8-maintenance}

向测试集**添加新证书**时：

1. 在 `load_differential_battery()` 中追加一个 `BatteryCert`。请使用稳定的 ID，以便日后在回归文献中引用。
2. 运行 `verum audit --differential-lean-checker`。新证书在合并前必须达成 24+1 全票一致。

当**发现内核分歧**（即门禁失败）时：

1. 向测试集添加一项 `defect-N-mirror` 证书，用以捕获最小失败形态。
2. 修复相关内核，并在审计台账（`docs/architecture/verum-kernel-audit-2026.md`）中记录该缺陷。
3. 确认该证书转为全票一致。

## 9. 交叉引用 {#9-cross-references}

- 所生成规则模式的适用范围与假设详见[外部证明器验证](./external-prover-verification.md)。
- [可信内核](./trusted-kernel.md) —— 本门禁作为差分复核层所验证的可信计算基（TCB）。
- [`verum audit` CLI 接口](../tooling/cli.md#kernel-soundness-band-13-gates) —— 完整的审计参数表。
