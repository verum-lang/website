---
sidebar_position: 1
title: "math（数学）"
description: "分层数学栈 —— libm、线性代数、微积分、张量、自动微分、神经网络、状态空间模型、智能体与纯数学。"
status: partial
status_detail: "解释器一致性测试已通过 core-tests/math/{integers, random, agent, big_uint, bitvec, linalg, observational, strata}（complete），而科学计算（包括 advanced、autodiff、checked、complex、internal、tensor）、神经网络/SSM/智能体、纯数学与 ∞-拓扑斯（absolute_layer、algebra、analysis、category、cohesive、cubical、day_convolution、diakrisis_primitive、dual_absolute_layer、fibration、giry、graph、hott、infinity_category、infinity_topos、kan_extension、logic、model_category、operad、quantum_logic、sdg、simplicial、topology）以及基础框架子树（arnold_catastrophe、baez_dolan、connes_reconstruction、diakrisis、lurie_htt、msfs、owl2_fs、petz_classification、registry、schreiber_dcct）均具备 partial 解释器覆盖；原生 AOT 一致性单独追踪。"
locale: "zh"
canonicalId: "stdlib/math"
canonicalSha256: "7f543f8082c00c46"
slug: "/zh/docs/stdlib/math"
---

# `core.math` — 数学 {#core-math-mathematics}

`core.math` 是 Verum 的分层数学库：包含一个 10 层结构的科学计算栈，以及一个纯数学、∞-拓扑斯与基础框架分支。它完全不依赖 libm —— 每个标量、超越函数和线性代数例程都在 Verum 中基于 CPU 内联原语实现。

- **环层级**（`core/rings.toml`）：
  - **Ring 2（`data`）**：核心数学栈（`core.math` 与 `core.math.frameworks.msfs.key_symbols`）。
  - **Ring 3（`runtime`）**：运行时与向量桥接子模块（`core.math.distributed`、`core.math.random_vec`、`core.math.stack_model`）。
  - **Ring 5（`domain`）**：外部框架公理目录与自识别模块（`core.math.frameworks`、`core.math.foundations`）。
- **挂载路径：** `core.math` 重新导出了第 0–7 层的常用条目，也可直接导入各子模块（例如 `core.math.linalg`、`core.math.calculus`、`core.math.big_uint`、`core.math.coding`、`core.math.hott` 或 `core.math.frameworks`）。
- **`core.math` 与替代方案的选择：** 使用 `core.math.simple` 获取便捷的张量与训练辅助函数，使用 `core.math.advanced` 进行显式分块、缓冲区管理和自定义 CPU 内核编写，使用 `core.simd` 操作原始可移植 SIMD 通道，使用 `core.random` 生成标量伪随机数或密码学安全随机数。

## 选择 `core.math` 领域 {#choosing-a-math-domain}

| 工作负载 | 推荐起点 | 环层级 | 典型入口 |
|---|---|---|---|
| 标量数学、整数算术、大整数、位向量 | `constants`、`elementary`、`integers`、`ieee754`、`big_uint`、`bitvec` | Ring 2 | `f64_decompose`、`BigUint`、欧几里得/向下/向上取整除法 |
| 向量、矩阵、分解、数值微积分 | `linalg`、`calculus`、`complex` | Ring 2 | 矩阵运算、转置、数值积分/微分 |
| 张量、自动微分、神经网络、状态空间模型（SSM） | `tensor`、`autodiff`、`differentiable`、`nn`、`ssm`、`gpu` | Ring 2 | `DynTensor`、前向/反向自动微分、网络层 |
| 分布式集合通信与向量 PRNG | `distributed`、`random_vec` | Ring 3 | 集合通信元数据、可分裂向量随机数生成器 |
| 纯数学、HoTT/立方类型论、∞-拓扑斯与框架公理 | `algebra`、`category`、`hott`、`cubical`、`infinity_topos`、`frameworks/*` | Ring 2 / Ring 5 | 路径、纤维化、认知理论、OWL 2 FS |

## 快速开始 {#quick-start}

可以直接挂载特定子模块——以下使用 `core.math.integers` 执行欧几里得/向下取整除法及数论运算：

```verum
mount core.math.integers.{div_floor, div_euclidean, mod_euclidean, gcd};

fn main() {
    assert_eq(div_floor(-7, 3), -3);
    assert_eq(div_euclidean(-7, 3), -3);
    assert_eq(mod_euclidean(-7, 3), 2);
    assert_eq(gcd(48, 18), 6);
}
```

## 模块状态 {#module-status}

每个经过审计的 `core.math.*` 模块都在 `core-tests/math/` 下按照[共享状态约定](./status-convention.md#status-keywords)跟踪一致性状态：

| 模块 | 状态 | 一致性套件 |
|---|---|---|
| `integers.vr` | **complete** | [core-tests/math/integers](https://github.com/verum-lang/verum/tree/main/core-tests/math/integers) — `DivMode` 变体、欧几里得/向下/向上取整除法、GCD/LCM 以及模算术 |
| `random.vr` | **complete** | [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — `RandomKey` 构造与可分裂 PRNG 密钥操作 |
| `agent.vr` | **complete** | [core-tests/math/agent](https://github.com/verum-lang/verum/tree/main/core-tests/math/agent) — `AgentRole` 与智能体状态原语 |
| `big_uint.vr` | **complete** | [core-tests/math/big_uint](https://github.com/verum-lang/verum/tree/main/core-tests/math/big_uint) — `BigUint` 任意精度无符号算术 |
| `bitvec.vr` | **complete** | [core-tests/math/bitvec](https://github.com/verum-lang/verum/tree/main/core-tests/math/bitvec) — 定宽位向量构造器与运算 |
| `linalg.vr` | **complete** | [core-tests/math/linalg](https://github.com/verum-lang/verum/tree/main/core-tests/math/linalg) — 矩阵转置与线性代数数据接口 |
| `observational.vr` | **complete** | [core-tests/math/observational](https://github.com/verum-lang/verum/tree/main/core-tests/math/observational) — 观测类型论 `OttType` 接口 |
| `strata.vr` | **complete** | [core-tests/math/strata](https://github.com/verum-lang/verum/tree/main/core-tests/math/strata) — MSFS 分层 `Stratum` 变体与标签 |
| `tensor.vr` | **partial** | [core-tests/math/tensor](https://github.com/verum-lang/verum/tree/main/core-tests/math/tensor) — 解释器与 AOT 下的字节跨度、整数载体、存储所有权、类型转换、步幅视图与边界检查 |
| `ieee754_deterministic.vr` | **partial** | [core-tests/math/ieee754_deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/math/ieee754_deterministic) — `exp`、`exp2`、`expm1`、`ln` 与 `log2` 的按位精确对比 |
| `autodiff.vr` | **partial** | [core-tests/math/autodiff](https://github.com/verum-lang/verum/tree/main/core-tests/math/autodiff) — 前向/反向自动微分（autodiff）子集 |
| `distributed.vr` | **partial** | [core-tests/math/distributed](https://github.com/verum-lang/verum/tree/main/core-tests/math/distributed) — 集合通信类型与元数据 |
| `simple.vr` | **partial** | [core-tests/math/simple](https://github.com/verum-lang/verum/tree/main/core-tests/math/simple) — 解释器与 AOT 下的有符号极值、平局处理与绝对值幅值 |
| `checked.vr` | **partial** | [core-tests/math/checked](https://github.com/verum-lang/verum/tree/main/core-tests/math/checked) — `CheckedResult` 以及带检查/饱和的 `Int64` 运算 |
| `category_finite.vr` | **partial** | [core-tests/math/category_finite](https://github.com/verum-lang/verum/tree/main/core-tests/math/category_finite) — 有限范畴、对象、态射与复合查找 |
| `advanced.vr`、`bits.vr`、`bytecode.vr`、`coding.vr`、`complex.vr`、`concrete_accessible.vr`、`constants.vr`、`examples.vr`、`ffi.vr`、`internal.vr`、`mlir.vr`、`tactics.vr` | **partial** | [core-tests/math/advanced](https://github.com/verum-lang/verum/tree/main/core-tests/math/advanced)、[core-tests/math/bits](https://github.com/verum-lang/verum/tree/main/core-tests/math/bits)、[core-tests/math/bytecode](https://github.com/verum-lang/verum/tree/main/core-tests/math/bytecode)、[core-tests/math/coding](https://github.com/verum-lang/verum/tree/main/core-tests/math/coding)、[core-tests/math/complex](https://github.com/verum-lang/verum/tree/main/core-tests/math/complex)、[core-tests/math/concrete_accessible](https://github.com/verum-lang/verum/tree/main/core-tests/math/concrete_accessible)、[core-tests/math/constants](https://github.com/verum-lang/verum/tree/main/core-tests/math/constants)、[core-tests/math/examples](https://github.com/verum-lang/verum/tree/main/core-tests/math/examples)、[core-tests/math/ffi](https://github.com/verum-lang/verum/tree/main/core-tests/math/ffi)、[core-tests/math/internal](https://github.com/verum-lang/verum/tree/main/core-tests/math/internal)、[core-tests/math/mlir](https://github.com/verum-lang/verum/tree/main/core-tests/math/mlir)、[core-tests/math/tactics](https://github.com/verum-lang/verum/tree/main/core-tests/math/tactics) |
| `differentiable.vr`、`gpu.vr`、`guardrails.vr`、`nn.vr`、`rag.vr`、`random_vec.vr`、`ssm.vr` | **partial** | [core-tests/math/differentiable](https://github.com/verum-lang/verum/tree/main/core-tests/math/differentiable)、[core-tests/math/gpu](https://github.com/verum-lang/verum/tree/main/core-tests/math/gpu)、[core-tests/math/guardrails](https://github.com/verum-lang/verum/tree/main/core-tests/math/guardrails)、[core-tests/math/nn](https://github.com/verum-lang/verum/tree/main/core-tests/math/nn)、[core-tests/math/rag](https://github.com/verum-lang/verum/tree/main/core-tests/math/rag)、[core-tests/math/random_vec](https://github.com/verum-lang/verum/tree/main/core-tests/math/random_vec)、[core-tests/math/ssm](https://github.com/verum-lang/verum/tree/main/core-tests/math/ssm) — 可微载体、GPU 描述符、神经网络 `Module` 协议、RAG/护栏/SSM 原语与向量 PRNG |
| `absolute_layer.vr`、`accessible.vr`、`algebra.vr`、`analysis.vr`、`category.vr`、`cohesive.vr`、`cubical.vr`、`day_convolution.vr`、`diakrisis_primitive.vr`、`dual_absolute_layer.vr`、`epistemic.vr`、`fibration.vr`、`giry.vr`、`graph.vr`、`hott.vr`、`infinity_category.vr`、`infinity_topos.vr`、`kan_extension.vr`、`logic.vr`、`meta_cls.vr`、`model_category.vr`、`open_question.vr`、`operad.vr`、`quantum_logic.vr`、`sdg.vr`、`simplicial.vr`、`stack_model.vr`、`syn_mod_axioms.vr`、`topology.vr`、`rich_s/conditions`、`s_definable/class_s_s` | **partial** | [core-tests/math](https://github.com/verum-lang/verum/tree/main/core-tests/math) 中的纯数学、∞-拓扑斯与范畴论套件，涵盖代数/拓扑/分析结构、HoTT/立方路径、凝聚模态、Kan 扩张、Day 卷积、量子逻辑密度矩阵、单纯/模型/∞-范畴/∞-拓扑斯协议、Giry σ-代数、合成微分几何以及认识论/Diakrisis/MSFS 载体见证 |
| `frameworks/*`（`arnold_catastrophe`、`baez_dolan`、`connes_reconstruction`、`diakrisis`、`lurie_htt`、`msfs/{baseline, key_symbols, self_containment, strcat}`、`owl2_fs/{mod, count, types}`、`petz_classification`、`registry`、`schreiber_dcct`） | **partial** | [core-tests/math/frameworks](https://github.com/verum-lang/verum/tree/main/core-tests/math/frameworks) 中的框架公理载体套件，涵盖突变分类、认识论标签、OWL 2 FS 类属与计数、规范框架注册表唯一性以及范畴/几何见证协议 |

## 层级概览 {#layer-overview}

`core/math/` 中的扁平子模块均为单个 `.vr` 文件（名称后不带 `/`）；仅 `frameworks/`、`foundations/`、`rich_s/` 和 `s_definable/` 是子目录。

```text
第 9 层  智能体、护栏与 RAG                 agent  guardrails  rag
第 8 层  状态空间模型与分布式               ssm  distributed (Ring 3)
第 7 层  神经网络                           nn
第 6 层  自动微分                           differentiable  autodiff
第 5 层  GPU / 加速器                       gpu
第 4 层  张量系统                           tensor
第 3 层  数值分析与向量随机数               calculus  random_vec (Ring 3)  （标量 PRNG：core.random.deterministic）
第 2 层  线性代数（BLAS 风格）              linalg
第 1 层  标量数学                           constants  elementary  hyperbolic  special
第 0 层  基础                               ieee754  ieee754_deterministic  integers  bits  checked  libm  big_uint
```

**纯数学：** `algebra`、`category`、`category_finite`、`accessible`、`concrete_accessible`、`topology`、`analysis`、`analysis_axioms`、`logic`、`hott`、`hott_theorems`、`cubical`、`simplicial`、`infinity_category`、`infinity_topos`、`kan_extension`、`fibration`、`model_category`、`operad`、`number_theory`、`number_theory_axioms`、`coding`、`graph`。

**∞-拓扑斯基础：** `quantum_logic`、`giry`、`epistemic`、`cohesive`、`day_convolution`、`sdg`。

**基础与框架包：** 子目录 `frameworks/`、`foundations/`、`rich_s/`、`s_definable/`，以及顶层 Diakrisis 与 MSFS 模块（`strata`、`stack_model`、`meta_cls`、`meta_cls_theorems`、`syn_mod`、`syn_mod_axioms`、`absolute_layer`、`dual_absolute_layer`、`dual_absolute_layer_theorems`、`diakrisis_primitive`、`open_question`）。

**其他：** `complex`、`bitvec`、`observational`、`examples`、`internal`、`bytecode`、`mlir`、`simple`、`advanced`、`tactics`。

---

## 第 0 层 — 基础 {#layer-0-foundation}

### `math.ieee754` {#math-ieee754}

分解函数返回带有三个公共字段的记录类型。当符号位为负时，`sign` 为 true。`exponent` 是无符号偏置指数域。`mantissa` 包含存储的小数位。相应的组合函数接受如下所示的记录类型。

| 格式 | 分解 | 记录类型 | 组合 |
| --- | --- | --- | --- |
| Binary64 | `f64_decompose(x: Float)` | `F64Bits { sign: Bool, exponent: UInt16, mantissa: UInt64 }` | `f64_compose(bits: F64Bits) -> Float` |
| Binary32 | `f32_decompose(x: Float32)` | `F32Bits { sign: Bool, exponent: UInt8, mantissa: UInt32 }` | `f32_compose(bits: F32Bits) -> Float32` |

```verum
mount core.math.ieee754.{F64Bits, f64_compose, f64_decompose};

fn main() {
    let bits = f64_decompose(-1.5);
    assert(bits.sign);
    assert_eq(bits.exponent, 1023);
    assert_eq(bits.mantissa, 0x8000000000000_u64);

    let one = F64Bits { sign: false, exponent: 1023, mantissa: 0 };
    assert_eq(f64_compose(one), 1.0);
}
```

`classify` 和 `classify_f32` 用于区分零、次正规数、正规数、无穷大和 NaN 值。该模块还提供相应的谓词，以及 `signbit` 和 `copysign`。对于 binary64，`next_up` 和 `next_down` 返回选定方向上相邻的可表示值。`ulp_distance` 计算可表示步数，将正负零视为相等，且当任一输入为 NaN 时返回 `UInt64.MAX`。

内联原语 `core.intrinsics.conversion.f64_from_bits` 将 `UInt64` 重新解释为 binary64。原生位转换与序列化的浮点常量会保留全部 64 位，包括 NaN 载荷（payload）。

解释器寄存器会保留所有有限值、无穷大和信令 NaN（signalling NaN）。对于安静 NaN（quiet NaN），符号位与低 48 位小数位始终保留。高三位载荷位（小数位 50 到 48）决定了哪些安静 NaN 能够精确容纳。当这三位为零时，正安静 NaN 可以容纳；当这三位的值为 0 到 6 时，负安静 NaN 可以容纳。对于其余两种情况，显式位转换或浮点常量加载会报告寄存器限制。算术结果、从脚本或外部调用导入的浮点数以及从紧致存储读取的浮点数，在 `f64_to_bits` 观察该值时可能已经将这三位清零。

### `math.ieee754_deterministic` {#math-ieee754deterministic}

该模块导出 `sqrt(x: Float) -> Float` 和 `sqrtf(x: Float32) -> Float32`。两者均保留零的符号。对于正无穷大它们返回正无穷大，对于非零负输入返回 NaN。解释器和原生代码均使用声明精度的平方根运算。

`hypot(x, y)` 和 `hypotf(x, y)` 计算二维向量的长度。如果任一分量为无穷大，即使另一分量为 NaN，结果也是正无穷大。两个零分量得到正零。

`cbrt(x)` 和 `cbrtf(x)` 计算实立方根。它们保留零和无穷大的符号，并接受有限负输入。

这四个函数对整数有效数进行运算，并向最接近的可表示结果舍入一次，遇到平局时选择偶数有效数。以 `f` 结尾的名称接受并返回 `Float32`，另外两个使用 `Float`（binary64）。

自然指数 `exp(x)` 计算 *e* 的 *x* 次幂。以 2 为底的指数 `exp2(x)` 计算 2 的 *x* 次幂。两者均使用 binary64。对应的 binary32 函数为 `expf(x)` 和 `exp2f(x)`。这四个函数对正负零均返回 1，对负无穷大返回 0，对正无穷大返回正无穷大。NaN 输入产生 NaN。

计算 *e* 的 *x* 次幂减 1 请使用 `expm1(x)`，binary32 请使用 `expm1f(x)`。这些函数在舍入前先减去 1，从而保留靠近零的小结果（如果先对指数结果舍入，可能会直接得到 1）。两者均保留零的符号。负无穷大映射到 −1，正无穷大映射到正无穷大，NaN 映射到 NaN。

该实现使用整数算术对结果进行边界限定。对于自然指数，它首先将减去 ln(2) 的倍数后的余数包裹在区间内。随后逐步提高精度，直到两个端点舍入到相同的值（包括次正规数结果）。如果在端点一致之前精度预算耗尽，该操作会触发 panic。

其余的三角函数（`sin`、`cos`、`tan`、`asin`、`acos`、`atan`、`atan2`）、双曲函数（`sinh`、`cosh`、`tanh`）、对数函数（`ln`、`log2`、`log10`、`ln1p`）和幂函数（`pow`），以及它们对应的 binary32 `*f` 版本，同样在 `core/math/ieee754_deterministic.vr` 中以纯 Verum 实现，使用仅构建于已注册的 `sqrt_f64`/`sqrt_f32` 和 `f{32,64}_{to,from}_bits` 内建函数之上的自适应定点区间包围算法。对于不要求严格逐位精确舍入的更快速通用超越函数，请参见 `core.math.libm` 或 `core.math.elementary`。

### `math.integers` {#math-integers}

```verum
public type DivMode is Truncate | Floor | Ceiling | Euclidean;

div_floor(a, b)         div_ceiling(a, b)
div_euclidean(a, b)     mod_euclidean(a, b)   mod_floor(a, b)
div(a, b, mode: DivMode)                      divmod(a, b) -> (q, r)

gcd(a, b) -> Int        gcd_binary(a, b) -> Int      lcm(a, b) -> Int
gcd_extended(a, b) -> (gcd, x, y)                  // ax + by = gcd
mod_inverse(a, m) -> Maybe<Int>
pow_mod(base, exp, m) -> Int                       // core.math.number_theory 提供 mod_pow
```

`gcd`、`gcd_binary` 和 `lcm` 返回非负有符号整数。如果结果超过 `Int.MAX`，它们会触发 panic。带检查的形式 `try_gcd` 和 `try_lcm` 返回 `Maybe<Int>`。例如，`try_gcd(Int.MIN, -12)` 返回 `Some(4)`，而 `lcm(0, Int.MIN)` 返回 0。

`gcd_magnitude(a, b)` 将精确除数作为 `UInt64` 返回。它也可以通过 `core.math.number_theory.gcd` 使用。对于 `(Int.MIN, 0)`，除数为 9223372036854775808。若要计算结果为 `UInt64` 的最小公倍数，请使用 `try_lcm_magnitude(a, b)`。当乘积超过 `UInt64.MAX` 时，它返回 `None`。

`core.math.number_theory.prime_factors` 对绝对值进行因数分解，并按重数重复每个质数。对于 `Int.MIN`，它返回 63 个 2。`IntFraction.try_new(p, q)` 在测试有符号范围之前先约分两个分量。对于零分母或约分后无法在 `Int` 范围内保持正分母且两分量均在 `Int` 内的分数，它返回 `None`。

### `math.bits` {#math-bits}

```verum
clz(x) / clz32(x)              ctz(x) / ctz32(x)
popcnt(x) / popcnt32(x)
ffs(x) / ffs32(x)              fls(x) / fls32(x)
highest_bit(x) / lowest_bit(x)
rotl(x, n) / rotr(x, n)        rotl32 / rotr32
bswap(x) / bswap32 / bswap16
bitreverse(x)
```

### `math.checked` {#math-checked}

溢出安全的算术包装器（基于内联原语的薄封装，但使用精化类型来记录不变量）。

### `math.big_uint` {#math-biguint}

任意精度无符号整数（`BigUint`），以规范化的小端序 `List<UInt32>` 肢（limb）数组存储，且不含尾随零肢（`BigUint.zero()` 具有零个肢）。专为固定 64 位整数不足以胜任的公钥 RSA/DH 验证和模算术场景而设计。

| 条目 | 签名 | 语义 |
| --- | --- | --- |
| `BigUint.zero` / `BigUint.one` | `fn() -> BigUint` | 加法单位元与乘法单位元 |
| `BigUint.from_u64` | `fn(n: UInt64) -> BigUint` | 从 64 位无符号整数构造 |
| `BigUint.from_bytes_be` | `fn(bytes: &[Byte]) -> BigUint` | 解码大端序线缆字节（剥离前导零字节） |
| `BigUint.to_bytes_be` | `fn(&self, target_len: Int) -> Maybe<List<Byte>>` | 编码为大端序字节并在左侧补零至 `target_len`；若为负数或长度不足以容纳 `bit_len()` 则返回 `Maybe.None` |
| `BigUint.is_zero` | `fn(&self) -> Bool` | 当且仅当 `self` 不含任何肢时为 `true` |
| `BigUint.bit_len` | `fn(&self) -> Int` | 最高置位比特的位置（零值返回 `0`） |
| `BigUint.cmp` / `BigUint.equals` | `fn(&self, other: &BigUint) -> Int` / `-> Bool` | 三路比较（`-1`、`0`、`+1`）与值相等性判断 |
| `add` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | 精确无符号加法 |
| `sub_checked` | `fn(a: &BigUint, b: &BigUint) -> Maybe<BigUint>` | 下溢时（`a < b`）返回 `Maybe.None` |
| `mul` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | 教科书式 `O(n · m)` 肢乘法 |
| `rem` | `fn(a: &BigUint, m: &BigUint) -> BigUint` | 规范化 `2^32` 进制长除法（Algorithm D）；若 `m.is_zero()` 则返回 `BigUint.zero()` |
| `shl` | `fn(a: &BigUint, n: Int) -> BigUint` | 逻辑左移 `n` 位 |
| `modexp` | `fn(base: &BigUint, exp: &BigUint, modulus: &BigUint) -> BigUint` | 从右到左的二进制平方-乘模幂运算，每一步对 `modulus` 取模 |

```verum
mount core.math.big_uint.{BigUint, modexp};

fn rsa_public_step() {
    let base = BigUint.from_u64(42_u64);
    let exp = BigUint.from_u64(17_u64);
    let modulus = BigUint.from_u64(3233_u64);
    let cipher = modexp(&base, &exp, &modulus);
    assert(cipher.equals(&BigUint.from_u64(2557_u64)));
}
```

:::caution{title="并非恒定时间实现"}
`core.math.big_uint` 执行可变时间的教科书乘法和依赖分支的模幂运算。它适用于公钥验证和公开指数，不适用于涉及敏感指数的私钥签名或解密。
:::

### `math.libm` {#math-libm}

纯 Verum 标量数学库（`sin`、`cos`、`exp`、`log`、`pow` 等），完全基于上述位级原语实现，无 C 语言库依赖。`core.math.libm.atan` 和 `atan2` 在 `|x| = 1` 附近采用较短的多项式级数；如需范围缩减的 `atan`/`atan2` 请优先使用 `core.math.elementary`，如需正确舍入的结果请使用 `core.math.ieee754_deterministic`。

---

## 第 1 层 — 标量数学 {#layer-1-scalar-math}

### 复数乘法 {#complex-multiplication}

当分量实现 `Copy` 且加法、减法和乘法各自返回 `T` 时，`core.math.complex.Complex<T>` 支持 `left * right`。例如，`Complex<Int>.new(2, 3) * Complex<Int>.new(4, 5)` 等于 `Complex<Int>.new(-7, 22)`。

对于实现 `Clone` 的分量，`left.product(&right)` 借用两个操作数并对其克隆后的分量相乘。如果分量类型可以从克隆的接收者借用，请保持操作数存活。`left.scale(&factor)` 将两个分量同时乘以类型为 `T` 的借用标量。

:::note{title="标量数学行为与精度"}

记录在案的 `core.math.elementary` 对照测试使用非零输入，以区分选定函数与默认值结果：

```
sin(1)      0.8414709848078965      cos(1)     0.5403023058681397
exp(1)      2.71828182442294        log(e)     0.9999999998112601
sqrt(2)     1.4142135623730951      exp2(3)    8
log2(8)     2.9999999999999996      log10(1e3) 3
pow(2,0.5)  1.4142135623730951      hypot(3,4) 5
log1p(1)    0.6931471805599453      expm1(1)   1.7182818244229399
```

每一个结果都是正确的数值。其余偏差属于常规精度差异，而非调用错了被调用函数：`exp`、`expm1` 和 `log` 大约精确到九位有效数字，这是该技术栈的纯 Verum 实现特性，而非平台 libm。

`atan` 使用范围缩减（range reduction）来保持其 `(−π/2, π/2)` 值域，并避免短泰勒级数在 `|x| = 1` 附近收敛缓慢的问题。记录在案的对比结果如下：

```text
input   elementary atan       reference
-2.0    -1.1071487177940904    -1.1071487177940906
 0.999   0.7848979134744296     0.784897913314115
 1.0     0.785398163562613      0.7853981633974483
 1.001   0.785897913320462      0.7858979134807815
```

在 `[−40, 40]` 上记录的最大误差为 `1.65e-10`；这是有界数值对照结果，并不代表对所有浮点输入的保证。`atan2` 使用相同的实现。

**三种 `atan` 实现。** `core.math.elementary.atan` / `atan2` 使用范围缩减，精度约 `1.65e-10`（`atan(1.0) ≈ 0.7853981636`）；`core.math.libm.atan` / `atan2` 在 `|x| = 1` 附近求值截断的泰勒级数（`atan(1.0) ≈ 0.7543`）；而 `core.math.ieee754_deterministic.atan` / `atan2` 使用自适应定点包围区间给出正确舍入的 binary64 结果（`atan(1.0) = 0.7853981633974483`）。裸的 `mount core.math.*` 会解析到 `core.math.elementary`；在需要严格舍入时请显式指定模块名。

`core.math.elementary.asin` 和 `acos` 接受 `[−1, 1]` 内的值并返回弧度。在 `0.5` 处的结果在浮点精度内为 π/6 和 π/3。在接近 `1` 时，`acos` 直接计算小角度。对于范围未知的输入，`asin_safe` 和 `acos_safe` 在遇到 NaN 或区间外的值时返回 `None`。
:::

### `math.constants` {#math-constants}

面向数学域的基础 binary64/binary32 常量与精化类型别名：

| 符号 | 定义 / 值 | 定义域或作用 |
| --- | --- | --- |
| `PI`、`TAU`、`E`、`PHI` | `Float` 常量 | 圆周率、自然底数与黄金比例常量（另有 `SQRT2`、`SQRT3`、`SQRT5`、`FRAC_1_SQRT2`、`FRAC_1_SQRT_PI`、`FRAC_2_SQRT_PI`、`LN2`、`LN10`、`LOG2_E`、`LOG10_E`、`LOG2_10`、`LOG10_2`、`FRAC_PI_2`..`FRAC_PI_8`、`FRAC_1_PI`、`FRAC_2_PI`） |
| `EPSILON`、`INFINITY`、`NEG_INFINITY`、`NAN`、`MAX_FLOAT`、`MIN_POSITIVE`、`MIN_SUBNORMAL` | `Float` IEEE 754 常量 | Binary64 特殊值与极值（另有 `Float32` 对应的 `EPSILON_F32`、`MAX_F32`、`MIN_POSITIVE_F32`） |
| `NonNegative` | `type NonNegative is Float{>= 0.0};` | `[0, ∞)` |
| `Positive` | `type Positive is Float{> 0.0};` | `(0, ∞)` |
| `UnitInterval` | `type UnitInterval is Float{it >= 0.0 && it <= 1.0};` | `[0, 1]` |
| `MathProbability` / `Probability` | `type MathProbability is Float{it > 0.0 && it < 1.0};` | 开区间 `(0, 1)`（`Probability` 是 `MathProbability` 的别名） |
| `ClosedProbability` | `type ClosedProbability is Float{it >= 0.0 && it <= 1.0};` | 闭区间 `[0, 1]` |
| `Angle` | `type Angle is Float{it >= -PI && it < PI};` | 主值角 `[-π, π)`（弧度） |
| `PositiveAngle` | `type PositiveAngle is Float{it >= 0.0 && it < TAU};` | 非负角 `[0, 2π)`（弧度） |
| `Correlation` | `type Correlation is Float{it >= -1.0 && it <= 1.0};` | 相关系数 `[-1, 1]` |
| `NatInt`、`PosInt`、`Dim` | `Int{>= 0}`、`Int{> 0}`、`USize{> 0}` | 非负整数、正整数与正矩阵维度 |

### `math.elementary` {#math-elementary}

```verum
// 三角函数
sin(x) / cos(x) / tan(x)               asin(x) / acos(x) / atan(x) / atan2(y, x)
sincos(x) -> (Float, Float)

// 指数与对数
exp(x) / exp2(x) / expm1(x)            log(x) / log2(x) / log10(x) / log1p(x)

// 幂与根
pow(x, y) / powi(x, n: Int)            sqrt(x) / cbrt(x) / hypot(x, y)

// 取整
floor / ceil / round / rint / trunc / fract

// 最小值 / 最大值 / 钳位
min(a, b) / max(a, b) / clamp(x, lo, hi)
abs(x) / signum(x)

// 融合运算
fma(a, b, c)                            // 单次舍入的 (a*b + c)
lerp(a, b, t)                            // 线性插值
inverse_lerp(a, b, x) -> Float           // x 在 [a, b] 中的相对位置
remap(x, lo1, hi1, lo2, hi2) -> Float    // 将 x 从 [lo1, hi1] 重映射到 [lo2, hi2]
smoothstep(edge0, edge1, x) / smootherstep(edge0, edge1, x)

// 安全变体 —— 返回 Maybe<T>
sqrt_safe(x) / log_safe(x) / asin_safe(x) / acos_safe(x)
```

### `math.hyperbolic` {#math-hyperbolic}

```verum
sinh / cosh / tanh                     asinh / acosh / atanh
```

基于 `core.math.elementary`（`exp`、`log`、`sqrt`）构建的纯 Verum 双曲函数与反双曲函数。

### `math.special` {#math-special}

```verum
gamma(x) / lgamma(x) / digamma(x)
beta(x, y) / lbeta(x, y)
erf(x) / erfc(x) / erfinv(x)
```

基于 `core.math.elementary` 构建的纯 Verum 特殊函数（Lanczos / Stirling 近似与级数展开）。

---

## 第 2 层 — 线性代数 {#layer-2-linear-algebra}

### `math.linalg` {#math-linalg}

`Matrix.from_data(data, rows, cols)` 接受一个行主序列表。两个维度均必须为非负数，它们的乘积必须能放入 `Int`，并且列表必须包含相应数量的元素。空列表可以表示零行或零列的矩阵。`get(row, col)` 和 `set(row, col, value)` 要求两个坐标各自都在其轴范围内。越界坐标会触发 panic。

`transpose()` 交换行数和列数，包括当其中之一为零的情况。在 `m` 行 `k` 列矩阵与 `k` 行 `n` 列矩阵上执行 `matmul()` 会按行主序返回一个 `m` 行 `n` 列矩阵。当 `k` 为零时，每个输出元素都为加法单位元。`matvec()` 对每个输出行遵循相同规则。

`Vector.get(i)` 和 `Matrix.get(row, col)` 按值返回元素。两者在索引越界时均会触发 panic。它们的 `@noescape &self` 接收者将容器的共享借用限制在本次调用期间。返回元素中存储的任何引用都保留其原有生命周期。

`Vector.get_ref(i)` 和 `Matrix.get_ref(row, col)` 返回指向所存储元素的共享引用。两者均会检查每个索引，包括其下界。使用这些访问器通过其所有者检查仿射（affine）元素。对于可复制的元素，当索引在边界内时 `Vector.get_or(i, default)` 返回该元素，否则返回所提供的默认值。

对任一容器调用 `clone()` 都要求 `T: Clone`，并会调用元素的克隆实现。`Vector.swap(&mut other)` 交换等长向量的底层列表。`Matrix.swap_rows(i, j)` 原地交换两行。这两种交换操作也支持没有克隆实现的元素。

`gemv` 接受 `Transpose.NoTrans`、`Transpose.Trans` 和 `Transpose.ConjTrans`。对于具有 `m` 行 `n` 列的矩阵，转置乘法读取 `m` 个输入元素并更新 `n` 个输出元素。形状不匹配会触发 panic。

`gemm` 计算 `C = α op(A) op(B) + β C`。两个转置标志独立选择原矩阵、其转置或其共轭转置。内维度必须一致，且 `C` 必须具有相应的行数和列数。当内维度为空时，该操作将 `C` 乘以 `β`。

`trsm` 用左乘方程 `op(A) X = α B` 或右乘方程 `X op(A) = α B` 的解覆盖 `B`。三角标志描述转置前所存储的方阵 `A`。`DiagonalType.Unit` 将其对角线视为全 1。

`syrk` 用 `α A Aᵀ + β C` 或 `α Aᵀ A + β C` 更新方阵输出中选定的三角部分。另一侧三角部分保留其原始元素。即使调用方传入 `Transpose.ConjTrans`，该对称乘积仍使用普通转置。

```verum
let a = Matrix.from_data([1.0, 2.0, 3.0, 4.0], 2, 2);
let mut c = Matrix.from_data([1.0, 2.0, 77.0, 4.0], 2, 2);
syrk(TriangularType.Upper, Transpose.NoTrans, 1.0, &a, 2.0, &mut c);
assert(c.get(0, 0) == 7.0 && c.get(0, 1) == 15.0);
assert(c.get(1, 0) == 77.0 && c.get(1, 1) == 33.0);
```

`Vector<T>` 和 `Matrix<T>` 具有运行时维度。`StaticVector<T, N>` 和 `StaticMatrix<T, M, N>` 将其正维度作为 `meta USize` 参数携带。`StaticMatrix.from_rows` 接受恰好 `M` 行、每行 `N` 个元素。调用 `into_rows()` 会消耗该矩阵并按原始顺序返回各行。VBC（Verum 字节码）解释器支持提取这些固定行。对于提取并索引这些行的程序，在跨越控制流证明返回数组的存储归属时，原生编译可能会停止。

```verum
let wide: StaticMatrix<Int, 2, 3> = StaticMatrix.from_rows([[1, 2, 3], [4, 5, 6]]);
let rows = wide.into_rows();
assert(rows[1][0] == 4);
```

```verum
// Level 1（向量运算）
dot(a, b) -> T                          nrm2(a) -> R           asum(a) -> R
iamax(a) -> Int                          // 最大 |元素| 的索引
scal(alpha, a)                            axpy(alpha, x, y)      // y := αx + y
copy(src, dst)                            swap(a, b)
rotg(a, b) -> (r, z, c, s)               rot(x, y, c, s)

// Level 2（矩阵-向量）
gemv(trans, alpha, A, x, beta, y)        // y := α op(A) x + β y
trsv(uplo, trans, diag, A, x)            // 三角求解
ger(alpha, x, y, A)                       // A := α x yᵀ + A
syr(alpha, x, A)                           // 对称秩-1 更新

// Level 3（矩阵-矩阵）
gemm(trans_a, trans_b, alpha, A, B, beta, C)
trsm(side, uplo, trans_a, diag, alpha, A, B)
syrk(uplo, trans, alpha, A, beta, C)

// 分解
lu(A) -> LUDecomposition<T>
qr(A) -> QRDecomposition<T>
cholesky(A) -> Maybe<CholeskyDecomposition<T>>
svd(A) -> SVDDecomposition<T>

// 求解器
determinant(A) -> T
inverse(A) -> Maybe<Matrix<T>>
solve(A, b) -> Maybe<Vector<T>>           // Ax = b
```

`lu<T, R>(&a)` 在每一列中按幅值选择主元。`T` 是矩阵元素类型，`R` 是其范数返回的实数类型。对于连续的右侧向量，请对同一方阵因子使用 `lu_solve`。上三角因子对角线上的精确零值会导致 `lu_solve` 触发 panic。对于奇异方阵，`solve<T, R>` 返回 `Maybe.None`。`inverse<T, R>` 通过一次 LU 分解求解逆矩阵的每一列，对于奇异矩阵同样返回 `Maybe.None`。

```verum
let a = Matrix.from_data([0.0, 3.0, 2.0, 4.0], 2, 2);
let b = Vector.from_list([-3.0, 4.0]);
let factors = lu<Float, Float>(&a);
let x = lu_solve<Float>(&factors, &b);
assert(x.get(0) == 4.0 && x.get(1) == -1.0);
```

`cholesky(&a)` 使用下三角部分分解对称正定方阵。遇到非正主元时返回 `Maybe.None`。将因子传递给 `cholesky_solve` 即可使用同一矩阵求解另一个方程组。

对于行数不少于列数的实矩阵，`qr_solve` 使用其 Householder QR 分解求解最小二乘问题。当列满秩时，残差与输入的各列正交。如果三角因子的某对角元幅值不超过机器 epsilon，`qr_solve` 会将对应的解分量设为零。

对于具有 `m` 行 `n` 列的有限实矩阵，`svd(&a).into_factors()` 返回 `(u, values, vt)`。记 `k = min(m, n)`，`u` 具有 `k` 个正交规范列，`values` 按降序包含 `k` 个非负奇异值，`vt` 是完整的 `n` 行 `n` 列转置右因子。将 `u`、`values` 构成的对角阵以及 `vt` 的前 `k` 行相乘即可重构 `a`。

```verum
let a = Matrix.from_data([1.0, 2.0, 2.0, 1.0], 2, 2);
let (_, values, _) = svd<Float>(&a).into_factors();
assert((values.get(0) - 3.0).abs() < 1e-12);
assert((values.get(1) - 1.0).abs() < 1e-12);
assert((cond<Float>(&a) - 3.0).abs() < 1e-12);
```

`try_cond(&a)` 返回最大奇异值与最小奇异值之比的 `Maybe.Some`。空谱或最小奇异值为零会产生 `Maybe.None`。`cond(&a)` 在空谱上触发 panic。对于奇异矩阵，它在标量类型中执行 1 除以 0。`Float` 和 `Float32` 会返回正无穷大。`rank(&a, tol)` 统计严格大于非负绝对容差的奇异值个数。`null_space(&a, tol)` 的各列构成对应右零空间的一组正交规范基。

对于有限对称方阵，`eigh(&a).into_eigenpairs()` 返回按降序排列的特征值，以及一个以对应特征向量为列的矩阵。非对称输入会触发断言。`into_eigenvalues()` 消耗同一分解，仅以 `List<T>` 形式返回其特征值。

对于有限实方阵，`schur(&a).into_factors()` 返回 `(t, z)`。`z` 的正交列满足 `a z = z t`。`t` 的对角线包含实一阶块（1×1）以及对应共轭复特征值对的二阶块（2×2）。`eig(&a).into_parts()` 按分块顺序返回实部和虚部的平行向量。每对共轭特征值会先列出其正虚部。如果 Schur 迭代达到迭代上限，则会触发 panic。

```verum
let a = Matrix.from_data([0.0, -2.0, 2.0, 0.0], 2, 2);
let (real, imaginary) = eig<Float>(&a).into_parts();
assert(real.get(0) == 0.0 && real.get(1) == 0.0);
assert(imaginary.get(0) == 2.0 && imaginary.get(1) == -2.0);
```

`power_iteration(&a, max_iter, tol)` 从归一化的全 1 向量开始。当 `a v − λ v` 的欧几里得范数不超过 `tol` 或迭代预算耗尽时停止。`inverse_iteration(&a, sigma, max_iter, tol)` 复用 `a − sigma I` 的分解。仅符号不同的连续单位向量代表同一方向。奇异的移位求解会触发 panic。

---

## 第 3 层 — 数值分析与随机数 {#layer-3-numerical-analysis-random}

### `math.calculus` {#math-calculus}

```verum
// 微分
diff_forward(f, x, h) -> Float               // O(h)
diff_backward(f, x, h) -> Float              // O(h)
diff_central(f, x, h) -> Float               // O(h²)
diff2_central(f, x, h) -> Float              // 二阶导数，O(h²)
diff_central_5pt(f, x, h) -> Float           // 五点模板，O(h⁴)
optimal_h(x) -> Float                        // cbrt(EPSILON) * max(|x|, 1.0)
derivative(f, x) -> Float                    // 使用 optimal_h 的中心差分
richardson(f, x, h, order: USize) -> Float   // order 取值 1..=10
gradient(f, &x, h) -> Vector<Float>
jacobian(f, &x, h) -> Matrix<Float>
hessian(f, &x, h) -> Matrix<Float>

// 积分
trapezoid(f, a, b, n: USize) -> Float
simpson(f, a, b, n: USize) -> Float          // 要求正偶数 n
simpson38(f, a, b, n: USize) -> Float        // 要求能被 3 整除的正整数 n
romberg(f, a, b, max_iter: USize, tol: Float) -> Float
gauss_legendre(f, a, b, n: USize) -> Float   // 2 点、3 点或 5 点（默认 5 点）
adaptive_simpson(f, a, b, tol: Float, max_depth: USize) -> Float

// 常微分方程 (ODE) 求解器 —— 方程组 dy/dt = f(t, y)
type ODESystem is fn(Float, &Vector<Float>) -> Vector<Float>;
type ODESolution is List<(Float, Vector<Float>)>;

euler(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
heun(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
midpoint(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk4(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk45(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, tol: Float) -> ODESolution

// 求根
type RootResult is
    | Found(Float)
    | NoConvergence(Float);                  // 携带最后一次近似值

bisection(f, a, b, tol, max_iter: USize) -> RootResult
newton_raphson(f, df, x0, tol, max_iter: USize) -> RootResult   // 显式导数 df
newton(f, x0, tol, max_iter: USize) -> RootResult               // 无导数（中心差分）
secant(f, x0, x1, tol, max_iter: USize) -> RootResult
brent(f, a, b, tol, max_iter: USize) -> RootResult

// 优化
type OptimResult is {
    x:          Vector<Float>,
    f_val:      Float,
    converged:  Bool,
    iterations: USize,
};

gradient_descent(f, grad_f, x0, alpha, tol, max_iter: USize) -> OptimResult
gradient_descent_bt(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
newton_optimize(f, grad_f, hess_f, x0, tol, max_iter: USize) -> OptimResult
bfgs(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
```

请注意 `newton` 与 `newton_raphson` 的区别：`newton` 是无导数方法，使用 `optimal_h(x)` 通过中心差分近似 `f'(x)`；而 `newton_raphson` 接收解析导数 `df`。所有求根器均返回 `RootResult`（`Found(x)` 或 `NoConvergence(last)`），所有优化器均返回 `OptimResult`（包含最终点 `x`、目标函数值 `f_val`、收敛标志 `converged` 与迭代次数 `iterations`）。

### 随机采样（`core.random.deterministic`） {#mathrandom}

确定性伪随机数生成器以及标量/列表分布位于 `core.random.deterministic`（Ring 1.5）。返回或借用 `core.math.linalg.Vector<Float>` 的向量值采样器则单独位于 `core.math.random_vec`（Ring 3，详见下文）。

```verum
type RandomKey is { high: UInt64, low: UInt64 };

// 原始生成器 —— 仅输出位流，无其他功能。
type XorShift128 is { ... };          type PCG is { ... };
XorShift128.new(seed: UInt64) -> XorShift128
PCG.new(seed: UInt64, stream: UInt64) -> PCG   // 两个字：seed 与 stream

gen.next_u64() -> UInt64      gen.next_bounded(bound) -> UInt64
gen.next_f64() -> Float       gen.next_f32() -> Float32
gen.next_bool() -> Bool

// 采样 —— `Rng` 是持有密钥（key）的记录类型，并拥有有状态分布方法。
// 上述原始生成器不具备这些方法。
type Rng is { key: RandomKey };
Rng.new(seed: UInt64) -> Rng            Rng.from_key(key) -> Rng

rng.uniform_01() -> Float                // [0.0, 1.0)
rng.uniform(low, high) -> Float
rng.normal_01() -> Float
rng.normal(mean, std) -> Float
rng.exponential(rate) -> Float
rng.bernoulli(p) -> Bool
rng.uniform_int(bound) -> UInt64
rng.next_key() -> RandomKey
rng.permutation(n) -> List<USize>
rng.shuffle(&mut xs)
```

```verum
mount core.random.deterministic.{Rng};
mount core.collections.{List};

fn main() {
    let mut r = Rng.new(7);
    let a = r.uniform_01();
    let b = r.uniform_01();
    print(f"advances={a != b} in_range={a >= 0.0 && a < 1.0}");

    let mut xs: List<Int> = List.from([1, 2, 3, 4, 5, 6, 7, 8]);
    r.shuffle(&mut xs);
    let mut sum = 0;
    for i in 0..8 { sum = sum + xs[i]; }
    print(f"shuffle len={xs.len()} sum={sum}");
}
```

```text
advances=true in_range=true
shuffle len=8 sum=36
```

:::note{title="core.random.deterministic 中接受密钥的标量与列表采样器"}
`Rng` 是围绕 `RandomKey`（`{ high: UInt64, low: UInt64 }`）的有状态包装器，而 `XorShift128` 和 `PCG` 等原始生成器是独立的类型。`core.random.deterministic` 中接受密钥的无状态自由函数包括 `uniform_01`、`uniform`、`uniform_int`、`uniform_int_range`、`normal_01`、`normal`、`truncated_normal`、`exponential`、`bernoulli`、`bernoulli_vec`（返回 `List<Bool>`）、`geometric`、`poisson`、`gamma_sample`、`beta_sample`、`chi_squared`、`student_t`、`cauchy`、`permutation`、`shuffle_vec`、`choice`、`choice_with_replacement` 与 `choice_without_replacement`。

`Vector<Float>` 采样器 —— 包括 `categorical`、`categorical_logits`、`multinomial` 与 `*_vec` 向量生成器 —— 位于 `core.math.random_vec`，而非 `core.random.deterministic`。
:::

### 向量采样器（`core.math.random_vec`，Ring 3） {#vector-samplers-core-math-randomvec-ring-3}

`core.math.random_vec` 桥接了 `core.random.deterministic.RandomKey`（Ring 1.5）与 `core.math.linalg.Vector<Float>`（Ring 2），因此它被置于 **Ring 3（`runtime`）** 中以保持严格向下的环依赖关系。每个函数都会通过 `key.split_n(...)` 将传入的 `RandomKey` 拆分为互不相关的逐元素子密钥。

| 函数 | 签名 | 语义 |
| --- | --- | --- |
| `uniform_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | 在 `[0.0, 1.0)` 内采样 `n` 个独立值 |
| `uniform_range_vec` | `fn(key: RandomKey, n: USize, low: Float, high: Float) -> Vector<Float>` | 在 `[low, high)` 内采样 `n` 个独立值 |
| `normal_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | 采样 `n` 个标准正态分布值 `N(0, 1)` |
| `normal_vec_params` | `fn(key: RandomKey, n: USize, mean: Float, std: Float) -> Vector<Float>` | 采样 `n` 个正态分布值 `N(mean, std²)` |
| `exponential_vec` | `fn(key: RandomKey, n: USize, rate: Float) -> Vector<Float>` | 以速率 `rate` 采样 `n` 个指数分布值 |
| `categorical` | `fn(key: RandomKey, probs: &Vector<Float>) -> USize` | 根据归一化概率在 `0..probs.len()` 中采样一个类别索引 |
| `categorical_logits` | `fn(key: RandomKey, logits: &Vector<Float>) -> USize` | 从未归一化的对数概率进行数值稳定的 Gumbel-max 采样 |
| `multinomial` | `fn(key: RandomKey, probs: &Vector<Float>, n: USize) -> Vector<Float>` | 进行 `n` 次独立类别采样并返回各类别的计数 |

---

## 第 4 层 — 张量系统 {#layer-4-tensor-system}

`DynTensor<T>` 具有在运行时确定的元素类型和形状。`Tensor<T>` 和 `RuntimeShapedTensor<T>` 是同一类型的别名。`DynTensor<USize>` 可以承载索引，`DynTensor<Bool>` 可以承载逐元素比较产生的谓词。将该掩码传递给 `where_tensor(&mask, &x, &y)`，即可在每个真值位置选择 `x` 的元素，在每个假值位置选择 `y` 的元素。三个张量必须具有相同的形状和设备。结果保留 `x` 的形状和元素类型。在 CPU 上，`ge(&scores, &zero)` 包含等于零的分数。对于分数 `[-1, 3, 0, -2]`，掩码从 `x` 中选择第二个和第三个值，从 `y` 中选择第一个和第四个值。每个操作数各自使用其自身的步长（stride）。

无论元素类型如何，形状查询都使用相同的接口。`rank()` 和 `ndim()` 返回轴数。`dim(axis)` 读取单个轴的长度，并要求 `axis < rank()`。算术函数各自声明其类型约束。例如，`tensor_sqrt` 要求元素类型满足 `RealField`。

```verum
mount core.math.tensor.{DynTensor, Tensor, RuntimeShapedTensor, tensor_sqrt};
mount core.math.algebra.RealField;

fn index_rank(indices: &DynTensor<USize>) -> USize { indices.rank() }
fn mask_rank(mask: &Tensor<Bool>) -> USize { mask.ndim() }
fn first_dimension<T>(values: &RuntimeShapedTensor<T>) -> USize { values.dim(0) }
fn numeric_root<T: RealField>(values: &DynTensor<T>) -> DynTensor<T> { tensor_sqrt(values) }
```

编译器允许对索引张量进行秩查询。对该张量应用 `tensor_sqrt` 则会在调用处产生约束错误。这一区分同样适用于对元素类型泛型的函数。

`core.math.tensor.Device.from_device_id(id)` 将注册表标识符转换为 `Maybe<Device>`。CPU 标识符产生 `Maybe.Some(Device.CPU)`。带索引的 GPU 保留其索引。TPU 标识符产生 `Maybe.None`。`Device.current()` 从提供的 `ComputeDevice` 读取该放置位置。两个 CPU 放置位置比较相等。两个 GPU 放置位置在其设备索引匹配时比较相等。CPU 放置位置与 GPU 放置位置比较不相等。`core.math.simple.device()` 读取注册表的默认放置位置。如果选定的标识符无法表示，两者都会报告不支持的放置位置。

`core.math.simple` 的构造函数 `zeros`、`ones`、`full`、`arange`、`linspace`、`eye` 和 `tensor` 需要调用方的 `ComputeDevice`。`layer_norm(shape)` 使用同一上下文创建缩放和偏置张量。`rms_norm(width)` 使用它创建缩放张量。采样函数 `rand` 和 `randn` 以及层构造函数 `linear` 和 `linear_no_bias` 同时需要 `Random` 和 `ComputeDevice`。调用方可以在其签名中声明这些上下文，或在调用前通过 `provide` 提供它们。例如，以下声明可通过类型检查。

```verum
mount core.context.random.Random;
mount core.math.gpu.ComputeDevice;
mount core.math.simple.{SimpleTensor, full, randn};

fn constant(shape: &[USize]) -> SimpleTensor using [ComputeDevice] { full(shape, 4.5) }
fn normal(shape: &[USize]) -> SimpleTensor using [Random, ComputeDevice] { randn(shape) }
```

`core.math.simple.reshape` 接受带符号的轴长度。单个 `-1` 请求能够保持输入元素总数不变的唯一长度。对于 24 个元素，`[2, -1, 3]` 解析为 `[2, 4, 3]`。空形状描述单个标量。对于空张量，`[3, -1]` 解析为 `[3, 0]`，而 `[0, -1]` 会使推断的轴产生歧义。形状计算会拒绝多个推断轴、其他负长度、乘积超过 `USize` 上限以及元素总数发生变化的情况。

填充后的张量使用调用方的 `ComputeDevice` 所选定的 CPU 存储。`full<Float>` 存储 64 位值，`full<Float32>` 存储 32 位值。`zeros_like`、`ones_like` 和 `full_like` 在输入张量所在的设备上按其形状分配内存。空形状包含一个标量。长度为零的轴使张量为空，并保留其他轴的长度。CPU 存储最多支持八个轴。在 GPU 上执行填充的请求会在分配前失败。

```verum
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.{DynTensor, full};

fn make_sheet() -> DynTensor<Float> using [ComputeDevice] {
    let mut t = full<Float>(&[2, 3], 7.25);
    t.set(&[1, 2], -3.5);
    t
}
```

使用 CPU 提供程序时，`make_sheet().get(&[1, 2])` 读取到 `-3.5`，而其余五个坐标保持 `7.25`。CPU 工厂函数 `eye`、`arange` 和 `linspace` 会暴露其所计算存储的形状和元素类型。例如，`eye(2)` 的形状为 `[2, 2]`，对角线元素为 1。

`core.math.tensor.mm` 将两个二阶张量相乘。例如，`[[1, -2, 3], [4, 0, -1]]` 乘以 `[[2, 1], [-1, 3], [0, 2]]` 得到 `[[4, 1], [8, 2]]`。`bmm` 将两个批次大小相等的三阶张量中的矩阵两两配对相乘。`matmul` 广播前导批次维度，并将左操作数的最后一轴与右操作数的矩阵行轴进行缩并。大小为 1 的批次轴可以独立扩展。两个向量产生标量点积。向量与矩阵配对产生向量。空缩并产生全零。不兼容的缩并维度或批次维度会引发错误。

`TensorView<T>.as_strided(tensor_handle(&source), shape, strides, offset)` 按 `source` 的逻辑顺序对元素计数。偏移量指定视图的首个元素。形状为 `[2, 2]`、步长为 `[3, -1]`、偏移量为 `2` 时，选中元素的索引为 `[[2, 1], [5, 4]]`。视图保留对原张量的引用。`to_tensor()` 将选中的值写入新张量。

`core.math.advanced.tensor_with_buffer` 借用可写切片，无需复制元素。形状为 `[2, 2]`、步长为 `[3, 1]` 时，两行分别占据位置 `0, 1` 和 `3, 4`，位置 `2` 的元素保持不变。下次访问时使用 `write` 返回的视图。若要颠倒行序，请调用 `HostTensorView<Float>.at_offset`，传入步长 `[-3, 1]` 和起始位置 `3`。写入时各轴的跨度不能重叠。

`core.math.internal.tensor_debug_info` 返回 `DynTensor` 的快照。`id` 在运行时标识该结果。`storage_size` 表示为数据分配的字节数，可能与逻辑元素个数乘以元素类型大小的结果不同。

在 CPU 上将两个矩阵相乘时，请按元素类型选择 `PrecisionMode` 的实现。`Float32` 使用 `MatrixFloat32`，`Float` 使用 `MatrixFloat64`。两种模式都保留次正规数，并舍入到最近值，距离相同时取偶数。`core.math.advanced.matmul_precise` 在每个轴上的分块大小均为 32。`matmul_tiled` 接受三个正的分块大小，并要求通过 `ComputeDevice` 选择 CPU。两个函数均拒绝 `Float16`、`BFloat16`、`TensorFloat32` 模式以及与元素类型不匹配的精度。

在 `core.math.advanced` 中，`CpuStream.new(DeviceId.cpu(), initial, tasks)` 接管一批 `CpuTask` 的所有权。`record_event(&work, 2)` 在第二个任务之后设置标记，不执行任务。`wait_event(work, &event)` 按顺序执行到标记处，跳过已完成的任务。后续操作请使用它返回的流。`stream_synchronize` 执行剩余任务并返回流。`with_stream` 执行剩余任务并将最终状态传给回调函数。该流会拒绝其他批次的事件，也不会向 GPU 提交任务。

在 `core.math.advanced` 中，请使用 `register_kernel` 成功时返回的新 `KernelRegistry<T>`。原注册表保持不变。`core.math.internal.invoke_kernel_direct(&registry, &name, inputs)` 按名称精确查找内核并借用输入张量。它只接受 CPU 上的 `Float` 或 `Float32` 张量。调用两个已注册的函数前，注册表会检查目标平台的 SIMD 支持和输入数量。形状函数先计算预期形状。如果内核返回的结果在秩或任一轴的长度上与预期不符，调用会返回 `KernelError.ShapeMismatch`。

对索引张量 `indices: DynTensor<USize>` 调用 `indices.cast<Float32>()` 会保留形状，并将每个整数直接舍入为 binary32。例如，`16777217` 会变为 `16777216`。需要精确索引时，请使用原始张量。

### 归约与分类 {#reductions-and-classification}

在 VBC（Verum 字节码）中，`core.math.simple.sum`、`mean`、`min` 和 `max` 将整个张量归约为一个标量。`sum_dim` 和 `mean_dim` 移除所选轴并按顺序保留其余轴。负轴从末尾开始计数。对于形状为 `[2, 3, 4]`、包含整数 0 到 23 的张量，沿轴 1 求和的结果形状为 `[2, 4]`，其在 `[1, 2]` 处的元素为 54。`core.math.tensor.sum_keepdim` 保留该轴且长度为 1。超出张量秩的轴会引发错误。在 macOS 原生后端上，对形状为 `[2, 3]` 的张量进行轴归约时，在需要三个列和的位置可能会产生单元素张量。

在 VBC（Verum 字节码）中，`core.math.tensor.softmax` 和 `log_softmax` 沿选定轴对每个通道进行归一化。当轴为 `-1` 时，各行相互独立。对于 logits `[[1000, 1001], [1000, 999]]`，第一行的概率为 `[0.26894142, 0.73105858]`。沿轴 `0`，第一列的概率为 `[0.5, 0.5]`。这两个函数都保留张量的形状和元素类型。原生 `softmax` 会将所有元素一起归一化，而非按轴归一化。

在 VBC（Verum 字节码）中，`core.math.tensor.one_hot<Float32>(labels, 3)` 将包含 `[2, 0, 1]` 的 `DynTensor<USize>` 转换为三行 `[0, 0, 1]`、`[1, 0, 0]` 和 `[0, 1, 0]`。`one_hot<Float>` 生成双精度元素。标签必须构成一阶张量，类别数必须为正数，且每个标签必须小于该类别数。空标签向量产生形状 `[0, classes]`。原生 `one_hot` 操作会引发错误。

`core.math.tensor.accuracy` 统计形状相同的张量中相等元素的数量。`top_k_accuracy` 接受形状为 `[rows, classes]` 的分数以及每行一个类别索引（可来自 `argmax_axis`）。当分数相同时，较小的类别索引排在前面。类别索引必须在有效范围内，且 `k` 必须介于 1 和类别数之间。对于带符号的分数和标签，`true_positives`、`false_positives` 和 `false_negatives` 将大于零的值视为正类。

在带有 CPU 计算提供程序的 VBC（Verum 字节码）中，`bernoulli<Float>(shape, p)` 对每个元素从活动 `Random` 提供程序中抽取一次均匀分布样本。小于 `p` 的样本产生 1.0，大于或等于 `p` 的样本产生 0.0。`p` 的可接受范围为闭区间 `[0, 1]`。对于形状为 `[rows, classes]` 的 logits，`categorical_sample<Float>(&logits)` 为每个 logit 采样一次，并为每一行返回一个整数类别索引。

---

## 第 5 层 — GPU {#layer-5-gpu}

`get_registry()` 在首次调用时发现设备并返回一个共享快照。CPU 占据索引 0。`get_registry().get_device(DeviceId.cpu())` 返回其处理器信息，而 `select_device(DeviceSelector.ByIndex(i))` 对超出注册表范围的索引返回 `None`。在默认解释器中，`DeviceId.cpu()` 上的分配和拷贝使用主机内存。对于 Metal、CUDA、ROCm 和 Vulkan，无法通过此注册表枚举物理 GPU。

| 操作 | 结果 |
|---|---|
| `get_registry().device_count()` | 已注册设备的数量（包括 CPU） |
| `GPUBuffer.allocate(count, device)` | 拥有 `count` 个所声明缓冲区类型元素的自有存储 |
| `to_device(&values[..], device)` | 包含主机切片元素的自有缓冲区 |
| `to_host(&buffer)` | 按原始元素顺序排列的新 `List<T>` |
| `buffer.free()` | 消耗缓冲区并释放其分配 |
| `parallel_devices(&ids[..], &data[..], f)` | 按设备顺序应用 `f(device, &element)` 并在列表中返回结果 |

数据传输支持机器字长整数、8 位、16 位、32 位和 64 位整数、`Float32` 以及 `Float`。它们在拷贝前检查元素类型和字节数。空数值切片产生空缓冲区，并读回为空列表。设备映射要求每个请求的设备至少有一个输入元素。

```verum
let words: [UInt16; 3] = [17767, 256, 65531];
let buffer: GPUBuffer<UInt16> = to_device(&words[..], DeviceId.cpu());
let result = to_host(&buffer);
assert_eq(result[1], words[1]);
```

`unsafe { ptr.add(n) }` 将 `DevicePtr<T>` 向前推进 `n` 个元素。原句柄保留其地址。对于 `UInt8`，推进 3 个元素会移动 3 个字节；对于 `UInt16`，则会移动 6 个字节。字节偏移必须能放入 `ISize`。结果必须保持在同一分配区内，或指向其末尾后一个位置。只有边界内的指针才能被解引用。

`MemorySpace` 描述内存放置位置，`PinnedBuffer<T>` 标识锁页（pinned）主机内存范围。内核 API 声明了 `launch(config, kernel, args)` 和 `device_synchronize()`。其流、事件和图类型分别为 `GpuStream`、`GpuEvent` 和 `CudaGraph`。

有关设备端内联原语，请参见 [`simd.gpu`](/zh/docs/stdlib/simd#gpu-simd-gpu) 和 [`intrinsics → gpu`](/zh/docs/stdlib/intrinsics#gpu)。

---

## 第 6 层 — 自动微分 {#layer-6-automatic-differentiation}

```verum
type DiffMode is ReverseMode | ForwardMode | MixedMode { threshold: Float };

DiffMode.auto(input_dim, output_dim) -> DiffMode
// 当 output_dim > input_dim 时选择 ForwardMode，否则选择 ReverseMode。

type Differentiable is protocol {
    type Tangent;     type Cotangent;
    fn zero_tangent(&self) -> Self.Tangent;
    fn add_tangent(a: Self.Tangent, b: Self.Tangent) -> Self.Tangent;
    fn scale_tangent(t: Self.Tangent, s: Float) -> Self.Tangent;
}

// 梯度
grad(f) -> fn(input) -> Cotangent
value_and_grad(f) -> fn(input) -> (output, gradient)
grad_argnums(f, positions) -> fn(input) -> List<Cotangent>

// 向量-雅可比积
vjp(f, x) -> VJPResult<In, Out>
jvp(f, x, direction) -> JVPResult<Out>

// 高阶导数
jacobian(f, &x) -> Matrix<Float>
hessian(f) -> fn(&Vector<Float>) -> Matrix<Float>
hvp(f, &x, &v) -> Vector<Float>             // Hessian-向量积
gnvp(f, &x, &v) -> Vector<Float>            // Gauss–Newton 积

// 控制
stop_gradient(x) -> T
custom_vjp(primal, vjp_fn)
GradientScope.no_grad()
GradientScope.enable_grad()
GradientScope.inference_mode()

// 内存
core.math.autodiff.checkpoint(f, x)         // 标记活动梯度磁带
recompute(values)
```

`ComputeGraph.new()` 创建空图。`record_op` 按操作数的顺序记录依赖关系。外部输入不会产生边。同一个计算结果使用两次，图中就会增加两条边。重复使用已分配的输出 ID 或将输入 ID 用作输出 ID 时，`record_op` 会返回错误，图保持不变。单独记录计算图不会计算梯度。

`core.math.autodiff.TensorTape` 显式记录 CPU 运算。对图中的每个叶节点调用 `watch(&w)`。`apply` 支持 `Add`、`Sub`、`Mul`、`Div`、`Neg` 和对所有元素求和的 `Sum`。对于自定义运算，请在同一条磁带上调用 `register_vjp` 和 `apply_custom`。`backward(&loss)` 要求传入已记录且只有一个元素的损失张量。只有参与损失计算的叶节点才能通过 `get_grad(&w)` 取得梯度。

要计算两步的平均梯度，先调用 `accumulated_backward(&first, 2, false)`，再对相同的权重调用 `watch`，记录第二张图，最后调用 `accumulated_backward(&second, 2, true)`。只有完成最后一步后才能取得本地平均值。当 `w = 3`，两次损失分别为 `w²` 和 `4w` 时，梯度为 `(6 + 4) / 2 = 5`。下一批次需要新建磁带。

### 记录作用域 {#recording-scopes}

`GradientScope.no_grad()` 暂停当前磁带上的记录。`GradientScope.enable_grad()` 可以在 `no_grad` 作用域内部恢复记录。`GradientScope.inference_mode()` 会在嵌套调用 `enable_grad` 期间保持记录暂停。释放守卫对象（guard）会恢复外层模式。受检异常（checked exception）会恢复在进入恢复块的 `try` 表达式时处于活动状态的模式。

记录模式随当前计算生效，无需提供 `AutodiffContext`。`with_no_grad(f)` 和 `with_inference(f)` 在 `f` 运行期间持有相应的守卫对象。在记录暂停时启动求导会报告错误。在记录暂停期间执行的标量计算仍会将其值贡献给结果，并对其导数贡献零。

### 检查点位置 {#checkpoint-positions}

`core.math.autodiff.compute_checkpoint_schedule(layer_count, budget)` 按递增顺序返回层位置。空序列没有任何位置。对于非空序列，位置 0 表示初始输入。`budget` 限制调度方案保留的额外位置数量。9 层配置 1 个额外槽位会得到 `[0, 5]`。配置 8 个槽位时，平方根间距会得到 `[0, 3, 6]`。

### 张量检查点 {#tensor-checkpoints}

在字节码解释器中，`core.math.advanced.checkpoint(segment, inputs)` 运行一次张量段（tensor segment）。其返回的 `GradientCheckpoint` 拥有该段及其输入张量。调用 `value()` 获取前向结果，调用 `pullback(seed)` 按输入顺序获取输入梯度列表。每次 pullback 都会重新计算该段。实现 `CheckpointSegment.forward` 时，应确保重放能从保存的输入产生相同的结果。其 `pullback` 接收这些输入、重算的输出以及传入的梯度。请为你的运算提供向量-雅可比积。`seed` 必须与输出的形状和设备匹配，且返回的每个梯度必须与其对应的输入匹配。

对于 3 的平方，传入 −2 的种子（seed）会得到梯度 −12。

```verum
module checkpoint_doc_example;
mount core.math.advanced.{CheckpointSegment, checkpoint};
mount core.math.gpu.{ComputeDevice, CPUDevice};
mount core.math.tensor.{DynTensor, full, mul, mul_scalar};

type Square is ();

implement CheckpointSegment<Float> for Square {
    fn forward(&self, inputs: &[DynTensor<Float>]) -> DynTensor<Float> {
        mul(&inputs[0], &inputs[0])
    }

    fn pullback(&self, inputs: &[DynTensor<Float>], output: &DynTensor<Float>,
                seed: &DynTensor<Float>) -> List<DynTensor<Float>> {
        List.of(mul(&mul_scalar(&inputs[0], 2.0), seed))
    }
}

fn square_and_pullback(x: Float, seed: Float) -> (Float, Float) {
    provide ComputeDevice = CPUDevice;
    let square: Square = Square;
    let inputs: List<DynTensor<Float>> = List.of(full<Float>(&[1], x));
    let tape = checkpoint(square, inputs);
    let grads = tape.pullback(full<Float>(&[1], seed));
    (tape.value().item(), grads[0].item())
}
```

对于一元段序列，`optimal_checkpoint(layers, input)` 在每个块边界保留输入。每个块最多包含 `ceil(sqrt(layers.len()))` 层。反向传播按逆序访问各块，重算每个块的输出，并从后往前应用各段的 pullback。空序列直接返回输入并将种子透传出去。带有独立限定名的 `core.math.autodiff.checkpoint` 在解释器中标记活动梯度磁带。当反向传播需要重放传入的段时，请使用上述张量 API。

### 混合精度损失缩放 {#mixed-precision-loss-scaling}

`core.math.advanced.MixedPrecisionContext.with_scale(s)` 接受一个正的有限 `Float`。`scale_loss` 在将结果舍入到张量的存储精度之前应用该缩放因子。例如，缩放因子为 4 时，存储的 `Float32` 梯度 −10 反缩放后为 −2.5。`unscale_and_check(&mut grads)` 会更新列表中的每个张量，包括跨步视图（strided view）。当任何结果为无穷大或 NaN 时，它返回 `false`。该步骤会将缩放因子减半并重置增长计数器。在连续 2,000 个有限步之后，缩放因子翻倍。如果新值会下溢为零或上溢为无穷大，更新会保留先前的缩放因子。

### 标量函数的 Hessian 矩阵 {#hessians-of-scalar-functions}

`hessian(f)(&point)` 对回调求值一次，并按行主序返回一个方阵 `Matrix<Float>`。每个输入坐标都拥有各自的导数，即使坐标值相等也是如此。空点产生零行零列矩阵。回调接受一个共享的 `Vector<Float>` 并返回一个有限的 `Float`。使用 `point.get_or(i, 0.0)` 读取坐标。

`hvp(f, &point, &direction)` 在一次方向传递中计算 Hessian 矩阵与方向向量的乘积。它为每个输入坐标接受一个有限方向分量。对于 `f(x, y) = x³ + 2xy + xy²` 在 `(-2, 3)` 处的值，Hessian 矩阵的行分别为 `[-12, 8]` 和 `[8, -4]`。方向 `(2, -3)` 给出 `(-48, 28)`。

这两个操作都会对回调执行所触及的标量指令进行微分。它们拒绝非有限输入坐标，并且如果回调将参与微分的坐标存入记录字段，则会报告错误。

### 标量前向模式导数 {#scalar-forward-mode-derivatives}

`jvp(f, x, direction)` 返回一个 `JVPResult`。调用 `primal()` 借用 `f(x)` 的值，调用 `tangent()` 借用方向导数。回调仅运行一次。对于 3 的平方，方向为 −2 会得到原值 9 和切向量值 −12。零方向给出零切向量值。对于恒返回 3 的函数，即使其输入也等于 3，切向量值仍为零。

解释器和 macOS 原生后端支持这些 `Float` 多项式，包括捕获独立系数的回调。嵌套梯度记录会引发高阶微分错误。在标量前向微分期间传入带有自定义 `Differentiable` 实现的记录类型，会引发不支持的载体（unsupported-carrier）错误。

### 解释器中的标量梯度 {#scalar-gradients-in-the-interpreter}

`grad(f)` 返回一个导数函数。`value_and_grad(f)` 返回一个函数，该函数计算一次原函数并返回其值与导数。这些同步函数的输入类型必须实现 `Differentiable` 和 `Copy`。`Copy` 约束确保销毁输入时不会运行用户析构函数。通用的 `vjp` 和 `jvp` 接口接受实现 `Differentiable` 的输入。它们的标量磁带在解释器中执行 `Float` 算术。

对于 `f(x) = (x − 2)⁴ + x`，`value_and_grad(f)(4.0)` 给出 `(20.0, 33.0)`，而 `value_and_grad(f)(-1.0)` 给出 `(80.0, -107.0)`。

`grad_argnums(f, positions)` 接受一个带有一个位置参数的回调。选择 `[0]` 会返回包含该参数余切（cotangent）的列表。选择 `[]` 会对回调求值一次并返回空列表。重复的位置索引或超出回调参数列表的索引会在构造该变换时引发错误。

`jacobian` 和 `gnvp` 接受类型为 `fn(&Vector<Float>) -> Vector<Float>` 的回调。它们的输入和导数均为向量。在非空向量上执行这些乘积需要聚合记录，而解释器的标量磁带不支持该功能。

`vjp(f, x)` 对 `f` 求值一次。结果保留其原值与所记录的操作。调用 `primal()` 借用该值，调用 `pullback(seed)` 将导数乘以余切种子。每次 pullback 都从传入的种子开始，因此你可以在对另一个输入求微之后复用之前的结果。

对于 `f(x) = x³ − 4x + 1`，在 2 处的原值为 1，导数为 8。种子 −0.5 给出 −4。在 −1 处的原值为 4，导数为 −1。随后种子 3 给出 −3。在结果离开作用域后，解释器仍会保留所记录的标量磁带，因此重复记录可能会增加内存占用。

在解释器中，每次标量记录最多可容纳 65,536 个张量节点。输入、中间结果以及任何单独记录的操作数都会计入此上限。如果磁带无法再存储更多操作，解释器会拒绝该微分。新的记录会从自己的容量上限重新开始。

在标量 `Float` 梯度记录期间，选定的数值源码方法会贡献其函数体执行的算术运算。接收者和显式参数在跨调用期间保留其梯度连接，返回的标量也是如此。这涵盖直接传值以及传给按值接收的 `self` 的局部引用。对于无法恢复其梯度磁带起源的引用接收者，会产生不支持的梯度（unsupported-gradient）错误。针对诸如 `sin` 等名称的内置求导规则会在该内置操作执行时生效。而同名的源码方法则遵循其自身的函数体。

该解释器行为并不意味着确立了张量或原生微分能力，也不代表验证了针对 `@differentiable` 函数的独立编译器变换。请参见[自动微分编译](/zh/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation)。

### 缩放点积注意力 {#scaled-dot-product-attention}

`core.math.autodiff.memory_efficient_attention(q, k, v)` 接受形状为 `[B,H,Q,D]` 的查询（queries）、形状为 `[B,H,K,D]` 的键（keys）以及形状为 `[B,H,K,V]` 的值（values）。其输出形状为 `[B,H,Q,V]`。三个张量共享同一设备。每个批次和注意力头各自在键上以 `1 / sqrt(D)` 为缩放因子计算 softmax。特征宽度必须为正，且非空查询序列至少需要一个键。

`memory_efficient_attention_pullback(q, k, v, dy)` 接受具有输出形状的余切张量，并按查询、键、值的顺序返回三个输入梯度。该 pullback 每次重算一行注意力权重。在解释器中，这两个函数均支持 CPU 上的 `Float` 和 `Float32` 张量。对于此操作，请直接调用该张量 pullback。

对于单批次单注意力头，查询 `[0, ln(3)]` 和键 `[0, 1]` 产生行概率 `[1/2, 1/2]` 和 `[1/4, 3/4]`。搭配值 `[[2, -1], [6, 3]]`，输出为 `[[4, 1], [5, 2]]`。输出余切 `[[2, -1], [-3, 2]]` 会产生查询梯度 `[1, -0.75]`。

### 切向量值与标量系数 {#tangent-values-and-scalar-coefficients}

`core.math.differentiable` 定义了 `Differentiable` 和 `AutodiffScalar`。两者均可通过 `core.math` 和 `core.math.autodiff` 访问。调用 `primal.zero_tangent()` 可获得加法单位元。向量保持其长度，矩阵保持其行数和列数，动态张量则使用原张量的形状和设备。

`Float`、`Vector<Float>` 和 `Matrix<Float>` 实现了 `Differentiable`。它们的切向量与原值具有相同类型。`scale_tangent` 将每个元素乘以所提供的系数并返回缩放后的切向量。对于满足 `AutodiffScalar` 的元素，动态张量实现了该协议，其中 `AutodiffScalar` 在 `RealField` 的基础上扩展了 `from_float(value: Float) -> Self`。

`Float` 转换会精确保留系数。`Float32` 转换会舍入到 binary32。例如，16777217 转换为 `Float32` 时变为 16777216，而作为 `Float` 时保持为 16777217。这些转换使张量规则能够以元素类型表达常量。`Differentiable` 的独立标量实现是针对 `Float` 的。用户定义的记录类型可以直接实现该协议。`@derive(Differentiable)` 会报告警告 `W0507`，因为编译器没有针对该协议的生成器。

---

## 第 7 层 — 神经网络 {#layer-7-neural-networks}

根据网络层所需的依赖项来选择前向传播契约。`Module<In, Out>` 具有无上下文的 `forward(&self, input: In) -> Out`。`StochasticModule<In, Out>` 在同一操作上声明了 `using [Random, ComputeDevice]`。请从 `core.context.random` 导入 `Random`，从 `core.math.gpu` 导入 `ComputeDevice`。这两个协议都暴露了 `parameters()` 和 `parameters_mut()` 用于借用张量权重。

```verum
fn predict<M: Module<Int, Int>>(layer: &M, input: Int) -> Int {
    layer.forward(input)
}

fn sample<M: StochasticModule<Int, Int>>(layer: &M, input: Int) -> Int using [Random, ComputeDevice] {
    layer.forward(input)
}
```

`Linear`、`Embedding`、`Conv1d`、`Conv2d` 以及归一化层均实现了 `Module`。即使它们的前向传播是无上下文的，其构造函数仍可能需要设备或随机初始化。`Dropout`、`MultiHeadAttention`、`FeedForward` 和 `TransformerBlock` 实现了 `StochasticModule`。注意力块和 Transformer 块接受 `AttentionInput(input, mask)`。对于包含注意力的状态空间模型，在调用 `Jamba`、`JambaLayer` 或 `MoETransformerBlock` 时请使用随机约束（`StochasticModule`）。

`Dropout.new(p)` 接受 `0 ≤ p < 1` 并以训练模式启动。`eval()` 将其切换为推理模式。推理模式以及 `p == 0` 时的训练模式均原样返回输入且不执行任何随机采样。当 `p` 为正时，前向操作采样一个掩码并将保留的元素按 `1 / (1 - p)` 缩放。如果注入的 `Random` 提供程序是使用普通记录方法实现的，在运行时选择该提供程序方法时也可能会失败。

对于带有梯度状态的参数记录，请使用 `Parameterized.params()` 和 `params_mut()`。`Parameter.from_tensor(data)` 接受现有的浮点张量。`Parameter.new(shape)` 创建全零张量并需要 `ComputeDevice`。优化器在 `step` 和 `zero_grad` 中接收可变参数引用。`SGD.simple(lr)` 和 `AdamW.new(lr, weight_decay)` 均支持通过 `Optimizer` 读取和修改学习率。

`core.math.simple.train` 接受同时实现 `Trainable<SimpleTensor, SimpleTensor>` 和 `Parameterized` 的模型。实现 `zero_grad` 以清除模型的梯度，实现 `backward` 以将传入的导数累积到其参数中。每个非空批次为 logits 的每一行提供一个整数类别索引。训练循环清除梯度，运行模型的前向和反向传播，然后将 `params_mut()` 传递给 `AdamW.step`。在同一次 `train` 调用中，优化器会在各个 epoch 之间保留其矩估计（moments）。空 epoch 不会改变权重。

例如，考虑一个二分类模型，它在零输入上为每个类别添加一个偏置。将两个偏置均初始化为 `1.0`，并在类别 `1` 上训练，每个 epoch 一次。在 CPU VBC（Verum 字节码）解释器上，使用内置学习率 `0.001` 和权重衰减 `0.01` 训练两个 epoch 后，偏置约为 `0.9979800363` 和 `1.0019799639`。报告的损失从 `0.6931` 下降到 `0.6921`。

在训练模式下，`BatchNorm.new(channels).forward(input)` 将轴 1 保留为通道轴，并在批次和所有空间轴上计算每个通道的均值和总体方差。输出与输入具有相同的形状。在初始缩放为 1、偏移为 0 的情况下，具有常值输入的通道会产生全零输出。

| 操作 | 输入 |
| --- | --- |
| `Linear.new` | 输入宽度、输出宽度、偏置标志 |
| `Embedding.new` | 词表大小、嵌入宽度 |
| `Conv2d.new` | 输入通道数、输出通道数、`(height, width)` |
| `LayerNorm.new` / `RMSNorm.new` / `BatchNorm.new` | 形状切片 / 宽度 / 特征数 |
| `MultiHeadAttention.new` | 嵌入宽度、注意力头数、dropout 概率 |
| `FeedForward.new` | 宽度、隐藏层宽度、dropout 概率、激活函数 |
| `TransformerBlock.new` | 宽度、注意力头数、隐藏层宽度、dropout 概率 |
| `RoPE.new` | 正偶数宽度与正频率基数 |
| `SGD.new` | 学习率、动量、权重衰减 |
| `CosineScheduler.new` | 初始学习率、最小学习率、预热步数、总步数 |
| `LinearWarmup` | `target_lr` 与 `warmup_steps` |
| `cross_entropy_loss` | 浮点 logits `[batch, classes]` 与整数类别索引 `[batch]` |
| `mse_loss` / `binary_cross_entropy` | 预测张量与目标张量 |
| `clip_grad_norm` | 可变参数列表与非负最大范数 |

激活函数包括 `relu`、`gelu`、`silu`、`sigmoid`、`softmax_axis` 和 `softplus`。

---

## 第 8 层 — SSM 与分布式 {#layer-8-ssm-distributed}

### `math.ssm` — 状态空间模型 {#math-ssm-state-space-models}

```verum
S4Layer<D, N>.dplr_init()
Mamba<D, N>.new(vocab_size, n_layers, expand_factor, conv_kernel)
BiMambaBlock<D, N>.new(expand_factor, conv_kernel)
MoELayer<D, H, E>.new(strategy, activation, balance_loss, capacity_factor)

public type RoutingStrategy is TopK { k: USize } | ExpertChoice { k: USize } | SoftMoE;
public type BalanceLoss is Auxiliary { coefficient: Float } | ZLoss { coefficient: Float } | Combined { aux: Float, z: Float };
```

### `math.distributed` {#math-distributed}

在字节码解释器中，`DataParallel<M, I, O>.new(model, devices)` 配置一个可克隆的 `Module<DynTensor<I>, DynTensor<O>>` 来处理行批次。`I` 和 `O` 默认为 `Float`。请传入一个非空的 `Device.CPU` 条目切片。在单个 CPU 条目上，`forward` 调用原始模型一次。有多个条目时，它按顺序访问非空分片（shard），并为每个分片提供模型的一个克隆。分片大小至多相差一行，多余的行分配给靠前的分片。例如，5 行和 2 个条目产生大小为 3 和 2 的批次。输出沿轴 0 按输入顺序拼接。空批次会通过原始模型运行一次。

`parameters()` 和 `parameters_mut()` 暴露原始模型的权重。在那里所做的修改对下一次 `forward` 创建的克隆可见。构造该包装器时，GPU 条目会被拒绝。在 macOS 上，当编译器无法跨分支确定紧致数组（packed array）的存储归属时，多副本前向传播的原生编译可能会在执行前停止。

`ProcessGroup.world()` 读取启动工作进程的 `WORLD_SIZE` 和 `RANK`，或者 Open MPI 的 `OMPI_COMM_WORLD_SIZE` 和 `OMPI_COMM_WORLD_RANK`。每一对变量必须成对提供。如果两对变量同时存在，它们的大小和秩必须一致。若两对均不存在，则进程在大小为 1 的世界（world）中秩为 0。`ProcessGroup.from_ranks(ranks)` 接受一个非空、有序且互不相同的世界秩列表。其 `rank()` 是调用方在该列表中的位置。组外的调用方无法参与。[Worker 环境](https://docs.pytorch.org/docs/stable/elastic/run.html) · [Open MPI 环境](https://docs.open-mpi.org/en/main/tuning-apps/environment-var.html)

在单元素组中，归约会保留传入的值。`all_gather` 和 `gather` 会添加一个长度为 1 的前导轴。`broadcast` 和 `gather` 通过世界秩来标识其源或目标。任何需要第二个进程的集合通信操作都会报告进程间传输不可用。

`ColumnParallelLinear.new(in_features, out_features, group, gather_output)` 跨组切分输出特征。禁用聚集（gather）时，每个秩返回其自身的输出列。`RowParallelLinear.new(in_features, out_features, group, input_is_parallel)` 切分输入特征。这两个构造函数都需要 `Random` 和 `ComputeDevice`，且被划分的特征数必须能被组大小整除。`with_bias()` 添加零初始化的可训练偏置。`parameters_mut()` 暴露局部权重矩阵及其可选偏置。

`RowParallelLinear.local_contribution(input)` 在求和或加偏置之前计算局部乘积。对于完整输入 `[1, 2, 3, 4]` 以及局部权重行 `[1, 2]` 和 `[3, 4]`，两个局部贡献分别为 `5` 和 `25`。启用 `input_is_parallel` 时，仅传入当前秩的输入特征。完整的行并行 `forward` 会对各贡献求和并加上一次偏置。与带聚集的列并行 `forward` 一样，它需要组集合通信。

`DistributedDataParallel` 接受一个模型和一个进程组。

`PipelineParallel.new(stages, stage_devices, num_microbatches)` 接受有序的一元 `CheckpointSegment<T>` 阶段列表及其对应的世界秩。对于本地 `OneFOneBSchedule`，`forward_backward_1f1b(inputs, &objective)` 使每个微批次依次通过每个阶段，应用标量目标函数，然后按逆序调用每个阶段的 `pullback`。远程放置会在第一个阶段运行前失败。其他调度变体目前没有执行器。

目标函数是一个输出包含单个元素的一元 `CheckpointSegment<T>`。其 pullback 接收种子 `1 / num_microbatches`。返回的 `PipelineStep<T>` 通过 `mean_loss()` 暴露平均损失，并通过 `input_gradients()` 按输入顺序返回每个微批次的输入梯度。对于输入 `2` 和 `−1`、阶段 `x²` 和 `3x + 1` 以及平方目标函数，平均损失为 `92.5`，输入梯度为 `156` 和 `−24`。

`FSDP<M, In, Out>` 包装一个 `Module<In, Out>`。输入和输出类型默认为 `DynTensor<Float>`。在单元素组中，每个参数及其梯度保留其原始形状和数值。对 `parameters_mut()` 的调用会改变下一次 `forward` 所使用的模型。`NoShard` 和 `ShardGradOp` 可以在本地运行复制的前向传播。当存在多个参与者时，`FullShard`
需要参数交换，而 `reduce_scatter_grads()` 需要梯度交换。在模型调用或参数更新之前，请求上述任一交换或配置混合精度都会产生错误。

`ActorMesh.spawn(dims, init, capacity)` 创建本地 actor 和有界 FIFO 邮箱。启动器支持单个主机。它按秩顺序为每个逻辑 GPU 和流水线槽调用一次 `init(rank)`。例如，`MeshDims.new(1, 2, 2)` 创建秩为 0 到 3 的四个 actor。使用 `mesh.state_at(rank)` 读取 actor 的当前状态。

使用可克隆的 actor 类型消息调用 `mesh.broadcast(message)`。其返回的 `List<Bool>` 按秩顺序记录每个邮箱是否接受了该消息。已满或已关闭的邮箱返回 `false`。调用 `mesh.process_one(rank)` 将最旧的消息投递给该 actor 并返回其可选回复。空邮箱在打开时报告 `TryRecvError.Empty`，关闭后报告 `TryRecvError.Disconnected`。

`mesh.slice_mesh(selector)` 沿主机、GPU 和流水线轴选择秩。两个重叠的选择会寻址到相同的 actor。将原始 mesh 传递给选择对象的 `broadcast`、`process_one` 或 `close` 方法。对于具有 2 个 GPU 和 2 个流水线槽的 mesh，选择 GPU 1 和所有流水线槽将定位到秩 2 和 3。

`RdmaRef<T>.from_local(value, actor)` 将值的所有权移交给传输层。请提供具有唯一域 ID 的可信 `RdmaContext`，并为值类型实现 `RdmaPayload`。区域令牌标识注册的具体代次。`fetch` 和 `write` 在传输前检查域和注册的有效性。调用 `is_valid()` 后注册仍可能被撤销，因此提供方必须在实际读写时再次核验所有者和注册代次。标准库不包含 RDMA 硬件驱动程序。

---

## 第 9 层 — 智能体、RAG 与护栏 {#layer-9-agents-rag-guardrails}

### `math.agent` {#math-agent}

`StructuredOutputPrompt<T>` 接受系统消息并提供由 `T.json_schema()` 返回的 JSON Schema。在结果类型上实现 `JsonSchemaType` 和 `TryFrom<JsonValue, Error = AgentParseError>`。传给 `add_example` 的示例使用 `core.encoding.json.JsonValue`。`parse_response` 接受完整的 JSON 文档或带围栏代码块的 JSON 回答，拒绝重复的对象键，并传播结果类型的转换错误。语法错误会携带其在响应中的字节偏移量。

`FunctionCall.parse_arguments<T>()` 从调用中读取一个完整的 JSON 文档。在 `T` 上实现 `TryFrom<JsonValue, Error = AgentParseError>` 以验证解码后的参数。尾随文本、Markdown 围栏以及被转换逻辑拒绝的值都会返回错误。

`PromptTemplate<Params>` 使用 `Params.to_map()` 提供的文本值。对于诸如 `é {name}, {name}` 的模板，使用名称 `Ada` 渲染会生成 `é Ada, Ada`。渲染会保留未知占位符以及替换值中的大括号。使用 `validate(&params)` 检查每个占位符是否都提供了对应的值。

`Agent.think(&mut self, observation: Text)` 返回 `Text` 响应。`Agent.act(&mut self, action: Text)` 返回 `Result<JsonValue, Error>`。其成功值使用 `core.encoding.json.JsonValue`。两个方法都接收拥有所有权的请求，有状态智能体可在调用返回后将其保存。

使用 `LLMAgent.with_tool(tool)` 或 `ReActAgent.with_tool(tool)` 注册 `Tool` 并使用返回的智能体。`Tool.execute` 接收共享的 `Map<Text, JsonValue>` 并返回 `Result<JsonValue, Error>`。一个将标签字符数与数字相加的工具，从 `score(label="é,к", count=7)` 接收文本 `é,к` 和整数 `7`，并可返回 `JsonValue.JsonInt(10)`。JSON 形式 `{"name":"score","arguments":{"label":"x","count":3}}` 会传入相同的参数类型。未知工具或格式错误的命名参数会返回错误。

成功的工具调用会将其 JSON 结果添加到对话中。ReAct 运行过程会将该结果作为下一个观察（observation）呈现给模型，或在工具失败时呈现错误。最终答案会结束循环。耗尽 `with_max_iterations(n)` 会返回错误。以相同名称替换工具不会影响仍拥有该旧工具的其他智能体。在同一个已注册的 `LLMAgent` 上连续直接调用 `act`，在类型检查期间可能会报告存储引用诊断（stored-reference diagnostic）。

`LLMAgent` 在生成响应时会包含系统提示词和较早的对话轮次。`generate(&prompt)` 读取对话历史。`think(observation)` 还会将用户消息和助手响应作为一轮对话保存下来。调用 `reset()` 会清除对话轮次并保留系统提示词。

`with_max_tokens(n)` 将每次响应限制为最多 `n` 个生成的 token。预算为零会跳过模型调用。预算为正时，分词器必须提供非空前缀。模型在每一步接收完整前缀，并提供形状为 `[1, prefix length, vocabulary]` 的 logits。生成会在向响应添加 EOS（token ID 2）之前停止。

`GuardedAgent.new(agent, input_guardrail, output_guardrail)` 接受独立的 `Guardrail` 实现。例如，输入规则 `LengthGuardrail.max_only(3).with_truncation()` 会针对观察 `"éclair"` 向智能体传递 `"écl"`。输出规则检查来自 `think` 的响应。被拦截的操作会在 `act` 到达底层智能体之前返回错误。

`GuardedAgent<A>` 将两个策略类型均默认为 `GuardrailChain`。当包含异构规则的链释放被类型擦除的规则时，会引发运行时错误。在带有这些链的智能体上重复执行可变调用，在类型检查期间也可能会产生存储引用诊断。具体规则类型则会保留其所有权信息。

`LlmTokenizer.encode(&text)` 返回 `List<U32>`，而 `decode(tokens)` 接受 `&[U32]`。要将 token ID 馈送给模型，请使用 `DynTensor.from_indices(values, shape)` 构建 CPU 张量。输入值为行主序 `&[USize]`，其数量必须等于各维度之积。`to_indices()` 按行主序返回精确的整数值。

`SpeculativeDecoder.new(draft, target, k)` 接受两个实现 `Module<DynTensor<USize>, DynTensor<Float>>` 的因果模型。向 `generate_step(&ids)` 传入形状为 `[1, length]` 的非空 CPU token 张量。每个模型接收完整前缀并返回形状为 `[1, prefix length, vocabulary]` 的 logits。草稿模型提出 `k` 个贪心 token。目标模型通过单次调用，根据来自前置输入位置的预测来校验这些提议。

结果是一个二元组，包含发射出的 `List<U32>` 及其长度。在第一个不一致处，列表以目标模型的修正结尾。如果所有提议均匹配，列表还会额外包含一个目标 token。预算为零时调用目标模型一次并返回一个 token。

`ContinuousBatcher.new(model, max_batch_size)` 接受正的批次大小。通过 `add_request` 提交 token ID 和生成预算，并保留返回的请求 ID。每次 `step()` 按到达顺序接纳排队请求，为需要 token 的活动请求执行一次模型调用，并返回已完成的 `(id, tokens)` 对。请求在达到其 token 预算或遇到 EOS（token ID 2）时完成。零预算请求返回空列表。正预算要求非空前缀。

模型接收右填充的、形状为 `[batch, time]` 的 CPU 张量，并返回形状为 `[batch, time, vocabulary]` 的 logits。调度器在每个请求的最后一个 token 处提取对应预测。仅包含零预算请求的步骤会跳过模型调用。

在解释器中，`sample_top_p(logits, p)` 将非空 `DynTensor<Float>` 的元素视为单个概率分布。它将 token 概率从高到低排序，保留概率之和至少为 `p` 的最短前缀，并在该前缀内采样。返回的 `U32` 是逻辑行主序中的索引。当概率质量为零时，采样器选择最可能的 token。空张量或超出 `[0, 1]` 的 `p` 会引发错误。原生后端会将此操作对所有 `p` 降级为 argmax。

```verum
type KVCache is { ... };                       PagedKVCache.new(num_blocks, block_size, num_heads, head_dim)

LLMAgent.new(model, tokenizer, system_prompt)
ReActAgent.new(model, tokenizer)
MemoryStore.new(embedding_model, embedding_dimension)

flash_attention(q, k, v, causal) / paged_attention(...)
sample_top_p(logits, p) / sample_temperature(logits, t) / sample_greedy(logits)

type ChatMessage is { role: AgentRole, content: MessageContent, name: Maybe<Text> };
type FunctionSchema is { name: Text, description: Text, parameters: JsonSchema };
type ExecutableTool is protocol {
    fn schema(&self) -> FunctionSchema;
    fn execute(&self, arguments: Text) -> Result<JsonValue, Error>;
}

QuantizedLinear.from_float(&layer, bits)
```

`QuantizedLinear.from_float(&layer, bits)` 从 `Linear` 构建推理层并保留其可选偏置。权重矩阵的每个输出行都有其自身的缩放因子和零点。支持的 4 位和 8 位两种编码宽度均使用有符号字节存储。在解释器中，`forward` 接受单个输入向量或最后一维等于输入宽度的向量批次。

`CallableTool<Params, Output>` 解析单个 JSON 文档，并在 `Params.try_from` 接受其值时调用所提供的函数。在参数类型上实现 `JsonSchemaType` 和 `TryFrom<JsonValue, Error = AgentParseError>`，并在输出类型上实现 `Into<JsonValue>`。例如，一个将非负整数翻倍的工具，对于参数文本 `7` 会返回 `JsonValue.JsonInt(14)`。格式错误的 JSON 和被参数类型拒绝的值都会产生错误。

`FunctionCallingAgent.with_tool(tool)` 注册一个 `ExecutableTool`。其模式提供发送给模型的名称、描述和参数模式。`generate_with_tools(messages)` 接受包含 `tool_calls` 数组的模型响应。每个条目提供一个 ID、一个名称和一个 JSON 参数值。例如，以下响应按顺序调用两个算术工具。

```json
{"tool_calls":[{"id":"first","name":"offset","arguments":2},{"id":"second","name":"scale","arguments":4}]}
```

当 `offset` 加 3、`scale` 乘以 3 时，下一次模型输入在 `first` 下包含 `5`，在 `second` 下包含 `12`。工具错误也会携带其调用 ID。随后模型可以返回其最终文本。超出剩余预算的批次运行零次调用。缺少参数或空批次会返回错误。`ToolChoice.Required` 要求初始调用，`Specific(name)` 检查整个批次是否匹配该名称，而 `None` 跳过工具分派。

`FunctionCallResult.success(id, value).to_message_content()` 返回 `MessageContent.FunctionResultContent`。其公共字段 `name` 包含调用 ID，公共字段 `content` 包含结果的 JSON 文本。

`MemoryStore.new(model, dimension)` 接受一个嵌入模型，该模型为每段文本返回一个指定维度的有限非零向量。`add(content, metadata)` 存储一条记录。`add_batch(contents, metadata_list)` 将每段文本与同位置的元数据映射配对，并要求两个列表等长。

`retrieve(&query, k)` 返回至多 `k` 对文本和余弦相似度，按分数降序排列，分数相同时先出现的条目排在前面。空存储或零上限会直接返回空列表而不调用模型。`remove(predicate)` 移除元数据满足谓词的所有条目。

### `math.guardrails` {#math-guardrails}

使用 `ClassificationResult.new()` 创建空结果。调用 `set_score(label, score)` 记录或替换闭区间 `[0, 1]` 内的置信度。`get(&label)` 返回 `Maybe<Float>`。缺失的标签返回 `Maybe.None`。分数为零返回 `Maybe.Some(0.0)`。`exceeds_threshold(&label, threshold)` 接受相等情况，并在标签缺失时返回 `false`。

| API | 用途 |
|---|---|
| `ContentClassifier.new(model)` | 使用默认类别阈值包装模型。 |
| `Guardrail` | 用于检查输入和输出文本的协议。 |
| `PIIFilter.with_patterns(patterns, replacement)` | 使用调用方提供的脱敏模式和替换文本。 |
| `TopicGuardrail.new(classifier, allowed_topics, blocked_topics)` | 根据配置的列表检查主题分数。 |
| `GuardrailChain.new(mode)` | 在 `GuardrailMode` 下组装输入和输出检查。 |
| `GuardedAgent.new(agent, input_guardrails, output_guardrails)` | 为智能体的输入和输出附加独立检查。 |

### `math.rag` {#math-rag}

```verum
public type Document is { public id: Text, public content: Text, public metadata: Map<Text, Value>, public embedding: Maybe<DynTensor<Float>> };
VectorStore is protocol { ... };
HNSWIndex.new(dim, m, ef_construction)
TextChunker.new(chunk_size, overlap)
BM25Index.new()
HybridRetriever.new(dense_store, sparse_index)   // dense_weight 默认为 0.5
RAGPipeline.new(embedder, generator, vector_store)
```

`VectorStore.add` 接受文档的借用切片。调用方可以构建局部 `List<Document>` 并将其切片传递给泛型存储。在调用结束后仍保留文档的存储必须拥有其所保留数据的所有权。HNSW 实现会克隆带有嵌入向量的文档。

`TextChunker.chunk` 按 Unicode 标量值计量块大小和重叠大小。分隔符计入目标大小。当目标大小为 4、重叠为 1、分隔符为 `|` 时，`A𝄞|λ|界` 生成 `A𝄞|λ` 和 `λ|界`。段落保持完整，因此某个块可能会超过目标大小。

`TextChunker.chunk_with_metadata(&text, &metadata)` 返回文档列表。每个文档拥有一个包含传入条目的元数据映射、基于零的 `chunk_index` 以及 `total_chunks` 计数。文本类型的 `source` 提供文档 ID 前缀。例如，来源为 `manual` 会生成 `manual_0` 和 `manual_1`。缺失来源或其他类型的来源会产生前缀 `doc`。输入映射保持其原始内容不变。

`Document.clone()` 为副本提供独立的元数据映射。你可以在副本上替换或添加元数据条目，同时原文档保留其原有条目。

`HNSWIndex.search(&query, k)` 按欧几里得距离对近邻排序，并返回至多 `k` 对文档 ID 和相似度分数。分数计算为 `1 / (1 + distance)`，因此更近的邻居排在前面。`k = 0` 的检索返回空列表。

---

## 纯数学 {#pure-mathematics}

验证系统和 `theory_interop` 所使用的接口、可执行模型及显式数学假设。支持程度因分支而异：声明式协议、布尔律检查和内核验证的证明分别提供不同级别的保证。

- **`algebra`** — 群、环、域、格、模。
- **`graph`** — 范畴/单纯/谱图结构。`graph.dijkstra` 计算带非负边权的有向图中从单个顶点出发的最小权重。返回的 `Map` 为起始顶点分配零（即使该顶点不在图中），并省略其他不可达顶点。平行边和零权边参与相同的路径计算。解释器在 `AdjacencyList` 上运行该算法。在 macOS 上，原生编译会在解析最小距离扫描中的整数范围迭代器时停止。
- **`category`** — 范畴、函子、自然变换、伴随、单子、极限、余极限。
- **`topology`** — 点集拓扑、流形、同调。
- **`analysis`**（及 `analysis_axioms`）— 实分析、泛函分析、测度论。
- **`logic`** — 命题即类型（propositions-as-types）、证明项、可判定性。
- **`hott`** — 立方 HoTT：`I`、`HottPath`、`refl`、`transport`、`hcomp`、`Equiv`、`IsContr`、`IsProp`、`ua`、`funext`、`S1`、`Susp`、`Trunc`、`Quotient`，以及具体的 `PathInt` 载体（`refl_int`、`path_trans`、`path_inv`、`path_is_refl`）。商提供程序 `Q` 使用实现 `QuotientRelation<A>` 的关系 `R`。对于有序对 `(a, b)`，`R.at(a, b)` 给出其证据的类型。给定该类型的见证，`Q.relate(a, b, witness)` 返回从 `Q.class(a)` 到 `Q.class(b)` 的路径。
- **`hott_theorems`** — 已证明的 HoTT 传输（transport）、路径广群、`ap` 与具体 `PathInt` 定理（见下文）。
- **`cubical`** — 区间运算、`Face`、`comp`、`Glue`。
- **`simplicial`** — `SimplicialSet`、`KanComplex`、`InfinityGroupoid`。
- **`infinity_category`** — `QuasiCategory`、`InfinityFunctor`、`MappingSpace`。
- **`infinity_topos`** — `Sieve`、`GrothendieckTopology`、`InfPresheaf`、`InfSheaf`、`InfinityTopos`、`GeometricMorphism`、`DescentObstruction`。
- **`kan_extension`** — `InfLeftKanExtension`、`InfRightKanExtension`、`PointwiseKanExtension`。
- **`fibration`** — `GrothendieckFibration`、`CartesianMorphism`。
- **`model_category`** — `QuillenModelStructure`、`WeakEquivalenceClass`、`CofibrationClass`、`FibrationClass`、`TrivialCofibration`、`TrivialFibration`、`CofibrantObject`、`FibrantObject`、`ModelHomotopyCategory`、`QuillenAdjunction`、`QuillenEquivalence`。
- **`operad`** — operad、`E_n` operad、∞-operad。
- **`number_theory`**（及 `number_theory_axioms`）— Peano 自然数、素数、整除性、模算术。
- **`coding`** — 二元 `[7, 4, 3]` Hamming 码与 Fano 平面 `PG(2, 2)`（见下文）。

### 同伦类型论定理（`core.math.hott_theorems`） {#homotopy-type-theory-theorems-core-math-hotttheorems}

`core.math.hott_theorems` 在不使用任何 `axiom` 声明的前提下，基于 `core.math.hott` 中的原语证明了传输（transport）、路径广群、函子性与整数路径性质：

| 分组 | 消解策略 | 已证明定理 |
| --- | --- | --- |
| 传输引理（`@verify(formal)`） | `proof by cubical` | `transport_concat`、`transport_refl`、`transport_const` |
| 类型的广群结构（`@verify(formal)`） | `proof by cubical` | `path_left_identity`、`path_right_identity`、`path_left_inverse`、`path_right_inverse`、`path_assoc`、`path_sym_sym` |
| `ap` 的函子性（`@verify(formal)`） | `proof by cubical` | `ap_concat`、`ap_sym`、`ap_id`、`ap_compose` |
| 具体 `PathInt` 与相等定律 | `proof by auto` | `path_refl_endpoints_equal`、`path_refl_source_is_base`、`path_refl_target_is_base`、`refl_paths_are_refl`、`path_inv_source_is_target`、`path_inv_target_is_source`、`path_inv_inv_source`、`path_inv_inv_target`、`path_trans_source_is_left_source`、`path_trans_target_is_right_target`、`path_trans_refl_right_target`、`path_trans_refl_left_source`、`path_eq_symmetric`、`path_eq_transitive`、`path_eq_congruence_succ`、`succ_injective`、`zero_neq_succ` |

### 代数编码（`core.math.coding`） {#algebraic-coding-core-math-coding}

`core.math.coding` 使用纯位算术实现了 `F_2` 上的完备 `[7, 4, 3]` 二元 Hamming 码，以及其重量为 3 的层级 —— 包含七条线的 Fano 平面 `PG(2, 2)`。码字为 `Int` 位掩码，其中坐标 `j ∈ 1..=7` 对应比特 `j - 1`，校验矩阵 `H` 的第 `j` 列为 `binary(j)`，因此坐标 `j` 处单比特错误的伴随式（syndrome）恰好等于 `j`。

| 条目 | 签名 / 值 | 语义 |
| --- | --- | --- |
| `HAMMING7_H1`、`HAMMING7_H2`、`HAMMING7_H3` | `0b1010101`、`0b1100110`、`0b1111000` | `[7, 4]` Hamming 码的校验矩阵行掩码 |
| `hamming_weight` | `fn(w: Int{>= 0}) -> Int` | 无循环 SWAR 置位计数（`result >= 0`） |
| `word_parity` | `fn(w: Int{>= 0}) -> Int` | 码重模 2（`0` 或 `1`） |
| `hamming_syndrome` | `fn(w: Int{>= 0, < 128}) -> Int` | 对合法码字返回 `0`，或返回唯一最近单比特错误的坐标 `1..=7` |
| `hamming_is_codeword` | `fn(w: Int{>= 0, < 128}) -> Bool` | 当且仅当 `hamming_syndrome(w) == 0` 时为 `true` |
| `hamming_correct` | `fn(w: Int{>= 0, < 128}) -> Int` | 纠正任意单比特错误（对合法码字为恒等映射） |
| `hamming_encode` | `fn(data: Int{>= 0, < 16}) -> Int` | 系统编码器，将 `d0..d3` 置于坐标 `3, 5, 6, 7`，校验位置于 `1, 2, 4` |
| `hamming_decode_data` | `fn(w: Int{>= 0, < 128}) -> Int` | 从码字中提取 4 位数据半字节（`0..15`） |
| `hamming_codewords` | `fn() -> List<Int>` | 按升序排列的全部 16 个码字 |
| `fano_lines` | `fn() -> List<Int>` | `PG(2, 2)` 的七条 Fano 线（以 7 位、重量为 3 的码字掩码表示） |
| `fano_lines_points` | `fn() -> List<List<Int>>` | 以 `{0..6}` 的三点子集 `{p, (p + 1) % 7, (p + 3) % 7}` 表示的七条 Fano 线 |

`core.math.coding` 中已证明的定理（`proof by auto`）：`hamming7_perfect_tiling`（围绕 16 个码字的半径为 1 的球体唯一地铺满全部 128 个 7 位字）与 `hamming7_weight_census`（精确重量分布 `1, 0, 0, 7, 7, 0, 0, 1`）。

```verum
mount core.math.coding.{
    hamming_correct,
    hamming_decode_data,
    hamming_encode,
    hamming_syndrome,
};

fn hamming_roundtrip() {
    let cw = hamming_encode(0b1011);
    let flipped = cw ^ (1 << 4);            // 翻转第 5 个坐标
    assert_eq(hamming_syndrome(flipped), 5);
    let repaired = hamming_correct(flipped);
    assert_eq(repaired, cw);
    assert_eq(hamming_decode_data(repaired), 0b1011);
}
```

### 范畴模型与律证据 {#categorical-models-and-law-evidence}

`InfinityCategory` 声明其对象类型 `Object`、态射箭头类型 `Arrow` 以及纯端点操作 `source` 和 `target`。对于 `p: &F`（其中 `F: InfPresheaf<C>`），`p.sections(c)` 是该预层在对象 `c` 处的截面（section）类型。沿 `f: C.Arrow` 的限制接受类型为 `p.sections(C.target(f))` 的截面，并返回类型为 `p.sections(C.source(f))` 的截面。来自另一个预层或另一个端点的截面需要这两个类型一致的证据。

站点（site）将范畴与该范畴上的拓扑配对。给定 `category: C` 和 `topology: J`（其中 `J: GrothendieckTopology<C>`），`Site.new(category, topology)` 构造一个 `Site<C, J>`。其 `category()` 和 `topology()` 方法借用所提供的值。例如，在仅有一个对象及其恒等箭头的范畴上，最粗拓扑要求筛（sieve）必须包含恒等箭头。而每个筛都覆盖的拓扑也接受空筛。

终结模型 `point_simplicial_set()` 实现了一个仅包含一个对象和一个箭头（类型均为 `()`）的 `InfinityTopos`。其预层表示使用空范畴。在每个维度上，唯一的空分量族对应于顶点 0 处的常单形。取面或退化操作会拒绝位于不同顶点处的单形。在该模型上，`is_presentable()` 返回 `true`，而 `is_cocartesian_closed()` 检查唯一箭头上求值与转置的两种复合。两个方法均返回 `Bool`。
[终结单点模型](https://github.com/verum-lang/verum/blob/main/core/math/examples.vr)

`SheafInfinityTopos<C>` 模型声明其 `Topology`、针对每个预层的层化（sheafification）类型以及针对其 Yoneda 嵌入的可表层类型。对于 `site: Site<C, X.Topology>`，`construct_sheaf_topos<C, X>(site)` 调用 `X.from_site(site)` 并返回调用方选定的模型 `X`。
[层与站点声明](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

对于几何态射 `f: X → Y` 和 `g: Y → Z`，`compose_geometric(f, g)` 返回从 `X` 到 `Z` 的态射。调用 `apply_direct_image(&simplex)` 先应用 `f` 的正像作用再应用 `g` 的正像作用。调用 `apply_inverse_image(&simplex)` 先应用 `g` 的逆像作用再应用 `f` 的逆像作用。两个中间范畴必须一致。`id_geometric<X>()` 提供保持输入单形不变的恒等作用。该库将伴随和左正合性声明存储为布尔值。对单形映射求值会检查其在该输入上的作用。
[几何态射声明](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

[`core.math.category`](https://github.com/verum-lang/verum/blob/main/core/math/category.vr) 暴露了带有显式对象和态射载体的 `Category<Obj, Mor>`。`Mor` 是一个扁平类型：`source` 和 `target` 是操作，而非限制态射连接哪些对象的索引。`compose(f, g)` 表示 **先 f 后 g**（g after f）。其签名不强制要求 `target(f) == source(g)`；通用模型必须显式处理该定义域条件。

`left_identity`、`right_identity` 和 `associativity` 方法返回 `Bool`。它们属于诊断性查询。协议一致性以及返回 `true` 并不确立泛化的范畴律，也不提供内核证明值。

[`core.math.concrete_accessible`](https://github.com/verum-lang/verum/blob/main/core/math/concrete_accessible.vr) 提供了实现 `Category<(), ()>` 的 `TerminalCategory`。它有一个对象和一个箭头，因此每对箭头都可复合。其恒等、复合、源和目标操作都是可执行的；律查询会比较由这些操作构造的表达式。源码检查、通用范畴消费者以及 VBC（Verum 字节码）序列化/执行都会演练这一具体模型。它不是 Set、Cat 或 Top 的实现，且该模块不提供泛化可及性或 Grothendieck 构造见证。

[`core.math.accessible`](https://github.com/verum-lang/verum/blob/main/core/math/accessible.vr) 在 `AccessibleCategory<Obj, Mor, kappa>` 和 `LambdaPresentable<Obj, Mor, C, lambda>` 中保留了载体，其中 `C` 必须实现 `Category<Obj, Mor>`。可表示对象的 `underlying_object` 返回 `Obj`。这些接口陈述了模型要求；它们的布尔查询并非正则性、可表示性或可及性的证明。写作 `axiom` 的声明仍然是显式假设。

[`core.math.category_finite`](https://github.com/verum-lang/verum/blob/main/core/math/category_finite.vr) 存储有限表示（finite presentations）。构造 `FiniteCategory` 或添加表项并不认证其满足范畴律。其恒等与复合查找 API 对于缺失条目返回空 `Text`，因此调用方绝不能将缺失条目解释为已确立的恒等或复合。

独立的[原生有限范畴检查器](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/category_algebra.rs)验证有限表示快照。它要求每个对象都有恒等态射且每对可复合态射都有复合结果，检查端点，并检验恒等律和结合律等式。它还会重新检查已存储的表项，包括那些受替换态射影响的条目。Verum 表示 API 不会自动调用该检查器，且枚举有限模型的成功验证并不证明关于无限范畴的命题。

### ∞-拓扑斯基础 {#topos-foundations}

顶层 `core.math` 模块从 `core.math.algebra` 重新导出 `OrthomodularLattice`，从 `core.math.analysis` 重新导出 `MeasurableSpace`，从 `core.math.category` 重新导出 `SymmetricMonoidalCategory`。

- **`quantum_logic`** — `EpistemicHilbertSpace`、测度、对易子（commutator）。
- **`giry`** — `ProbabilityMeasure`、Giry 单子、`LlmOracle`。
  使用 `FunctorProposal.new(name, log_prob)` 按词表顺序提供分数。神谕器（oracle）的 `softmax_probs(&proposals)` 按相同顺序为每个提议返回一个概率。在温度为 2 时，分数 `2 * ln(3)`、0 和负无穷分别产生概率 0.75、0.25 和 0。负无穷会屏蔽对应提议。空列表产生空列表。非空列表必须包含至少一个有限分数。该方法拒绝 NaN 和正无穷，且神谕器要求正的有限温度。
- **`epistemic`** — 有限断言图与状态覆盖。
  `Theory.is_covered_by(&witnesses)` 接受一个从断言 ID 到 `EpistemicStatus` 的映射列表。每个目标断言必须在至少一个映射中出现且处于其目标状态或更高级别的状态。不同的映射可以见证不同的断言。空目标可由空族覆盖。已撤回的目标断言仍需在其自身 ID 下提供见证。
  [理论与状态声明](https://github.com/verum-lang/verum/blob/main/core/math/epistemic.vr)

- **`cohesive`** — 凝聚结构（cohesive structure）：Π ⊣ Disc ⊣ Γ ⊣ coDisc。
- **`day_convolution`** — 有限 Day 卷积、Yoneda 单位元与 `CognitiveExtension`。
- **`sdg`** — 综合微分几何（synthetic differential geometry）：`D`、`TangentBundle`、`JetBundle`、`DifferentialForm`、`DeRhamComplex`、`SdgConnection`（`flat_connection`、`curvature`、`parallel_transport`）以及模态包装器 `ImModality` / `RhModality`。

#### 期望与相对熵 {#expectations-and-relative-entropy}

`MeasuredSpace` 提供 `integrate_reference`，用于在其参考测度上对标量可观测量积分。使用 `Shared.new(space)` 创建一次句柄，并将该句柄的克隆传递给同一参考测度上的各密度函数。`ProbabilityMeasure.new(density, reference)` 要求密度类型为 `fn(Float) -> NonNegative`，其中 `NonNegative` 来自 `core.math.constants`。构造函数会检查积分总质量与 1 的差值不超过 `1e-12`。`measure.expect(&observable)` 用密度对可观测量加权。密度为零的点贡献为零，即使该处的可观测量为无穷大。

例如，给点 0 和点 1 分别赋予参考权重 2 和 1。密度 `p = (1/8, 3/4)` 和 `q = (1/4, 1/2)` 分别给出概率 `(1/4, 3/4)` 和 `(1/2, 1/2)`。`p` 的均值为 0.75。以自然对数为底时，`kl_divergence(&p, &q)` 约为 0.130812，反向散度约为 0.143841。在 `q` 消失的位置具有正 `p` 质量的集合会产生正无穷大。`RadonNikodym.new(q, p)` 给出 `p` 相对于 `q` 的密度，在此例中点 0 处为 0.5，点 1 处为 1.5。构造函数会拒绝在 `q`-零测集上具有正 `p` 质量的情况。其导数在共同零测点上取值为零。

Dirac 测度在其所在点处对可观测量求值。使用 `giry_unit(reference, point)` 构造 Dirac 测度，或对密度测度使用 `measure.into_giry()`。`giry_map(mu, f, target)` 通过将可观测量与 `f` 复合来计算期望。`giry_bind(mu, kernel)` 将核的条件期望对 `mu` 积分。使用 `MarkovKernel.new(source, target, conditional)` 构造核，并传入与 `mu` 相同的共享源空间。要复合两个核，请将第一个核的目标空间与第二个核的源空间共享。

`core.math.quantum_logic.axiom_antitone(a, b)` 和 `axiom_orthomodular_law(a, b)` 接受实现 `PartialEq` 的 `OrthomodularLattice`。两者均从 `a.meet(b).eq(a)` 导出偏序关系。当 `a ≤ b` 时，前者检查 `b⊥ ≤ a⊥`，后者检查 `a ∨ (a⊥ ∧ b) = b`。当 `a ≤ b` 为假时，两个蕴含均成立。`core.math.examples` 中的 `Bool2` 和 `Pow2` 提供了这种相等性。

在 `core.math.day_convolution` 中，`Presheaf<C>` 为基范畴 `C: Category<Int, Int>` 携带了截面集句柄、限制函数和函子性函数。调用 `day_conv(base, f, g)` 可将该范畴上的两个预层配对。`convolve` 的五个参数分别是借用的卷积对象、实现 `SmcFull<C>` 的借用见证、目标对象以及分别枚举 `f` 和 `g` 在某对象处截面的两个函数。对于从 `a ⊗ b` 到目标对象的每个箭头，结果都会为每对截面包含一个 `FactorizationTriple`。其公共字段为 `obj_a`、`obj_b`、`mor`、`fa` 和 `gb`。该列表是余端（coend）的自由表示。计算余端本身需要按沿态射的重索引关系取商。
[Day 卷积声明](https://github.com/verum-lang/verum/blob/main/core/math/day_convolution.vr)

`cohesive_topos_data<H, M>` 接受实现 `CohesiveStructure<H>` 的模型，并在 `CohesiveToposData<H>` 记录中收集其基拓扑斯、四个函子、三个复合模态以及三个伴随见证。`differentially_cohesive_data<H, M>` 接受 `DifferentiallyCohesive<H>` 模型，并在 `DifferentiallyCohesiveData<H>` 中包含其三个无穷小模态和另外两个伴随。两者均要求 `H: InfinityTopos`。模型提供关于整数对象句柄的同步函数。

`composed_apply<H>(&modality, &handle)` 应用一次内层函数，并将其结果传递给外层函数。该模态保留其声明的环境拓扑斯 `H`。当内层函数加 4 而外层函数将结果乘以 3 时，复合后的形状模态将句柄 `5` 映射为 `27`。
[凝聚结构声明](https://github.com/verum-lang/verum/blob/main/core/math/cohesive.vr)

为载荷构造变换后的对象并证明凝聚律需要具体的环境模型和经过验证的比较映射。`sdg` 中的模态包装器暴露其底层值。
[SDG 声明](https://github.com/verum-lang/verum/blob/main/core/math/sdg.vr)

#### 有限 Čech 覆盖 {#finite-čech-covers}

`core.math.infinity_topos.compute_cech_nerve(&cover, target, max_level)` 返回 `Result<CechNerve, CechNerveError>`。在层级 `k`，一个分量由覆盖中的 `k + 1` 个有序位置组成。该索引表示 0 到 5 级，并且在所请求的层级中最多接受 `MAX_CECH_COMPONENTS`（1,000,000）个分量。它在分配覆盖副本之前检查总数，并按需计算各个元组。

`component_count(level)` 给出元组的数量。`component(level, ordinal)` 按字典序位置顺序返回其成员句柄。`face(level, ordinal, position)` 移除一个位置，`degeneracy(level, ordinal, position)` 重复一个位置。这些操作返回 `Maybe`。位于不同位置的相等句柄保留各自独立的序数（ordinal）。对于覆盖 `[1001, -12]`，层级 1 中序数为 2 的分量表示 `[-12, 1001]`，其面分别具有序数 0 和 1。

`check_descent(&restrictions, &local_sections, &nerve, candidate)` 检查有限集合值预层的一个候选全局整数截面。请提供实现 `CechRestrictions` 的对象，使其 `to_member` 将候选者限制到某个覆盖成员上，而 `from_first` 和 `from_second` 将两个局部截面限制到同一个有序重叠上。非空覆盖需要层级 1。该检查精确比较所有局部截面及每个有序重叠。失败会指出缺失的数据或第一个不一致处。成功仅验证该候选者本身。对于每个匹配族的截面存在性、唯一性以及高阶下降（descent）还需要额外的数学证据。

调用方需首先提供限制映射，并在检查候选者之前处理 `compute_cech_nerve` 返回的 `Result`。
[有限 Čech 声明](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

### 杂项 {#miscellaneous}

- **`complex`** — 复数（`Complex<T>`）。
- **`category_finite`** — 有限范畴表示：对象、态射、恒等表与复合表。
- **`bitvec`** — 面向经验证硬件与密码学的定长位向量。
- **`observational`** — 观察类型论（`OttType`、`OttValue`、`OttEqResult`）。
- **`examples`** — 涵盖代数、范畴、单纯与拓扑层的参考实现示例。
- **`internal`** — `core.math.bytecode.FunctionBody` 生成用于标量运算、位计数和读取张量元数据的无分支 VBC。`core.math.mlir.MLIRBuilder` 生成标量运算的 MLIR。`emit` 推断结果类型，`emit_typed` 检查结果类型是否与指定类型一致。两个构建器都会在追加指令前检查操作数的类型及其是否属于当前构建器。`finish` 返回字节序列或模块文本，不执行生成的代码。

  在 `core.math.internal` 中，`ffi_symbol` 从传入的 `FFIExport` 条目中查找库名和符号名都完全匹配的项。没有匹配项或存在多个匹配项时，函数返回错误。`ffi_call_raw` 在调用已注册的适配器之前检查参数个数。适配器接收零到三个 `USize` 参数，并返回一个 `USize` 值。查找时不会加载库，也不会将整数当作函数地址。

  `copy_bytes` 和 `fill_bytes` 在写入前会检查整个范围。如果源范围和目标范围在同一个可变字节切片中重叠，请使用 `copy_bytes_within`。`compare_bytes` 将各字节按无符号整数进行比较，零字节也参与比较。范围无效时返回 `Result.Err(ByteSpanError)`。

  `Value.from_int(n)` 返回 `IntegerValue`。有符号 48 位整数范围内的值可以直接存入一个 VBC 字中。超出该范围的值存储在 `IntegerValue` 拥有的 `I64` 中。`to_int()` 可还原原始整数。虚拟机表中的索引不能用作内联字。

- **`simple` / `advanced`** — 便捷 API / 细粒度 API。
  `core.math.advanced.Workspace.from_buffer(&mut bytes, first, length)` 借用现有 `List<Byte>` 的一段范围。当该范围位于已初始化列表内且其字节占据连续地址时，返回 `Maybe.Some(workspace)`。空范围有效。越界位置以及由字长大小字节槽构成的非空跨度返回 `Maybe.None`。该工作区使用所提供的主机可寻址存储。

  `workspace.alloc(size, alignment)` 返回长度恰好为 `size` 字节的可变切片。对齐量必须是 2 的正整数次幂，且在实际存储地址（包括子切片的起始位置）处测量。空间不足和无效对齐会返回 `Maybe.None` 并保留游标位置。零字节请求可能会消耗对齐填充。没有字节地址的空存储支持对齐量 1。`capacity()` 报告原始长度，`used()` 包含填充字节，`remaining()` 报告仍可用的空间。在返回切片的最后一次使用之后，`reset()` 会使整个缓冲区重新可用并保留其内容。

  若要执行连续预留，请将工作区传递给接受 `&mut Workspace` 的函数。在从 `Maybe.Some` 提取的局部工作区上直接执行第二次 `alloc`，即使在第一个切片最后一次使用之后，仍可能会报告 `E312`。
- **`tactics`** — 用于证明自动化的策略（tactic）库。

---

## 基础与框架包 {#foundational-and-framework-packages}

除科学计算和纯数学层外，`core.math` 还包含四个子目录及一组顶层 MSFS 与 Diakrisis 模块，用于支撑形式化元分类、证明边界审计以及跨框架互操作。

:::info{title="区分已证明定理与 @framework 公理"}
该分支中的模块结合了两种截然不同的声明：

- **已证明的 `theorem` 声明**由 Verum 验证栈（`proof by auto`、`proof by cubical` 等）消解，除其显式引用的符号外不引入任何新的外部假设。
- **`@framework(<corpus>, "<citation>")` `axiom` 声明**是显式的信任边界公设，引用外部数学文献中的结论。每个对 `@framework` 公理的传递依赖都会记录在证明证书中，并可通过 `verum audit --framework-axioms` 枚举。
:::

### `core/math/` 下的子目录 {#subdirectories-under-core-math}

| 子目录 | 环层级 | 内容 | 已证明定理 vs `@framework` 公理 |
| --- | --- | --- | --- |
| `frameworks/` | Ring 5（`frameworks.msfs.key_symbols` 位于 Ring 2） | 外部引文包：`lurie_htt`、`schreiber_dcct`、`connes_reconstruction`、`petz_classification`、`arnold_catastrophe`、`baez_dolan`、`diakrisis`（元分类器）、`diakrisis_biadjunction`、`diakrisis_stack_model`、`diakrisis_extensions`、`diakrisis_acts`；嵌套子目录 `owl2_fs/`（涵盖 `types`、`count`、`object_property`、`data_range`、`class_expr`、`class_axiom`、`object_property_axiom`、`data_property_axiom`、`datatype_definition`、`key`、`assertion` 的 W3C OWL 2 直接语义）、`msfs/`（`baseline`、`key_symbols`、`self_containment`、`strcat`、`axis_surface`）、`bounded_arithmetic/`（`v_0`、`v_1`、`s_2_1`、`v_np`、`v_ph`、`i_delta_0`）；以及运行时目录 `registry`（`FrameworkClass`、`FrameworkRecord`、`FrameworkRegistry`、`populate_canonical_standard`、`populate_diakrisis_extensions`、`populate_msfs_catalogue`、`populate_bounded_arithmetic_family`、`populate_full_canonical`、`registry_meta_classifier_unique`）。 | 几乎全部为 `@framework` 公理，并配套纯运行时注册表辅助函数（`registry.vr`）。 |
| `foundations/` | Ring 5 | `self_recognition` —— Verum 内核规则的参数化见证镜像（`k_refine_depth_strict_comprehension`、`k_univ_predicative_hierarchy`、`k_pos_strict_positivity_blocks_berardi`、`k_norm_strong_normalisation_under_prop_axioms`、`k_fwax_prop_only_admission`、`k_adj_unit_identity`、`k_adj_counit_identity`、`ladder_nu_strict_monotonicity`、`articulation_hygiene_no_overlap`）。 | 仅包含 `@framework(diakrisis, ...)` 公理（无已证明的 `theorem` 声明）。 |
| `rich_s/` | Ring 2 | 合理丰富元理论（Reasonable Rich-Metatheory）`(R1)`–`(R5)` 载体（`conditions`：`RichS`、`RobinsonQInterpretation`、`ModelInU2`、`GodelCoding`、`AccessibilityWitness`、`LambekScottAdjunction`）、典型成员（`examples`：ZFC、NBG、MLTT、CIC、HoTT、Cubical HoTT、linear+!、Eff、Lurie ∞-topos、cohesive、NCG、motivic）以及独立性反例见证（`non_examples`）。 | 仅包含 `@framework(msfs, ...)` 公理。 |
| `s_definable/` | Ring 2 | S-可定义结构类 `S_S`（`class_s_s`：`SSMembership`、`RefinedSSMembership`）、引理 3.4 公理与载体（`axioms`、`lemma_3_4`：`FormallySDefinable`）以及 `theorems`。 | 混合：`class_s_s` 和 `axioms` 声明 `@framework(msfs, ...)` 公理；`lemma_3_4.vr` 重导出这些公理并证明 `msfs_lemma_3_4_outputs_in_s_s_global`；`theorems.vr` 证明 `msfs_ss_local_implies_global`、`msfs_ss_either_flag_implies_global` 和 `msfs_refined_ss_depth_nonneg`。 |

### 顶层 Diakrisis 与 MSFS 模块 {#top-level-diakrisis-and-msfs-modules}

| 模块 | 环层级 | 关键类型与可执行载体 | 已证明 `theorem` vs `@framework` `axiom` 边界 |
| --- | --- | --- | --- |
| `core.math.strata` | Ring 2 | `MathObject`、`Stratum`（`L_Fnd`、`L_Cls`、`L_Cls_top`、`L_Abs`）、`math_stratum_tag`、构造性见证（`StratumDefinabilityWitness`、`StratumMembershipWitness`、`StratumExclusionWitness`、`EmptyStratumRefutation`、`NonCollapseWitness`、`StrictInclusionWitness`、`ConcreteStrictInclusionWitness`、`infty_cosmoi_no_max1_witness`、`strata_non_vacuity_witness`） | 仅包含 `@framework(msfs, ...)` 公理（命题 2.2 / 2.3 与 `L_Abs = ∅` 反驳） |
| `core.math.stack_model` | Ring 3 | `Universe`、`universe_as_text`、`universe_eq`、`universe_lt`、`StackArticulation` | 仅包含 `@framework(diakrisis, ...)` 公理（宇宙上升 `κ_1 → κ_2`、Drake 反射、不可表示性、紧 2-不可达基数界限） |
| `core.math.meta_cls` 与 `core.math.meta_cls_theorems` | Ring 2 | `MetaClsWitness`、`MetaClsTopWitness`、`CanonicalMaxClassifierWitness`、`CanonicalPhiFWitness`、`EssentialSurjectivityPhiFWitness`、`FullFaithfulPhiFWitness`、`WhiteheadLiftWitness`、`MetaCategoricityWitness`、`StructuralMultiplicityWitness` | 分离：`meta_cls.vr` 声明 `@framework(msfs, ...)` 步骤公理；`meta_cls_theorems.vr` 在这些见证上将 `msfs_theorem_9_3_meta_categoricity_full`、`msfs_theorem_9_4_structural_multiplicity_full` 与 `msfs_theorem_9_6_meta_classification_stabilization_full` 证明为 `theorem` |
| `core.math.syn_mod_axioms` 与 `core.math.syn_mod` | Ring 2 | `Syn(F)` / `Mod(F)` 范畴载体与可及性桥接 | 分离：`syn_mod_axioms.vr` 声明 `@framework(msfs, ...)` 公理；`syn_mod.vr` 将 `msfs_definition_3_3_o2_via_accessibility` 与 `syn_mod_lemma_3_4_steps_2_3` 证明为 `theorem` |
| `core.math.absolute_layer` | Ring 2 | `FSWitness`、`Pi4Witness`、`Pi3MaxWitness`、`RefinedLAbsWitness`、`sample_fs_non_vacuity_witness` | 仅包含 `@framework(msfs, ...)` 公理（定义 4.4 与 AFN-T 步骤桥接） |
| `core.math.dual_absolute_layer` 与 `core.math.dual_absolute_layer_theorems` | Ring 2 | `DualConditionFS`、`DualConditionPi4`、`DualConditionPi3Max`、`DualLAbsCandidate`、`AcOcMoritaDualityWitness` 与见证步骤协议 | 分离：`dual_absolute_layer.vr` 声明 `@framework(msfs, ...)` 公理；`dual_absolute_layer_theorems.vr` 将 `msfs_theorem_10_4_ac_oc_morita_duality_full` 证明为 `theorem` |
| `core.math.diakrisis_primitive` | Ring 2 | `DiakrisisPrimitive`、`RefinedDiakrisisPrimitive`、`CanonicalDiakrisisPrimitive`、`canonical_diakrisis_primitive`、`canonical_refined_diakrisis_primitive` | 已证明 `theorem`（`diakrisis_refined_t_alpha_rank_nonneg`）；零 `axiom` 声明 |
| `core.math.open_question` | Ring 2 | `OpenQuestionStatus`（`OqClosed`、`OqOpen`、`OqClosedByLP`）、`OpenQuestion`、`ConcreteOpenQuestion`、`open_question_is_closed_status`、`open_question_is_open_status`、`msfs_open_question_q1`..`q5`、`msfs_open_questions_registry` | 已证明 `theorem`（`open_question_status_dichotomy`）；零 `axiom` 声明 |

---

## 另请参阅 {#see-also}

- **[simd](/zh/docs/stdlib/simd)** — `math.tensor` 在底层使用的 SIMD 向量。
- **[intrinsics](/zh/docs/stdlib/intrinsics)** — 原始 CPU/GPU 原语。
- **[theory_interop](/zh/docs/stdlib/theory-interop)** — 理论注册表、翻译、相干性审计以及使用 `math.infinity_topos`、`math.kan_extension` 和 `math.giry` 的 MSFS 坐标。
- **[action](/zh/docs/stdlib/action)** — 与 `core.math` 配对的 DC 侧演绎（enactment）与 Kleisli 单子目录。
- **[architecture](/zh/docs/stdlib/architecture)** — `@arch_module` 基础与 MSFS 层级注解。
- **[proof](/zh/docs/stdlib/proof)** — 用于验证数学模块义务的证明证书。
- **[验证 → 立方与 HoTT](/zh/docs/verification/cubical-hott)** — 由 `math.hott` 与 `math.hott_theorems` 建模的立方路径类型。
- **[验证 → 框架公理](/zh/docs/verification/framework-axioms)** — 审计 `core.math.frameworks` 中的 `@framework` 公设。
