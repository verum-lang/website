---
sidebar_position: 5
title: "intrinsics（内建函数）"
description: "700+ 个编译器内建函数——涵盖算术、位运算、浮点、内存、原子操作、张量、GPU、运行时与底层硬件操作。"
status: partial
locale: "zh"
canonicalId: "stdlib/intrinsics"
canonicalSha256: "8e42afac8db60021"
slug: "/zh/docs/stdlib/intrinsics"
---

# `core.intrinsics` — 编译器内建函数 {#core-intrinsics-compiler-intrinsics}

编译器在 Verum 代码与 CPU/运行时操作之间提供的桥梁。更高层的标准库模块会使用安全 API 封装这些内建函数；本页面向运行时作者、驱动开发者及微优化专家，完整列举了底层原始接口。

共有 **约 700 个公共内建函数**，分布在 26 个文件中，按类别分组如下。

| 类别 | 文件 | 大致数量 |
|---|---|---|
| [算术](#arithmetic) | `arithmetic.vr` | 100+ |
| [位运算](#bitwise) | `bitwise.vr` | 40+ |
| [浮点](#float) | `float.vr` | 100+ |
| [原子操作](#atomic) | `atomic.vr` | 80+ |
| [内存](#memory) | `memory.vr` | 50+ |
| [类型信息](#type-info) | `type_info.vr` | 10 |
| [类型与字节转换](#conversion) | `conversion.vr` | 40+ |
| [控制流](#control) | `control.vr` | 20 |
| [平台信息](#platform) | `platform.vr` | 10 |
| [SIMD](#simd) | `simd.vr` | 10 |
| [张量](#tensor) | `tensor.vr` | 70+ |
| [GPU](#gpu) | `gpu.vr` | 50+ |
| [运行时](#runtime) | `runtime/*.vr` | 80+ |
| [底层硬件](#low-level) | `lowlevel/*.vr` | 90+ |

你在源码中会见到以下注解：
- `@vbc_direct_lowering` —— VBC（Verum 字节码）为其提供专用操作码。
- `@llvm_only` —— 仅在降级到 LLVM 时可用（在 VBC 解释器中不可用）。
- `@requires_runtime` —— 需要特定的运行时特性（如线程支持等）。
- `@inline(always)` —— 编译器将始终内联。
- `@target_feature("…")` —— 需要特定的 CPU 特性。

---

## 未实现的内建键 {#unimplemented-intrinsic-keys}

如果函数声明使用了未注册的 `@intrinsic` 键，在调用时会触发陷阱（trap）。例如，派生 Ed25519 公钥需要 `verum.ed25519.keygen`，而诊断信息会给出缺失的键名。X25519 标量乘法则已具备注册的 VBC 操作。

以下函数族仍包含尚未注册实现的操作。计数对应源码树中不同键的数量；目标选择可能会将某个声明从特定构建中排除。

| 函数族 | 键数量 | 受影响的代码 |
|---|---|---|
| `verum.crypto.*` | 54 | 加速摘要与密码后端 |
| `verum.libm_deterministic.*` | 34 | 可复现浮点运算 |
| `verum.quic.*` | 17 | QUIC 传输 |
| `verum.tls.*` | 17 | TLS 记录层 |
| `verum.k8s.*` | 12 | Kubernetes 客户端 |
| `verum.p256.*` | 10 | NIST P-256 |
| `verum.bpf.*` | 11 | eBPF 程序加载 |
| `verum.spiffe.*` | 11 | SPIFFE 身份 |
| `verum.h3.*` | 10 | HTTP/3 客户端与服务端 |
| `verum.pq.*` | 9 | 后量子签名与密钥封装 |
| `verum.vault.*` | 9 | Vault 密钥管理 |

[预编译器报告](/zh/docs/tooling/cli)会标出特定构建中受影响的模块和操作。即使某项 API 已声明，在调用时仍可能失败。

## 各子模块一致性状态 {#conformance-status-by-submodule}

状态遵循[状态约定](./status-convention.md)；各模块的深入审计结果位于 `core-tests/intrinsics/<module>/audit.md`。“双层”表示该测试套件在 `verum test --interp` 和 `--aot` 下均已通过。

| 子模块 | 状态 | 现状 |
|---|---|---|
| `arithmetic` | ⚠️ partial | 对于整数加法、减法和乘法，泛型 checked 与 saturating 函数会使用操作数的声明范围；其余操作族仍需单独验证。 |
| `bitwise` | ✅ complete | 双层全绿（127/127）。 |
| `float` | ⚠️ partial | 解释器 85 项在线；7 项挂起（`roundeven/rint/nearbyint`、`minimum/maximum`、`is_subnormal`/符号分类需要新操作码）；AOT libm 集群未完成（`fneg`/`fms`、`hypot`/`cbrt`/`expm1`/`log1p`/`powi`）。 |
| `memory` | ⚠️ partial | 值级操作与原始指针桥接已覆盖。`memcpy`、`memmove`、`memset`、`memcmp` 和 `secure_zero` 均接受整数地址或指针，且 `ptr_is_aligned_to` 可用。 |
| `atomic` | ⚠️ partial | 解释器 30/30；AOT 25/30（AOT 下的 compare-and-swap `(observed, succeeded)` 元组存在缺陷 — ATOMIC-CAS-AOT）。 |
| `type_info` | partial | 类型属性在两个执行层中均保留声明见证。`needs_drop<T>()` 会读取声明的析构计划；不完整的见证会被拒绝。 |
| `conversion` | ⚠️ partial | 字节序结果在解释器和 AOT 中存在表示失败问题；参见[字节转换限制](#byte-conversion-limitations)。Float32 位重解释同样存在 AOT 限制。 |
| `control` | ⚠️ partial | 双层 36/36；1 项挂起（泛型 `expect<T>` 在算术运算中结果标签错误）。 |
| `platform` | ✅ complete | 双层全绿。 |
| `tensor` | ⚠️ partial | 完整接口已在解释器中通过真实 CPU 内核运行，且其一致性测试套件全部通过，无跳过项。所有张量内建函数使用的线格式 `[dst][mode?][arg-registers]` 现已成为发射器与解释器共享的单一权威规范；早期审计发现约七十个操作中有三十个偏离了该格式，因此本页中的操作表均直接对照枚举验证，而非手工维护。**提前编译 (AOT)：** 核心操作（`new`、`fill`、`from_slice`、元素访问、`binop`、`unop`、`matmul`、`reduce`、`reshape`、`transpose`、`softmax`、`clone`）会编译为真实代码；其余操作均会在运行时抛出标明自身名称的错误，而不是在链接时失败。 |
| `simd` / `gpu` | ❔ undocumented | 两个接口均尚未正式文档化。`simd` 正在等待修复一个导致内建查找不确定的名称解析缺陷，以及等待 splat 与 reduce 操作落地；`gpu` 正在等待操作数形态修正及首个一致性测试套件。请将两者视为暂不可用，而非仅仅未测试。 |
| `lowlevel/*` | ⚠️ partial | 架构文件（x86_64/aarch64/kernel/mmio）仅作审计（特权指令/@llvm_only）。伞状模块的跨平台接口（`CpuCapabilities`、`detect_capabilities()`、SIMD 宽度常量）已由套件覆盖；**CFG-CONST-SELECT-1** 已定位（const 项上的 `@cfg` 会走回退分支——在 aarch64 上 `MAX_SIMD_WIDTH` = 128）。 |
| `runtime/tier,time,text,mem_raw,cbgr` | ⚠️ partial | 完整套件，解释器全绿；各模块的 AOT 遗留问题参见对应审计。 |
| `runtime/sync` | ⚠️ partial | 解释器控制项与 `--exact` 下的定向 AOT 检查覆盖了所声明的引用层与可变性签名。 |
| `runtime/os` | ⚠️ partial | 单元测试 + 集成测试 + **性质定律**（UTF-8 域上的往返恒等性、seek 代数、删除生命周期）—— 解释器 9/9。 |
| `runtime/io` | ⚠️ partial | 单元测试 + **引擎代数性质定律**（无 fd 漂移探针）—— 解释器 6/6。注册接口归属于网络测试套件。 |
| `runtime/tls` | ⚠️ partial | 槽位代数与缺失槽位行为已有回归控制：读取缺失槽位会返回空指针。 |
| `runtime/scripting` | ⚠️ partial | 解释器控制项覆盖结果分类、粘性 `last_error_kind`、全局变量、沙箱 fuel 及 List 编组。由于缺乏编译器钩子，AOT 会报告失败结果类型 4。 |
| `runtime/async_ops` / `runtime/syscall` | ❔ undocumented | 有意保留的仅审计例外：异步接口在 `core-tests/async/intrinsics/` 中进行一致性测试；原始系统调用则是可移植性雷区（系统调用号因平台而异）。 |
| `mod` umbrellas | ⚠️ partial | 显式重导出列表已固定为绿灯。**UMBRELLA-REEXPORT-RESOLVE-1**：通过伞状模块花括号挂载进行的通配符重导出在每次运行时解析具有不确定性（受 map 遍历名称索引影响）—— 套件中已提交验收阻断项。 |

跨模块开放缺陷类别：MEM-PTR-DEREF-TIER0-1、UMBRELLA-REEXPORT-RESOLVE-1、ARCHIVE-GENERIC-BODY-NIL-1（烘焙泛型体与本地孪生体不一致——针对算术测试集已由 SERIALIZE-STUB-IDENTITY-1/v20 修复；更大范围清查待定）、LITERAL-SIZED-ALIAS-COERCE-1（裸 `Int` 字面量与烘焙自由函数的 `USize`/`ISize` 参数）、CFG-CONST-SELECT-1、INTERP-SWEEP-ISOLATION-1（threads=16 时的跨测试污染）。

---

## 算术 {#arithmetic}

面向 `T: Numeric` 的泛型算术。多种变体覆盖了 checked（检查溢出）/ wrapping（回绕）/ saturating（饱和）/ overflowing（报告溢出）语义。

对于相同类型的整数参数，如果精确结果超出该类型的范围，`checked_add`、`checked_sub` 和 `checked_mul` 会返回 `None`。对应的 `saturating_add`、`saturating_sub` 和 `saturating_mul` 会将结果钳位到最近的边界。例如，以 `UInt8` 相加 250 和 10，检查溢出加法返回 `None`，饱和加法返回 255；而使用 `Int64` 操作数时，同样调用会分别返回 `Some(260)` 和 260。

```verum
// 基础运算
add<T>(a: T, b: T) -> T         sub<T>(a, b) -> T        mul<T>(a, b) -> T
div<T>(a, b) -> T                rem<T>(a, b) -> T        neg<T>(a) -> T
abs<T>(a) -> T                   signum<T>(a) -> T

// 检查溢出 —— 溢出时返回 None
checked_add<T>(a, b) -> Maybe<T>    checked_sub / checked_mul / checked_div
checked_rem / checked_neg / checked_shl / checked_shr

// 溢出报告 —— 返回 (result, overflowed: Bool)
overflowing_add<T>(a, b) -> (T, Bool)
overflowing_sub / overflowing_mul / overflowing_neg
overflowing_shl / overflowing_shr

// 回绕 —— 模算术，不会溢出
wrapping_add<T: Integer>(a, b) -> T       wrapping_sub / wrapping_mul
wrapping_neg / wrapping_abs / wrapping_shl / wrapping_shr

// 饱和 —— 钳位至 T.MIN / T.MAX
saturating_add<T>(a, b) -> T      saturating_sub / saturating_mul
saturating_div<T: Integer>(a, b) -> T
saturating_neg / saturating_abs

// 比较
eq<T>(a, b) -> Bool        ne / lt / le / gt / ge
min<T>(a, b) -> T          max<T>(a, b) -> T        clamp<T>(x, lo, hi) -> T

// 宽算术
widening_mul<T: Integer>(a, b) -> (T, T)          // 低位、高位
widening_mul_signed<T: Integer>(a, b) -> (T, T)
carrying_add<T: Integer>(a, b, carry: Bool) -> (T, Bool)
borrowing_sub<T: Integer>(a, b, borrow: Bool) -> (T, Bool)

// 辅助工具
leading_sign_bits<T>(a) -> Int
ilog2<T>(a) -> Int                       ilog10<T>(a) -> Int
is_power_of_two<T: Integer>(a) -> Bool
checked_next_power_of_two<T: Integer>(a) -> Maybe<T>
wrapping_next_power_of_two<T: Integer>(a) -> T
```

`widening_mul` 返回声明整数宽度下无符号乘积的低半部分和高半部分。`widening_mul_signed` 将两个操作数均解释为该宽度的有符号二进制补码值。`carrying_add` 和 `borrowing_sub` 在相同宽度下返回无符号进位或借位，即使参数为有符号类型也是如此。例如，将两个 `255_u8` 相乘会生成 `(1_u8, 254_u8)`。这些字宽操作通过 `core.base.protocols.Integer` 接受原生整数及其透明别名。当 `T: Integer` 时，使用 `as T` 转换 `UInt128` 值会采用目标类型的位宽和符号性。例如，`254_u128` 在 `Int8` 下变为 `-2_i8`，在 `UInt8` 下变为 `254_u8`。用户定义的记录可以通过 `Mul` 等运算符协议来提供算术能力。

同时还提供了指定位宽的变体（如 `wrapping_add_u32`、`saturating_mul_u8`），以避免在热路径上发生泛型实例化。

### 陷阱形式的 Panic 条件 {#panic-conditions-on-the-trapping-forms}

非 `checked` / 非 `wrapping` / 非 `saturating` 运算在以下输入下会触发 panic。若需在不触发 panic 的情况下恢复，请使用 `checked_*` 系列函数。

| 操作 | 触发 panic 的情况（有符号整数 T） | 浮点行为 |
|----|-------------------------------|-----------------|
| `add` / `sub` / `mul` | 上溢 / 下溢 | IEEE 754 —— 饱和至 `±inf` |
| `div` | `b == 0`；**以及** `T.MIN / -1`（数学结果不可表示） | `x / 0.0 = ±inf`；`0.0 / 0.0 = NaN` |
| `rem` | `b == 0`；`T.MIN % -1` | IEEE 754 |
| `neg` / `abs` | `T.MIN`（数学结果 `\|T.MIN\|` 不可表示） | 翻转符号 / `abs(NaN) = NaN`，`abs(±inf) = +inf` |
| `wrapping_div` / `wrapping_rem` | `b == 0`（`T.MIN / -1` 组合会回绕而不是 panic） | n/a |

`signum` 是全函数：对整数返回 `-1` / `0` / `1`；对浮点 NaN 返回 NaN。无符号类型 `T` 上的 `add` / `sub` / `mul` 为对应位宽上的常规模算术，绝不会因溢出而 panic。

### 一致性状态 — arithmetic ⚠️ partial {#conformance-status-arithmetic-partial}

测试套件：`core-tests/intrinsics/arithmetic/`
（单元测试 + 性质测试 + 集成测试 + 回归测试 + `audit.md`）。
**`--interp` 下 106 个活跃测试全绿；42 个 `@ignore` 挂起项。**

**已验证（解释器）：** `add` `sub` `mul` `div` `rem` `neg` `abs`
`abs_signed` `signum`；`checked_add/sub/mul/div`（含 `_u64`）；
`add_overflow` `sub_overflow` `mul_overflow` **及 `overflowing_add/sub/mul` 别名**；`wrapping_add/sub/mul/neg/shl/shr`（Int）以及指定位宽的 `wrapping_*_u8/_i8/_u32`；`saturating_mul/neg/abs` 及 `saturating_*_u8/_u16/_u32/_i32`；`ilog2`。算术套件也在小整数上测试了 `min`、`max` 和 `clamp`。这些泛型自由函数在源码定义中使用了浮点的 `minnum` 和 `maxnum`。若需精确的整数序比较，请使用接收者方法 `x.min(y)`、`x.max(y)` 和 `x.clamp(lo, hi)`。

**算术降级：**

- **比较包装器 `eq/ne/lt/le/gt/ge`** —— `emit_intrinsic_direct_opcode` 此前没有针对 `EqI/NeI/LtI/LeI/GtI/GeI` DirectOpcode 的分支，导致这些返回 Bool 的包装器落入 `LoadNil` 回退路径（空存根）。现已改为发射 `CmpI`。已转绿。
- **`overflowing_add/sub/mul`** —— 补充了缺失的注册表别名（此前它们没有条目，会静默降级为 `nil`）。已转绿。
- **`checked_neg` / `checked_abs` 位宽** —— 泛型形式现在会发射 `width=64, signed=1` 字节，供解释器的 `CheckedNeg`/`CheckedAbs` 处理程序读取（对 AOT + 直接 `@intrinsic` + 新建用户包装器均正确）。不过在标准库包装器下仍受限于下述名称冲突。

**挂载名称解析：**

- **`checked_neg`/`checked_abs` + `saturating_add/sub/neg/abs` —— 裸名冲突已修复。** 这些函数此前会解析到未挂载的 `core.math.checked.*` 重载（返回 `CheckedResult`/`nil`），而不是显式挂载的 intrinsics 版本，因为解析器按参数类型对候选排序时，带类型的 `Int` 参数（`Int.MAX`）匹配到了具体的 `Int64` 签名。现在显式 `mount X.{name}` 将直接拥有该裸名。`SaturatingNeg`/`SaturatingAbs` 的位宽字节发射也已同步修复（在冲突不再掩盖该问题后暴露出来）。

**未解决缺陷（已标记 `@ignore`）：**

- **(B) 缺失注册表条目 —— `is_power_of_two`、`checked_rem`。** 缺少 `lookup_intrinsic` 条目 → 归档体为 `LoadNil` 存根。
- **(D) 嵌套调用分发 —— `mul(a, add(b,c))`。** 外层内建函数被错误计算为内层函数（得到 `a + b + c` 而非 `a·(b+c)`）。
- **`ARITH-MISSING-INTRINSICS-1`。** `overflowing_neg/shl/shr`、`wrapping_div/rem/abs`、`wrapping_next_power_of_two`、`widening_mul[_signed]`、`carrying_add`、`borrowing_sub`、`checked_shl/shr`、`checked_next_power_of_two`、`ilog10`、`leading_sign_bits`、`saturating_div` 尚无注册表/分发实现。

在 (A)–(D) 修复之前，请优先使用运算符形式（`==`、`<`、`+`、`*` 等）和指定位宽的内建函数（`saturating_add_u32` 等），而非泛型自由函数。

---

## 位运算 {#bitwise}

```verum
bitand<T>(a, b) -> T        bitor / bitxor
bitnot<T>(a) -> T

shl<T>(a, n: Int) -> T      shr (arith)  lshr (logical)  ashr (arith)
rotl<T>(a, n) -> T          rotr<T>(a, n) -> T
fshl<T>(a, b, n) -> T       fshr<T>(a, b, n) -> T       // 漏斗移位（funnel shift）

clz<T>(a) -> Int            // 前导零计数
ctz<T>(a) -> Int            // 尾随零计数
popcnt<T>(a) -> Int         // 置位计数（population count）
leading_ones<T>(a) -> Int   trailing_ones<T>(a) -> Int

bswap<T>(a) -> T            bitreverse<T>(a) -> T
byte_swap_bits<T>(a) -> T
```

定长变体：`clz_u32`、`ctz_u64`、`popcnt_u64` 等。

所有泛型形式均在 **64 位宽度**下运行（VBC 整数值在运行时为 i64 —— 与[算术](#arithmetic)模型相同）。`_u32` 计数变体则保证位宽正确：`clz_u32` 会减去 32 位载体的冗余高位（`clz64(x) - 32`），`ctz_u32` 会设置一个哨兵位（`ctz64(x | 1<<32)`），使得全零字返回 `32` 而非 `64`。

`byte_swap_bits` 会翻转*每个字节内部*的比特顺序（字节位置保持不变）—— 满足恒等式 `byte_swap_bits = bswap ∘ bitreverse`。`ashr` 执行符号扩展；`lshr` 执行零填充；裸 `shr` 为算术右移。

### 一致性状态 — bitwise ✅ complete {#conformance-status-bitwise-complete}

测试套件：`core-tests/intrinsics/bitwise/`
（单元测试 + 性质测试 + 集成测试 + 回归测试 + `audit.md`）。
**通过 `verum test` 在双层全绿：解释器 127/127，AOT 127/127；0 个 `@ignore`。**
每个公共函数均有覆盖；性质测试套件固定了布尔代数定律（交换律、结合律、德摩根律、分配律、幂等律）以及位操作不变量（对合性、popcnt 守恒性、循环移位互逆性）。

**位运算降级**（注册表、代码生成、解释器与 LLVM）：

- **`bitnot` / `lshr` / `ashr` 曾返回 `nil`。** 注册表中此前只有语义*包装器*名称（`bitand` 等）；而权威的 `@intrinsic` 函数体名称（`and`/`or`/`xor`/`not`）以及逻辑/算术右移尚未注册。现已将 `and`/`or`/`xor`/`not` 映射至 `Band`/`Bor`/`Bxor`/`Bnot`，`lshr` 映射至 `Ushr`，`ashr` 映射至 `Shr`，并补全了缺失的 `Ushr` 发射分支。
- **`clz_u32`/`ctz_u32` 曾忽略位宽**（`clz_u32(1)` 曾为 `63` 而非 `31`）。已采用位宽正确的新内联序列。
- **`byte_swap_bits` 曾未注册。** 已新增 `bswap ∘ bitreverse` 内联序列。

**Tier 1 (AOT)：** 位运算套件在 `verum test --aot` 下通过 **127/127**。
这得益于一项系统级编译器修复（`SYSTEMIC-AOT-EAGER-CORE-1`）：测试框架会将合并后的文件写入 `core` cog 中，而 `load_project_modules` 曾把*整个* `core` crate 作为项目进行急切加载——将不可达的标准库模块拉入原生代码生成并因未定义叶子函数而中止。在 `Normal` 构建模式下，标准库 `core` cog 现已完全由内嵌的预编译归档提供，绝不会作为项目被急切编译，从而为**所有** `core-tests` 套件解除了 AOT 阻塞。

---

## 浮点 {#float}

```verum
// 初等函数
sqrt<T>(x) -> T            cbrt / exp / expm1 / exp2 / exp10
log<T>(x) -> T             log1p / log10 / log2
pow<T>(x, y) -> T          powi<T>(x, n: Int) -> T
hypot<T>(x, y) -> T

// 舍入
floor<T>(x) -> T           ceil / round / roundeven / trunc / nearbyint / rint

// 融合乘加
fma<T>(a, b, c) -> T       // 单次舍入的 a*b+c
fms<T>(a, b, c) -> T       // a*b-c

// 符号 / 量级
copysign<T>(mag, sign) -> T
minnum / maxnum            // 遵循 IEEE 754 的 NaN 处理
minimum / maximum          // 感知有符号零
fmod / remquo              fabs / fneg

// 三角函数
sin / cos / tan / asin / acos / atan / atan2 / sincos

// 双曲函数
sinh / cosh / tanh / asinh / acosh / atanh

// 分类
is_nan / is_inf / is_finite / is_normal / is_subnormal
is_sign_negative / is_sign_positive / is_infinite
```

对于 `Float32` 和 `Float64`，`exp10(x)` 计算 10 的 `x` 次幂。正负零均返回 1。负无穷返回正零，正无穷返回正无穷。

`remquo(x, y)` 返回 IEEE 余数和一个 `Int`。它会将商舍入到最近的整数，平局时向偶数方向舍入。该整数结果保留商幅值的低 7 位并带有商的符号。零余数会保留 `x` 的符号。NaN 输入、无穷被除数或零除数均产生 `(NaN, 0)`。对于有限被除数和无穷除数，结果为 `(x, 0)`。

### IEEE 754 位操作 {#ieee-754-bit-operations}

```verum
f32_to_bits(f: Float32) -> UInt32          f32_from_bits(b: UInt32) -> Float32
f64_to_bits(f: Float64) -> UInt64          f64_from_bits(b: UInt64) -> Float64

f32_infinity() / f32_neg_infinity() / f32_nan()
f64_infinity() / f64_neg_infinity() / f64_nan()

infinity<T>() -> T        nan<T>() -> T         epsilon<T>() -> T
min_positive<T>() -> T    max_float<T>() -> T
```

运行时模型：VBC 浮点数为 IEEE **f64**（`Float32` 在运行时会展宽为 f64）；泛型形式天然按 f64 处理，而 `_f32`/`_f64` 保留各自的宽度。大多数函数通过 `MathExtended` 操作码分发（约 2 ns）。

### 一致性状态 — float ⚠️ partial {#conformance-status-float-partial}

测试套件：`core-tests/intrinsics/float/`
（单元测试 + 性质测试 + 集成测试 + 回归测试 + `audit.md`）。
**在解释器下全绿（有少量 `@ignore` 挂起项）；AOT 路径仍有一批尾部失败项。**

**已落地修复：**

- **`trunc` 曾原样返回输入** —— 浮点 `trunc<T>` 此前与整数 `conversion.itrunc` 共用了裸 `@intrinsic("trunc")` 名称（而后者在 i64/f64 宽度下是空操作 `Mov`）。现已将浮点 `trunc` 路由至专用的 `trunc_f64`（向零舍入）。
- **`fneg` → `nil`（及 `fms` 返回垃圾值）** —— `fneg` 此前没有注册表条目；现已将其别名为多态 `neg`（`PolyNeg`，支持浮点）。同时修复了 `fneg` 与 `fms`。
- **`epsilon`/`min_positive`/`max_float` → `nil`** —— 此前使用了未注册的 `@intrinsic` 名称；现已改为普通 IEEE-754 字面量。

**未解决 —— 解释器（需要新操作码）：**

- `FLOAT-ROUNDMODES-1` —— `roundeven`/`rint`/`nearbyint`（向偶数半舍入）。
- `FLOAT-MINMAX-1` —— `minimum`/`maximum`（IEEE 754-2019，传播 NaN）。
- `FLOAT-CLASSIFY-1` —— `is_subnormal`/`is_sign_negative`/`is_sign_positive`。

**未解决 —— 仅限 AOT（`FLOAT-AOT-LIBM-1`，解释器已绿）：** `fneg`/`fms`（`PolyNeg` 的 AOT 路径未对浮点数取反）以及依赖 libm 的 `hypot`/`cbrt`/`expm1`/`log1p`/`powi`（AOT 降级）。

---

## 原子操作 {#atomic}

`MemoryOrder` 拥有五个变体：`Relaxed`、`Acquire`、`Release`、`AcqRel` 和 `SeqCst`。每项操作都接受显式的内存序。

| 操作 | 泛型约束 | 存储与结果 |
|---|---|---|
| `atomic_load` | `T: Atomic` | 读取 `&T`，返回 `T` |
| `atomic_store` | `T: Atomic` | 向 `&mut T` 写入值 |
| `atomic_xchg` | `T: Atomic` | 通过 `&mut T` 交换，返回旧值 |
| `atomic_cmpxchg`、`atomic_cmpxchg_weak` | `T: Atomic` | 通过 `&mut T` 比较并交换，返回 `(T, Bool)` |
| `atomic_add`、`atomic_sub` | `T: Atomic + Integer` | 通过 `&mut T` 更新，返回旧值 |
| `atomic_max`、`atomic_min` | `T: Atomic + Integer` | 使用有符号比较并返回旧值 |
| `atomic_umax`、`atomic_umin` | `T: Atomic + Integer` | 使用无符号比较并返回旧值 |
| `atomic_and`、`atomic_nand`、`atomic_or`、`atomic_xor` | `T: Atomic + Integer` | 执行按位更新并返回旧值 |

比较并交换（compare-and-exchange）分别接受成功与失败的内存序。weak 变体允许伪失败（spuriously fail）。`atomic_fence(order)` 和 `compiler_fence(order)` 提供不带存储操作数的屏障。

`Atomic` 和 `Integer` 是相互独立的能力：整数算术涵盖 128 位值，而标准原子操作实现覆盖最高 64 位的标量宽度。`target_has_atomic<T>()` 用于检查所选目标是否支持；仅凭协议实现本身并不能证明目标支持或无锁性（lock freedom）。

泛型包装器尚未完全满足运行时使用的要求。其当前的 VBC 别名即使面对更窄的类型也会选择 64 位操作；对此类存储请使用显式指定位宽的原语。此外，在检查器确立所存储引用的来源期间，泛型转发函数也可能因 `E312` 被拒绝。这些限制存在于泛型包装器路径中，与目标能力查询无关。参见[内建分发实现](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/intrinsics/mod.rs)。

### VBC 直连指定位宽原语 {#vbc-direct-width-specific-primitives}

```verum
atomic_load_u8/u16/u32/u64/i32/ptr(ptr, order)
atomic_store_u8/u16/u32/u64/i32/ptr(ptr, value, order)
atomic_cas_u32/u64/i32/ptr(ptr, old, new, s, f) -> Result<T, T>
atomic_fetch_add_u32/u64/u16(ptr, delta, order) -> T
atomic_fetch_sub_u32/u64
atomic_fetch_and_u32/u64/u16         atomic_fetch_or_u64      atomic_fetch_xor_u64
atomic_exchange_u32/u64/i32(ptr, new, order) -> T
```

### `Int` 宽度（平台指针宽度） {#int-sized-platform-pointer-width}

```verum
atomic_load_int / atomic_store_int
atomic_cmpxchg_int / atomic_fetch_add_int
```

`atomic_cas_*` 返回一对 `(observed_value, succeeded)`：成功时 `observed == expected` 并写入新值；失败时 `observed` 为当前值且单元格保持不变。`ORDERING_*` 常量是指定位宽内建函数消费的 `UInt8` 强度阶梯（`Relaxed`=0 … `SeqCst`=4）；`MemoryOrder` ADT 是构建在其上的带类型接口。

### 一致性状态 — atomic ⚠️ partial {#conformance-status-atomic-partial}

测试套件：`core-tests/intrinsics/atomic/`
（单元测试 + 性质测试 + 集成测试 + 回归测试 + `audit.md`）。
**在解释器下全绿；在 AOT 下约有一半测试失败。**

单线程一致性测试在活跃原子单元格上固定了每项操作的**值语义**（读-改-写结果 + 返回的旧值），而不涉及跨线程内存序。**无需修复任何原子内建函数** —— 完整操作接口（load/store、`fetch_add/sub/and/or/xor`、`exchange`、compare-and-swap、屏障）在解释器下均正确。

**未解决 —— 仅限 AOT（`ATOMIC-AOT-RAWPTR-1`）：** 14 项操作测试通过 `List.as_mut_ptr()` 原始指针驱动原子操作；该 AOT 原始指针 / `List` 底层存储路径会失败（甚至包括 `store`/`load`），因此这与字节数组 AOT 缺陷属于同一类问题，而非原子操作本身的问题。`MemoryOrder` ADT + ORDERING 常量 + 屏障在双层均已通过。跨线程内存序语义属于并发测试套件（不在此处范围之内）。

---

## 内存 {#memory}

```verum
// 批量操作
memmove(dst: *mut Byte, src: *const Byte, n: Int)
memcpy(dst, src, n)
memset(dst, byte: Byte, n)
memcmp(a, b, n) -> Int

// 带类型操作
copy<T>(dst: *mut T, src: *const T, count: Int)
copy_nonoverlapping<T>(dst, src, count)           // 若区域重叠则为 UB
swap<T>(a: *mut T, b: *mut T)
replace<T>(ptr: *mut T, value: T) -> T
forget<T>(value: T)                                // 泄漏，不执行析构
transmute<S, D>(value: S) -> D                    // 按位重解释

// 指针操作
ptr_read<T>(p: *const T) -> T
ptr_read_unaligned<T>(p: *const T) -> T
ptr_read_volatile<T>(p: *const T) -> T
ptr_write<T>(p: *mut T, v: T)
ptr_write_unaligned<T>(p: *mut T, v: T)
ptr_write_volatile<T>(p: *mut T, v: T)
ptr_write_bytes<T>(p: *mut T, byte: Byte, count: Int)
ptr_offset<T>(p: *const T, count: ISize) -> *const T
ptr_offset_mut<T>(p: *mut T, count: ISize) -> *mut T
ptr_add<T>(p, count) / ptr_sub<T>(p, count)
null_ptr<T>() -> *const T          null_ptr_mut<T>() -> *mut T
ptr_is_null<T>(p) -> Bool
ptr_is_aligned<T>(p) -> Bool       ptr_is_aligned_to<T>(p, align: USize) -> Bool
drop_in_place<T>(p: *mut T)

// 切片（不安全）
slice_from_raw_parts<T>(p: *const T, len: USize) -> &[T]
slice_from_raw_parts_mut<T>(p: *mut T, len: USize) -> &mut [T]
slice_len<T>(s: &[T]) -> USize
slice_as_ptr<T>(s: &[T]) -> *const T
slice_as_mut_ptr<T>(s: &mut [T]) -> *mut T
slice_get_unchecked<T>(s: &[T], i: Int) -> &T
slice_get_unchecked_mut<T>(s: &mut [T], i: Int) -> &mut T
slice_subslice<T>(s: &[T], start, end) -> &[T]
slice_split_at<T>(s: &[T], at: Int) -> (&[T], &[T])
slice_split_at_mut<T>(s: &mut [T], at: Int) -> (&mut [T], &mut [T])

// 原始初始化
public unsafe fn uninit<T>() -> T
public unsafe fn zeroed<T>() -> T

// 来自 core.intrinsics.lowlevel.mmio 的单寄存器操作
volatile_load<T: Copy>(ptr: *volatile T) -> T
volatile_store<T: Copy>(ptr: *volatile mut T, value: T)
volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T
volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T)

// 来自 core.intrinsics.memory 的不安全块操作
public unsafe fn list_storage_move<T>(list: &mut List<T>, source: Int, target: Int, count: Int) -> ()
volatile_copy<T>(src: *const T, dst: *mut T, count: USize)
volatile_set<T>(dst: *mut T, val: T, count: USize)

// 引用转换
ptr_to_ref<T>(p: *const T) -> &T                   // 空指针则为 UB
ptr_to_mut_ref<T>(p: *mut T) -> &mut T
```

基于 `*const Byte` 的原始切片会从提供的地址开始读取连续字节。若要就地写入字节，请将 `*mut Byte` 传给 `slice_from_raw_parts_mut`。长度按元素计数。当所有者为 `List<Byte>` 时，请使用其 `as_slice()` 或 `as_mut_slice()` 方法，以使视图保留列表的存储布局。

`list_storage_move` 在一个独占借用的列表内部移动 `count` 个元素槽位，并返回 `()`。两个范围都必须位于列表容量之内，且可以重叠。该操作不会改变列表长度，也不会执行元素克隆或析构。调用方必须跟踪哪些槽位仍处于已初始化状态，并确保每个活跃值恰好被析构一次。在槽位之间移动引用会保留其原始生命周期。

### 跟踪初始化状态 {#tracking-initialization}

当你需要检查槽位是否持有值时，请使用 `Maybe<T>`。`is_some()` 在不读取原始存储的情况下检查变体。`replace(value)` 存入 `Some(value)` 并返回先前的选项。`take()` 返回当前选项并留下 `None`。零也是有效的载荷。

```verum
fn main() {
    let mut slot: Maybe<Int> = Maybe.None;
    assert(!slot.is_some());
    let previous = slot.replace(0);
    assert(previous.is_none());
    assert(slot.is_some());
    let value = slot.take();
    assert(value == Maybe.Some(0));
    assert(slot.is_none());
}
```

在 `core.intrinsics.memory` 中，不安全函数 `uninit<T>()` 和 `zeroed<T>()` 直接返回 `T`。在读取或析构来自 `uninit<T>()` 的存储之前，必须先对其进行初始化。只有当全零比特模式对 `T` 有效时，才可将 `zeroed<T>()` 的结果作为值使用。

若需手动初始化，`core.base.memory.MaybeUninit<T>` 包装单个 `T` 而不带初始化标签。请自行跟踪成功的写入（包括通过 `as_mut_ptr()` 的写入）。仅在确定槽位包含有效的 `T` 之后，才可调用 `assume_init()`、`assume_init_ref()` 或 `assume_init_mut()`。原始引用无法确立这一事实。

包装器的 `write(value)` 会覆盖槽位而不析构旧载荷。析构该包装器也会跳过载荷的析构函数。在复用或释放存储之前，请将任何活跃值移出或恰好析构一次。

### 原始内存与对齐 {#raw-memory-and-alignment}

使用 `ptr_is_aligned<T>` 根据 `T.alignment` 检查地址。此检查既不会读取值，也不会证明该地址处于活跃状态。对于可能不满足 `T` 自然对齐的地址上的值，请使用 `ptr_read_unaligned<T>` 或 `ptr_write_unaligned<T>`。调用方仍需确保存在覆盖完整值的活跃、可读或可写区域。从存储中读取的值必须具备与其声明类型相符的有效表示。请在 `unsafe` 块中调用 `volatile_copy` 和 `volatile_set`。计数以元素为单位。请提供位宽为 8、16、32 或 64 位的具体整数、`Float32`、`Float64`、`Bool` 或 `Char`。开放类型参数或相同大小的记录无法确立元素类型。

对于非零计数，请提供已对齐的指针及目标处足够的可写空间。复制操作还需要已初始化且可读的源元素。允许范围重叠；自复制仍会执行每一次易失性（volatile）读写。零计数允许空指针。易失性访问不提供任何原子性或同步语义。

原始写入会转移其参数的所有权，并跳过先前内容的析构函数。请先释放任何先前的所有者。在读回仿射（affine）值之后，请消费该所有者一次，并将旧字节视为未初始化。包含多个字段的记录占据完整的 Verum 值槽位。对于外部线格式，请逐个读取标量字段并显式处理字节序。

---

## 类型信息 {#type-info}

使用类型属性获取存储布局与类型身份。它们在泛型调用及已保存字节码中都会保留精确的类型参数。

| 属性 | 结果 | 含义 |
|----------|--------|---------|
| `T.size` | `Int` | 声明的存储大小（字节） |
| `T.alignment` | `Int` | 所需的存储对齐 |
| `T.stride` | `Int` | 对齐后的数组元素步长 |
| `T.bits` | `Int` | 声明的存储大小（比特） |
| `T.id` | `UInt64` | 单个已链接程序内的经检查身份 |
| `T.name` | `Text` | 完整类型的诊断名称 |

大小来源于已解析的声明，包括别名和泛型参数。类型的拼写方式并不决定其布局。缺失布局元数据属于错误；不会回退生成默认的机器字大小。

`T.id` 在单个已链接程序内标识完整的已解析类型。别名与其目标共享身份；名义声明与泛型参数保持各自独立。实现会在接受紧凑标识符之前检查完整键。缺失见证或发生冲突会产生错误。这些编号并非持久化 schema 或跨构建标识符。参见[类型属性](/zh/docs/language/type-properties#names-and-identifiers)。

`T.name` 会解析别名，并包含名义所有者与泛型参数。它是诊断文本，而非唯一键或转换值的授权。对于 VBC 无法获取完整计算契约的可调用类型以及未解析的投影，系统会予以拒绝，而不是为其分配擦除后的名称。

`core.intrinsics.type_info` 还导出了另外两个查询：

- `needs_drop<T>() -> Bool` 报告由声明拥有的实际析构计划是否需要执行清理。缺失字段或析构函数证据属于错误。即使拥有所有权的记录其字段均为标量，也需要执行清理。
- `min_align() -> USize` 从声明的字节布局中获取最小基本对齐值。


---

## 类型与字节转换 {#conversion}

```verum
// 整数 ↔ 浮点
int_to_float<I, F>(x: I) -> F        uint_to_float<U, F>(x: U) -> F
float_to_int<F, I>(x: F) -> I        float_to_uint<F, U>(x: F) -> U

// 精度
fpext<S, D>(x: S) -> D               fptrunc<S, D>(x: S) -> D
sext<S, D>(x: S) -> D                zext<S, D>(x: S) -> D
itrunc<S, D>(x: S) -> D

// 位级重解释
unsafe fn bitcast<S, D>(x: S) -> D   // 等宽数值标量

// 字节布局
to_le_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_be_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_ne_bytes<T, const N: USize>(x: T) -> [Byte; N]
from_le_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_be_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_ne_bytes<T, const N: USize>(bytes: [Byte; N]) -> T

// 指定位宽：Int 输入/输出，对应 2、4 或 8 字节数组
to_le_bytes_2 / _4 / _8
to_be_bytes_2 / _4 / _8
from_le_bytes_2 / _4 / _8
from_be_bytes_2 / _4 / _8

// 字节序
to_le<T>(x) / to_be<T>(x) / from_le<T>(x) / from_be<T>(x)

// 便捷函数
int_to_bytes<T, const N: USize>(x: T) -> [Byte; N]
f32_to_bits(f) -> UInt32             f32_from_bits(b) -> Float32
f64_to_bits(f) -> UInt64             f64_from_bits(b) -> Float64
```

在 `unsafe` 块中使用 `bitcast` 来重解释整数或 IEEE 浮点值的比特。两个类型参数都必须解析为等宽的数值标量。引用、记录或句柄不能仅因其存储大小相同就充当数值标量。

对于固定 IEEE 转换对，请使用 `f32_to_bits`、`f32_from_bits`、`f64_to_bits` 和 `f64_from_bits`。解释器会拒绝与其值标签冲突的 binary64 NaN 模式。在小端序目标上，`to_le` 和 `from_le` 保留字节顺序，`to_be` 和 `from_be` 反转字节顺序。

### 一致性状态 — conversion ⚠️ partial {#conformance-status-conversion-partial}

测试套件：`core-tests/intrinsics/conversion/`
（单元测试 + 性质测试 + 集成测试 + 回归测试 + `audit.md`）。

字节转换支持取决于所选数值声明和执行后端。[`core/intrinsics/conversion.vr`](https://github.com/verum-lang/verum/blob/main/core/intrinsics/conversion.vr) 中的声明规定了结果形态；实际选定的生产者也决定了其存储布局。

### 字节转换限制 {#byte-conversion-limitations}

macOS arm64 上的常规解释器检查会逐字节验证以下形式的每一个输出字节：

| 调用与结果绑定 | 解释器 |
|---|---|
| `UInt64.to_be_bytes()`，推断结果类型 | 预期字节通过，包括循环中的索引读取。 |
| `UInt64.to_be_bytes()` 或 `UInt64.to_le_bytes()`，显式 `[Byte; 8]` 结果 | 预期字节通过。 |
| 带类型的 `[Byte; 8]` 字面量 | 预期字节通过。 |
| 带 `[Byte; 2]` 的 `UInt16.to_be_bytes()`，或带 `[Byte; 4]` 的 `UInt32.to_be_bytes()` | 预期字节通过。 |

AOT 验证仍独立存在。聚焦的 LLVM/JIT 控制项覆盖了选定的数值函数体与数组调用结果存储，但不能证明完整的 AOT 程序、反向转换或任意函数边界使用均无问题。存储未获证明的原生消费端仍保留[已记录的编译拒绝](/zh/docs/architecture/codegen#storage-of-array-call-results)。

定长字节数组并没有统一的单一存储布局。具有相同数组签名的不同选定函数可能返回紧致打包的值或基于列表的值。将结果绑定到 `[Byte; N]` 本身并不会将其复制到连续字节缓冲区中。无论是声明的返回类型还是通过的元素检查，都无法确立可用于 FFI 的安全原始字节指针。请遵循面向目标后端上实际生产者与消费端的[字节缓冲区契约](https://github.com/verum-lang/verum/blob/main/docs/architecture/ffi-byte-buffer-contract.md)。

[`Sha256.digest`](/zh/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests) 也能在常规解释器下为已知答案输入返回预期摘要，包括其内部的大端序长度转换。其他哈希函数以及原生摘要执行需要各自单独验证。

Float32 位重解释存在一项独立的 AOT 限制：`f32_to_bits` 和 `f32_from_bits` 可能会返回 `0`，而不是预期的比特模式。

---

## 控制流 {#control}

```verum
trap() -> !                         // 中止 —— “不应执行到此处”
unreachable() -> !                   // UB 提示
debugtrap()                          // 断点
nop()                                 // 空操作占位符
assume(cond: Bool)                    // 优化器提示
likely(cond: Bool) -> Bool            // 分支预测提示
unlikely(cond: Bool) -> Bool
expect<T>(value: T, expected: T) -> T

prefetch_read<T>(p: *const T)
prefetch_write<T>(p: *mut T)

panic(msg: Text) -> !
abort() -> !                          // 立即中止；不执行栈展开
debug_assert(cond, msg)
unreachable_unchecked(msg) -> !
panic_impl(message: Text, file: Text, line: Int, column: Int) -> Never

catch_unwind<T>(f: fn() -> T) -> Result<T, IntrinsicPanicInfo>

random_float() -> Float               // 操作系统随机数生成器
random_u64() -> UInt64
```

`core.intrinsics.control.catch_unwind` 运行一个同步回调，并将其返回值包装在 `Result.Ok` 中返回。如果捕获到 panic，错误值则为 `IntrinsicPanicInfo`。调用 `message()` 可借用其文本，调用 `location()` 可获得可选的借用 `IntrinsicSourceLocation`。可通过 `file()`、`line()`、`column()` 和 `offset()` 读取位置。`panic_impl` 入口会填入文件、行号与列号，并将偏移量记录为零。[Panic 载荷测试](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/catch_unwind_payload.rs)

### 一致性状态 — control ✅ 值接口（双层） {#conformance-status-control-value-surface-both-tiers}

通过 `core-tests/intrinsics/control/`（`verum test`）**在解释器与 AOT 上均全绿**（1 个 `@ignore` 挂起项）。

**分支提示**内建函数在语义上是透明的——它们引导优化器，但必须原样返回其主操作数：`likely(c)` / `unlikely(c)` 返回 `c`，`expect<T>(v, hint)` 返回 `v`（提示仅作建议）。

**已落地修复（`CONTROL-EXPECT-NIL`）：** `likely` / `unlikely` / `expect` 均降级为 `@intrinsic("expect", value, hint)`，此前它**没有注册表条目**——因此该名称会解析为 `LoadNil`，导致所有分支提示调用都返回 `nil`。现已使用仅对第一参数执行恒等 `Mov` 的内联序列注册 `expect`（它返回该值并忽略提示操作数）。已在双层修复。

已验证绿灯：分支提示恒等性（Int / Bool / Text）、`nop()` / `assume(true)` / `debug_assert(true)` 可调用空操作、`random_float()` ∈ `[0.0, 1.0)`、`random_u64()` 非常量，以及嵌入真实控制流中的提示（`likely` 热循环、`unlikely` 罕见分支）与无提示形式计算出完全相同的结果。

**已知遗留问题（已标记 `@ignore`）：** 泛型 `expect<T>` 返回的值带有错误标签（装箱）表示——比较/打印/赋值均正确，但**对结果做算术运算会产生垃圾值**（`acc + expect(i*i, 0)`）；非泛型的 `likely` / `unlikely` 不受影响。

Panic 载荷测试覆盖了正常回调完成以及在解释器中恢复带位置信息的 panic，包括从序列化字节码执行。控制流一致性测试套件列出了发散操作与预取操作的其余覆盖情况。[控制流一致性审计](https://github.com/verum-lang/verum/blob/main/core-tests/intrinsics/control/audit.md)

---

## 平台信息 {#platform}

目标与构建模式常量使用所选编译配置。`is_debug()` 遵循其调试断言标志；`is_release()` 是其补集。这些查询描述的是目标平台，而非运行编译器的机器。

```verum
is_debug() -> Bool          is_release() -> Bool

target_os() -> UInt8           // 紧凑编码，参见 platform.vr
target_arch() -> UInt8
target_pointer_width() -> UInt32
target_is_little_endian() -> Bool

rdtsc() -> UInt64                         // x86_64
rdtscp() -> (UInt64, UInt32)              // x86_64
spin_hint()                                // pause / yield 指令
```

在 x86_64 上，`rdtscp()` 同时读取时间戳计数器与 `IA32_TSC_AUX`。操作系统决定辅助值的含义，它可能不同于处理器 ID。执行需要具有使用 CPUID 和读取计数器的权限，在不支持 RDTSCP 的 CPU 上会失败。此操作不提供完整的内存屏障或跨核心同步。

`target_has_atomic<T>()` 报告针对所声明的整数、布尔或指针类型（含别名）的原子存储支持情况。它将所选后端的原子宽度上限与 VBC 实现的宽度结合起来评估。仅大小相同并不能使记录具备原子性；未解析的类型参数会被拒绝。泛型字节码会保留类型见证，并对照执行目标进行求值。

`target_has_feature(feature: Text)` 按精确名称检查所选 CPU 特性目录。已禁用和未知的名称返回 `false`；目标元数据不可用则为错误。CPU 与特性选项同时约束查询与原生代码生成。无效的 CPU 名称与特性开关会被拒绝。

原子存储支持遵循目标的执行模型；它并不保证多线程共享内存。例如，WebAssembly 可以在其单线程模型中支持原子存储操作，而无需启用 `atomics` CPU 特性。当这种区分至关重要时，请使用特性查询。这些函数不会扩展受支持的 `@cfg` 谓词。独立 VBC 嵌入方必须显式提供目标能力；缺失能力绝不会变成猜测的答案。

---

## SIMD {#simd}

通道级原语。更高层 API 位于 [`simd`](/zh/docs/stdlib/simd)。

```verum
simd_extract<V, T>(v: V, lane: Int) -> T
simd_insert<V, T>(v: V, lane: Int, value: T) -> V
simd_shuffle<V, const MASK: [UInt32]>(a: V, b: V) -> V

simd_reduce_add<V, T>(v: V) -> T
simd_reduce_mul<V, T>(v: V) -> T
simd_reduce_min<V, T>(v: V) -> T
simd_reduce_max<V, T>(v: V) -> T

simd_reduce_and<V, T>(v: V) -> T
simd_reduce_or<V, T>(v: V) -> T
simd_reduce_xor<V, T>(v: V) -> T
```

---

## 张量 {#tensor}

基于**不透明句柄**的运行时张量计算（在专用句柄类型落地之前，接口层暂用 `Int` 表示）。为 `math.tensor` 和自动微分栈提供支撑。解释器运行真实的 CPU 内核（`interpreter/tensor.rs`；包括 SVD/QR/eig/einsum/conv2d）；Tier 1 降级为 `verum_tensor_*` IR 函数体。

**线格式契约。** 每项张量内建函数都会发射带有操作数 `[dst][mode?][arg-registers…]` 的 `TensorExtended` —— 所有值均通过寄存器传入，绝不作为内联立即数，并且由操作数字节包络（而非分支读取）推进指令流。这是发射器、解释器分支与 AOT 降级共享的单一权威规范。

### 元素数据类型（`DTYPE_*` 常量） {#element-dtypes-dtype-constants}

将这些常量传给 `tensor_new` / `tensor_fill` / `tensor_from_slice` / `tensor_cast` —— 它们对应运行时的 `DType` 字节编码：

| 常量 | ID | | 常量 | ID |
|---|---|---|---|---|
| `DTYPE_F32` | 0 | | `DTYPE_U64` | 8 |
| `DTYPE_F64` | 1 | | `DTYPE_U32` | 9 |
| `DTYPE_F16` | 2 | | `DTYPE_U16` | 10 |
| `DTYPE_BF16` | 3 | | `DTYPE_U8` | 11 |
| `DTYPE_I64` | 4 | | `DTYPE_BOOL` | 12 |
| `DTYPE_I32` | 5 | | `DTYPE_COMPLEX64` | 13 |
| `DTYPE_I16` | 6 | | `DTYPE_COMPLEX128` | 14 |
| `DTYPE_I8` | 7 | | | |

读取（`tensor_get_scalar → Float`）与写入（`tensor_set_scalar`、填充、`from_slice` 复制）在两个方向上都会执行**数据类型转换**，包括 F32 和整数张量。

### 操作码表 {#op-code-tables}

| `tensor_unop` 操作 | | 操作 | | 操作 |
|---|---|---|---|---|
| 0 neg | | 5 sin | | 10 relu |
| 1 abs | | 6 cos | | 11 gelu |
| 2 sqrt | | 7 tan | | 12 silu |
| 3 exp | | 8 tanh | | 13 floor |
| 4 log | | 9 sigmoid | | 14 ceil |

`tensor_binop`：0 add · 1 sub · 2 mul · 3 div · 4 pow · 5 mod · 6 min · 7 max。
`tensor_cmp`：0 eq · 1 ne · 2 lt · 3 le · 4 gt · 5 ge（Bool 张量）。
`tensor_reduce`：0 sum · 1 **prod** · 2 max · 3 min · 4 **mean** · 5 var（axis &lt; 0 时对全部轴归约）。
`tensor_cumulative`：0 sum · 1 prod。
这些字节值由 VBC 指令定义中的 `TensorUnaryOp`、`TensorBinaryOp`、`TensorReduceOp` 和 `CompareOp` 定义。

### 按组划分的接口 {#surface-by-group}

```verum
// 创建                             // 工厂函数
tensor_new(shape, dtype)           tensor_arange(start, end, step)
tensor_fill(shape, value, dtype)   tensor_linspace(start, end, steps)
tensor_from_slice(data, shape, d)  tensor_eye(n)
tensor_from_array(data)            tensor_rand(shape) / tensor_randn(shape)
tensor_clone(t)                    tensor_randint(low, high, shape)

// 形状                             // 索引
tensor_reshape(t, shape)           tensor_slice(t, ranges)
tensor_transpose(t)                tensor_index(t, indices)
tensor_permute(t, perm)            tensor_index_select(t, dim, idx)
tensor_squeeze(t)                  tensor_gather(t, dim, indices)
tensor_unsqueeze(t, dim)           tensor_concat(tensors, dim)  // 句柄列表
tensor_repeat(t, times)            tensor_stack(tensors, dim)   // 句柄列表
tensor_contiguous(t)               tensor_split(t, chunks, dim) // → List
tensor_broadcast(t, shape)

// 逐元素运算                       // 线性代数
tensor_binop(a, b, op)             tensor_matmul / tensor_mm / tensor_mv
tensor_unop(t, op)                 tensor_bmm(a, b)   tensor_dot(a, b)
tensor_cmp(a, b, op)               tensor_outer(a, b)
tensor_where(cond, a, b)           tensor_einsum(expr, tensors)
tensor_clamp(t, lo, hi)            tensor_solve(a, b) tensor_tri_solve(a, b)
tensor_cast(t, dtype)              tensor_inverse(t)  tensor_det(t) → Float
tensor_masked_fill(t, mask, v)     tensor_trace(t) → Float
tensor_lerp(a, b, w)

// 归约                             // 归一化
tensor_reduce(t, op, axis)         tensor_softmax(t, axis)      // 按通道
tensor_reduce_all(t, op)           tensor_log_softmax(t, axis)  // 稳定 LSE
tensor_argmax(t, axis)  // → I64 索引张量（axis<0 ⇒ 展平全局索引）
tensor_topk(t, k, axis) // → 值张量，按降序排列
tensor_cumulative(t, op, axis)     tensor_layer_norm(t, ns, w, b)
                                   tensor_batch_norm(t, mean, var, w, b)
tensor_norm(t, p, dim)             tensor_rms_norm(t, w)

// 卷积（valid 填充，步长为 1）
tensor_conv(input, kernel)     // 1 维操作数自动包装为 NCHW
tensor_conv2d(input, kernel)   // NCHW 输入，OIHW 卷积核

// 高级操作
tensor_scatter(t, dim, indices, src)   tensor_nonzero(t)
tensor_one_hot(indices, classes)       tensor_fft(t)
tensor_flash_attention(q, k, v)        // softmax(Q·Kᵀ/√dₖ)·V
```

### 单输出契约（直至多输出接口落地） {#single-output-contracts-until-the-multi-output-surface-lands}

`.vr` 接口仅返回单个句柄，因此每个分解操作均返回其文档规定的**主因子**：`tensor_qr → Q`、`tensor_svd → singular values`、`tensor_lu → U`、`tensor_eig`/`tensor_eigh → eigenvalues`、`tensor_topk → values`、`tensor_split`/`split_at → List of handles`。完整的多因子接口仍在陆续补齐中。

### 层级契约 {#tier-contract}

* **解释器（Tier 0）** —— 完整接口，真实内核；一致性测试：`core-tests/intrinsics/tensor`。
* **AOT（Tier 1）** —— 核心组（`new`/`fill`/`from_slice`/元素访问/`binop`/`unop`/`matmul`/`reduce`/`reshape`/`transpose`/`softmax`/`clone`）拥有真实的 IR 函数体；其余所有操作目前均降级为标明操作名称的**显式运行时 panic**（`"<op>: no Tier-1 lowering yet"`），而不是已声明但未定义的外部符号，因此不受支持的操作会在调用点失败，而非在链接时失败。遵循轴向（axis-honouring）的归约和 softmax 也位于尚未降级的列表中。

### 未解决缺陷 {#open-defects}

| 限制 | 对你的影响 |
|---|---|
| 行向量与矩阵广播不返回结果 | 请在运算前显式扩展操作数。 |
| `det` 和 `trace` 通过错误的值通道返回结果 | 其结果不可用；请改用矩阵分解进行计算。 |
| 提前编译时归约与 softmax 忽略 `axis` | 它们会对全部元素执行归约。在解释器下 `axis` 会被遵循。 |
| 张量句柄不携带头部信息 | 它在 f-string 中会显示为乱码，且张量不会被回收——长时间运行的循环会导致内存持续增长。 |
| 元素访问忽略视图的步长（stride） | 请通过底层张量读取，而不要通过视图读取。 |

---

## GPU {#gpu}

供 `math.gpu` 和 `@kernel` 使用的编排内建函数。

```verum
// 设备管理
gpu_get_device() -> GpuDevice
gpu_set_device(id: Int)
gpu_device_reset()
gpu_mem_info() -> (free: Int, total: Int)
gpu_can_peer(a, b) -> Bool
gpu_enable_peer(a, b) / gpu_disable_peer(a, b)

// 内存分配
gpu_malloc<T>(count: Int) -> GpuBuffer<T>
gpu_malloc_managed<T>(count: Int) -> GpuBuffer<T>
gpu_free(buf)
gpu_pin_memory<T>(host: *mut T, count) / gpu_unpin_memory
gpu_prefetch(buf, device_id)

// 数据传输
gpu_memcpy(dst, src, bytes, kind: TransferKind)
gpu_memcpy_async(dst, src, bytes, kind, stream)
gpu_memcpy_h2d / d2h / d2d
gpu_memset / gpu_memset_async

// 流与事件
gpu_stream_create()                          gpu_stream_create_prio(priority)
gpu_stream_destroy(stream)                   gpu_stream_query(stream) -> Bool
gpu_stream_wait_event(stream, event)
gpu_sync(stream) / gpu_sync_all()

gpu_event_create()                           gpu_event_create_f()
gpu_event_destroy(event)                     gpu_event_record(event, stream)
gpu_event_sync(event)                        gpu_event_query(event) -> Bool
gpu_event_elapsed(start, stop) -> Float

// 内核启动
gpu_launch(grid, block, kernel, args)
gpu_launch_coop(grid, block, kernel, args)

// 图 API（捕获 + 回放）
gpu_graph_create() / gpu_graph_destroy
gpu_graph_begin(stream) / gpu_graph_end(stream)
gpu_graph_inst(graph) -> GpuExecutable
gpu_graph_launch(exec, stream)

// 设备枚举
gpu_enumerate_cuda() -> List<GpuDevice>
gpu_enumerate_metal() -> List<GpuDevice>
gpu_enumerate_rocm() / vulkan()

// 性能分析
gpu_marker_push(name: Text)
gpu_marker_pop()
```

---

## 运行时 {#runtime}

带有 `@requires_runtime` 注解的内建函数。关于已配置的运行时变体，请参见 [`runtime`](/zh/docs/stdlib/runtime)。

### 异步（`runtime/async_ops.vr`） {#async-runtime-asyncops-vr}

该模块声明了原始运行时 ABI。其不透明句柄并未实现 `Future`，仅凭声明本身也不能确立后端支持。

带类型的一次性轮询函数是 `core.async.intrinsics.future_poll_sync<F: Future>(&mut F) -> Maybe<F.Output>`。它会使用空操作唤醒器（no-op waker）调用一次所选的 `Future.poll` 实现，当返回 `Poll.Ready(value)` 时返回 `Some(value)`，当返回 `Poll.Pending` 时返回 `None`。它不会驱动执行器，也不会安排后续唤醒。

原始的 `@intrinsic("future_poll_sync")` 和 `@intrinsic("exec_with_recovery")` 操作尚无实现。对这些声明的调用会被虚拟机拒绝；AOT 降级也会拒绝可达的未受支持声明。既不能从这些原始操作推断出挂起结果，也不能推断出成功恢复。轮询请使用带类型的 Future 接口；恢复 API 则需要各自独立的实现与验证。

其他原始声明包括 `spawn_with_env`、`executor_spawn`、`executor_block_on`、`default_executor`、`spawn_supervised` 以及 `supervisor_set_parent`。它们的契约使用模块中声明的 `Raw*` 句柄类型。关于带类型 API 及其限制，请参见 [async](/zh/docs/stdlib/async) 和 [runtime](/zh/docs/stdlib/runtime)。

### TLS（`runtime/tls.vr`） {#tls-runtime-tls-vr}

```verum
tls_get_base() -> *mut Byte
tls_slot_get(slot: UInt8) -> *const Byte   tls_slot_set(slot: UInt8, value: *const Byte)
tls_slot_clear(slot)               tls_slot_has(slot) -> Bool
tls_frame_push() / tls_frame_pop()

tls_read_ptr<T>(slot) -> *const T        tls_write_ptr<T>(slot, ptr)
tls_read_i32(slot) / tls_write_i32(slot, v)
tls_read_usize(slot) / tls_write_usize(slot, v)
```

### 系统调用（`runtime/syscall.vr`） {#syscalls-runtime-syscall-vr}

```verum
syscall0(num) -> Int
syscall1(num, a0) -> Int
syscall2(num, a0, a1) -> Int
syscall3(num, a0, a1, a2) -> Int
syscall4(num, a0..a3) -> Int
syscall5(num, a0..a4) -> Int
syscall6(num, a0..a5) -> Int
```

### 时间（`runtime/time.vr`） {#time-runtime-time-vr}

```verum
monotonic_nanos() -> UInt64
realtime_secs() -> Int64       realtime_nanos() -> UInt64
num_cpus() -> Int
sleep_ms(ms) / sleep_ns(ns)
```

`num_cpus()` 在运行时查询执行主机。AOT 降级为 Linux 和 macOS 提供了实现；不支持的目标平台会被拒绝。操作系统查询失败会直接作为错误报告，而不会返回一个伪造的处理器数量。

### 原始内存（`runtime/mem_raw.vr`） {#raw-memory-runtime-memraw-vr}

原始地址（`Int` 指针）内存操作——位于 `core/intrinsics/memory.vr` 带类型指针之下的字节粒度层。地址为普通整数（可从 `cbgr_allocate` 或 FFI 获取）；所有偏移量均以**字节**为单位。

```verum
memcpy(dst: Int, src: Int, n: Int) -> Int      // 不可重叠
memmove(dst: Int, src: Int, n: Int) -> Int     // 重叠安全
memset(dst: Int, value: Int, n: Int) -> Int    // 填充 value % 256
memzero(dst: Int, n: Int) -> Int
memcmp(a: Int, b: Int, n: Int) -> Int          // 0 / <0 / >0

strlen(s: Int) -> Int                          // 截至首个 NUL 字节
strcmp(a: Int, b: Int) -> Int

load_byte(addr: Int) -> Int      store_byte(addr: Int, value: Int) -> Int
load_i32(addr: Int) -> Int       store_i32(addr: Int, value: Int) -> Int
load_i64(addr: Int) -> Int       store_i64(addr: Int, value: Int) -> Int
```

一致性：`core-tests/intrinsics/runtime/mem_raw/`（双向重叠定律、首个 NUL 终止的 strlen、字节粒度寻址、平台字节序交叉检查），在双层上均通过活跃的 `cbgr_allocate` 内存块驱动测试。

### 同步（`runtime/sync.vr`） {#sync-runtime-sync-vr}

```verum
futex_wait(uaddr: *mut Int32, expected, timeout) -> Int
futex_wake(uaddr, n) -> Int                futex_wake_one(uaddr) / futex_wake_all(uaddr)

spinlock_try_lock(uaddr) -> Bool
spinlock_lock(uaddr)                        spinlock_unlock(uaddr)
spinlock_is_locked(uaddr) -> Bool

spin_hint()  spin_loop_hint()
memory_fence(order)  compiler_fence(order)
```

### CBGR（`runtime/cbgr.vr`） {#cbgr-runtime-cbgr-vr}

```verum
// 校验 —— 不触发陷阱（返回判定结果；ChkRef 风格的陷阱属于
// 解引用点检查，而非此 API）
cbgr_validate<T>(reference: &T) -> Bool
cbgr_current_epoch() -> UInt64
cbgr_advance_epoch()
cbgr_get_generation(ptr: *const Byte) -> UInt32

// 公共分配桥接 —— 基于 32 字节 AllocationHeader 模型的用户指针 API
//（size@0, align@4, generation@8, epoch@12, flags@20）。
// 双层共享同一布局：AOT 通过 verum_cbgr_* 运行时实现，
// 解释器通过比特级完全一致的实现。
// 对齐支持最高 32（2 的幂）；0 表示失败。
cbgr_allocate(size: Int, align: Int) -> Int
cbgr_deallocate(user_ptr: Int)            // 传入 0 时为空操作
cbgr_realloc(user_ptr: Int, new_size: Int) -> Int  // 保留 min(old, new)
```

### 文本（`runtime/text.vr`） {#text-runtime-text-vr}

```verum
mount core.intrinsics.runtime.text.{text_copy, text_byte_len};

fn snapshot(source: &Text) -> (Text, Int) {
    (text_copy(source), text_byte_len(source))
}
```

副本拥有其 UTF-8 字节并保留内嵌的 NUL 字节。长度按字节计数。两项操作均接受借用文本，包括运行时创建的值。

| 操作 | 结果 |
| --- | --- |
| `text_capacity(&Text)` | 可用存储容量（字节） |
| `text_parse_int(&Text)`、`text_parse_float(&Text)` | `Maybe<Int>` 与 `Maybe<Float>` |
| `int_to_text(Int)`、`float_to_text(Float)` | 拥有所有权的 `Text` |
| `utf8_decode_char(bytes, byte_idx)`、`utf8_decode_char_len(bytes, byte_idx)` | 针对字节切片返回 `Char` 与 `(Char, Int)` |
| `char_encode_utf8(ch, buf)` | 写入可变字节切片的 UTF-8 字节数 |


### 执行模式（`runtime/mode.vr`） {#execution-mode-runtime-mode-vr}

```verum
is_interpreted() -> Bool       // 在 VBC 解释器下运行时为 true
current_mode() -> ExecutionMode  // Interpreter | Aot
get_tier() -> ExecutionTier      // Tier0_Full | Tier1_Epoch |
                                 //   Tier2_Gen | Tier3_Unchecked
```

`ExecutionTier` 是*当前引用*的 CBGR（基于能力与代际的引用）安全层级，而不是进程的执行模式。执行模式始终只有两个可能值之一——Verum 没有 JIT。

---

## 底层硬件（`@llvm_only`） {#low-level}

直接硬件内建函数。在 VBC 解释器中**不可用**。

### `lowlevel/mod.vr` {#lowlevel-mod-vr}

```verum
type CpuCapabilities is {
    has_128bit_simd: Bool,  has_256bit_simd: Bool,  has_512bit_simd: Bool,
    has_fma: Bool,           has_aes: Bool,          has_sha: Bool,
    has_crc32: Bool,         has_popcnt: Bool,       has_lzcnt: Bool,
    has_atomic_16b: Bool,
};
```

| | |
|---|---|
| `detect_capabilities() -> CpuCapabilities` |  |
| `const MAX_SIMD_WIDTH: Int` |  |
| `const PREFERRED_SIMD_WIDTH: Int` |  |


### `lowlevel/x86_64.vr`（仅限 x86_64） {#lowlevel-x8664-vr-x8664-only}

```verum
type CpuFeatures is { has_sse3, ssse3, sse41, sse42, avx, avx2, avx512f,
                      avx512dq, avx512bw, avx512vl, fma, bmi1, bmi2,
                      popcnt, lzcnt, aes, pclmulqdq, sha, cx16 : Bool };
cpu_features() -> CpuFeatures
cpuid(leaf, subleaf) -> (UInt32, UInt32, UInt32, UInt32)

// SSE/SSE2
sqrtps(v: Vec4f) -> Vec4f       rcpps(v) -> Vec4f       rsqrtps(v) -> Vec4f
dpps<const MASK: UInt8>(a, b) -> Vec4f

// AVX/AVX2
haddps_256(a, b)    phaddd(a, b)    permd(a, indices)
gatherd_ps_256(base, indices, mask)
fmadd_ps_256(a, b, c)    fmsub_ps_256(a, b, c)

// AVX-512
add_ps_512_mask(a, b, mask)      fmadd_ps_512_mask(a, b, c, mask)
compress_ps_512(a, mask) / expand_ps_512(a, mask)
conflict_d_512(a)

// 位操作
tzcnt / lzcnt / popcnt / bextr / pdep / pext

// 密码学指令
aesenc / aesenclast / aesdec
pclmulqdq<const IMM>(a, b)
sha256msg1 / sha256rnds2

// 特权指令
rdmsr(reg) / wrmsr(reg, val)
read_cr0 / read_cr3 / write_cr3 / invlpg

// 计时 / 序列化
rdtsc / rdtscp / mfence / lfence / sfence / pause

// 端口 I/O
inb(port) / outb(port, val) / inw / outw / inl / outl
```

### `lowlevel/aarch64.vr`（仅限 aarch64） {#lowlevel-aarch64-vr-aarch64-only}

```verum
// 每个能力字段都带有 `has_` 前缀，包括此前在此处简写的字段；
// `sve_width` 是唯一的 UInt32 字段。
type Aarch64CpuFeatures is {
    has_neon: Bool,
    has_sve: Bool, has_sve2: Bool, sve_width: UInt32,
    has_dotprod: Bool, has_fp16: Bool, has_bf16: Bool, has_i8mm: Bool,
    has_sha256: Bool, has_sha512: Bool, has_aes: Bool, has_crc32: Bool,
    has_lse: Bool, has_rdm: Bool,
};
type CpuFeatures is Aarch64CpuFeatures;      // 可移植别名
cpu_features() -> Aarch64CpuFeatures

// NEON 浮点
vfmaq_f32(a, b, c) / vfmsq_f32(a, b, c)
vsqrtq_f32(v)  vrecpeq_f32(v)  vrsqrteq_f32(v)   vrecpsq_f32(a, b)
vpaddq_f32(a, b)   vmaxvq_f32(v) / vminvq_f32(v) / vaddvq_f32(v)

// NEON 整数
vpaddq_s16 / vmlal_s16 / vabdq_s8 / vqtbl1q_u8 / vrev32q_u8 / vrev64q_u8

// 点积
vdotq_s32(a, b) / vdotq_u32(a, b)

// 密码学指令
vaeseq_u8 / vaesmcq_u8 / vaesdq_u8
vsha256hq_u32 / vsha256h2q_u32 / vsha256su0q_u32
vmull_p64

// LSE 原子指令
ldadd_i64 / swp_i64 / cas_i64

// 系统寄存器
read_id_aa64isar0_el1 / isar1 / pfr0
read_cntvct_el0 / cntfrq_el0

// 内存屏障
dmb_sy / dmb_ish / dmb_ishst / dmb_ishld
dsb_sy / isb

// 缓存操作
dc_cvac / dc_civac / ic_ivau

// 提示指令
yield_cpu / wfi / wfe / sev
```

### `lowlevel/kernel.vr` {#lowlevel-kernel-vr}

```verum
// 启动入口
linux_x86_64_start()                 linux_aarch64_start()
baremetal_x86_64_start()             baremetal_aarch64_start()

// 中断序言 / 尾声
x86_64_interrupt_prologue() / epilogue / error_prologue
aarch64_exception_prologue() / epilogue
```

---

## 交叉引用 {#cross-references}

- **[simd](/zh/docs/stdlib/simd)** —— 围绕 SIMD 内建函数的高层封装。
- **[math](/zh/docs/stdlib/math)** —— 构建在这些内建函数之上的 libm、张量与 GPU 层。
- **[mem](/zh/docs/stdlib/mem)** —— CBGR（基于能力与代际的引用）使用了原子操作与内存内建函数。
- **[sys](/zh/docs/stdlib/sys)** —— 系统调用内建函数驱动平台操作。
- **[语言特性 → 属性](/zh/docs/language/attributes)** —— `@llvm_only`、`@requires_runtime`、`@target_feature`。
