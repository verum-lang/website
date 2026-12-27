---
sidebar_position: 18
title: 属性
description: "Verum 中的编译期 @name 注解：派生、内存布局、验证、FFI、优化、测试和条件编译。"
locale: "zh"
canonicalId: "language/attributes"
canonicalSha256: "dcc57fdaa9cb0238"
slug: "/zh/docs/language/attributes"
---

# 属性 {#attributes}

属性（写作 `@name` 或 `@name(args)`）是附加在紧随其后的声明、代码块、字段、变体、匹配分支或循环上的编译期注解。它们用于控制协议派生、内存布局、验证策略、FFI 链接、优化提示、测试和条件编译。

本页为使用指南。有关完整的逐属性对照表和校验诊断码，请参阅
**[属性注册表](/zh/docs/reference/attribute-registry)**。

## 快速开始 {#quick-start}

在一个可运行的文件中，将 `@derive(Clone, PartialEq, Eq)`、`@repr(C)` 与 `@inline(always)` 同时应用于类型和辅助函数：

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type PacketHeader is {
    version: UInt16,
    flags: UInt16,
};

@inline(always)
fn is_v2(h: &PacketHeader) -> Bool {
    h.version == 2_u16
}

fn main() {
    let hdr = PacketHeader { version: 2_u16, flags: 1_u16 };
    let copy = hdr.clone();
    assert(hdr == copy);
    assert(is_v2(&copy));
    print(f"attributes ok: v={copy.version}");
}
```

## 语法 {#syntax}

```verum
@derive(Clone, PartialEq)                  // 作用于类型
@verify(thorough)                          // 作用于函数
@cfg(feature = "gpu")                      // 作用于任意项或代码块
@test                                      // 标记单元测试
public fn api_entry() { ... }
```

形式：

- `@name` —— 无参属性。
- `@name(arg1, arg2)` —— 位置参数。
- `@name(key = value)` 或 `@name(key: value)` —— 具名参数（新代码中推荐使用 `=`；文法同时接受 `=` 和 `:`）。

属性始终附加于**紧随其后**的项。模块级属性（例如 `@profile(systems)`、`@no_implicit_prelude` 或 `@cfg(...)`）直接置于 `module` 头部上方。Verum 统一使用 `@` 前缀，不存在方括号形式的属性语法。

## 常见属性家族 {#common-attribute-families}

### 派生 —— `@derive(...)` {#derives-derive}

```verum
@derive(Clone, PartialEq, Eq, Hash, Ord, Default)
type Config is {
    retries: Int,
    timeout_ms: Int,
};
```

在常规源码编译路径上，编译器会展开以下派生：

- 为具名记录类型和和类型生成 `Clone`（可在 `Copy` 字段上可选使用 `@clone(copy)`）、`PartialEq`、`Eq` 和 `Hash`。
- 为非空项目记录生成 `Ord` 和 `Default`（`PartialOrd` 由标准库针对 `Ord` 的泛化实现自动提供）。

在 `@derive(...)` 中请求不受支持的协议会发出警告 `W0507`；请使用 `implement Proto for T { ... }` 显式实现该协议。请参阅
**[派生协议实现](/zh/docs/language/meta/derives)**。

### 布局 —— `@repr`、`@align`、`@packed`、`@bitfield` {#layout-repr-align-packed-bitfield}

```verum
@repr(C)           type CStruct is { x: Int32, y: Int32 };  // C 兼容布局
@repr(transparent) type Wrapper is (Int);                   // 与内部类型布局相同
@repr(align(16))   type Aligned is { data: [Byte; 16] };    // 强制 16 字节对齐
@repr(packed)      type Packed  is { tag: Byte, val: Int }; // 移除字段间填充

@bitfield
@endian(big)
type Flags is {
    @bits(1) @offset(0) enabled: Bool,
    @bits(3) @offset(4) mode: UInt,
};
```

`@repr` **仅对类型有效**（绝不能用于函数）。`@bitfield` 不能与 `@repr` 或 `@packed` 组合使用。

### 验证 —— `@verify` {#verification-verify}

```verum
@verify(runtime)           // 仅运行时断言
@verify(static)            // 静态类型级检查与 CBGR 检查
@verify(formal)            // 完整 SMT 验证（推荐的生产环境默认策略）
@verify(fast)              // 短超时；在困难目标上可能放弃
@verify(proof)             // 用户提供的策略证明，经可信内核重检
@verify(thorough)          // 延长超时的组合求解器竞速 + 终止性检查
@verify(reliable)          // thorough + 双求解器一致同意
@verify(certified)         // reliable + 经可信内核重检的可导出证明证书
@verify(synthesize)        // 根据规约合成项
@verify(complexity_typed)  // 有界算术多项式时间验证
@verify(coherent_static)   // 静态操作相干性检查
@verify(coherent_runtime)  // coherent_static + 运行时监视器发射
@verify(coherent)          // 完整的双向静态与运行时相干性验证
```

策略控制你期望**何种保证**；求解器子系统则通过能力路由器选择由**哪个后端**来解除验证义务。

**策略语义：**

| 策略 | SMT？ | 超时倍率 | 交叉验证 | 证书导出 | 适用场景 |
|---|:---:|:---:|:---:|:---:|---|
| `runtime` | — | n/a | — | — | 开发/调试，接受运行时开销 |
| `static` | — | n/a | — | — | 仅结构性检查 / CBGR 检查 |
| `formal` | ✓ | 1× | — | — | 精化义务的默认策略 |
| `proof` | ✓ / 策略 | 1× | 内核重检 | — | 用户提供的策略证明 |
| `fast` | ✓ | 0.3× | — | — | IDE / 键入时检查，接受部分覆盖 |
| `thorough` | ✓ | 2× | 组合竞速 | — | 发布构建，强制检查不变量与终止性 |
| `reliable` | ✓ | 2× | 双求解器一致 | — | 要求求解器一致同意的高保障代码 |
| `certified` | ✓ | 3× | 组合竞速 + 内核证明回放 | ✓ | 交付可导出的证明证书 |
| `synthesize` | ✓ | 5× | — | — | 从规约推导函数体 |
| `complexity_typed` | ✓ | 有界 | — | — | 有界算术多项式时间片段 |
| `coherent_static` | ✓ | 1× | — | — | 编译期操作相干性检查 |
| `coherent_runtime` | ✓ | 1× | — | — | `coherent_static` 加上运行时监视器发射 |
| `coherent` | ✓ | 2× | 双向 | — | 完整的静态与运行时相干性校验 |

求解器侧旋钮（超时、内存上限、量词策略、缓存）位于 `verum.toml` 的 `[verify.solver]` 下 —— 请参阅
**[验证 → 求解器调优](/zh/docs/verification/solver-tuning)** 与
**[验证 → SMT 路由](/zh/docs/verification/smt-routing)**。

**优先级**（由高到低）：

1. CLI 标志（`verum verify --mode thorough` 或 `-m thorough`）。
2. `[verify.profiles.<name>]`（若设置了 `--verify-profile <name>`）。
3. 项上的 `@verify(<strategy>)` 属性。
4. 顶层 `[verify].default_strategy`。
5. 内置默认值（`formal`）。

:::note{title="按模块清单覆盖"}
`verum.toml` 清单解析器接受 `[verify.modules."<path>"]` 作为前瞻性保留配置节，但按模块分派尚未接入验证流水线。如需执行生效的覆盖，请使用项级别的 `@verify(...)` 属性，或配合 `--verify-profile` 使用具名 `[verify.profiles.<name>]` 配置档。
:::

`@verify` 不可重复（同一项上叠加两次将触发 `W0403`）。可在单个属性中串联回退策略（`@verify([proof, static, runtime])`）：

```verum
@verify(certified)
fn signature_verify(msg: &Bytes, sig: &Bytes, pk: &PublicKey) -> Bool {
    // ... 形式化证明函数体 ...
}
```

项目级回退验证通过 `verum.toml` 中的 `[verify].default_strategy`（用于验证流水线）以及 `[profile.<name>].verification`（用于构建配置档）进行配置：

```toml
[verify]
default_strategy = "formal"       # 13 种语法策略中的任意一种

[profile.release]
verification = "certified"        # 任意策略或 "none"（全小写，无下划线）
```

| 配置项 | 默认值 | 可接受的值 |
|---|---|---|
| `[verify].default_strategy` | `"formal"` | 13 种语法策略中的任意一种（`runtime`、`static`、`formal`、`proof`、`fast`、`thorough`、`reliable`、`certified`、`synthesize`、`complexity_typed`、`coherent_static`、`coherent_runtime`、`coherent`）。 |
| `[profile.<name>].verification` | `"runtime"` | `"none"` 或以全小写序列化的任意验证级别（`runtime`、`static`、`fast`、`formal`、`proof`、`thorough`、`reliable`、`certified`、`synthesize`、`complexitytyped`、`coherentstatic`、`coherentruntime`、`coherent`）。 |

### 确定性 —— `@deterministic_fp` {#determinism-deterministicfp}

```verum
@deterministic_fp                 // 对非确定性被调用方发出警告（默认）
fn cptp_step(rho: &Matrix7x7, h_eff: &Matrix7x7, dt: Float) -> Matrix7x7 { ... }

@deterministic_fp(strict)         // 对非确定性被调用方报错
fn consensus_state_root(state: &State) -> [Byte; 32] { ... }
```

`@deterministic_fp` 是一项**关键的浮点确定性契约**，将函数锁定为逐位可复现的浮点语义：

1. **舍入模式** —— 向最接近偶数舍入；函数体内部不能开启 `with_rounding(...)` 作用域。
2. **禁止 FMA 收缩** —— 即使在具备原生 FMA 的硬件上，代码生成也会发射独立的 `mul` + `add` 指令。
3. **数学库限制** —— 超越函数调用仅限于规范的 [`core.math.ieee754_deterministic`](/zh/docs/stdlib/math) 子集。调用平台 `libm` 函数将被标记告警。

该属性会沿调用链传播：在 `@deterministic_fp` 下调用非确定性浮点被调用方会发出警告，在 `@deterministic_fp(strict)` 下则会直接报错。

#### 为何与 `pure fn` 分离 {#why-this-is-separate-from-pure-fn}

`pure fn`（及其别名 `@pure`）声明的是编译期 `Pure` 计算属性（无副作用，零运行时开销）。浮点确定性则是独立的正交维度：函数可以是纯函数但依赖硬件（使用 FMA 或平台 `libm`），也可以是非纯函数但保持浮点确定性（在将浮点运算限制于确定性子集的同时记录日志）。

| 路径 | 建议 |
|---|---|
| 共识区块哈希 / 状态根计算 | `@deterministic_fp(strict)` |
| 全体密度矩阵上的 CPTP / Lindblad 步进 | `@deterministic_fp(strict)` |
| STARK / Halo2 迹多项式生成 | `@deterministic_fp(strict)` |
| 可复现构建数值内核 | `@deterministic_fp(strict)` |
| 性能敏感的 UI 渲染、仿真热循环 | 保持未标注（允许 FMA 与原生数学库） |

### FFI —— `@extern` {#ffi-extern}

```verum
@extern("C")
fn c_function(x: Int) -> Int;

@extern("C", calling_convention = "stdcall")
fn windows_call(handle: Int) -> Int;
```

### 优化 —— `@inline`、`@cold`、`@hot`、`@vectorize`、`@unroll` {#optimisation-inline-cold-hot-vectorize-unroll}

```verum
@hot
@inline
fn tight_inner_loop(x: Int) -> Int { x * 2 + 1 }

@cold
fn error_path() { panic("unexpected state"); }

@vectorize(width: 8)
fn sum(xs: &[Float]) -> Float {
    let mut total = 0.0;
    for x in xs {
        total = total + *x;
    }
    total
}

fn process(xs: &[Int]) -> Int {
    let mut acc = 0;
    @unroll(4)
    for x in xs {
        acc = acc + *x;
    }
    acc
}
```

- `@vectorize` 可在循环或函数上接受 `@vectorize`、`@vectorize(force)` 或 `@vectorize(width: N)`。
- `@unroll(N)` 与 `@unroll(full)` 仅适用于**循环**（`@no_unroll` 禁用展开）。
- 相互冲突的属性对（`@cold` + `@hot`、`@cold` + `@inline`、`@likely` + `@unlikely`、`@vectorize` + `@no_vectorize`、`@unroll` + `@no_unroll`）会发出 `W0402`。

### 测试 —— `@test`、`@property`、`@bench` {#testing-test-property-bench}

```verum
@test
fn foo_works() {
    assert_eq(1 + 1, 2);
}

@property
fn sort_is_idempotent(xs: List<Int>) {
    let once = sorted(&xs);
    let twice = sorted(&once);
    assert_eq(once, twice);
}

@property(runs = 500, seed = 0x1234)
fn reverse_involution(xs: List<Int>) {
    assert_eq(reversed(&reversed(&xs)), xs);
}

@bench
fn throughput_bench() {
    let _ = work(1024);
}
```

### 条件编译 —— `@cfg` {#conditional-compilation-cfg}

叠加在声明上的多个条件必须同时满足。和类型分支上的条件控制该分支是否存在。具名载荷字段上的条件控制构造器与模式匹配中可用的字段。

```verum
public type Packet is
    Data { always: Int, @cfg(target_os = "windows") extra: Bool }
    | @cfg(target_arch = "aarch64") @cfg(target_os = "windows") ArmWindows
    | @cfg(target_os = "macos") Darwin;
```

在 macOS 上，`Data` 只有一个字段且 `Darwin` 可用。在 Windows 上，`Data` 还包含 `extra`，且在 AArch64 上 `ArmWindows` 可用。

`@cfg` 不仅限于声明。它还可以门控**语句块**、**`implement` 块内的方法**，并可作为 **`Bool` 值**读取：

```verum
fn tune() {
    // 语句块：被排除的代码块既不编译也不做类型检查，
    // 因此可以引用仅特定平台存在的名称。
    @cfg(target_arch = "x86_64") {
        let _ = arch_prctl(ARCH_SET_FS, tcb);
    }

    // 值位置：谓词自身的真值。
    let wide: Bool = @cfg(target_pointer_width = "64");
}
```

被门控的代码块属于**语句**且不产生值，因此一连串 `@cfg` 语句块不能作为函数的尾部表达式：

```verum
// 错误 —— 函数体由两条语句组成，因此 `pick` 返回 Unit：
fn pick() -> Text {
    @cfg(target_os = "windows")      { ";" }
    @cfg(not(target_os = "windows")) { ":" }
}
```

请改用显式 `return` 语句（并在末尾为未列出的平台提供回退尾部表达式），或者在分支为值时将谓词提升至 `if` 表达式：

```verum
fn pick() -> Text {
    if @cfg(target_os = "windows") { ";" } else { ":" }
}

fn page_size() -> Int {
    @cfg(target_os = "linux") { return 4096; }
    @cfg(target_os = "macos") { return getpagesize(); }
    4096
}
```

在 `implement` 块内部，可直接按平台门控方法定义：

```verum
implement UnixStream {
    @cfg(target_os = "linux")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "macos")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "windows")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }
}
```

被排除的函数体会在类型检查之前被丢弃，因此可以使用仅目标平台专属的导入与内建操作。仅被门控代码块所需的导入也应附带对应的 `@cfg(...)`。

### 序列化辅助 {#serialisation-helpers}

```verum
type Message is {
    @serialize(rename = "user_id")
    id: Maybe<Int>,
    @skip_serialize
    internal_token: Text,
    payload: Bytes,
};
```

### 校验 {#validation}

```verum
type User is {
    @range(min = 1, max = 120)
    age: Int,
    @pattern("^[a-z0-9]+$")
    username: Text,
};
```

### 文档 {#documentation}

`///` 注释会脱糖为 `@doc("...")`。以编程方式生成文档时，可显式附加 `@doc("...")`。

### 程序提取 {#program-extraction}

```verum
// 将构造性证明提取为可运行代码（默认 Verum 目标）。
@extract
public fn double(n: Int) -> Int { n + n }

// 提取为 Lean 4 代码。
@extract(lean)
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// 将已验证规约绑定至运行时内建实现，同时保留
// 经过证明检查的表层签名。
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }
```

请参阅 **[验证 → 程序提取](/zh/docs/verification/program-extraction)** 与
**[参考 → 属性注册表](/zh/docs/reference/attribute-registry#program-extraction)**。

## 属性目标 {#attribute-targets}

每个已注册的属性都会指定其允许标注的 AST 目标（函数、类型、字段、变体、`implement` 块、协议、模块、循环、语句、表达式、参数或静态变量）。

编译器直接强制执行目标规则：

- 将 `@repr(...)` 应用于函数会在 `verum check`、`verum verify` 和 `verum run` 中**无条件拒绝**：

```verum
@repr(C)
fn invalid_target() {}
// error: `@repr` controls the memory layout of a TYPE and cannot be applied to a function
//   help: move it to the type declaration, or drop it
```

- 其他目标不匹配会发出 `W0401`（`@name is not valid on <target>`），未知属性名称会发出 `W0400`（在严格校验模式下发出 `W0402`），冲突会发出 `W0402`，重复使用不可重复属性会发出 `W0403`。

请参阅 **[属性注册表](/zh/docs/reference/attribute-registry)** 以获取每个属性的允许目标。

## 自定义属性 {#custom-attributes}

编译期处理函数使用标准元上下文（`AstAccess`、`TypeInfo`、`CompileDiag`、`Hygiene`）编写为 `meta fn` 声明，并通过 `@derive_macro("Name")`、`@tagged_literal("tag")` 或 `@interpolation_handler("name")` 注册。提示性属性也可以通过 `core.meta.attribute.Attribute` 直接检查。

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag};

@tagged_literal("hex")
public meta fn parse_hex(content: Text) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // 在编译期校验 `content`，并通过 `quote { ... }` 发射词法记号。
    quote { Bytes.from_hex($content) }
}
```

请参阅 **[元编程](/zh/docs/language/meta/overview)** 与
**[四种宏形式](/zh/docs/language/meta/macro-kinds)**，了解完整的注册与展开模型。

## 叠加 {#stacking}

多个属性可以自上而下叠加在同一声明上：

```verum
@cfg(feature = "gpu")
@verify(thorough)
@inline
public fn gpu_entry(n: Int) -> Int {
    n * 2
}
```

编译器会针对目标项逐一校验栈中的每个属性，并检查冲突与不可重复的重复项。
