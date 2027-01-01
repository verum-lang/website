---
sidebar_position: 9
title: "zk — Halo2 + STARK 零知识证明"
description: "Halo2 + KZG10（基于 BLS12-381 的 Plonk 风格）与 STARK + FRI（抗量子安全、透明初始化）。共享电路 DSL 设计的两种互补零知识证明系统。"
status: partial
status_detail: "Ring 5（领域层）。纯 Verum 实现的 Halo2 + KZG10 与 STARK + FRI 引擎；core-tests/security/zk/halo2/{circuit, prover, srs, verifier} 与 core-tests/security/zk/stark/{air, prover} 在解释器下通过，而 core-tests/security/zk/stark/verifier 仍处于未验证状态，原生 AOT 对等性另行跟踪。"
locale: "zh"
canonicalId: "stdlib/security/zk"
canonicalSha256: "8234ff952a254806"
slug: "/zh/docs/stdlib/security/zk"
---

# `core.security.zk` — 零知识证明系统 {#core-security-zk-zero-knowledge-proof-systems}

**Ring 5（`domain`）—— 纯 Verum 实现的 Halo2 + KZG10 与 STARK + FRI 证明引擎**

该模块提供纯 Verum 实现的 **Halo2 + KZG10** 与 **STARK + FRI** 引擎（`core/security/zk/halo2/engine.vr` 和 `core/security/zk/stark/engine.vr`），零 C/C++ 垫片，也不存在未注册的运行时内部原语。两者均提供电路 / AIR 构建器、迭代式求值器、证明生成与验证能力。下表给出了底层证明系统的特性对比。

| 系统 | 初始化（Setup） | 抗量子安全（PQ-secure） | 证明体积 | 验证耗时 | 最佳适用场景 |
|---|---|:---:|---|---|---|
| **Halo2 + KZG10** | 通用 SRS（一次仪式，适用于任意电路） | ✗（BLS12-381 + DLog） | ~1–2 KB | ~3–5 ms | Rollup 证明、递归聚合、短生命周期证明 |
| **STARK + FRI** | 透明（仅需选择域与哈希） | ✓（仅依赖抗碰撞性） | ~50–200 KB | ~5–15 ms | 长生命周期证明、后量子部署 |

两套系统共享**电路 DSL（circuit-DSL）设计模式**：用户构建待证明关系的不可变描述（Halo2 为 `Circuit`，STARK 为 `Air`），随后传入见证输入（witness inputs）调用证明器。验证端产物（`VerifyingKey` / `AirVk`）采用内容寻址。

---

## 何时选择哪一种 {#choosing-a-proof-system}

### 在以下场景选择 Halo2 {#choose-halo2-if}

* 需要线上**极小的证明体积**（1–2 KB 对比 50–200 KB）。
* 需要**递归证明组合**——将 N 个证明压缩为单个简洁的外层证明，常用于 Rollup 聚合器。
* 你的信任模型可以接受一次性的通用 SRS 仪式。
* 在高证明吞吐量下需要最快的验证速度。

### 在以下场景选择 STARK {#choose-stark-if}

* 需要开箱即用的**后量子安全性**。STARK 仅依赖底层哈希函数的抗碰撞性；不依赖格假设或配对假设。
* 需要**透明初始化**——无需信任仪式，没有有毒废料（toxic waste）。
* 针对通用 GPU 上的证明器吞吐量进行优化。
* 验证端能够承受每个证明 50–200 KB 的开销。

两套系统并不互斥——混合部署可在热路径 Rollup 中使用 Halo2，而在长生命周期的归档证明中使用 STARK。

---

## Halo2 电路布局 {#halo2-circuit-layout}

`core.security.zk.halo2` 导出了 `CircuitColumnType`、`GateConstraint`、`ConfigureContext`、`Circuit`、`ProvingKey`、`VerifyingKey` 和 `precompute`。配置阶段会独立地为 advice、instance、fixed 和 selector 列分配连续索引。`build(k)` 会消费该配置，并按声明顺序返回其列、选择器、门和查找表（lookup）。行数为 `2^k`，且必须能装入有符号 `Int`。

### 快速开始 {#quick-start}

```verum
mount core.security.zk.halo2.{ConfigureContext, GateConstraint, Gate};

fn main() {
    let mut cfg = ConfigureContext.new();
    let x = cfg.alloc_advice("x");
    let expected = cfg.alloc_instance("public x");
    let selector = cfg.alloc_selector("on");
    let equation = GateConstraint.column(x).sub(GateConstraint.column(expected));
    cfg.add_gate(Gate.new("public equality", selector, [equation]));
    match cfg.build(5) {
        Result.Ok(circuit) => {
            assert(circuit.dimension_exponent() == 5);
            assert(circuit.column_count() == 3 && circuit.gate_count() == 1);
        }
        Result.Err(_) => assert(false, "expected a valid layout"),
    }
}
```

每个门至少需要一条约束。每个查找表（lookup）需要一个已分配的选择器以及对应每个输入表达式的一个 fixed 表列。`set_membership_constraint` 会添加单列查找约束，并在表类型不匹配时拒绝。`gate_count()`、`lookup_count()`、`selector_count()` 和 `column_count()` 用于检查已保存的布局。

`UniversalSrs.capacity_exponent()` 返回其支持的维度指数。`precompute` 在派生证明密钥与验证密钥之前会针对电路校验该指数。纯 Verum Halo2 引擎（`core/security/zk/halo2/engine.vr`）实现了 BLS12-381 `F_r` 基-2 Cooley-Tukey NTT/INTT 与陪集低次扩展（coset LDE）、基于 BLS12-381 `G1`/`G2` 的通用 KZG10 SRS 仪式（`setup`、`setup_with_entropy`、`verify`、`serialize`、`load`）、迭代式（零递归）`GateConstraint` 展平器与求值器、自定义门、选择器布尔性检查、Plonk 复制约束置换论证、Halo2 查找表论证、商多项式分块，以及批量多点 KZG10 开放与批量验证。

## STARK + FRI — `core.security.zk.stark` {#stark-fri-core-security-zk-stark}

采用带 FRI 低度测试的 Reed-Solomon IOP。在哈希函数抗碰撞假设下具备后量子安全性，且采用透明初始化。被 StarkWare、RISC Zero、Plonky3 以及递归 zk-VM 设计广泛采用。

### 子模块 {#sub-modules}

```
core/security/zk/stark/
├── air.vr       — AIR DSL：Expr（执行迹单元上的多项式）/
│                  TransitionConstraint / BoundaryConstraint /
│                  TraceLayout / AirBuilder / FieldChoice / ProofParams
├── engine.vr    — 纯 Verum STARK + FRI 引擎（有限域、NTT、Merkle、DEEP-ALI、FRI）
├── prover.vr    — StarkProof + prove
└── verifier.vr  — AirVk + verify + verify_batch
```

### AIR —— 代数中间表示 {#air-algebraic-intermediate-representation}

在 STARK 中，证明者的宣称是“存在一条*执行迹（trace）*（一个由 N 行、每行 K 个域元素组成的序列），使得：

1. 除最后一行外，每一行与其后继行均满足*转移约束（transition constraint）*；
2. 若干特定单元格满足*边界约束（boundary constraints）*。”

AIR 正是用于表达这两类约束的*语言*：定义在执行迹列上的低次多元多项式。

### 域选择 {#field-choice}

```verum
public type FieldChoice is
    | Goldilocks    // 𝔽_p, p = 2^64 − 2^32 + 1 — Plonky2 / RISC Zero
    | Mersenne31    // 𝔽_p, p = 2^31 − 1 — 面向 SIMD 友好，M31 家族
    | BabyBear      // 𝔽_p, p = 2^31 − 2^27 + 1 — 面向 NTT 友好，Plonky3
    | Custom { public modulus: List<Byte> };
```

### API 表面 {#api-surface}

```verum
mount core.security.zk.stark.{
    Air, AirBuilder, AirError, BoundaryConstraint, Expr,
    FieldChoice, TraceLayout, TransitionConstraint,
};

fn relation() -> Result<Air, AirError> {
    let mut builder = AirBuilder.new(FieldChoice.Goldilocks, TraceLayout.new(4, 2));
    let step = Expr.next(1).sub(Expr.cell(0).mul(Expr.cell(1)));
    builder.add_transition(TransitionConstraint.new("step", step));
    let value: List<Byte> = [0; 8];
    builder.add_boundary(BoundaryConstraint.new("initial", 1, 0, value));
    builder.with_public_input_arity(1).build()
}
```

`build()` 会消费该构建器。它会检查行数是否为 2 的幂、列数是否为正、字节长度是否可表示以及公共输入元数。每条转移约束都可以引用当前行或下一行。在返回 AIR 之前，系统会校验列、边界行以及多项式次数指数。`prove()` 在请求生成证明之前会校验输入数量与执行迹形状。若存在不完整的末尾行，则会报告实际执行迹字节长度与每行所需的字节数。


### 证明参数 {#proof-params}

`ProofParams.{fast, production}` 是针对可靠性与体积权衡提供的预设预算：

* `fast()` —— 100 位可靠性，证明器速度快。适用于测试网、开发环境以及低风险证明。
* `production()` —— 128 位可靠性，证明器较慢，证明体积更大。

或者直接构造记录字面量（`ProofParams { blowup_factor, num_queries, grinding_factor }`；这三个字段均为 `public`）。

### 证明生成与验证 {#proof-generation-and-verification}

纯 Verum STARK 引擎（`core/security/zk/stark/engine.vr`）直接在 Verum 中实现了完整的证明生成与验证管线，无需任何外部证明器绑定：

- **有限域**：Goldilocks（`p = 2^64 - 2^32 + 1`）、BabyBear（`2^31 - 2^27 + 1`）、Mersenne31 二次扩域 `F_{p^2}`（2-adic 阶为 32），以及通过 `BigUint` 支持的任意自定义素模数。
- **多项式与执行迹算术**：迭代式基-2 Cooley-Tukey NTT/INTT、陪集低次扩展，以及迭代式前序 `AirTerm` 求值与次数上界计算（零递归）。
- **承诺与 FRI**：遵循 RFC 6962 域分离的 BLAKE3 Merkle 树、Fiat-Shamir 海绵抄本（transcript）、DEEP-ALI 组合多项式、FRI 折叠、工作量证明研磨（grinding）以及单证明/批量验证。

## 相关模块 {#related-modules}

* [`core.security.ecc.bls12_381`](/zh/docs/stdlib/security/ecc#bls12-381-pairing-friendly-threshold-signatures)
  —— Halo2 + KZG10 的配对后端。
* [`core.hash.crypto.blake3`](/zh/docs/stdlib/hash#blake3) ——
  STARK 的 Merkle 承诺后端。

---

## 参考文献 {#references}

### Halo2 {#halo2}

* Bowe, Grigg, Hopwood, "[Halo: Recursive Proof Composition without a Trusted Setup](https://eprint.iacr.org/2019/1021)" (2019)
* [Halo2 Book](https://zcash.github.io/halo2/) — Zcash Foundation
* Kate, Zaverucha, Goldberg, "Constant-Size Commitments to Polynomials and Their Applications" (KZG10, 2010)
* Gabizon, Williamson, Ciobotaru, "[PLONK: Permutations over Lagrange-bases for Oecumenical Noninteractive arguments of Knowledge](https://eprint.iacr.org/2019/953)" (2019)

### STARK {#stark}

* Ben-Sasson, Bentov, Horesh, Riabzev, "[Scalable, transparent and post-quantum secure computational integrity](https://eprint.iacr.org/2018/046)" (2018)
* Ben-Sasson, Bentov, Horesh, Riabzev, "[Fast Reed-Solomon Interactive Oracle Proofs of Proximity](https://eccc.weizmann.ac.il/report/2017/134/)" (FRI, 2018)
* StarkWare, "[Cairo — a Turing-complete STARK-friendly CPU architecture](https://eprint.iacr.org/2021/1063)" (2021)