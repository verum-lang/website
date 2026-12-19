---
sidebar_position: 18
title: 属性
description: "Verum 文档：属性。"
locale: "zh"
canonicalId: "language/attributes"
canonicalSha256: "021c9356efed2a3c"
slug: "/zh/docs/language/attributes"
---

# 属性 {#attributes}

属性（写作 `@name` 或 `@name(args)`）是在编译期处理的注解。它们涵盖了派生（derive）、FFI、验证、优化提示、测试、条件编译以及自定义宏。

本页是一份概览。完整列表请参阅**[属性注册表](/zh/docs/reference/attribute-registry)**。

## 语法 {#syntax}

```verum
@derive(Clone)                             // 作用于类型
@verify(thorough)                         // 作用于函数
@cfg(feature = "gpu")                      // 作用于任意项
@test                                      // 标记为测试
pub fn api_entry() { ... }
```

形式：
- `@name` —— 裸形式。
- `@name(args)` —— 带参数形式。
- `@name[tokens]` —— token 树形式。
- `@name{block}` —— 花括号分隔形式。

属性附着在**紧随其后**的项上。内部属性（附着于外层包含项）使用 `#!`，在 Verum 中较为罕见。

## 常见属性族 {#common-attribute-families}

### 派生 —— `@derive(...)` {#derives-derive}

```verum
@derive(Clone, Debug, Eq, Hash, Serialize, Deserialize)
type Config is { ... }
```

每个派生都是 `core.derives` 下的一个过程宏。

### 内存布局 —— `@repr` {#layout-repr}

```verum
@repr(C)           type CStruct   is { ... };   // C 兼容内存布局
@repr(transparent) type Wrapper   is (Inner);   // 单字段透明布局
@repr(align(16))   type Aligned   is { ... };   // 强制对齐
@repr(packed)      type Packed    is { ... };   // 无填充字节
```

### 验证 —— `@verify` {#verification-verify}

```verum
@verify(runtime)      // 仅运行时断言
@verify(static)       // 数据流 + CBGR（默认）
@verify(formal)       // 形式化验证（推荐）
@verify(fast)         // 较短超时；遇到困难目标可能放弃
@verify(thorough)     // 并行竞速多种策略
@verify(certified)    // 交叉验证 + 可导出的证明证书
@verify(synthesize)   // 从规范综合出实现项
```

策略控制你期望获得**何种保证**；求解器子系统则通过能力路由器（capability router）选择由**哪个后端**（单一适配器或策略组合）来消解证明义务。

**策略语义：**

| 策略 | SMT? | 超时倍率 | 交叉验证 | 证书导出 | 适用场景 |
|---|:---:|:---:|:---:|:---:|---|
| `runtime` | — | n/a | — | — | 开发 / 调试，可接受运行时开销。 |
| `static` | — | n/a | — | — | 仅结构性检查 / CBGR 检查。 |
| `formal` | ✓ | 1× | — | — | 精化类型义务的默认策略。 |
| `fast` | ✓ | 0.3× | — | — | IDE / 键入时检查，可接受部分覆盖。 |
| `thorough` | ✓ | 2× | portfolio | — | 发布构建，无时间压力。 |
| `certified` | ✓ | 3× | portfolio + kernel-replay | ✓ | 作为构建产物交付证明。 |
| `synthesize` | ✓ | 5× | — | — | 根据规范推导函数体。 |

求解器侧旋钮（超时、内存上限、量词策略、缓存等）位于清单文件中的 `[verify.solver]` 下，并在操作手册**[验证 → 求解器调优](/zh/docs/verification/solver-tuning)**中有详细说明。

能力路由器（理论类别 → 后端）记录在**[验证 → SMT 路由](/zh/docs/verification/smt-routing)**中。

**优先级**（由高到低，当多个来源同时设置验证策略时）：

1. CLI 标志（`verum verify --strategy thorough`）。
2. 如果设置了 `--verify-profile <name>`，则使用 `[verify.profiles.<name>]`。
3. 针对该模块子树下函数的 `[verify.modules."<path>"]`。
4. 函数上的 `@verify(<strategy>)` 属性。
5. 顶层的 `[verify].default_strategy`。
6. 内置默认值（`formal`）。

**单函数覆写：**

```verum
@verify(certified)
@verify(timeout = 60_000)         // 覆写单策略的超时倍率
fn signature_verify(msg: &Bytes, sig: &Bytes, pk: &PublicKey) -> Bool {
    // ... 形式化证明函数体 ...
}
```

阶段级别的 `VerificationConfig.mode`（在 `[verify]` 中设置）用作**未**加注解函数的回退选项：

| `[verify].mode` | 对未加 `@verify` 的 `fn` 的影响 |
|---|---|
| `runtime` | 完全跳过 SMT（等同于 `@verify(runtime)`） |
| `auto` | 启用 SMT 继续（默认等价于 `formal`） |
| `proof` | （保留 —— 未来的内核回放路由） |

### 确定性 —— `@deterministic_fp` {#determinism-deterministicfp}

```verum
@deterministic_fp                 // 调用非确定性函数时发出警告（默认）
fn cptp_step(rho: &Matrix7x7, h_eff: &Matrix7x7, dt: Float) -> Matrix7x7 { ... }

@deterministic_fp(strict)         // 调用非确定性函数时直接报错
fn consensus_state_root(state: &State) -> [Byte; 32] { ... }
```

`@deterministic_fp` 是一项**关键的浮点确定性契约**。它将该函数锁定为在每个符合规范的实现上都具有逐位可复现的浮点语义：

1. **舍入模式** —— 向最接近的偶数舍入（round-to-nearest-even）。函数体内不能开启 `with_rounding(...)` 作用域。
2. **禁止 FMA 收缩** —— 即使在具备原生 FMA 的硬件上，代码生成也会分别发射 `mul + add`。执行两次舍入，而非一次。
3. **libm 限制** —— 对运行时 libm 的调用仅限于规范的 [`core.math.ieee754_deterministic`](/zh/docs/stdlib/math) 子集（衍生自 CORE-MATH 的正确舍入超越函数）。系统 libm（其中 glibc 与 macOS-libm 在 `sin/cos/exp/log` 的最后一位上存在差异）会被诊断信息标记。

该属性具有*传播性*：一个标有 `@deterministic_fp` 的函数体如果调用了非确定性浮点函数，会在调用点触发诊断——在默认严格度下为**警告**（便于渐进式采用），在 `(strict)` 下为**硬错误**（用于共识 / 内核路径）。

#### 为什么需要它，而不是 `@pure` {#why-this-exists-not-pure}

`@pure`（以及一等关键字形式 `pure fn`）断言无副作用——即 `verum_types::computational_properties` 集合中正交的 `Pure` 计算属性。浮点确定性则是*另一个*属性：一个函数可以是纯函数但不具备浮点确定性（使用了 FMA 或 glibc `sin`），也可以是非纯函数但具备浮点确定性（写日志，但仅通过确定性 libm 子集）。两个属性，两个维度。

#### 何时使用 {#when-to-use-it}

| 路径 | 建议 |
|---|---|
| 共识区块哈希 / 状态根计算 | `@deterministic_fp(strict)` |
| 整子（holon）密度矩阵上的 CPTP / Lindbladian 步进 | `@deterministic_fp(strict)` |
| STARK / Halo2 迹多项式生成 | `@deterministic_fp(strict)` |
| 可复现构建的数值内核 | `@deterministic_fp(strict)` |
| 性能受限的 UI 渲染、仿真热点循环 | 保持不加注解（欢迎使用系统 libm + FMA） |

### FFI —— `@extern` {#ffi-extern}

```verum
@extern("C")
fn c_function(x: Int) -> Int;

@extern("C", calling_convention = "stdcall")
fn windows_call(...) -> ...;
```

### 优化 —— `@inline`、`@cold`、`@hot`、`@vectorize`、`@unroll` {#optimisation-inline-cold-hot-vectorize-unroll}

```verum
@hot
@inline
fn tight_inner_loop(x: Int) -> Int { ... }

@cold
fn error_path() { ... }

@vectorize(lanes = 8)
fn sum(xs: &[Float]) -> Float { ... }

@unroll(factor = 4)
fn process(xs: &[Int]) { for x in xs { ... } }
```

### 测试 —— `@test`、`@bench` {#testing-test-bench}

```verum
@test
fn foo_works() { ... }

@test(property)
fn sort_is_idempotent(xs: List<Int>) { ... }

@bench
fn throughput_bench(c: &mut Criterion) { ... }
```

### 条件编译 —— `@cfg` {#conditional-compilation-cfg}

叠加在同一个声明上的多个条件必须同时成立。位于和类型变体（sum case）上的条件控制该变体是否存在。位于具名负载字段上的条件控制构造器与模式中可用的字段。

```verum
public type Packet is
    Data { always: Int, @cfg(target_os = "windows") extra: Bool }
    | @cfg(target_arch = "aarch64") @cfg(target_os = "windows") ArmWindows
    | @cfg(target_os = "macos") Darwin;
```

在 macOS 上，`Data` 只有一个字段，且 `Darwin` 可用。在 Windows 上，`Data` 还拥有 `extra` 字段，并且在 AArch64 架构上 `ArmWindows` 可用。

`@cfg` 并不局限于声明。它还可以控制**语句块**、**`implement` 块中的方法**，并且可以作为 **`Bool` 值**来读取：

```verum
fn tune() {
    // 语句块：被排除的代码块既不会被编译，也不会被类型检查，
    // 因此它们可以引用仅存在于特定平台的名称。
    @cfg(target_arch = "x86_64") {
        let _ = arch_prctl(ARCH_SET_FS, tcb);
    }

    // 值位置：谓词本身的真假值。
    let wide: Bool = @cfg(target_pointer_width = "64");
}
```

受条件控制的块是一条**语句**，这也是这两种角色唯一容易混淆的地方。语句不产生值，因此一连串 `@cfg` 块不能作为函数的返回值——函数会运行到末尾并产出 `Unit`：

```verum
// 错误 —— 函数体是两条语句，因此 `pick` 返回 Unit，永远无法满足声明的返回类型。
// 诊断错误会报在函数签名上，而不是任一代码块上。
fn pick() -> Text {
    @cfg(target_os = "windows")      { ";" }
    @cfg(not(target_os = "windows")) { ":" }
}
```

可以改用 `return` 来表达，这样能完整保留按平台区分的结构：

```verum
fn pick() -> Text {
    @cfg(target_os = "windows")      { return ";"; }
    @cfg(not(target_os = "windows")) { return ":"; }
}
```

或者，当不同平台之间仅在一个值上有差异时，可以将谓词提升到表达式中并保留单一出口：

```verum
fn pick() -> Text {
    if @cfg(target_os = "windows") { ";" } else { ":" }
}
```

当分支产出的只是值时，优先使用第二种形式；当分支是过程性代码时，优先使用第一种形式——包含 `@asm` 或系统调用语句的函数体本身就是语句块，对其施加条件控制不需要任何额外包装。

`return` 形式同时也引出了它所带来的问题：在没有任何分支命中的目标平台上会发生什么？没有任何机制强制分支必须穷尽，因此请为函数提供一个普通的尾表达式作为通用情况，让受条件控制的分支仅作为例外处理：

```verum
fn page_size() -> Int {
    @cfg(target_os = "linux") { return 4096; }
    @cfg(target_os = "macos") { return getpagesize(); }

    // 所有其他目标平台 —— 当没有分支执行时，这就是函数的返回值。
    4096
}
```

按这种方式编写的函数在构造上是完备的：新增第四个平台不会静默地把它变成一个返回 `Unit` 的空桩函数，因为尾表达式始终存在。只要存在合理的默认值，就应采用这种写法；若不存在合理默认值，缺失应当显式暴露出来，而不是让函数体在最后一个分支之后悄然结束。

```verum
implement UnixStream {
    // 同名下按平台各自提供一个实现体 —— 这是惯用法，而非权宜之计。
    // 对于给定的目标平台，最终只会保留其中恰好一个。
    @cfg(target_os = "linux")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "macos")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "windows")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }
}
```

被排除的函数体会被**直接丢弃**，而不仅仅是在运行时跳过：它根本不会被类型检查，因此它可以使用仅在其目标平台上存在的导入和内建函数（intrinsic）——这也正是按平台定义方法这一惯用法得以成立的原因。反过来说，代码块所依赖的名称必须与代码块以相同条件受控；为一个平台门控的导入若在未受保护的位置被使用，在所有其他平台上都会报错。

### 序列化辅助 —— `@serialize` {#serialisation-helpers}

```verum
@derive(Serialize, Deserialize)
type Message is {
    @serialize(rename = "user_id", skip_if_null)
    id: Maybe<Int>,
    payload: Bytes,
};
```

### 校验 —— `@validate` {#validation}

```verum
type User is {
    @validate(min = 1, max = 120)
    age: Int,
    @validate(matches = rx#"^[a-z0-9]+$")
    username: Text,
};
```

### 文档 —— `@doc` {#documentation}

`///` 注释是 `@doc("...")` 的语法糖。当以编程方式生成文档时，可通过 `@doc("...")` 显式附加文档字符串。

### 程序提取 —— `@extract` {#program-extraction}

```verum
// 将构造性证明提取为可运行代码（默认为 Verum 目标）。
@extract
public fn double(n: Int) -> Int { n + n }

// 提取到 Lean 4。
@extract(lean)
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// 将已验证规范绑定到运行时内建函数，同时不丢失经过证明检查的表面签名。
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }
```

完整指南见**[验证 → 程序提取](/zh/docs/verification/program-extraction)**，逐属性对照表见**[参考 → 属性注册表](/zh/docs/reference/attribute-registry#program-extraction)**。

## 属性目标 {#attribute-targets}

每个属性都会声明它可以出现在哪些语法位置——这是设计意图，但按目前测试情况而言尚未全面生效。我们已使用 `verum check` 与 `verum verify` 验证过将 `@repr(C)` 直接应用于函数（`@repr(C) fn f() {}`）：两者均未拒绝该写法，均报告函数已证明/无误。**原位于此处的编译输出记录已被移除而非修正**——针对函数上误用 `@repr(C)` 的属性目标校验目前并不会拒绝它，因此展示一条“编译错误”的记录会歪曲实际情况。其他误用属性是否会受到强制检查尚未测试。

完整的目标 / 语义列表请参阅**[属性注册表](/zh/docs/reference/attribute-registry)**。

## 自定义属性 {#custom-attributes}

用户自定义属性本质上是过程宏（见**[元编程](/zh/docs/language/meta/overview)**）：

```verum
@meta_macro
meta fn benchmark(f: quote) -> quote {
    quote {
        ${f}
        @test
        fn ${f.name}_bench() {
            let start = Time.now();
            ${f.name}();
            print(f"${f.name} took {start.elapsed()}");
        }
    }
}

@benchmark
fn hot_path() { ... }
```

## 叠加 {#stacking}

多个属性按自上而下的顺序叠加：

```verum
@cfg(feature = "gpu")
@derive(Debug, Clone)
@verify(thorough)
pub fn gpu_entry() { ... }
```

编译器会按照声明顺序依次应用它们。
