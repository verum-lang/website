---
sidebar_position: 4
title: 属性注册表
description: "Verum 声明属性、有效目标、参数及验证规则的完整参考。"
locale: "zh"
canonicalId: "reference/attribute-registry"
canonicalSha256: "f23ee3426830ea74"
slug: "/zh/docs/reference/attribute-registry"
---

# 属性注册表 {#attribute-registry}

本文按用途列出了所有标准声明属性。每个表格均说明了属性的拼写形式、有效目标及其语义。

声明属性由解析器的属性验证器（`crates/verum_fast_parser/src/attr_validation.rs`）和标准属性注册表（`crates/verum_types/src/attr/standard.rs`）进行验证。`standard.rs` 中的每个属性以及编译器使用的规范属性和 `@builtin_*` 前缀，均可被 `attr_validation.rs` 识别。

:::caution{title="属性验证诊断码与未注册名称"}

解析器验证器针对声明属性会发出四种诊断码：

| 诊断码 | 含义 |
|------|---------|
| `W0400` | 未知属性（在默认模式下作为无操作警告接受）。 |
| `W0401` | 有效属性被置于不支持的目标上（例如将 `@inline` 放在字段上，或将 `@value` 放在函数上）。 |
| `W0402` | 同一项上出现冲突的属性对（`@cold` + `@hot`、`@cold` + `@inline`、`@likely` + `@unlikely`、`@vectorize` + `@no_vectorize`、`@unroll` + `@no_unroll`），或在严格模式（`allow_unknown = false`）下被拒绝的未知属性。 |
| `W0403` | 重复的不可重复属性（`@inline`、`@cold`、`@hot`、`@repr`、`@derive`、`@verify`、`@specialize`、`@align`、`@packed`、`@optimize`、`@test`、`@bench`、`@ignore`、`@profile`、`@feature`）。 |

此外，在流水线目标验证期间（`crates/verum_compiler/src/pipeline/phases_orchestration.rs::diagnose_attribute_targets`，由 `phase_type_check` 调用），函数上的 `@repr` 会被无条件拒绝并报编译错误。

**当前未注册的属性（会发出 `W0400`）：** 以下名称仅作为设计层面或不受支持的注解被记录在案，**未**在 `attr_validation.rs` 中注册：

- `@cap` — 不支持作为内置授权注解（参见[能力](/zh/docs/stdlib/security/capabilities)）。
- `@fuzz` — VCS 模糊测试框架注解（不在编译器的属性表中）。
- `@requires_runtime` — 未注册的运行时特性依赖标记（未实现；在源码中使用会发出 `W0400`）。
- `@tactic` — 证明策略通过策略语法声明，而非通过属性。
- `@vbc_direct_lowering` — 内部降级标记，并非已注册的源码属性。

**Verum 命名约定：** Verum 使用 `meta fn`、`meta name(...) { ... }`、`@derive_macro("Name")`、`@tagged_literal("tag")` 和 `@interpolation_handler("name")` 来声明宏——这些均已注册。请使用规范拼写 `@noreturn`、`@offset(N)` 和 `@ignore`。

:::

## 快速开始 {#quick-start}

在属性注册表检查的记录与辅助函数上组合使用 `@derive(Clone, PartialEq, Eq)`、`@repr(C)` 与 `@inline(always)`：

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type EndpointId is {
    zone: UInt16,
    node: UInt16,
};

@inline(always)
fn is_primary(ep: &EndpointId) -> Bool {
    ep.node == 0_u16
}

fn main() {
    let ep = EndpointId { zone: 1_u16, node: 0_u16 };
    assert(ep == ep.clone());
    assert(is_primary(&ep));
    print(f"attr-registry ok: {ep.zone}#{ep.node}");
}
```

## 派生 {#derive}

| 属性 | 目标 | 结果 |
| --- | --- | --- |
| `@derive(Clone)` | 具名值类型 | 使用其组件声明的操作重构该值。 |
| `@clone(copy)` | 派生 `Clone` 的类型中的具名字段 | 精确复制存储的值。要求其载体类型实现 `Copy`，并保留该字段声明的精化约束。 |
| `@derive(PartialEq)` | 具名值类型 | 使用各字段的实现生成结构化比较。 |
| `@derive(Eq)` | 具名值类型 | 生成结构化比较，并要求其组件实现 `Eq`。 |
| `@derive(Hash)` | 具名值类型 | 对字段以及和类型的当前判别标签进行哈希计算。 |
| `@derive(Ord)` | 非空项目记录 | 生成字典序比较。标准库通过针对 `Ord` 的覆盖实现（blanket implementation）提供 `PartialOrd`。 |
| `@derive(Default)` | 非空项目记录 | 根据其字段类型的默认值构造该记录。 |

项目中不受支持的派生会产生 `W0507`。需要 `Copy`、序列化、显示（display）或构建器（builder）的类型，除非通过工具注册的派生生成器构建，否则需要显式实现对应的契约。参见[派生协议实现](/zh/docs/language/meta/derives)。

## 布局 {#layout}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@repr(C)` | type | C 兼容布局，不对字段重新排序 |
| `@repr(transparent)` | type（单字段） | 与内部字段完全相同的布局 |
| `@repr(align(N))` | type | 强制按 `N` 字节对齐 |
| `@repr(packed)` | type | 字段之间无填充字节 |
| `@repr(UInt8)`, `@repr(UInt16)`, `@repr(UInt32)`, `@repr(UInt64)` | 和类型 | 选择判别标签的宽度（同样接受有符号的 `Int8`..`Int64`、`Byte`、`USize`/`ISize`，以及小写别名如 `u8`..`u64`） |
| `@align(N)` | type, field | 强制按 `N` 字节对齐 |
| `@packed` | type | 移除字段之间的填充字节（与 `@bitfield` 冲突） |
| `@bitfield` | type | 声明打包的位域容器（与 `@repr` 和 `@packed` 冲突） |
| `@bits(N)` | field | 为 `@bitfield` 类型中的字段指定位宽 `N` |
| `@offset(N)` | field | 在稀疏 `@bitfield` 布局中指定显式位偏移量 `N` |
| `@endian(big \| little \| native)` | type, field | 为多字节位域和序列化指定字节序 |
| `@register_block` | type | 标记内存映射的硬件寄存器块 |
| `@used` | static, const | 防止该符号被死代码消除 |

[类型布局查询](/zh/docs/language/type-properties)可以针对单个无符号 8 位、16 位或 32 位表示，推导出每个变体均包含数据的和类型的大小与对齐方式。第一个字段从下一个八字节边界开始。

## 验证 {#verification}

`@verify` 属性接受一个**语义策略**——底层求解器（单个适配器、组合策略等）是由能力路由器（capability router）选择的实现细节。各策略排列在一个严格单调的 ν-序数阶梯上；完整的阶梯及其操作语义请参阅 **[验证 → 渐进式验证](../verification/gradual-verification.md)**。

文法允许的完整集合如下：

| 属性 | 目标 | ν-序数 | 语义 |
|-----------|---------|:---------:|-----------|
| `@verify(runtime)` | fn, type | 0 | 仅进行运行时断言检查；不进行形式化证明 |
| `@verify(static)` | fn, type | 1 | 仅进行静态类型级验证 |
| `@verify(fast)` | fn, type | 2 | 针对快速验证进行优化（缩短超时的能力路由器）；在困难目标上可能会牺牲完备性 |
| `@verify(complexity_typed)` | fn, type | < ω (n) | 有界算术验证（V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀）；多项式时间；CI 预算 ≤ 30 s。用于密码学协议、实时系统与嵌入式系统 |
| `@verify(formal)` | fn, type | ω | 使用默认策略进行完整 SMT 验证（推荐的生产环境默认值） |
| `@verify(proof)` | fn, type | ω + 1 | 用户提供的策略块；由内核复核。优于 SMT 并支持归纳法。用于定理 / 基础引理 |
| `@verify(thorough)` | fn, type | ω · 2 | 最大完备性；带延长超时的组合策略竞速；强制要求 `decreases` / `invariant` / `frame` |
| `@verify(reliable)` | fn, type | ω · 2 + 1 | `thorough` + 跨求解器一致性：两个独立的求解器适配器必须均返回 UNSAT；任何分歧 → UNKNOWN |
| `@verify(certified)` | fn, type | ω · 2 + 2 | `reliable` + 证书物化、内核复核、多格式导出——导出 `.verum-cert`（Coq / Lean / Dedukti / Metamath）所必需 |
| `@verify(coherent_static)` | fn, type | ω · 2 + 3 | 弱操作相干性——α-证书 + 符号化 ε-声明；复杂度为 `\|P\|·\|φ\|` 的多项式级别；CI ≤ 60 s |
| `@verify(coherent_runtime)` | fn, type | ω · 2 + 4 | 混合操作相干性——α-证书 + 运行时 ε-监视器；迹有界（trace-bounded）；CI ≤ 5 min |
| `@verify(coherent)` | fn, type | ω · 2 + 5 | 严格操作相干性——α/ε 双向检查；单指数级；CI ≤ 30 min。用于需要完整操作相干性的安全关键代码 |
| `@verify(synthesize)` | fn, type | ≤ ω · 3 + 1 | 综合模式——生成满足规范的项而非仅检查它；能力路由器会分派至支持综合的适配器（基于 SyGuS） |
| `@framework(name, "citation")` | axiom, theorem, lemma | — | 将声明标记为借自外部框架的可信公理。由 `verum audit --framework-axioms` 列出。 |
| `@framework_translate(src, dst, "citation")` | axiom, theorem, lemma | — | 跨框架转换桥梁引用。 |

可以链式组合多个策略（`@verify([proof, static, runtime])`）来表达验证*回退链（fallback chain）*——最先成功的策略胜出；后续策略作为安全网，承接前面策略未能消解的验证义务。回退链按从左到右可信度递增（或从最先尝试到兜底信任）的顺序编写；内核侧的策略阶梯强制执行严格单调性，因此 `@verify([runtime, proof])` 会被视为格式错误的链而被拒绝。

## 安全性 {#safety}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@trusted` | fn | 标记函数尽管包含不安全操作但已验证为安全（受审计跟踪） |
| `@unsafe_fn` | fn | 标记函数需要不安全上下文 |
| `@must_use` / `@must_use("msg")` | fn, type | 若返回值未使用则发出警告 |
| `@must_consume` | type | `type linear` 的别名——值必须被精确消费一次 |
| `@must_handle` | type | 调用方必须处理的错误 / 结果类型 |
| `@noescape` | param | 将托管参数的借用限制在同步调用范围内 |
| `@unreachable` | match arm, expr | 说明该代码路径不可达 |
| `@pure` | fn | 断言无副作用的属性别名（推荐优先使用 `pure fn` 修饰符） |
| `@deterministic_fp` | fn | 逐比特可重现的浮点语义。将舍入模式锁定为向偶数舍入（round-to-nearest-even）；禁止 FMA 收缩；将 libm 调用限制为 `core.math.ieee754_deterministic`。默认对非确定性被调用方发出警告。 |
| `@deterministic_fp(strict)` | fn | 严格模式：任何对非 deterministic-fp 被调用方的调用都将成为编译期错误而非警告。 |
| `@constant_time` | fn | 将密码学代码路径标记为恒定时间 |

注意：纯函数状态规范上应在函数签名中使用 **`pure fn`** 关键字修饰符（由 `verum_types::computational_properties` 在编译期以零运行时开销追踪），而非 `@pure`。参见 **[语言特性 → 属性](/zh/docs/language/attributes)**。

## 程序提取 {#program-extraction}

`@extract*` 属性用于标记构造性证明和定理，以便由 `verum extract` 执行**程序提取**：生成的文件包含该函数在所选目标语言中的*计算内容*。这不同于 `verum export`，后者导出用于外部证明器复核的*证明证书*。

### 参数文法 {#argument-grammar}

```text
extract_attr_call    = "(" extract_args? ")"
extract_args         = ( extract_target | realize_kwarg )
                     | extract_target "," realize_kwarg
extract_target       = "verum" | "ocaml" | "lean" | "coq"
realize_kwarg        = "realize" "=" string_literal
```

`realize=` 关键字参数会短路体部综合路径——生成器会生成一个轻量包装器，直接委托给所命名的原生函数。这保留了经过验证的表面签名，同时将提取出的脚手架绑定到手写的运行时原语（如密码学存根、内联原语包装器或外部系统调用）。

### 属性表 {#attribute-table}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@extract` | fn, theorem, lemma, corollary | 在默认目标（`verum`）中提取为可运行程序。 |
| `@extract(<target>)` | 同上 | 提取到 `verum` \| `ocaml` \| `lean` \| `coq`。 |
| `@extract(realize="fn")` | 同上 | 将已验证的表面签名绑定到原生函数 `fn`，而非进行综合。默认目标 = `verum`。 |
| `@extract(<target>, realize="fn")` | 同上 | 显式目标与原生绑定的组合。 |
| `@extract_witness` | theorem | 仅从构造性存在性证明中发射存在性见证（witness）；证明义务在 Verum 验证阶梯中消解，不再重新发射。 |
| `@extract_witness(<target>)` | theorem | 同上，带显式目标。 |
| `@extract_witness(realize="fn")` | theorem | 将见证绑定到原生函数。 |
| `@extract_witness(<target>, realize="fn")` | theorem | 完整组合。 |
| `@extract_contract` | 精化类型 fn | 在提取的代码中将精化约束保留为运行时契约检查。 |
| `@extract_contract(<target>)` | 同上 | 带显式目标。 |
| `@extract_contract(realize="fn")` | 同上 | 绑定到原生原语的契约包装器。 |
| `@extract_contract(<target>, realize="fn")` | 同上 | 完整组合。 |

单个声明可以携带多个 `@extract*` 属性——每个属性都会在其对应目标的目录中生成一个独立文件。

### 输出路径 {#output-paths}

`verum extract` 会为每个（声明，目标）对写入一个文件：

| 目标 | 路径 | 可复核工具 |
|--------|------|-----------------|
| `verum` | `extracted/<name>.vr` | `verum check` |
| `ocaml` | `extracted/<name>.ml` | `dune build` / OCaml 5.x |
| `lean`  | `extracted/<name>.lean` | `lake build` / Lean 4 |
| `coq`   | `extracted/<name>.v` | `coqc` / Coq 8.x |

可通过 `verum extract --output <dir>` 覆盖父目录。

### 示例 {#examples}

```verum
// 默认 Verum 提取 —— 可由 `verum check` 复核。
@extract
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// 带完整函数体的 OCaml 提取。
@extract(ocaml)
public fn double(n: Int) -> Int { n + n }

// 仅提取见证（Coq）。
@extract_witness(coq)
public theorem isqrt(n: Int { n >= 0 }) -> Int
    ensures result * result <= n
{ ... }

// 跨 FFI 边界保留契约的提取。
@extract_contract(ocaml)
public fn safe_divide(a: Int, b: Int { b != 0 }) -> Int { a / b }

// 将已验证的规范绑定到运行时内联原语包装器。
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }

// Coq 目标与原生绑定组合。
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }

// 同一已验证定义的多目标部署。
@extract(verum)
@extract(coq)
@extract(lean)
public theorem div_uniqueness(
    a: Int,
    b: Int { b != 0 }
) -> Int { a / b }
```

关于完整指南——包括覆盖率矩阵、审计追踪、常见陷阱以及构建流水线集成——请参阅 **[验证 → 程序提取](/zh/docs/verification/program-extraction)**。

项目级默认值和逐模块覆盖配置位于 `verum.toml` 的 `[verify]` 节中——参见 **[参考 → verum.toml](/zh/docs/reference/verum-toml#verify-formal-verification)**。

## FFI 与平台 {#ffi-and-platform}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@extern("C")` | fn, extern block | C 链接方式 |
| `@extern("C", calling_convention = "X")` | fn | 覆盖调用约定 |
| `@export` / `@export("C")` | fn | 为 FFI 导出符号 |
| `@import(from = "lib", name = "sym")` | fn | 导入外部符号 |
| `@link(name = "lib", kind = static \| dylib)` | module | 链接外部库 |
| `@calling_convention(C \| stdcall \| ...)` | fn | 指定函数调用约定 |
| `@no_mangle` | fn, static | 为链接保留原始符号名 |
| `@link_name("name")` | fn | 覆盖链接器符号名 |
| `@link_section("name")` | fn | 将符号放置到指定的 ELF / Mach-O / PE 节中 |
| `@ownership(transfer_to = "ptr")` / `@ownership(transfer_from = "ptr")` | ffi item | 边界处的所有权转移 |
| `@ownership(borrow)` / `@ownership(shared)` | ffi item | 跨越边界的借用或共享所有权 |
| `@console` | `fn main` | Windows PE `/SUBSYSTEM:CONSOLE`（默认值；在非 Windows 平台上忽略） |
| `@gui` | `fn main` | Windows PE `/SUBSYSTEM:WINDOWS`（无控制台窗口；在非 Windows 平台上忽略） |

## 目标、调度与并发 {#target-dispatch-and-concurrency}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@device(cpu)` | fn | 在 CPU 上运行（默认） |
| `@device(gpu)` | fn | 通过 GPU 降级路径路由 |
| `@kernel` | fn | 标记为具有内核启动语义的 GPU 内核 |
| `@differentiable(wrt = "x, y", mode = ...)` | fn | 启用自动微分（实验性） |
| `@thread_local` | static, const | 每线程局部存储 |
| `@lock_level(level = N)` | type | 为防止死锁声明锁序级别 |
| `@deadlock_detection(enabled = ..., timeout = ...)` | fn, module | 启用运行时死锁检测 |
| `@naked` | fn | 省略函数序言与尾声（仅限汇编跳板函数） |
| `@interrupt` | fn | 标记中断处理程序 |
| `@intrinsic("name")` | fn | 将声明绑定到编译器提供的 VBC（Verum 字节码）内联原语 |

## 优化 {#optimisation}

### 内联 {#inlining}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@inline` | fn | 建议内联（由编译器决定——等价于 `@inline(suggest)`） |
| `@inline(always)` | fn | 强制在每个调用点内联 |
| `@inline(never)` | fn | 禁止内联（用于冷错误路径） |
| `@inline(release)` | fn | 仅在发布构建中内联；在调试构建中按 `suggest` 处理 |
| `@hot` | fn | 标记为热路径；优化与布局时优先倾向于此（与 `@cold` 冲突） |
| `@cold` | fn | 标记为冷路径；优化与布局时避开此路径（与 `@hot` 和 `@inline` 冲突） |
| `@likely` | expr, match arm | 分支预测提示——很可能执行（与 `@unlikely` 冲突） |
| `@unlikely` | expr, match arm | 分支预测提示——极少执行（与 `@likely` 冲突） |

### 循环与向量化 {#loops-vectorisation}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@unroll(N)` | loop | 将循环展开 `N` 次迭代（与 `@no_unroll` 冲突） |
| `@unroll(full)` | loop | 完全展开循环 |
| `@no_unroll` | loop | 禁止循环展开（与 `@unroll` 冲突） |
| `@vectorize` | loop, fn | 启用自动向量化（默认——等价于 `@vectorize(auto)`） |
| `@vectorize(force)` | loop, fn | 强制向量化；若循环无法向量化则发出诊断信息 |
| `@vectorize(width: N)` | loop, fn | 可选的 SIMD 宽度提示（例如 4、8、16）；与模式正交 |
| `@simd` / `@simd(prefer)` / `@simd(never)` | loop, fn | `@vectorize` 的 SIMD 向量化别名 |
| `@no_vectorize` | loop, fn | 完全禁用向量化（与 `@vectorize` 冲突） |
| `@no_alias` | loop, fn, param | 断言指针之间不存在别名 |
| `@ivdep` | loop | 断言不存在跨迭代的数据依赖 |
| `@parallel` | loop | 标记为并行循环执行 |
| `@reduce(op)` | loop | 声明归约运算符（`add`、`multiply`、`min`、`max`、`bitand`、`bitor`、`bitxor`、`and`、`or` 或对应的运算符记号） |
| `@prefetch(access = read \| write, locality = N)` | stmt, expr | 缓存预取提示；`locality` 取值为 0–3（0 = 流式；3 = 高时间局部性） |
| `@assume(expr)` | stmt, expr | 提供优化假设谓词 |
| `@access_pattern(sequential \| random \| streaming)` | field, expr | 为布局 / 预取优化声明访问模式 |

### 代码生成 {#code-generation}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@optimize(none \| size \| speed \| balanced)` | fn, module | 覆盖优化级别 |
| `@multiversion` | fn | 生成多个版本以用于 CPU 特性调度 |
| `@cpu_dispatch(features)` | fn | 按目标特性分派表 |
| `@target_cpu("name")` | fn, module | 针对特定 CPU 编译（例如 `"native"`、`"znver3"`、`"apple-m1"`） |
| `@target_feature("+f1,-f2")` | fn | 启用或禁用特定 CPU 特性 |
| `@black_box` | expr | 优化屏障，防止通过基准测试值进行常量折叠 |
| `@optimize_barrier` | stmt | 防止编译器跨语句重排 |
| `@const_eval` / `@const_fold` / `@const_prop` | fn | 强制执行编译期求值 / 折叠 / 传播 |
| `@deterministic_fp` / `@deterministic_fp(strict)` | fn | 逐比特可重现的浮点语义——参见[安全性](#safety) |

### LTO 与链接 {#lto-linkage}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@no_lto` | fn, module | 从链接时优化（LTO）中排除 |
| `@lto(always)` | fn, module | 即使在调试构建中也强制执行 LTO |
| `@lto(thin)` | fn, module | 对此编译单元使用 Thin LTO |
| `@visibility(hidden \| default \| protected)` | fn | 符号可见性 |
| `@linkage(external \| internal \| private \| weak \| linkonce \| linkonce_odr \| common \| available_externally)` | fn | 细粒度链接属性（`weak` / `linkonce*` / `common` 会合并重复项） |
| `@weak` | fn | `@linkage(weak)` 的简写 |
| `@noreturn` | fn | 函数永不返回（触发 panic、中止或死循环） |
| `@section("name")` | fn | 将符号放置到指定的链接器节中 |

### PGO（性能剖析引导优化）与模块控制 {#pgo-profile-guided-optimisation-and-module-control}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@profile(application \| systems \| research)` | module | 声明模块的语言配置文件 |
| `@feature(enable: ["..."])` | module | 为模块启用可选语言特性 |
| `@no_implicit_prelude` | module | 禁用隐式前导模块（prelude）导入 |
| `@frequency(N)` | fn | 在没有 PGO 数据可用时手动提供的预期每秒调用次数 |
| `@branch_probability(P)` | expr, match arm | 手动提供的分支采纳概率（`0.0`–`1.0`） |

### 执行层级约束 {#tier-discipline}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@llvm_only` / `@llvm_only(reason = "...")` | fn | 函数无法在 Tier 0 VBC（Verum 字节码）解释器中运行；`--tier=interpret` 会拒绝到达该函数的调用 |
| `@vbc_direct_lowering` | fn（内联原语） | 未注册的内部标记（非面向用户的属性；在源码中使用会发出 `W0400`） |
| `@requires_runtime` | fn | 未注册的标记（未实现；在源码中使用会发出 `W0400`） |

## 测试 {#testing}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@test` | fn（无参数） | 注册为单元测试；当且仅当不触发 panic 返回时通过 |
| `@property` | fn（带类型参数） | 基于属性的测试——测试框架传入随机输入（默认 256 次），失败时自动收缩（shrink）。参见 **[工具链 → 基于属性的测试](/zh/docs/tooling/property-testing)**。 |
| `@property(runs = N)` | fn | 覆盖单个属性的迭代次数（正整数）。 |
| `@property(seed = 0x…)` | fn | 固定单个确定性种子以便用于 CI 或复现问题。 |
| `@test_case(args…)` | fn（位置参数） | 将测试参数化。重复该属性可展开为多个独立测试用例，支持 `Int`、`Bool`、`Text` 和 `Float` 字面量。 |
| `@ignore` / `@ignore("reason")` | fn | 在常规运行中跳过；可通过 `--include-ignored` 或 `--ignored` 重新启用。 |
| `@should_panic` / `@should_panic(expected = "...")` | fn | 仅当测试触发 panic 时才通过（可选地匹配消息子串）。 |
| `@bench` / `@bench(group)` | fn | 注册为基准测试——参见 **[工具链 → 基准测试](/zh/docs/tooling/testing#benchmarking)**。 |
| `@fuzz` | fn | VCS 模糊测试框架标记（未在解析器验证器中注册；会发出 `W0400`）。 |

## 条件编译 {#conditional-compilation}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@cfg(feature = "X")` | any | 若特性 `X` 已启用则包含 |
| `@cfg(target_os = "X")` | any | 目标操作系统守卫（`"linux"`、`"macos"`、`"windows"` 等） |
| `@cfg(target_arch = "X")` | any | 目标架构守卫（`"x86_64"`、`"aarch64"` 等） |
| `@cfg(debug_assertions)` / `@cfg(debug)` / `@cfg(test)` | any | 调试或测试构建守卫 |
| `@cfg(not(X))`, `@cfg(any(...))`, `@cfg(all(...))` | any | 布尔谓词组合子 |

## 参数、序列化与验证 {#parameters-serialization-and-validation}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@unused` | param, field, item | 静默未使用警告 |
| `@must_use` | fn, type | 若结果被丢弃则发出警告 |
| `@validate(min_length = N, max_length = N, min = X, max = Y)` | type, field | 验证约束 |
| `@range(min = X, max = Y)` | field | 数值范围约束 |
| `@length(min = N, max = N, exact = N)` | field | 文本或集合长度约束 |
| `@pattern("regex")` | field | 正则表达式约束 |
| `@custom(validator_path)` | type, field | 自定义验证器函数 |
| `@serialize(rename = "...", as = ..., with = path)` | type, field, variant | 自定义序列化 |
| `@deserialize(rename = "...", default = ..., with = path)` | type, field | 自定义反序列化 |
| `@skip_serialize` | field | 序列化时排除该字段 |
| `@skip_deserialize` | field | 反序列化时排除该字段 |
| `@rename(name = "...")` | field, variant | 替代的序列化名称 |
| `@flatten` | field | 在序列化时内联嵌套字段 |
| `@default` / `@default(expr)` | field, variant | 反序列化缺失时使用的默认值 |
| `@flag("-x")` / `@positional` | field | `ShellRender` 命令行参数标记 |

## 元系统注册 {#meta-system-registration}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@derive_macro("Name")` | `meta fn` | 注册自定义派生宏处理器 |
| `@tagged_literal("tag")` | `meta fn` | 注册编译期带标签字面量处理器（`tag#"..."`） |
| `@interpolation_handler("name")` | `meta fn` | 注册安全字符串插值处理器（`name"..."`） |
| `@const_eval` | fn | 强制编译期求值 |
| `@llvm_only` | fn | 无法在 VBC（Verum 字节码）解释器中运行 |

## 文档 {#documentation}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@doc("...")` | any（可重复） | 文档注释（`///` 会去糖为 `@doc`） |
| `@deprecated(since = "...", use = "...", reason = "...")` | any | 将项标记为已弃用 |
| `@experimental` | any | 将 API 标记为实验性 / 不稳定 |
| `@todo` / `@todo("...")` | any（可重复） | 标记未完成的实现 |

## 协议与杂项 {#protocols-and-miscellaneous}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@std` / `@std(Group)` | fn | 自动提供标准上下文 |
| `@specialize` / `@specialize(negative = ..., rank = N)` | impl | 协议实现特化 |
| `@marker` | protocol | 将协议标记为标记协议（无方法） |
| `@auto` | protocol | 为符合条件的类型自动实现协议 |
| `@sealed` | protocol, type | 禁止外部实现或扩展 |
| `@prototype` | fn, module | 为快速原型开发启用宽松类型推导 |
| `@internal` | any | 仅供内部使用（从生成的文档中排除） |
| `@universe_poly` | fn, type | 将声明标记为宇宙多态（universe-polymorphic） |
| `@sync_cleanup` | type | 同步清理语义 |
| `@cap(name = "X", domain = "Y")` | fn | 未注册 / 不支持作为内置授权注解；参见[能力限制](/zh/docs/stdlib/security/capabilities)。 |

## Lint 抑制 / 提升 {#lint-suppression-promotion}

用于 `verum lint` 的源码内严重级别覆盖。第一个参数为规则名称（对应 `[lint.severity]` 的键）；`reason = "..."` 为可选参数，建议填写。

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@allow("rule", reason = "...")` | any（可重复） | 在该项的源码跨度内抑制指定规则的诊断信息 |
| `@deny("rule")` | any（可重复） | 在该项的源码跨度内将指定规则强制设为**错误** |
| `@warn("rule")` | any（可重复） | 将指定规则强制设为**警告** |

示例：

```verum
@allow("redundant-refinement", reason = "为文档保留")
type Always is Int{ self >= 0 || self < 0 };

@deny("todo-in-code")
public fn release_critical() { ... }

@warn("deprecated-syntax")
fn experimental() { ... }
```

出现重叠时，最具体（源码跨度最小）的抑制规则胜出；源码内属性始终优先于 `[lint.severity]` 和 CLI 标志。参见 **[参考 → Lint 配置 → 优先级栈](/zh/docs/reference/lint-configuration#precedence-stack)**。

## Diakrisis 建议性属性 {#diakrisis-advisory-attributes}

这些属性沿 Diakrisis 基础维度注解函数、定理和类型。它们属于*建议性*属性——编译器会直接接受它们而无需硬编码分派，语义解析位于 `core/meta/diakrisis_attrs.vr` 中，以便下游工具（审计、IDE、验证阶梯）对其进行检查。

请注意，此处的 `@effect(<kind>)` 是 Diakrisis 建议性分类器——它独立于 Verum 推导出的**计算属性**（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`）和运行时**上下文**（`using [...]`）。

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@effect(<kind>)` | fn, theorem | Diakrisis 建议性分类器。分类包括：`pure` \| `io` \| `state` \| `async` \| `exception`（别名 `exn`） \| `nondet`（别名 `non_det`） \| `quantum`。 |
| `@infinity_category(<level>)` | type | (∞,∞)-范畴层级：整数 \| `omega` \| `omega_omega`。 |
| `@autopoietic(epsilon = <str>, depth = <int>)` | fn | ε-不动点坐标 + 有限深度逼近预算。 |
| `@ludic_design` | type, value | 将值标记为 ludics 设计（惰性求值的证明树）。 |
| `@cut_elimination` / `@cut_elimination(bound = <int>)` | fn, theorem | 切消（cut-elimination）步数上界（默认 1000）。 |

示例：

```verum
@effect(io)
public fn read_config() -> Result<Config, Error> { ... }

@infinity_category(omega)
public type Topos is { ... };

@autopoietic(epsilon = "ε_construct", depth = 32)
public fn fold_autonomy(seed: Genome) -> Organism { ... }

@ludic_design
@cut_elimination
public theorem cut_admissible() -> Bool { ... }

@cut_elimination(bound = 100)
public theorem fast_cut() -> Bool { ... }
```

### 读取建议性属性 {#reading-advisory-attributes}

通过 `Attribute.name()` 和 `Attribute.span()` 读取名称和源码跨度。`first_arg()` 和 `get_arg(index)` 按源码顺序借用参数。缺失的参数、负索引或越界索引均返回 `Maybe.None`。`AttributeArg.is_named()` 用于区分具名参数和位置参数。`has_name(name)`、`as_ident()`、`as_string()` 和 `as_int()` 用于检查参数的名称和值类型。

`get_named_arg(name)` 借用第一个匹配的具名参数。`named_args()` 和 `positional_args()` 保留源码顺序（包括重复项）。`as_key_values()` 返回拥有所有权的名称和借用的值；`into_key_values()` 消费该属性以生成拥有所有权的键值对。两者均保留重复名称并忽略位置参数条目。

`as_ident_list()` 按源码顺序从位置参数和具名参数中复制标识符值，跳过字符串字面量和数字。

`core.meta.diakrisis_attrs` 中的建议性解析器（`parse_effect_attr`、`parse_infinity_category`、`parse_autopoietic`、`parse_ludic_design`、`parse_cut_elimination`）会保留传入的源码跨度。例如，向 `parse_effect_attr` 传入标识符 `ExN` 会产生 `DiakrisisEffectKind.Exception`，而传入相同拼写的字符串字面量则会返回 `Maybe.None`。可通过 `kind()`、`level()`、`epsilon()` 与 `depth()` 或 `bound()` 读取已验证的值。

## 自定义属性 {#custom-attributes}

用户自定义的编译期处理器使用 `meta fn` 编写，并通过 `@derive_macro("Name")`、`@tagged_literal("tag")` 或 `@interpolation_handler("name")` 注册（参见 **[语言特性 → 元编程](/zh/docs/language/meta/overview)**）。也可以像 `core.meta.diakrisis_attrs` 那样，使用 `core.meta.attribute` 直接从 `Attribute` 值中解析建议性分类器。

## 另请参阅 {#see-also}

- **[语言特性 → 属性](/zh/docs/language/attributes)** — 用法级指南。
- **[语言特性 → 元编程](/zh/docs/language/meta/overview)** — 编写元函数与处理器。
- **[参考 → 元函数](/zh/docs/reference/meta-functions)** — 表达式位置的 `@name(...)` 函数。
- **[参考 → 文法](/zh/docs/reference/grammar-ebnf#2-2-visibility-and-attributes)** — 属性文法产生式。
