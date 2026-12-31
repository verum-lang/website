---
sidebar_position: 5
title: "intrinsics（内建函数）"
description: "编译器内建函数——算术、位运算、浮点、内存、原子操作、张量、GPU、运行时与底层硬件操作。"
status: partial
status_detail: "解释器与原生一致性覆盖范围涵盖 arithmetic、bitwise、conversion、float、memory、atomic、control、type_info、simd、tensor 与 gpu 内建函数，各子模块已记录的 Tier-1 AOT 差距在 INVENTORY.md 中跟进。"
locale: "zh"
canonicalId: "stdlib/intrinsics"
canonicalSha256: "af8bf169e8a6ea88"
slug: "/zh/docs/stdlib/intrinsics"
---

# `core.intrinsics` — 编译器内建函数 {#core-intrinsics-compiler-intrinsics}

编译器在 Verum 代码与 CPU/运行时操作之间提供的桥梁。更高层的标准库模块会使用安全 API 封装这些内建函数；本页面向运行时作者、驱动开发者及微优化专家，完整列举了底层原始接口。

## 优先使用高层标准库 API {#prefer-high-level-apis}

大多数应用程序代码应当挂载安全的高层封装，而不是直接调用 `core.intrinsics.*`：

| 内建领域 | 请改用以下高层模块 |
|---|---|
| `arithmetic` / `bitwise` / `conversion` | [`core.base`](./base) 中 `Int`、`Float`、`UInt*`、`Int*` 上的固有方法 |
| `float`（初等三角函数、指数、平方根、舍入） | [`core.math`](./math) |
| `atomic`（加载、存储、CAS、屏障） | [`core.sync`](./sync) 中的 `AtomicInt`、`AtomicBool`、`AtomicPtr`、`MemoryOrdering` |
| `memory`（分配、复制、未初始化内存） | [`core.base`](./base) 与 [`core.mem`](./mem) 中的 `Heap<T>`、`Shared<T>`、`MaybeUninit<T>` |
| `simd` / `tensor` / `gpu` | [`core.simd`](./simd)、`core.math.tensor` 与 [`core.math`](./math) |
| `lowlevel` / `platform` / `runtime.*` | [`core.sys`](./sys) 与 [`core.runtime`](./runtime) |

## 选择内建函数分组 {#choosing-an-intrinsic-group}

当实现无法通过高层标准库封装表达的底层运行时、分配器或内核原语时，请参考以下决策表：

| 任务 | 内建子模块 | 环层级 | 说明 |
| --- | --- | --- | --- |
| 检查溢出、回绕、饱和或宽整数算术 | `core.intrinsics.arithmetic` | Ring 0 | 支撑 `Int`/`UInt*` 固有操作的位宽精确原语 |
| 移位、循环移位、漏斗移位、`clz`/`ctz`/`popcnt`、字节交换 | `core.intrinsics.bitwise` | Ring 0 | 在 Tier 0 与 Tier 1 上均具确定性 |
| IEEE 754 舍入、FMA/FMS、分类、位重解释 | `core.intrinsics.float`、`core.intrinsics.conversion` | Ring 0 | 可移植标量数学请优先使用 `core.math` |
| 无锁加载、存储、CAS、RMW 操作、内存/编译器屏障 | `core.intrinsics.atomic` | Ring 0 | 请优先使用 `core.sync`（`AtomicInt`、`AtomicBool`、`AtomicPtr`） |
| 原始指针复制、`uninit`/`zeroed`、易失性块、切片原始操作 | `core.intrinsics.memory` | Ring 0 | 保留布局见证；请优先使用 `core.mem` 安全封装 |
| 编译期类型布局（`size`、`alignment`、`stride`、`needs_drop`） | `core.intrinsics.type_info` | Ring 0 | 声明拥有的布局属性 |
| 分支提示、陷阱、`catch_unwind`、目标元数据、`spin_hint` | `core.intrinsics.control`、`core.intrinsics.platform` | Ring 0 | 操作系统随机数生成器与栈展开边界 |
| 向量通道、不透明张量操作与 GPU 设备/流核函数 | `core.intrinsics.simd`、`core.intrinsics.tensor`、`core.intrinsics.gpu` | Ring 0 | 请优先使用 `core.simd` 与 `core.math.tensor` |
| 直接运行时 ABI 钩子（异步、CBGR、原始内存、同步、TLS、脚本） | `core.intrinsics.runtime.*` | Ring 0 | 内部运行时边界；请使用 `core.async`/`core.runtime`/`core.sys` |
| 架构专用寄存器、CPU 特性、内核与 MMIO 操作 | `core.intrinsics.lowlevel.*` | Ring 1 | `x86_64`、`aarch64` 与 `kernel` 为 `@llvm_only`；`mmio` 在双层均可运行 |

## 快速开始 {#quick-start}

直接调用检查溢出算术、精确位宽的位计数以及类型声明自带的布局属性：

```verum
mount core.intrinsics.arithmetic.{checked_add, saturating_sub};
mount core.intrinsics.bitwise.{clz_u32, popcnt_u32};

fn main() {
    assert_eq(checked_add(40_i32, 2_i32), Maybe.Some(42_i32));
    assert_eq(saturating_sub(3_u8, 10_u8), 0_u8);
    assert_eq(clz_u32(1_u32), 31);
    assert_eq(popcnt_u32(0b1011_u32), 3);
    assert_eq(Int64.size, 8);
    assert_eq(Int64.alignment, 8);
}
```

### 环层级划分：Ring 0 与 Ring 1 {#ring-layering-ring-0-vs-ring-1}

| 子树 | 环层级 | 原因 |
|---|---|---|
| `core.intrinsics`（`arithmetic`、`bitwise`、`float`、`atomic`、`memory`、`type_info`、`conversion`、`control`、`platform`、`simd`、`tensor`、`gpu`、`runtime.*`） | **Ring 0（`primitive`，内聚层）** | 编译器识别的核心原语，与 `core.base`（`Maybe`、`Result`）及 `core.types` 相互依赖。 |
| `core.intrinsics.lowlevel`（`x86_64`、`aarch64`、`kernel`、`mmio`） | **Ring 1（`platform`，内聚层）** | 硬件特性探测（`lowlevel.aarch64`）读取 `core.sys.linux.auxv`，而 `core.sys` 直接构建在这些内建函数之上。 |

| 类别 | 模块 / 文件 | 职责 |
|---|---|---|
| [算术](#arithmetic) | `arithmetic.vr` | 检查溢出、回绕、饱和、溢出报告及宽整数/数值算术 |
| [位运算](#bitwise) | `bitwise.vr` | 位操作、移位、循环移位、漏斗移位、置位/零计数、字节/比特交换 |
| [浮点](#float) | `float.vr` | 初等数学、舍入、FMA/FMS、IEEE 754 分类与位重解释 |
| [原子操作](#atomic) | `atomic.vr` | 泛型与指定位宽的原子加载、存储、CAS、RMW 操作及内存/编译器屏障 |
| [内存](#memory) | `memory.vr` | 批量/带类型复制、原始指针、切片、`uninit`/`zeroed`、`list_storage_move`、易失性块操作 |
| [类型信息](#type-info) | `type_info.vr` | 编译期布局属性（`size`、`alignment`、`stride`、`bits`、`id`、`name`）、`needs_drop`、`min_align` |
| [类型与字节转换](#conversion) | `conversion.vr` | 数值转换、`bitcast`、字节序转换、IEEE 754 位编解码 |
| [控制流](#control) | `control.vr` | 分支提示（`likely`/`unlikely`/`expect`）、`trap`/`abort`/`panic`、`catch_unwind`、操作系统随机数生成器 |
| [平台信息](#platform) | `platform.vr` | 目标查询（`is_debug`、`target_os`/`arch`、`target_has_atomic`/`feature`）、`rdtsc`/`rdtscp`、`spin_hint` |
| [SIMD](#simd) | `simd.vr` | 通道级向量广播、提取/插入、混洗、算术、归约与掩码 |
| [张量](#tensor) | `tensor.vr` | 不透明句柄张量创建、形状操作、线性代数、归约、卷积与归一化 |
| [GPU](#gpu) | `gpu.vr` | 设备管理、分配、传输、流、事件、图捕获与核函数启动 |
| [运行时](#runtime) | `runtime/*.vr` | 用于异步操作、CBGR、I/O 引擎、原始内存、操作系统系统调用、脚本、同步、文本、执行层级、时间与 TLS 的运行时 ABI |
| [底层硬件](#low-level) | `lowlevel/*.vr` | Ring 1 架构专用硬件内建函数（`x86_64`、`aarch64`、`kernel`、`mmio`） |

你在内建函数声明上会见到以下注解：
- `@intrinsic("…")` —— 将声明绑定到已注册的 VBC 内建键。
- `@llvm_only` —— 仅在降级到 LLVM 时可用（在 VBC 解释器中不可用）。
- `@inline(always)` —— 编译器将始终内联。
- `@target_feature(enable = "…")` —— 需要特定的目标 CPU 特性。

---

## 未注册的内建键 {#unimplemented-intrinsic-keys}

使用未注册 `@intrinsic` 键声明的函数会以安全关闭（fail-closed）方式处理：编译用户代码时会对未知键发出警告，调用该函数时则会触发标明缺失键名的运行时陷阱（trap），而不是返回占位值。

`core/` 中声明的全部 `verum.*` 命名空间内建键（`verum.io.write_stderr`、`verum.process.exit` 与 `verum.x25519.scalar_mult`）均已在 VBC 注册表中注册，标准库中未实现的 `verum.*` 键数量为零。密码学原语（SHA-2、SHA-3/SHAKE、BLAKE3、Ed25519、NIST P-256 以及后量子方案）、TLS 1.3、QUIC、HTTP/3、确定性 IEEE 754 浮点运算（`core.math.ieee754_deterministic`）、SPIFFE 身份、Kubernetes 以及密钥存储客户端（`core.security.secrets`）均在已注册 VBC 原语之上以纯 Verum 实现，而非依赖未实现的宿主内建函数。

语言与标准库原语直接作为已注册的 VBC 内建函数实现，由解释器和原生 LLVM 后端直接降级，不含任何项目编写的 C/C++ 垫片。目标选择与执行层级限制适用（例如，`@llvm_only` 硬件内建函数在 VBC 解释器中不可用）。[CLI 工具](/zh/docs/tooling/cli)会报告所选目标特定的内建诊断信息。

## 各子模块一致性状态 {#conformance-status-by-submodule}

状态遵循[状态约定](/zh/docs/stdlib/status-convention)，一致性套件位于 `core-tests/intrinsics/<module>/` 下。

| 子模块 | 状态 | 一致性套件与说明 |
|---|---|---|
| `arithmetic` | `partial` | [`core-tests/intrinsics/arithmetic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/arithmetic) —— 泛型 checked 与 saturating 整数操作遵循操作数的声明位宽；其他操作族需要单独验证。 |
| `bitwise` | `partial` | [`core-tests/intrinsics/bitwise`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/bitwise) —— 核心移位、循环移位、置位计数与交换均已覆盖；子集回归仍在跟进。 |
| `float` | `partial` | [`core-tests/intrinsics/float`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/float) —— 初等数学、舍入（经由 `RoundEvenF64` 实现的 `roundeven`/`rint`/`nearbyint`）、极值（`minimum`/`maximum`）与分类辅助函数在双层均有覆盖；多态浮点取反（`fneg`/`fms`）在 AOT 降级中仍受限。 |
| `memory` | `partial` | [`core-tests/intrinsics/memory`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/memory) —— 值级操作与原始指针桥接；`uninit<T>()` 与 `zeroed<T>()` 在双层跨泛型实例化保留已声明的存储布局元数据（`InitMemory`）。 |
| `atomic` | `partial` | [`core-tests/intrinsics/atomic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/atomic) —— 解释器套件演练了 load/store/RMW/CAS/fences；AOT 下 compare-and-swap 的 `(observed, succeeded)` 元组处理及基于 `List` 原始指针的原子存储仍为部分支持。 |
| `type_info` | `partial` | [`core-tests/intrinsics/type_info`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/type_info) —— 类型属性在双层均保留声明见证；`needs_drop<T>()` 读取声明的析构计划并拒绝不完整的见证。 |
| `conversion` | `partial` | [`core-tests/intrinsics/conversion`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/conversion) —— 参见[字节转换限制](#byte-conversion-limitations)；Float32 位重解释同样存在 AOT 限制。 |
| `control` | `partial` | [`core-tests/intrinsics/control`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/control) —— 分支提示、空操作与操作系统随机辅助函数在解释器下通过；`catch_unwind` panic 载荷恢复以及泛型 `expect<T>` 在算术运算中的拆箱仍受限。 |
| `platform` | `partial` | [`core-tests/intrinsics/platform`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/platform) —— 目标元数据、原子能力、CPU 特性查询、`rdtsc`/`rdtscp`、`spin_hint`。 |
| `tensor` | `partial` | [`core-tests/intrinsics/tensor`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/tensor) —— 解释器运行完整 CPU 内核；AOT 降级核心操作组并在不支持的操作上显式触发陷阱。 |
| `simd` / `gpu` | `partial` | [`core-tests/intrinsics/simd`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/simd) · [`core-tests/intrinsics/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/gpu) —— `simd` 当前降级为单通道标量回退；`gpu` 缺少完整的后端一致性。 |
| `lowlevel/*` | `partial` | [`core-tests/intrinsics/lowlevel/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/lowlevel/mod) —— `lowlevel.mmio` 在双层均可工作；`x86_64`、`aarch64` 与 `kernel` 属于特权指令/`@llvm_only`，在解释器中不可用。 |
| `runtime/tier,time,mem_raw,cbgr,sync,tls` | `partial` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) —— 覆盖执行层级查询、时钟、原始内存、CBGR、futex/自旋锁/内存屏障/等待组与 TLS 槽位的运行时桥接套件在解释器下通过。 |
| `runtime/text` | `partial` | [`core-tests/intrinsics/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/text) —— 底层 UTF-8 与文本编码运行时桥接在解释器下通过单元/属性套件；部分集成路径仍为部分支持。 |
| `runtime/io,os` | `unverified` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) —— 底层 I/O 引擎与操作系统系统调用内建桥接仍未验证。 |
| `runtime/scripting` | `partial` | [`core-tests/intrinsics/runtime/scripting`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/scripting) —— 解释器覆盖结果分类、`last_error_kind`、全局变量、沙箱 fuel 与 `List` 编组；缺少编译器钩子的 AOT 会报告错误类型 `4`。 |
| `runtime/async_ops` / `runtime/syscall` | `unverified` | [`core-tests/intrinsics/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/async_ops) · [`core-tests/intrinsics/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/syscall) —— 原始 ABI 声明；请优先使用 `core.async` 与 `core.sys` 中的带类型包装器。 |
| `mod` umbrellas | `partial` | [`core-tests/intrinsics/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/mod) · [`core-tests/intrinsics/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/mod) —— 请优先使用显式重导出列表，而非花括号通配挂载。 |

跨模块开放限制：Tier-0 检查下的原始指针解引用、伞状模块花括号通配符挂载的不确定解析、算术套件之外的部分预编译泛型内建函数体、裸 `Int` 字面量向预编译自由函数 `USize`/`ISize` 参数的隐式转换、`const` 项上 `@cfg` 的回退分支选择，以及高并发解释器测试运行中的跨测试状态隔离。

---

## 算术 {#arithmetic}

面向无约束 `<T>` 或 `<T: Integer>` 的泛型算术。多种变体覆盖了 checked（检查溢出）/ wrapping（回绕）/ saturating（饱和）/ overflowing（报告溢出）语义。

对于相同类型的整数参数，如果精确结果超出该类型的范围，`checked_add`、`checked_sub` 和 `checked_mul` 会返回 `None`。对应的 `saturating_add`、`saturating_sub` 和 `saturating_mul` 会将结果钳位到最近的边界。例如，以 `UInt8` 相加 250 和 10，检查溢出加法返回 `None`，饱和加法返回 255；而使用 `Int64` 操作数时，同样调用会分别返回 `Some(260)` 和 260。

```verum
// 基础运算
add<T>(a: T, b: T) -> T         sub<T>(a, b) -> T        mul<T>(a, b) -> T
div<T>(a, b) -> T                rem<T>(a, b) -> T        neg<T>(a) -> T
abs<T>(a) -> T                   signum<T>(a) -> T

// 检查溢出 —— 溢出时返回 None
checked_add<T>(a, b) -> Maybe<T>    checked_sub / checked_mul / checked_div
checked_rem / checked_neg / checked_abs / checked_shl / checked_shr

// 溢出报告 —— 返回 (result, overflowed: Bool)
overflowing_add<T>(a, b) -> (T, Bool)
overflowing_sub / overflowing_mul / overflowing_neg
overflowing_shl / overflowing_shr
add_overflow<T>(a, b) -> (T, Bool)  sub_overflow / mul_overflow

// 回绕 —— 模算术，不会溢出
wrapping_add<T: Integer>(a, b) -> T       wrapping_sub / wrapping_mul
wrapping_div / wrapping_rem / wrapping_neg / wrapping_abs / wrapping_shl / wrapping_shr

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

### 一致性状态 — arithmetic（partial） {#conformance-status-arithmetic-partial}

测试套件：`core-tests/intrinsics/arithmetic/`。

**`--interp` 已覆盖：** `add`、`sub`、`mul`、`div`、`rem`、`neg`、`abs`、
`abs_signed`、`signum`；`checked_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`（含 `_u64`）；
`add_overflow`、`sub_overflow`、`mul_overflow` 及 `overflowing_add`/`sub`/`mul`/`neg`/`shl`/`shr`；
`wrapping_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`（`Int`）以及指定位宽的
`wrapping_*_u8`/`_i8`/`_u32`；`saturating_add`/`sub`/`mul`/`div`/`neg`/`abs` 及
`saturating_*_u8`/`_i8`/`_u16`/`_i16`/`_u32`/`_i32`/`_i64`；
`widening_mul`、`widening_mul_signed`、`carrying_add`、`borrowing_sub`；
比较包装器（`eq`/`ne`/`lt`/`le`/`gt`/`ge`）；以及整数工具函数（`leading_sign_bits`、`ilog2`、`ilog10`、`is_power_of_two`、`checked_next_power_of_two`、`wrapping_next_power_of_two`）。没有专用 VBC 操作码的运算（`checked_rem`、`checked_shl`/`shr`、`overflowing_neg`/`shl`/`shr`、`saturating_div`、`widening_mul[_signed]`、`carrying_add`、`borrowing_sub`、`leading_sign_bits`、`ilog10`、`is_power_of_two`、`checked_next_power_of_two`、`wrapping_next_power_of_two`）在 `core/intrinsics/arithmetic.vr` 中直接以纯 Verum 函数体实现。显式 `mount X.{name}` 声明会直接绑定所挂载的内建名称，不会与未挂载的重载发生冲突。泛型自由函数 `min`、`max` 和 `clamp` 通过泛型比较内建函数（`le` / `ge`）降级实现，从而在整数与浮点类型上均保持精确有序性（与 `x.min(y)`、`x.max(y)` 和 `x.clamp(lo, hi)` 一致）。

**已知限制：**

- **嵌套调用分发：** 嵌套的泛型内建调用（例如 `mul(a, add(b, c))`）可能错误分发外层调用。在嵌套泛型表达式中，请优先使用运算符形式（`==`、`<`、`+`、`*` 等）和指定位宽的内建函数（`saturating_add_u32` 等）。

---

## 位运算 {#bitwise}

```verum
bitand<T>(a, b) -> T        bitor / bitxor
bitnot<T>(a) -> T

shl<T>(a, n: UInt32) -> T   shr (arith)  lshr (logical)  ashr (arith)
rotl<T>(a, n: UInt32) -> T  rotr<T>(a, n: UInt32) -> T
fshl<T>(a, b, n: UInt32) -> T  fshr<T>(a, b, n: UInt32) -> T  // 漏斗移位（funnel shift）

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

### 一致性状态 — bitwise（partial） {#conformance-status-bitwise-complete}

测试套件：`core-tests/intrinsics/bitwise/`。`verum test --interp` 与 `verum test --aot` 演练了公共位运算接口，包括布尔代数定律（交换律、结合律、德摩根律、分配律、幂等律）、位操作不变量（对合性、popcnt 守恒性、循环移位互逆性）、位宽精确的 `clz_u32`/`ctz_u32`、逻辑与算术右移（`lshr`/`ashr`）以及 `byte_swap_bits`。部分回归用例仍在一致性清单中跟踪。

在常规 AOT 构建模式下，标准库 `core` cog 由内嵌的预编译归档提供，因此原生代码生成仅编译可达函数。

---

## 浮点 {#float}

```verum
// 初等函数
sqrt<T>(x) -> T            cbrt / exp / expm1 / exp2 / exp10
log<T>(x) -> T             log1p / log10 / log2
pow<T>(x, y) -> T          powi<T>(x, n: Int32) -> T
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

infinity() -> Float       nan() -> Float        epsilon() -> Float
min_positive() -> Float   max_float() -> Float
```

运行时模型：VBC 浮点数为 IEEE **f64**（`Float32` 在运行时会展宽为 f64）；泛型形式天然按 f64 处理，而 `_f32`/`_f64` 保留各自的宽度。大多数函数通过 `MathExtended` 操作码分发（约 2 ns）。

### 一致性状态 — float（partial） {#conformance-status-float-partial}

测试套件：`core-tests/intrinsics/float/`。双层均注册并降级了基本数学函数、向偶数半舍入（经由 `MathSubOpcode::RoundEvenF64` 实现的 `roundeven`、`rint`、`nearbyint`）、`trunc`（经由 `trunc_f64`）、极值（`minimum`、`maximum`）、分类谓词（`is_subnormal`、`is_sign_negative`、`is_sign_positive`）、`expm1`、`log1p`、`hypot`、`cbrt`、`powi` 以及 IEEE-754 常量（`epsilon`、`min_positive`、`max_float`）。

**已知限制 —— 仅限 AOT（解释器通过）：** 多态浮点取反（`fneg`/`fms`）在 AOT 降级中不会对浮点数取反。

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

这 11 个泛型 RMW 操作（`atomic_xchg`、`atomic_add`、`atomic_sub`、`atomic_and`、`atomic_nand`、`atomic_or`、`atomic_xor`、`atomic_max`、`atomic_min`、`atomic_umax`、`atomic_umin`）具备直接保留位宽的注册表条目（`DeclaredAtomicRmw`）；`atomic_load`、`atomic_store`、`atomic_cmpxchg` 与 `atomic_cmpxchg_weak` 仍别名为 64 位 VBC 操作，因此对于更窄的存储请使用显式指定位宽的原语。此外，在检查器确立所存储引用的来源期间，泛型转发函数也可能因 `E312` 被拒绝。这些限制存在于泛型包装器路径中，与目标能力查询无关。参见[内建分发实现](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/intrinsics/mod.rs)。

### VBC 直连指定位宽原语 {#vbc-direct-width-specific-primitives}

```verum
atomic_load_u8/u16/u32/u64/i32/i64/ptr(ptr, order: UInt8) -> T
atomic_store_u8/u16/u32/u64/i32/i64/ptr(ptr, value, order: UInt8)
atomic_cas_u8/u16/u32/u64/i32/i64/ptr(ptr, expected, desired, success_order: UInt8, failure_order: UInt8) -> (T, Bool)
atomic_fetch_add_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_sub_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_and_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_or_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_xor_u8/u32/u64(ptr, mask, order: UInt8) -> T
atomic_exchange_u8/u16/u32/u64/i32/i64(ptr, new, order: UInt8) -> T
```

### `Int` 宽度（平台指针宽度） {#int-sized-platform-pointer-width}

```verum
atomic_load_int / atomic_store_int
atomic_cmpxchg_int / atomic_fetch_add_int
```

每个 `atomic_cas_*` 内建函数都返回 `(T, Bool)` —— `(observed_value, succeeded)`：成功时 `observed == expected` 并写入 `desired`（`succeeded == true`）；失败时 `observed` 为当前单元格值且单元格保持不变（`succeeded == false`）。`ORDERING_*` 常量是指定位宽内建函数消费的 `UInt8` 强度阶梯（`Relaxed` = `0` … `SeqCst` = `4`）；`MemoryOrder` ADT 是构建在其上的带类型接口。

### 一致性状态 — atomic（partial） {#conformance-status-atomic-partial}

测试套件：`core-tests/intrinsics/atomic/`。单线程一致性测试在解释器下验证 load/store、`fetch_add`/`sub`/`and`/`or`/`xor`、`exchange`、compare-and-swap 以及内存屏障的值语义（读-改-写结果与返回的旧值）。原子加载、存储、比较并交换与 RMW 操作也在 Tier 0 与 Tier 1 上跨调用边界统一支持暴露的局部标量寄存器与记录字段，并在访问内存前干净地拒绝不兼容的载体（托管堆对象头部、不匹配的标量位宽、已回收的暴露寄存器地址、非整数操作数以及通过只读借用发起的写入）。

**已知限制 —— 仅限 AOT：** 通过 `List.as_mut_ptr()` 获得的原始指针驱动原子操作的操作测试在 AOT 下会失败（包括普通的 `store` 与 `load`），其原因在于 AOT 中由 `List` 支持的原始指针存储路径，而非原子指令本身。`MemoryOrder` 类型、`ORDERING_*` 常量与内存屏障在双层均已通过。跨线程内存序语义属于并发测试套件（不在此处范围之内）。

---

## 内存 {#memory}

```verum
// 批量操作
memmove(dst: &mut Byte, src: &Byte, count: USize)
memcpy(dst: &mut Byte, src: &Byte, count: USize)
memset(dst: &mut Byte, val: Byte, count: USize)
memcmp(a: &Byte, b: &Byte, count: USize) -> Int32

// 带类型操作
copy<T>(src: &T, dst: &mut T)
copy_nonoverlapping<T>(src: &T, dst: &mut T, count: USize) // 若区域重叠则为 UB
swap<T>(a: &mut T, b: &mut T)
replace<T>(dst: &mut T, value: T) -> T
forget<T>(value: T)                                // 泄漏，不执行析构
transmute<S, D>(value: S) -> D                    // 按位重解释

// 指针操作
ptr_read<T>(p: *const T) -> T
ptr_read_unaligned<T>(p: *const T) -> T
ptr_read_volatile<T>(p: *const T) -> T
ptr_write<T>(p: *mut T, v: T)
ptr_write_unaligned<T>(p: *mut T, v: T)
ptr_write_volatile<T>(p: *mut T, v: T)
ptr_write_bytes<T>(p: *mut T, byte: Byte, count: USize)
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
slice_get_unchecked<T>(s: &[T], i: USize) -> &T
slice_get_unchecked_mut<T>(s: &mut [T], i: USize) -> &mut T
slice_subslice<T>(s: &[T], start: USize, end: USize) -> &[T]
slice_subslice_mut<T>(s: &mut [T], start: USize, end: USize) -> &mut [T]
slice_split_at<T>(s: &[T], at: USize) -> (&[T], &[T])
slice_split_at_mut<T>(s: &mut [T], at: USize) -> (&mut [T], &mut [T])

// 原始初始化
public unsafe fn uninit<T>() -> T
public unsafe fn zeroed<T>() -> T

// 来自 core.intrinsics.lowlevel.mmio 的单寄存器操作
volatile_load<T: Copy>(ptr: *volatile T) -> T
volatile_store<T: Copy>(ptr: *volatile mut T, value: T)
volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T
volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T)

// 来自 core.intrinsics.memory 的不安全块与列表存储操作
public unsafe fn list_storage_move<T>(list: &mut List<T>, source: Int, target: Int, count: Int) -> ()
// 同族辅助函数：list_storage_stride, list_storage_read, list_storage_write, list_storage_resize
volatile_copy<T>(src: *const T, dst: *mut T, count: USize)
volatile_set<T>(dst: *mut T, val: T, count: USize)

// 引用转换
ptr_to_ref<T>(p: *const T) -> &T                   // 空指针则为 UB
ptr_to_mut_ref<T>(p: *mut T) -> &mut T
```

基于 `*const Byte` 的原始切片会从提供的地址开始读取连续字节。若要就地写入字节，请将 `*mut Byte` 传给 `slice_from_raw_parts_mut`。长度按元素计数。当所有者为 `List<Byte>` 时，请使用其 `as_slice()` 或 `as_mut_slice()` 方法，以使视图保留列表的存储布局。

`list_storage_move` 在一个独占借用的列表内部移动 `count` 个元素槽位，并返回 `()`。两个范围都必须位于列表容量之内，且可以重叠。该操作不会改变列表长度，也不会执行元素克隆或析构。调用方必须跟踪哪些槽位仍处于已初始化状态，并确保每个活跃值恰好被析构一次。在槽位之间移动引用会保留其原始生命周期。

直接调用 `@intrinsic("replace", slot, replacement)` 遵循与 `core.base.memory.replace` 相同的受检槽位写入契约：类型检查器会验证参数个数、要求槽位具有独占可变引用、检查替换值类型、强制执行调用借用与仿射消费规则、拒绝受检引用逃逸、在返回值上保留旧载荷的来源追踪，并在目标槽位上保留已存储借用的写入来源信息。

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

在 `core.intrinsics.memory` 中，不安全函数 `uninit<T>()` 和 `zeroed<T>()` 直接返回 `T`，并在两个执行层上跨泛型实例化保留 `T` 已声明的存储布局（`InitMemory`）。在读取或析构来自 `uninit<T>()` 的存储之前，必须先对其进行初始化。只有当全零比特模式对 `T` 有效时，才可将 `zeroed<T>()` 的结果作为值使用。

若需手动初始化，`core.base.memory.MaybeUninit<T>` 包装单个 `T` 而不带初始化标签。请自行跟踪成功的写入（包括通过 `as_mut_ptr()` 的写入）。仅在确定槽位包含有效的 `T` 之后，才可调用 `assume_init()`、`assume_init_ref()` 或 `assume_init_mut()`。原始引用无法确立这一事实。

包装器的 `write(value)` 会覆盖槽位而不析构旧载荷。析构该包装器也会跳过载荷的析构函数。在复用或释放存储之前，请将任何活跃值移出或恰好析构一次。

### 原始内存与对齐 {#raw-memory-and-alignment}

使用 `ptr_is_aligned<T>` 根据 `T.alignment` 检查地址。此检查既不会读取值，也不会证明该地址处于活跃状态。对于可能不满足 `T` 自然对齐的地址上的值，请使用 `ptr_read_unaligned<T>` 或 `ptr_write_unaligned<T>`。调用方需要确保存在覆盖完整值的活跃、可读或可写区域。从存储中读取的值必须具备与其声明类型相符的有效表示。请在 `unsafe` 块中调用 `volatile_copy` 和 `volatile_set`。计数以元素为单位。请提供位宽为 8、16、32 或 64 位的具体整数、`Float32`、`Float64`、`Bool` 或 `Char`。开放类型参数或相同大小的记录无法确立元素类型。

对于非零计数，请提供已对齐的指针及目标处足够的可写空间。复制操作还需要已初始化且可读的源元素。允许范围重叠；自复制会执行每一次易失性（volatile）读写。零计数允许空指针。易失性访问不提供任何原子性或同步语义。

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

### 一致性状态 — conversion（partial） {#conformance-status-conversion-partial}

测试套件：`core-tests/intrinsics/conversion/`。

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
unsafe fn unreachable() -> !         // UB 提示
debugtrap()                          // 断点
nop()                                 // 空操作占位符
unsafe fn assume(cond: Bool)          // 优化器提示
likely(cond: Bool) -> Bool            // 分支预测提示
unlikely(cond: Bool) -> Bool
expect<T>(value: T, expected: T) -> T

prefetch_read<T>(p: *const T, locality: UInt32)
prefetch_write<T>(p: *mut T, locality: UInt32)

panic(msg: Text) -> !
abort() -> !                          // 立即中止；不执行栈展开
debug_assert(cond, msg)
unsafe fn unreachable_unchecked() -> !
panic_impl(message: Text, file: Text, line: Int, column: Int) -> !

catch_unwind<T>(f: fn() -> T) -> Result<T, IntrinsicPanicInfo>

random_float() -> Float               // 操作系统随机数生成器
random_u64() -> UInt64
```

`core.intrinsics.control.catch_unwind` 运行一个同步回调，并将其返回值包装在 `Result.Ok` 中返回。如果捕获到 panic，错误值则为 `IntrinsicPanicInfo`。调用 `message()` 可借用其文本，调用 `location()` 可获得可选的借用 `IntrinsicSourceLocation`。可通过 `file()`、`line()`、`column()` 和 `offset()` 读取位置。`panic_impl` 入口会填入文件、行号与列号，并将偏移量记录为零。[Panic 载荷测试](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/catch_unwind_payload.rs)

### 一致性状态 — control（unverified） {#conformance-status-control-value-surface-both-tiers}

测试套件：`core-tests/intrinsics/control/`（`verum test --interp` 与 `--aot`）。

**分支提示**内建函数在语义上是透明的——它们引导优化器，但必须原样返回其主操作数：`likely(c)` / `unlikely(c)` 返回 `c`，`expect<T>(v, hint)` 返回 `v`（提示仅作建议）。

`likely`、`unlikely` 和 `expect` 均通过已注册的 `expect` 内建函数降级，在两个执行层上都会原样返回第一个参数，并将提示操作数仅视为建议。

已覆盖操作包括分支提示恒等性（`Int` / `Bool` / `Text`）、`nop()` / `assume(true)` / `debug_assert(true)`、`random_float()` ∈ `[0.0, 1.0)`、`random_u64()` 以及嵌入控制流中的提示。

**已知限制：** 泛型 `expect<T>` 可能返回装箱值表示，对其进行算术运算（`acc + expect(i * i, 0)`）会产生错误结果；非泛型的 `likely` 与 `unlikely` 提示不受影响。

Panic 载荷测试覆盖了正常回调完成以及在解释器中恢复带位置信息的 panic，包括从序列化字节码执行。发散操作与预取操作的覆盖仍为部分状态。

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

通道级原语（`core/intrinsics/simd.vr`）。更高层 API 位于 [`simd`](/zh/docs/stdlib/simd)。

```verum
simd_splat<V, T>(val: T) -> V
simd_extract<V, T>(vec: V, idx: UInt32) -> T
simd_insert<V, T>(vec: V, idx: UInt32, val: T) -> V
simd_shuffle<V, M>(a: V, b: V, mask: M) -> V

// 水平归约
simd_reduce_add<V, T>(vec: V) -> T
simd_reduce_mul<V, T>(vec: V) -> T
simd_reduce_min<V, T>(vec: V) -> T
simd_reduce_max<V, T>(vec: V) -> T
simd_reduce_and<V, T>(vec: V) -> T
simd_reduce_or<V, T>(vec: V) -> T
simd_reduce_xor<V, T>(vec: V) -> T

// 逐元素算术
simd_add<V>(a: V, b: V) -> V      simd_sub<V>(a: V, b: V) -> V
simd_mul<V>(a: V, b: V) -> V      simd_div<V>(a: V, b: V) -> V
simd_neg<V>(a: V) -> V            simd_abs<V>(a: V) -> V
simd_sqrt<V>(a: V) -> V           simd_fma<V>(a: V, b: V, c: V) -> V
simd_min<V>(a: V, b: V) -> V      simd_max<V>(a: V, b: V) -> V

// 比较与掩码选择
simd_cmp_eq<V, M>(a: V, b: V) -> M   simd_cmp_ne<V, M>(a: V, b: V) -> M
simd_cmp_lt<V, M>(a: V, b: V) -> M   simd_cmp_le<V, M>(a: V, b: V) -> M
simd_cmp_gt<V, M>(a: V, b: V) -> M   simd_cmp_ge<V, M>(a: V, b: V) -> M
simd_select<M, V>(mask: M, a: V, b: V) -> V

// 按位运算与移位
simd_bitwise_and<V>(a: V, b: V) -> V  simd_bitwise_or<V>(a: V, b: V) -> V
simd_bitwise_xor<V>(a: V, b: V) -> V  simd_bitwise_not<V>(a: V) -> V
simd_shift_left<V, S>(a: V, amount: S) -> V
simd_shift_right<V, S>(a: V, amount: S) -> V
```

---

## 张量 {#tensor}

基于**不透明句柄**的运行时张量计算（接口层以 `Int` 表示）。为 `math.tensor` 和自动微分栈提供支撑。解释器运行 CPU 内核（`crates/verum_vbc/src/interpreter/tensor.rs`；包括 SVD/QR/eig/einsum/conv2d）；Tier 1 直接降级为 LLVM IR，不含 C/C++ 垫片。

**线格式契约与子操作码编码。** 每项张量内建函数都会发射带有操作数 `[dst][mode?][arg-registers…]` 的 `Opcode::TensorExtended`（`0xFC`）—— 所有值均通过寄存器传入，绝不作为内联立即数，并且由操作数字节包络（而非分支读取）推进指令流。这是发射器、解释器分支与 AOT 降级共享的单一权威规范。在 `TensorSubOpcode` 中：

- `TensorSubOpcode::BatchNorm` 分配的子操作码为 **`0xB9`**。
- 子操作码字节 **`0xFF`** 永久保留为 `TENSOR_EXT_ESCAPE_SUB_OP`，用于扩展的 `TensorExtSubOpcode` 转义包络（`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`）。`TensorSubOpcode::from_byte(0xFF)` 永久返回 `None`，确保 `BatchNorm` 操作数不会与转义包络冲突。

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

读取（`tensor_get_scalar → Float`）与写入（`tensor_set_scalar`、填充、`from_slice` 复制）在两个方向上都会执行**数据类型转换**，包括 F32 和整数张量。原生张量分配、切片初始化与释放（`verum_tensor_free`）均根据张量头中存储的 `u8` `dtype` 计算底层缓冲区字节大小（`DTYPE_COMPLEX128` 每元素 `16` 字节，标量 dtype 每元素 `8` 字节），从而保证分配与释放的宽度始终一致。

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
`tensor_cumulative`：0 sum · 1 prod · 2 max · 3 min。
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
tensor_masked_fill(t, mask, v)     tensor_trace(t) → Float  tensor_cholesky(t)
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

### 单输出契约 {#single-output-contracts}

`.vr` 接口仅返回单个句柄，因此每个分解操作均返回其文档规定的**主因子**：`tensor_qr → Q`、`tensor_svd → singular values`、`tensor_lu → U`、`tensor_eig`/`tensor_eigh → eigenvalues`、`tensor_topk → values`、`tensor_split → handle`（返回指向切分列表的句柄）。该原始句柄接口不暴露多因子返回元组；如需获取全部分解因子，请使用 `core.math.linalg` 中的分解函数。

### 层级契约 {#tier-contract}

* **解释器（Tier 0）** —— 完整接口，CPU 内核；一致性测试：`core-tests/intrinsics/tensor`。
* **AOT（Tier 1）** —— 核心组（`new`/`fill`/`from_slice`/元素访问/`binop`/`unop`/`matmul`/`reduce`/`reshape`/`transpose`/`softmax`/`clone`）会降级为原生 IR 函数体；其余所有操作均降级为标明不支持操作名称的运行时陷阱（trap），而不是未定义的外部符号，因此不受支持的操作会在调用点失败，而非在链接时失败。遵循轴向的归约与 softmax 属于没有 Tier-1 降级的操作。

### 已知限制 {#open-defects}

| 限制 | 对你的影响 |
|---|---|
| 行向量与矩阵广播不返回结果 | 请在运算前显式扩展操作数。 |
| `det` 和 `trace` 通过错误的值通道返回结果 | 其结果不可用；请改用矩阵分解进行计算。 |
| 提前编译时归约与 softmax 忽略 `axis` | 它们会对全部元素执行归约。在解释器下 `axis` 会被遵循。 |
| 张量缺少自动回收与 `Display` 格式化 | 原生张量会在内部存储 `dtype`/形状头部元数据以用于分配与 `verum_tensor_free`，但长循环中的张量不会自动回收，且在 f-string 中会以原始句柄形式显示。 |
| 元素访问忽略视图的步长（stride） | 请通过底层张量读取，而不要通过视图读取。 |

---

## GPU {#gpu}

供 `math.gpu` 和 `@kernel` 使用的底层编排内建函数（`core/intrinsics/gpu.vr`）。该原始层中的每个函数均为非泛型函数，用于传递不透明的 `Int` 句柄与状态码：

```verum
// 设备管理
gpu_get_device() -> Int
gpu_set_device(device: Int) -> Int
gpu_device_reset() -> Int
gpu_mem_info(device: Int) -> Int
gpu_can_peer(dev_a: Int, dev_b: Int) -> Int
gpu_enable_peer(dev_a: Int, dev_b: Int) -> Int
gpu_disable_peer(dev_a: Int, dev_b: Int) -> Int

// 内存分配
gpu_malloc(size: Int, memory_space: Int) -> Int
gpu_malloc_managed(size: Int, flags: Int) -> Int
gpu_free(ptr: Int) -> Int
gpu_pin_memory(ptr: Int, size: Int) -> Int / gpu_unpin_memory(ptr: Int) -> Int
gpu_prefetch(ptr: Int, size: Int, device: Int) -> Int

// 数据传输
gpu_memcpy(dst: Int, src: Int, size: Int) -> Int
gpu_memcpy_async(dst: Int, src: Int, size: Int, stream: Int) -> Int
gpu_memcpy_h2d / d2h / d2d
gpu_memset(ptr: Int, value: Int, size: Int) -> Int
gpu_memset_async(ptr: Int, value: Int, size: Int, stream: Int) -> Int

// 流与事件
gpu_stream_create() -> Int                   gpu_stream_create_prio(priority: Int) -> Int
gpu_stream_destroy(stream: Int) -> Int       gpu_stream_query(stream: Int) -> Int
gpu_stream_wait_event(stream: Int, event: Int) -> Int
gpu_sync(stream: Int) -> Int / gpu_sync_all() -> Int

gpu_event_create() -> Int                    gpu_event_create_f(flags: Int) -> Int
gpu_event_destroy(event: Int) -> Int         gpu_event_record(event: Int, stream: Int) -> Int
gpu_event_sync(event: Int) -> Int            gpu_event_query(event: Int) -> Int
gpu_event_elapsed(start: Int, stop: Int) -> Int

// 内核启动（6 个参数：kernel_id、grid、block、shared_mem、stream、args）
gpu_launch(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int
gpu_launch_coop(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int

// 图 API（捕获 + 回放）
gpu_graph_create() -> Int / gpu_graph_destroy(graph: Int) -> Int
gpu_graph_begin(stream: Int) -> Int / gpu_graph_end(stream: Int) -> Int
gpu_graph_inst(graph: Int) -> Int
gpu_graph_launch(exec: Int, stream: Int) -> Int

// 设备枚举
gpu_enumerate_cuda() -> Int
gpu_enumerate_metal() -> Int
gpu_enumerate_rocm() -> Int / gpu_enumerate_vulkan() -> Int

// 性能分析
gpu_marker_push(name: Int) -> Int
gpu_marker_pop() -> Int
```

---

## 运行时 {#runtime}

位于 `core/intrinsics/runtime/` 下、支撑激活运行时特性的运行时层内建函数。关于已配置的运行时变体，请参见 [`runtime`](/zh/docs/stdlib/runtime)。

### 异步（`runtime/async_ops.vr`） {#async-runtime-asyncops-vr}

该模块声明了原始运行时 ABI。其不透明句柄并未实现 `Future`，仅凭声明本身也不能确立后端支持。

带类型的一次性轮询函数是 `core.async.intrinsics.future_poll_sync<F: Future>(future: &mut F, cx: &mut Context) -> Maybe<F.Output>`。它会使用调用方的 `&mut Context` 调用一次所选的 `Future.poll` 实现，当返回 `Poll.Ready(value)` 时返回 `Some(value)`，当返回 `Poll.Pending` 时返回 `None`。挂起的 Future 可以克隆所提供的唤醒器以用于后续通知，而就绪值会保留由 Future 或上下文提供的任何引用生命周期。它不会驱动执行器。

原始的 `@intrinsic("future_poll_sync")` 和 `@intrinsic("exec_with_recovery")` 操作没有实现。对这些声明的调用会被虚拟机拒绝；AOT 降级也会拒绝可达的未受支持声明。既不能从这些原始操作推断出挂起结果，也不能推断出成功恢复。轮询请使用带类型的 Future 接口；恢复 API 则需要各自独立的实现与验证。

从 `core.intrinsics` 重导出的其他原始声明包括 `spawn_with_env`、`executor_spawn`、`executor_block_on`、`default_executor`、`default_io_driver`、`global_allocator`、`middleware_chain_empty`、`single_thread_block_on`、`async_sleep_ms`、`async_sleep_ns`、`spawn_supervised`、`supervisor_log_escalation` 与 `supervisor_set_parent`，以及 `RecoveryError`（从 `RawRecoveryError` 重导出）和不透明句柄包装类型 `RawJoinHandleOpaque`、`RawExecutorHandle`、`RawFutureHandle`、`RawSupervisorHandleOpaque`、`RawChildSpecOpaque`、`RawExecutionEnvOpaque`、`RawRecoveryContextOpaque`、`RawCircuitBreakerOpaque`、`RawIODriverHandle`、`RawMiddlewareChainOpaque` 与 `RawSingleThreadExecutorOpaque`。关于带类型 API 及其限制，请参见 [async](/zh/docs/stdlib/async) 和 [runtime](/zh/docs/stdlib/runtime)。

### TLS（`runtime/tls.vr`） {#tls-runtime-tls-vr}

```verum
tls_get_base() -> *mut Byte
tls_slot_get(slot: UInt8) -> *const Byte   tls_slot_set(slot: UInt8, value: *const Byte)
tls_slot_clear(slot)               tls_slot_has(slot) -> Bool
tls_frame_push() -> *const Byte    tls_frame_pop()

unsafe fn tls_read_ptr<T>(offset: Int) -> *const T    unsafe fn tls_write_ptr<T>(offset: Int, ptr: *const T)
unsafe fn tls_read_i32(offset: Int) -> Int32          unsafe fn tls_write_i32(offset: Int, v: Int32)
unsafe fn tls_read_usize(offset: Int) -> USize        unsafe fn tls_write_usize(offset: Int, v: USize)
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

原始地址（`Int` 指针）内存操作——位于 `core/intrinsics/memory.vr` 带类型指针之下的字节粒度层。地址为普通整数（可从 `cbgr_allocate` 或 FFI 获取）；所有偏移量均以字节为单位。

```verum
memcpy_addr(dst: Int, src: Int, n: Int) -> Int      // 不可重叠（@intrinsic("memcpy")）
memmove_addr(dst: Int, src: Int, n: Int) -> Int     // 重叠安全（@intrinsic("memmove")）
memset_addr(dst: Int, value: Int, n: Int) -> Int    // 填充 value % 256（@intrinsic("memset")）
memzero(dst: Int, n: Int) -> Int                    // memset_addr(dst, 0, n) 的包装器
memcmp_addr(a: Int, b: Int, n: Int) -> Int          // 0 / <0 / >0（@intrinsic("memcmp")）

strlen(s: Int) -> Int                               // 截至首个 NUL 字节
strcmp(a: Int, b: Int) -> Int

load_byte(addr: Int) -> Int      store_byte(addr: Int, value: Int) -> Int
load_i32(addr: Int) -> Int       store_i32(addr: Int, value: Int) -> Int
load_i64(addr: Int) -> Int       store_i64(addr: Int, value: Int) -> Int
```

`memcpy_addr`、`memmove_addr`、`memset_addr` 与 `memcmp_addr` 上的 `_addr` 后缀用于将这些 `Int` 地址函数与 `core.intrinsics.memory` 中带类型指针版的 `memcpy`、`memmove`、`memset` 和 `memcmp` 声明区分开来。

### 操作系统系统调用（`runtime/os.vr`） {#os-syscalls-runtime-os-vr}

支撑 `core.sys`、`core.io`、`core.net` 与 `core.base.panic` 的集中式内核边界内建函数。声明沿用 `__*_raw` 命名约定；Tier 0 通过 VBC 运行时处理器分发，Tier 1 则发射对应目标三元组的 LLVM IR（Linux 上为 `syscall`/`svc #0`，macOS 上为 `libSystem`，Windows 上为 `kernel32`/`ntdll`）。

| 分组 | 函数 |
|---|---|
| **文件 I/O** | `__file_open_raw(path, flags, mode)`、`__file_close_raw(fd)`、`__file_read_raw(fd, buf, len)`、`__file_write_raw(fd, buf, len)`、`__file_seek_raw(fd, offset, whence)`、`__file_size_raw(fd)`、`__file_delete_raw(path)`、`__mkdir_raw(path, mode)`、`__file_read_to_string_raw(path)`、`__file_write_string_raw(path, content)`、`__file_write_text_raw(fd, content)` |
| **TCP / UDP** | `__tcp_connect_raw`、`__tcp_listen_raw`、`__tcp_listen_v2_raw(host, port, backlog, flags)`（`TCP_LISTEN_FLAG_REUSEPORT = 1`）、`__tcp_local_port_raw`、`__tcp_accept_raw`、`__tcp_send_raw`、`__tcp_recv_raw`、`__tcp_close_raw`、`__udp_bind_raw`、`__udp_send_raw`、`__udp_recv_raw`、`__udp_close_raw` |
| **Reactor 超时 I/O** | `__io_wait_readable_raw(fd, timeout_ms)`、`__io_wait_writable_raw(fd, timeout_ms)`、`__tcp_accept_timeout_raw`、`__tcp_send_timeout_raw`、`__tcp_recv_timeout_raw`、`__tcp_connect_timeout_raw`、`__udp_recv_timeout_raw`（状态：`>0` 进展、`0` 空/无、`-1` EOF、`-2` 超时、`-3` reactor 错误、`-4` I/O 错误） |
| **时间与原始分配** | `__time_monotonic_nanos_raw`、`__time_sleep_nanos_raw`、`__time_now_ms_raw`、`__alloc_raw(size, align)`、`__alloc_zeroed_raw(size, align)`、`__dealloc_raw(ptr, size, align)` |
| **进程与环境** | `__process_spawn_raw(program, args, capture_stdout, capture_stderr)`、`__process_wait_raw(pid)`、`__fd_read_all_raw(fd)`、`__fd_close_raw(fd)`、`__ptr_read_i64(ptr, index)`、`__ptr_free(ptr)`、`__args_count_raw()`、`__arg_bytes_raw(index) -> &[Byte]`、`__environment_bytes_raw() -> List<Byte>` |
| **上下文、defer 与同步** | `__ctx_get_raw`、`__ctx_provide_raw`、`__ctx_end_raw`、`__defer_push_raw`、`__defer_pop_raw`、`__defer_run_to_raw`、`__defer_depth_raw`、`__mutex_{new,lock,unlock,trylock}_raw`、`__cond_{new,wait,timedwait,signal,broadcast}_raw`、`__gen_close_raw` |
| **标准错误与退出** | `write_stderr(s: &Text)`（`@intrinsic("verum.io.write_stderr")`）、`exit_process(code: Int) -> !`（`@intrinsic("verum.process.exit")`） |

### I/O 引擎与套接字（`runtime/io.vr`） {#i-o-engine-and-sockets-runtime-io-vr}

支撑 `core.io.engine` 的底层就绪态多路复用器与套接字选项内建函数（Linux 使用 `epoll`，macOS 使用 `kqueue`，Windows 使用 IOCP + WinSock）：

```verum
// 就绪态多路复用器
__io_engine_new_raw(capacity: Int) -> Int
__io_engine_destroy_raw(engine: Int) -> Int
__io_submit_raw(engine: Int, fd: Int, events: Int) -> Int
__io_poll_raw(engine: Int, max: Int, timeout_ns: Int) -> Int
__io_remove_raw(engine: Int, fd: Int) -> Int
__io_modify_raw(engine: Int, fd: Int, events: Int) -> Int
__io_is_ready_raw(engine: Int, fd: Int, events: Int) -> Int
__io_take_ready_raw(engine: Int, fd: Int, events: Int) -> Int

// 套接字选项
__socket_set_nonblocking_raw(fd: Int) -> Int
__socket_set_blocking_raw(fd: Int) -> Int
__socket_set_reuseaddr_raw(fd: Int) -> Int
__socket_set_nodelay_raw(fd: Int) -> Int
__socket_set_keepalive_raw(fd: Int) -> Int
__socket_get_error_raw(fd: Int) -> Int

// 引擎驱动的异步套接字 I/O
__async_accept_raw(engine: Int, listen_fd: Int, timeout_ns: Int) -> Int
__async_read_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
__async_write_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
```

### 嵌入式脚本（`runtime/scripting.vr`） {#embedded-scripting-runtime-scripting-vr}

位于符合人体工程学的 [`core.script`](/zh/docs/stdlib/script) API 之下的宿主到脚本 VBC 解释器绑定。应用程序代码应优先使用 `core.script`；仅在构建自定义宿主绑定时才直接使用这些内建函数。源码编译需要已安装的编译器钩子（CLI 与 REPL 中可用）；不含编译器钩子的精简 AOT 二进制文件会报告错误类型 `4`（`compiler-unavailable`）。

| 分组 | 类型 / 函数 |
|---|---|
| **不透明句柄** | `RawScriptEngine`（`(Int)`）、`RawScriptOutcome`（`(*const Byte)`）、`RawScriptSession`（`(*const Byte)`）、`RawScriptWorld`（`(*const Byte)`） |
| **引擎与沙箱** | `script_engine_new()`、`script_engine_new_sandboxed(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64)`、`script_engine_free(engine)` |
| **求值与链接会话** | `script_engine_eval(engine, source)`、`script_engine_call(engine, source, fn_name)`、`script_engine_call_args<T>(engine, source, fn_name, args)`、`script_engine_link2(engine, a, b)`、`script_engine_link(engine, sources)`、`script_session_call(session, fn_name)`、`script_session_free(session)`、`script_engine_stdout`、`script_engine_last_error`、`script_engine_last_error_kind`（`0` 无、`1` 编译错误、`2` 运行时错误、`3` 未找到入口、`4` 编译器不可用、`5` 内部错误） |
| **结果检查** | `script_outcome_is_ok`、`script_outcome_kind`（`0` Nil、`1` Bool、`2` Int、`3` Float、`4` Text、`5` List、`6` Map、`7` 不透明值）、`script_outcome_as_{int,float,bool,text}`、`script_outcome_error`、`script_outcome_stdout`、`script_outcome_free` |
| **集合编组** | `script_outcome_list_{len,elem_kind,elem_int,elem_float,elem_bool,elem_text,elem_sub}`、`script_outcome_map_{len,key_kind,value_kind,key_*,value_*,key_sub,value_sub}` |
| **全局变量与回调** | 宿主侧：`script_engine_set_global_{int,text,bool,float,value}`、`script_engine_register(engine, name, f: fn(Int) -> Int)`。脚本侧：`script_global_{kind,int,text,bool,float,list,map}`、`script_host_call_int(name, arg)` |
| **共享世界** | `script_world_new()`、`script_world_eval(world, source)`、`script_world_free(world)`、`script_set_{int,text,bool,float,list,map}` |

### 同步（`runtime/sync.vr`） {#sync-runtime-sync-vr}

```verum
futex_wait(addr: *const UInt32, expected: UInt32, timeout_ns: UInt64) -> Int32
futex_wake(addr: *const UInt32, count: UInt32) -> Int32
futex_wake_one(addr: *const UInt32) -> Int32 / futex_wake_all(addr: *const UInt32) -> Int32

spinlock_try_lock(uaddr) -> Bool
spinlock_lock(uaddr)                        spinlock_unlock(uaddr)
spinlock_is_locked(uaddr) -> Bool

spin_hint()  spin_loop_hint()
memory_fence(order)  compiler_fence(order)

// 原始 WaitGroup 原语：
// __waitgroup_new_raw, __waitgroup_add_raw, __waitgroup_done_raw,
// __waitgroup_wait_raw, __waitgroup_try_wait_raw, __waitgroup_destroy_raw
```

### CBGR（`runtime/cbgr.vr`） {#cbgr-runtime-cbgr-vr}

```verum
// 校验 —— 不触发陷阱（返回判定结果；ChkRef 风格的陷阱属于
// 解引用点检查，而非此 API）
cbgr_validate<T>(reference: &T) -> Bool
cbgr_current_epoch() -> UInt64
cbgr_advance_epoch()
unsafe fn cbgr_get_generation(ptr: *const Byte) -> UInt32

// 公共分配桥接 —— 基于 32 字节 AllocationHeader 模型的用户指针 API
//（size@0, align@4, generation@8, epoch@12, flags@20）。
// 双层共享同一布局：AOT 通过 verum_cbgr_* 运行时实现，
// 解释器通过比特级完全一致的实现。
// 对齐支持最高 32（2 的幂）；0 表示失败。
unsafe fn cbgr_allocate(size: Int, align: Int) -> Int
unsafe fn cbgr_deallocate(user_ptr: Int)            // 传入 0 时为空操作
unsafe fn cbgr_realloc(user_ptr: Int, new_size: Int) -> Int  // 保留 min(old, new)

// 其余运行时生命周期与检查原语：
// cbgr_validate_ref, cbgr_invalidate, cbgr_epoch_begin, cbgr_new_generation,
// cbgr_revoke, cbgr_register_root, cbgr_check, cbgr_check_fat,
// cbgr_check_write, cbgr_ref_count, cbgr_ref_release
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
| `text_as_bytes(&Text)`、`text_adopt_owned`、`text_release_storage` | 原始字节视图与拥有所有权存储的生命周期辅助函数 |
| `text_parse_int(&Text)`、`text_parse_float(&Text)` | `Maybe<Int>` 与 `Maybe<Float>` |
| `int_to_text(Int)`、`float_to_text(Float)` | 拥有所有权的 `Text` |
| `utf8_decode_char(bytes, byte_idx)`、`utf8_decode_char_len(bytes, byte_idx)` | 针对字节切片返回 `Char` 与 `(Char, Int)` |
| `char_encode_utf8(ch, buf)` | 写入可变字节切片的 UTF-8 字节数 |
| `char_is_alphabetic`、`char_is_numeric`、`char_is_alphanumeric`、`char_is_whitespace`、`char_is_control`、`char_is_uppercase`、`char_is_lowercase` | Unicode 字符分类谓词（`Char -> Bool`） |
| `char_to_uppercase`、`char_to_lowercase`、`char_escape_debug`、`char_general_category` | 大小写映射、调试转义与 Unicode 通用类别查询 |
| `panic(&Text)`、`debug_assert(Bool, &Text)` | 基于文本消息的运行时 panic 与调试断言钩子 |


### 执行层级（`runtime/tier.vr`） {#execution-tier-runtime-tier-vr}

```verum
is_interpreted() -> Bool        // 在 VBC 解释器（Tier 0）中为 true；在 AOT 中为 false
get_tier() -> UInt8             // 0 = VBC 解释器，3 = LLVM AOT
tier_promote(func_id: UInt32)   // 层级提升提示
```

`get_tier()` 报告 VBC/AOT 执行层级（`0` 表示 VBC 解释器，`3` 表示 LLVM AOT）；Verum 编译到 VBC 解释器或原生 AOT，不包含 JIT。CBGR 引用安全层级（`ExecutionTier`）是定义在 `core.runtime.env` 中的独立类型。

---

## 底层硬件（Ring 1，`@llvm_only`） {#low-level}

`core.intrinsics.lowlevel` 位于 **Ring 1（`platform`）** 而非 Ring 0，因为硬件检测需要与 `core.sys` 交互（例如 `lowlevel.aarch64` 会读取 `core.sys.linux.auxv`）。`x86_64`、`aarch64` 和 `kernel` 中的架构专用内建函数标记为 `@llvm_only`，在 VBC 解释器中不可用；`lowlevel.mmio` 中的易失性寄存器原语则在双层均受支持。

### `lowlevel/mod.vr` {#lowlevel-mod-vr}

```verum
type CpuCapabilities is {
    has_128bit_simd: Bool,  has_256bit_simd: Bool,  has_512bit_simd: Bool,
    has_fma: Bool,           has_aes: Bool,          has_sha: Bool,
    has_crc32: Bool,         has_popcnt: Bool,       has_lzcnt: Bool,
    has_atomic_16b: Bool,
};
```

| 条目 | 签名 / 类型 | 说明 |
|---|---|---|
| `detect_capabilities` | `fn detect_capabilities() -> CpuCapabilities` | 可移植的目标 CPU 能力快照。 |
| `MAX_SIMD_WIDTH` | `const MAX_SIMD_WIDTH: Int` | 目标平台最大 SIMD 寄存器位宽（比特）。 |
| `PREFERRED_SIMD_WIDTH` | `const PREFERRED_SIMD_WIDTH: Int` | 目标平台首选 SIMD 寄存器位宽（比特）。 |

### `lowlevel/mmio.vr` {#lowlevel-mmio-vr}

易失性内存映射 I/O（MMIO）寄存器访问与内存屏障，在裸机驱动（`core.sys.mmio`）与底层同步之间共享。解释器与原生 AOT 均按寄存器宽度发射易失性访问（指针必须指向存活且自然对齐的存储）。

```verum
// 易失性寄存器加载与存储
@intrinsic("volatile_load")
public fn volatile_load<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store")
public fn volatile_store<T: Copy>(ptr: *volatile mut T, value: T);

@intrinsic("volatile_load_acquire")
public fn volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store_release")
public fn volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T);

// 内存屏障（BarrierKind 由 core.sys.mmio 重导出）
public type BarrierKind is
    | Compiler    // 仅阻止编译器重排
    | Acquire     // 加载屏障
    | Release     // 存储屏障
    | AcqRel      // 获取 + 释放
    | SeqCst;     // 完全顺序一致性

public fn barrier(kind: BarrierKind);

@intrinsic("dsb")
public fn dsb();   // 数据同步屏障

@intrinsic("isb")
public fn isb();   // 指令同步屏障
```

在宿主目标（解释器与 AOT）上，`barrier(kind)` 目前为空操作包装器，而 `volatile_load_acquire` / `volatile_store_release` 与原子内建函数则携带显式内存序语义；内核与嵌入式构建会将 `volatile_*` 与 `dsb()`、`isb()` 配合使用。


### `lowlevel/x86_64.vr`（仅限 x86_64） {#lowlevel-x8664-vr-x8664-only}

```verum
public type X86CpuFeatures is {
    has_sse3: Bool,    has_ssse3: Bool,   has_sse41: Bool,   has_sse42: Bool,
    has_avx: Bool,     has_avx2: Bool,    has_avx512f: Bool, has_avx512dq: Bool,
    has_avx512bw: Bool, has_avx512vl: Bool, has_fma: Bool,   has_bmi1: Bool,
    has_bmi2: Bool,    has_popcnt: Bool,  has_lzcnt: Bool,   has_aes: Bool,
    has_pclmulqdq: Bool, has_sha: Bool,   has_cx16: Bool,
};
public type CpuFeatures is X86CpuFeatures;
cpu_features() -> X86CpuFeatures
cpuid(leaf, subleaf) -> (UInt32, UInt32, UInt32, UInt32)

// SSE/SSE2
sqrtps(v: Vec4f) -> Vec4f       rcpps(v) -> Vec4f       rsqrtps(v) -> Vec4f
dpps<MASK: meta UInt8>(a, b) -> Vec4f

// AVX/AVX2
haddps_256(a, b)    phaddd(a, b)    permd(a, indices)
gatherd_ps_256(base, indices, mask, scale: UInt8)
fmadd_ps_256(a, b, c)    fmsub_ps_256(a, b, c)

// AVX-512
add_ps_512_mask(src: Vec16f, mask, a, b)
fmadd_ps_512_mask(a, b, c, mask, rounding: UInt32)
compress_ps_512(a, mask) / expand_ps_512(src: Vec16f, mask, a)
conflict_d_512(a)

// 位操作
tzcnt / lzcnt / popcnt / bextr / pdep / pext

// 密码学指令
aesenc / aesenclast / aesdec
pclmulqdq<IMM: meta UInt8>(a, b)
sha256msg1 / sha256rnds2

// 特权指令与内核控制
rdmsr(reg) / wrmsr(reg, val)
read_cr0 / read_cr2 / read_cr3 / write_cr3 / read_cr4 / write_cr4 / read_cr8 / write_cr8 / invlpg
lidt / sidt / lgdt / sgdt / ltr / x86_str / lldt / sldt
cli / sti / hlt / iretq / swapgs / syscall_fast / sysretq
wbinvd / clflush / clflushopt / clwb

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

// 点积（累加：acc + dot(a, b)）
vdotq_s32(acc, a, b) / vdotq_u32(acc, a, b)

// 密码学指令
vaeseq_u8 / vaesmcq_u8 / vaesdq_u8
vsha256hq_u32 / vsha256h2q_u32 / vsha256su0q_u32
vmull_p64

// LSE 原子指令
ldadd_i64 / swp_i64 / cas_i64

// 系统寄存器与异常
read_id_aa64isar0_el1 / isar1 / pfr0
read_cntvct_el0 / cntfrq_el0
read_tpidr_el0 / write_tpidr_el0
read/write_{ttbr0,ttbr1,sctlr,tcr,mair,vbar}_el1 / read_{esr,far}_el1
eret / hvc / smc

// 内存屏障
dmb_sy / dmb_ish / dmb_ishst / dmb_ishld
dsb_sy / isb

// 缓存与 TLB
dc_cvac / dc_civac / dc_ivac / dc_cvau / ic_ivau / ic_iallu
tlbi_vmalle1 / tlbi_vaae1 / tlbi_vmalle1is

// 提示指令
yield_cpu / wfi / wfe / sev
```

### `lowlevel/kernel.vr` {#lowlevel-kernel-vr}

```verum
// 启动入口
linux_x86_64_start()                 linux_aarch64_start()
baremetal_x86_64_start()             baremetal_aarch64_start()

// 中断序言 / 尾声与中断控制
x86_64_interrupt_prologue() / epilogue / error_prologue
aarch64_exception_prologue() / epilogue
disable_interrupts() / restore_interrupts(flags) / enable_interrupts()
interrupts_enabled() -> Bool / save_and_disable_interrupts() -> UInt64
```

---

## 交叉引用 {#cross-references}

- **[simd](/zh/docs/stdlib/simd)** —— 围绕 SIMD 内建函数的高层封装。
- **[math](/zh/docs/stdlib/math)** —— 构建在这些内建函数之上的 libm、张量与 GPU 层。
- **[mem](/zh/docs/stdlib/mem)** —— CBGR（基于能力与代际的引用）使用了原子操作与内存内建函数。
- **[sys](/zh/docs/stdlib/sys)** —— 系统调用内建函数驱动平台操作。
- **[语言特性 → 属性](/zh/docs/language/attributes)** —— `@llvm_only`、`@intrinsic`、`@target_feature`。
