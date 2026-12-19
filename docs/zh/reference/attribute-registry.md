---
sidebar_position: 4
title: 属性注册表
description: "Verum 文档：属性注册表。"
locale: "zh"
canonicalId: "reference/attribute-registry"
canonicalSha256: "684481ebfec38ec2"
slug: "/zh/docs/reference/attribute-registry"
---

# 属性注册表 {#attribute-registry}

所有标准属性均按用途分类整理。每行列出属性名、有效目标（target）以及一句话语义说明。

:::caution{title="其中有二十四个目前尚未实现"}
我们已通过将文档中记录的每个属性逐一送入编译器进行检验（每个属性一个测试文件，并在同一次运行中加入 `@zzq_control_absent` 与 `@inline` 作为对照）：

    已测试 92 个文档记录的属性
    其中 24 个报告 `warning<W0400>: unknown attribute`

它们同样未出现在编译器的标准属性表中，因此没有任何地方实现它们：

`@access_pattern` `@autopoietic` `@bit_offset` `@branch_probability`
`@cap` `@cpu_dispatch` `@cut_elimination` `@device` `@effect`
`@extract` `@extract_contract` `@extract_witness` `@frequency` `@fuzz`
`@infinity_category` `@lto` `@ludic_design` `@meta_macro` `@no_lto`
`@no_return` `@reduce` `@requires_runtime` `@tactic`
`@vbc_direct_lowering`

未知属性会产生一条**警告**而非错误，因此书写这些属性会静默地成为空操作：代码仍可编译，但该属性不会产生任何效果。这一点对 `@cap` 尤为重要——请参阅关于[能力](/zh/docs/stdlib/security/capabilities)的说明。

### 属性覆盖情况 {#attribute-coverage}

上述测试仅检验了本页列出的 92 个属性。如果对全站所有 ```` ```verum ```` 代码块重复该测试——共 145 个属性，每个属性一个探测文件，且每个文件中都加入 `@zzq_control_nonsense` 以便让失效探测以名称显式暴露，而不是静默归零——结果会触发 **77 条警告**，其中 47 个写在属性位置（另外 30 个是类似 `@stringify(x)` 的元函数调用，它们并非属性，作为属性使用时本就预期会触发警告）。这 47 个中有 11 个已在上方列出；其余 36 个出现在站内其他未向读者给出警告的页面上：

`@admissibility_certificate` `@arch_corpus` `@assign_to`
`@bridge_encoding` `@bridge_foundation` `@bridge_tier`
`@context_adaptive_literal` `@corecursive` `@current_location`
`@declarative` `@deterministic` `@display` `@generated_for_shape`
`@grad` `@interpolation_handler` `@lift` `@meta` `@mtac`
`@mtac_decision` `@plan` `@println` `@proc_macro`
`@proc_macro_attribute` `@proc_macro_derive` `@repeat`
`@retracted_as_of` `@runtime` `@serde` `@specialise_for`
`@suffixed_literal` `@suppress` `@tactic_provider` `@tag` `@theorem`
`@traced` `@trigger`

该列表中有几个并非缺失的属性，而是借用了其他语言的词汇。`@proc_macro`、`@proc_macro_derive`、`@proc_macro_attribute` 和 `@declarative` 是 Rust 用于声明宏的术语。Verum 使用 **`meta` 修饰符**来声明宏，并且这一语法在当前即可正常编译使用：

```verum
meta fn twice(x: Int) -> Int { x + x }      // 编译无错误无警告
```

`grammar/verum.ebnf` 对此有明确表述——“User-defined macros (declared with `meta`)”——且根本不存在 `proc_macro` 产生式。源码树中唯一的 `proc_macro_*` 是 LLVM 绑定 crate 内部使用的 **Rust** 派生宏。

`@repr` 是对照组唯一标记为未测试的探测项：在函数上使用它会触发目标错误，从而在未知属性检查之前中止。将其重新放到类型上（它本应作用于类型）再次测试时，对照组正常触发，且 `@repr(C)` 没有任何警告，因此它是已知属性。至此 145 个属性全部测试完毕，无一遗漏。

此外还有十三个属性此前因另一原因被报为未知：它们已经注册，但遗漏在解析器自身的列表中，导致编译器称其未知而注册表却认识它们。这些问题现已修复（`@trusted`、`@linkage`、`@section`、`@ownership`、`@visibility`、`@weak` 以及另外七个），且 `make check-parser-attrs` 会防止这两个列表再次脱节。
:::

## 派生 {#derive}

| 属性 | 目标 | 结果 |
| --- | --- | --- |
| `@derive(Clone)` | 名义值类型 | 使用其成员声明的操作重建该值。 |
| `@clone(copy)` | 派生了 `Clone` 的类型的命名字段 | 精确复制存储的值。要求其载体类型满足 `Copy`，并保留该字段声明的精化约束。 |
| `@derive(PartialEq)` | 名义值类型 | 使用字段实现生成结构化比较。 |
| `@derive(Eq)` | 名义值类型 | 生成结构化比较，并要求其成员满足 `Eq`。 |
| `@derive(Hash)` | 名义值类型 | 对字段进行哈希计算；对于和类型，还会对当前激活的判别式（discriminator）进行哈希。 |
| `@derive(Ord)` | 非空积记录（product record） | 生成字典序比较。标准库通过针对 `Ord` 的全覆盖实现（blanket implementation）提供 `PartialOrd`。 |
| `@derive(Default)` | 非空积记录 | 根据各字段类型的默认值构造该记录。 |

在项目中使用不受支持的派生会产生 `W0507`。需要 `Copy`、序列化、显示或构造器（builder）的类型需要显式实现对应的契约。请参阅[派生示例](/zh/docs/language/meta/derives)。

## 布局 {#layout}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@repr(C)` | type | C 兼容布局，不进行字段重排 |
| `@repr(transparent)` | type（单字段） | 与内部字段完全相同的布局 |
| `@repr(align(N))` | type | 强制对齐到 N |
| `@repr(packed)` | type | 字段之间无填充字节 |
| `@repr(u8)`、`@repr(u16)`、`@repr(u32)`、`@repr(u64)` | 和类型 | 选择判别式的位宽。 |

对于每个变体都携带数据的和类型，当其采用单一无符号 8 位、16 位或 32 位表示时，[类型布局查询](/zh/docs/language/type-properties)可以推导出该和类型的大小与对齐方式。第一个字段从下一个八字节边界开始。

## 验证 {#verification}

`@verify` 属性接受一个**语义策略**——底层求解器（单一适配器、组合求解器等）属于实现细节，由能力路由器（capability router）选择。各策略排列在一个严格单调的 ν-序数阶梯上；完整的阶梯及其操作语义请参阅**[验证 → 渐进式验证](../verification/gradual-verification.md)**。

语法允许的完整策略集合如下：

| 属性 | 目标 | ν-序数 | 语义 |
|-----------|---------|:---------:|-----------|
| `@verify(runtime)`           | fn, type | 0          | 仅运行时断言检查；不进行形式化证明 |
| `@verify(static)`            | fn, type | 1          | 仅静态类型级验证 |
| `@verify(fast)`              | fn, type | 2          | 面向快速验证优化（能力路由器采用更短的超时限制）；在困难目标上可能牺牲完备性 |
| `@verify(complexity_typed)`  | fn, type | < ω (n)    | 有界算术验证（V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀）；多项式时间；CI 预算 ≤ 30 s。适用于密码学协议、实时系统、嵌入式场景 |
| `@verify(formal)`            | fn, type | ω          | 使用默认策略进行完整 SMT 验证（推荐的生产环境默认选项） |
| `@verify(proof)`             | fn, type | ω + 1      | 用户提供的策略（tactic）块；由内核重新核验。强于 SMT 并允许归纳法。适用于定理 / 基础引理 |
| `@verify(thorough)`          | fn, type | ω · 2      | 最大完备性；带扩展超时的组合竞速（portfolio race）；强制要求 `decreases` / `invariant` / `frame` |
| `@verify(reliable)`          | fn, type | ω · 2 + 1  | `thorough` + 跨求解器一致性：两个独立的求解器适配器必须都返回 UNSAT；任何分歧 → UNKNOWN |
| `@verify(certified)`         | fn, type | ω · 2 + 2  | `reliable` + 证书物化、内核重新检查、多格式导出——导出 `.verum-cert`（Coq / Lean / Dedukti / Metamath）所必需 |
| `@verify(coherent_static)`   | fn, type | ω · 2 + 3  | 弱操作一致性——α-证书 + 符号 ε-声明；复杂度为 `\|P\|·\|φ\|` 的多项式级别；CI ≤ 60 s |
| `@verify(coherent_runtime)`  | fn, type | ω · 2 + 4  | 混合操作一致性——α-证书 + 运行时 ε-监视器；迹有界（trace-bounded）；CI ≤ 5 min |
| `@verify(coherent)`          | fn, type | ω · 2 + 5  | 严格操作一致性——α/ε 双向检查；单指数级别；CI ≤ 30 min。适用于要求完整操作一致性的安全关键代码 |
| `@verify(synthesize)`        | fn, type | ≤ ω · 3 + 1 | 综合模式——生成满足规范的项而非检查已有实现；能力路由器分派至支持综合的适配器（基于 SyGuS） |
| `@verify(assume)`            | fn, type | —          | 逃生通道——信任程序员；**不执行任何验证**。位于阶梯之外；仅当证明义务已通过验证流水线之外的手段确立时（人工审查、外部工具链、基础公理）方可使用。通过 `verum audit --assumptions` 进行审计追踪 |
| `@framework(name, "citation")` | axiom, theorem, lemma | — | 将陈述标记为借用自外部框架的可信公理。`name` 为框架标识符（标识符语法）；字符串为人类可读的引用出处（论文 / URL / 章节）。通过 `verum audit --framework-axioms` 呈现以供供应链审查。 |

可以将多个策略串联（`@verify([proof, static, runtime])`），以表达验证*回退链*——最先成功的策略胜出；后续策略则充当安全网，用于处理前面策略未能消解的证明义务。回退链按从左到右、可信度由高到低的顺序书写；内核侧的策略阶梯强制执行严格单调性，因此 `@verify([runtime, proof])` 会被视为良构性错误的链而被拒绝（运行时回退永远不能增强证明）。

## 安全性 {#safety}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@trusted` | fn | 将函数标记为尽管包含 unsafe 操作但已验证安全（受审计追踪） |
| `@unsafe_fn` | fn | 将函数标记为需要 unsafe 上下文 |
| `@must_use` | fn, type, param | 若返回值未使用则发出警告 |
| `@unreachable` | match arm, expr | 标明该代码路径不可达 |
| `@deterministic_fp` | fn | 按位可复现的浮点语义。将舍入模式锁定为向最近偶数舍入（round-to-nearest-even）；禁止 FMA 融合收缩（即使在支持 FMA 的目标上，代码生成也会分别发出 mul+add）；将 libm 调用限制为 `core.math.ieee754_deterministic`（源自 CORE-MATH 的精确舍入超越函数）。默认对调用非确定性浮点函数发出警告（便于渐进式迁移）。 |
| `@deterministic_fp(strict)` | fn | 严格模式：任何对非确定性浮点函数的调用都将直接报错而非仅发出警告。适用于共识路径、CPTP 步进 Lindbladian 动力学以及 STARK 轨迹生成。 |

注意：纯函数状态在函数签名中使用 **`pure fn`** 关键字形式（由 `verum_types::computational_properties` 作为 0 ns 编译期属性进行检查），而不是属性。规范语法请参阅**[语言 → 属性](/zh/docs/language/attributes)**。

## 程序提取 {#program-extraction}

`@extract*` 属性将构造性证明与定理标记为由 `verum extract` 进行**程序提取**：生成的文件包含函数在选定目标语言中的*计算内容*。这不同于 `verum export`，后者导出用于由外部证明器重新检查的*证明证书*。

### 参数语法 {#argument-grammar}

```text
extract_attr_call    = "(" extract_args? ")"
extract_args         = ( extract_target | realize_kwarg )
                     | extract_target "," realize_kwarg
extract_target       = "verum" | "ocaml" | "lean" | "coq"
realize_kwarg        = "realize" "=" string_literal
```

`realize=` 关键字参数会短路体综合路径——生成器会生成一段薄包装代码，委托给同名的原生函数。这既保留了经过验证的表层签名，又将提取出的脚手架绑定到手写的运行时原语（加密存根、内建原语包装器、外部系统调用）。

### 属性表 {#attribute-table}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@extract` | fn, theorem, lemma, corollary | 提取为默认目标（`verum`）中的可运行程序。 |
| `@extract(<target>)` | 同上 | 提取为 `verum` \| `ocaml` \| `lean` \| `coq`。 |
| `@extract(realize="fn")` | 同上 | 将经过验证的表层接口绑定到原生函数 `fn`，而非进行综合。默认目标 = `verum`。 |
| `@extract(<target>, realize="fn")` | 同上 | 显式目标与原生绑定的组合。 |
| `@extract_witness` | theorem | 仅从构造性存在性证明中提取存在见证（witness）；证明义务在 Verum 验证阶梯中消解，而不会重新发射。 |
| `@extract_witness(<target>)` | theorem | 同上，指定显式目标。 |
| `@extract_witness(realize="fn")` | theorem | 将见证绑定到原生函数。 |
| `@extract_witness(<target>, realize="fn")` | theorem | 完整组合形式。 |
| `@extract_contract` | 带精化类型的 fn | 在提取出的代码中将精化约束保留为运行时契约检查。 |
| `@extract_contract(<target>)` | 同上 | 指定显式目标。 |
| `@extract_contract(realize="fn")` | 同上 | 将契约包装器绑定到原生原语。 |
| `@extract_contract(<target>, realize="fn")` | 同上 | 完整组合形式。 |

单个声明可以带有多个 `@extract*` 属性——每个属性都会在其对应目标的目录中生成一个独立文件。

### 输出路径 {#output-paths}

`verum extract` 为每对（声明，目标）写入一个文件：

| 目标 | 路径 | 重新核验工具 |
|--------|------|-----------------|
| `verum` | `extracted/<name>.vr` | `verum check` |
| `ocaml` | `extracted/<name>.ml` | `dune build` / OCaml 5.x |
| `lean`  | `extracted/<name>.lean` | `lake build` / Lean 4 |
| `coq`   | `extracted/<name>.v` | `coqc` / Coq 8.x |

可使用 `verum extract --output <dir>` 覆盖父目录。

### 示例 {#examples}

```verum
// 默认的 Verum 提取——可由 `verum check` 重新核验。
@extract
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// 提取为完整函数体的 OCaml 代码。
@extract(ocaml)
public fn double(n: Int) -> Int { n + n }

// 仅提取见证（Coq）。
@extract_witness(coq)
public theorem isqrt(n: Int { n >= 0 }) -> Int
    where (Int { result * result <= n })
{ ... }

// 跨 FFI 边界保留契约的提取。
@extract_contract(ocaml)
public fn safe_divide(a: Int, b: Int { b != 0 }) -> Int { a / b }

// 将经过验证的规范绑定到运行时内建原语包装器。
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }

// Coq 目标与原生绑定的组合。
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }

// 单一已验证定义的多目标部署。
@extract(verum)
@extract(coq)
@extract(lean)
public theorem div_uniqueness(
    a: Int,
    b: Int { b != 0 }
) -> Int { a / b }
```

完整指南——覆盖矩阵、审计追踪、常见陷阱与构建流水线集成——请参阅**[验证 → 程序提取](/zh/docs/verification/program-extraction)**。

项目级默认值与模块级覆盖配置位于 `verum.toml` 的 `[verify]` 节中——请参阅**[参考 → verum.toml](/zh/docs/reference/verum-toml#verify-formal-verification)**。

## FFI {#ffi}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@extern("C")` | fn, extern block | C 链接约定 |
| `@extern("C", calling_convention = "X")` | fn | 覆盖调用约定 |
| `@ownership(transfer_to = "caller" \| "callee")` | ffi item | 边界处的所有权转移 |
| `@ownership(borrow = [...])` | ffi item | 参数仅被借用，不转移所有权 |

## 目标与分派 {#target-dispatch}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@device(cpu)` | fn | 在 CPU 上运行（默认，通常隐式） |
| `@device(gpu)` | fn | 路由至 MLIR GPU 流水线——在 Phase 7 触发 `VbcToMlirGpuLowering` |
| `@kernel` | fn | 标记为 GPU 内核（隐含 `@device(gpu)`），具备核函数启动语义 |
| `@differentiable` | fn | 在 Phase 4a 自动微分中综合一个 VJP 伴随函数 |
| `@thread_local` | static | 线程局部存储 |
| `@naked` | fn | 无序言 / 尾声代码（仅用于汇编跳板） |
| `@intrinsic("name")` | fn | 编译器提供的原语（前置声明） |

## 优化 {#optimisation}

### 内联 {#inlining}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@inline`            | fn | 建议内联（由编译器决定——等价于 `@inline(suggest)`） |
| `@inline(always)`    | fn | 强制在每个调用点内联 |
| `@inline(never)`     | fn | 禁止内联（例如用于冷错误路径） |
| `@inline(release)`   | fn | 仅在 release 构建中内联；在 debug 构建中按 `suggest` 处理 |
| `@hot`               | fn | 标记为热路径；使优化 / 布局向其倾斜 |
| `@cold`              | fn | 标记为冷路径；使优化 / 布局避开它 |
| `@likely`            | branch | 分支预测提示——大概率跳转（taken-likely） |
| `@unlikely`          | branch | 分支预测提示——小概率跳转（taken-unlikely） |

### 循环与向量化 {#loops-vectorisation}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@unroll`             | loop | 无参数形式请求完全展开——等价于 `@unroll(full)` |
| `@unroll(N)`          | loop | 精确展开 `N` 次迭代 |
| `@unroll(full)`       | loop | 完全展开循环 |
| `@no_unroll`          | loop | 阻止循环展开 |
| `@vectorize`          | loop | 启用自动向量化（默认——等价于 `@vectorize(auto)`） |
| `@vectorize(force)`   | loop | 强制向量化；若循环无法向量化则发出诊断信息 |
| `@simd(prefer)`       | loop | 尝试向量化，若不安全则回退到标量执行 |
| `@simd(never)` / `@no_vectorize` | loop | 完全禁用向量化 |
| `@vectorize(width: N)` | loop | 可选的宽度提示（例如 4、8、16）；与模式正交 |
| `@no_alias`           | loop | 断言循环体内的指针不存在别名冲突 |
| `@ivdep`              | loop | 断言不存在跨迭代数据依赖（Intel 风格提示） |
| `@parallel`           | loop | 标记为自动并行化 |
| `@reduce(op)`         | loop | 声明归约运算符（`add` / `multiply` / `min` / `max` / `bitand` / `bitor` / `bitxor` / `and` / `or`；运算符形式 `+` / `*` / `&` / `|` / `^` / `&&` / `||` 解析为相同的变体） |
| `@prefetch(read \| write, locality: N)` | expr | 缓存预取提示；`locality` 取值为 0–3（0 = 流式 / 无时间局部性；3 = 高时间局部性） |
| `@access_pattern(sequential \| random \| streaming)` | field, expr | 为布局 / 预取优化声明访问模式 |

### 代码生成 {#code-generation}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@optimize(none \| size \| speed \| balanced)` | fn | 为该函数覆盖全局优化级别 |
| `@multiversion`         | fn | 为 CPU 特性分派生成多个版本 |
| `@cpu_dispatch(features)` | fn | 按目标特性生成分派表 |
| `@target_cpu("name")`   | fn, module | 强制指定目标 CPU（例如 `"znver3"`、`"apple-m1"`） |
| `@target_feature("+f1,-f2")` | fn | 启用 / 禁用特定的 CPU 特性 |
| `@black_box`            | fn, expr | 优化屏障——阻止常量折叠穿透该值 |
| `@const_eval` / `@const_fold` / `@const_prop` | fn | 分别强制编译期求值 / 伴随优化折叠 / 激进常量传播 |
| `@deterministic_fp` / `@deterministic_fp(strict)` | fn | 按位可复现的浮点语义——请参阅[安全性](#safety) |

### LTO 与链接 {#lto-linkage}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@no_lto`              | fn, module | 从链接时优化（LTO）中排除 |
| `@lto(always)`         | fn, module | 即使在 debug 构建中也强制启用 LTO |
| `@lto(thin)`           | fn, module | 对该单元使用 Thin LTO |
| `@visibility(hidden \| default \| protected)` | fn, static | 符号可见性 |
| `@linkage(external \| internal \| private \| weak \| linkonce \| linkonce_odr \| common \| available_externally)` | fn, static | 细粒度链接属性。`weak` / `linkonce*` / `common` 允许多个定义（由链接器合并）；其余选项要求单一定义。 |
| `@weak`                | fn, static | `@linkage(weak)` 的简写 |
| `@naked`               | fn | 不发射序言 / 尾声代码（汇编级控制） |
| `@used`                | fn, static | 即使看起来未被引用也保留该符号 |
| `@no_return`           | fn | 函数永不返回（触发 panic / 中止 / 死循环） |
| `@link_section("name")` | fn, static | 放入指定的 ELF / Mach-O / PE 节区 |
| `@no_mangle`           | fn, static | 禁用名称修饰（name mangling） |
| `@link_name("name")`   | fn, static | 覆盖链接器符号名称 |

### PGO（性能剖析引导优化） {#pgo-profile-guided-optimisation}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@profile`                   | fn | 标记为进行性能剖析（插桩 Pass 收集计数） |
| `@profile("name")`           | fn | 在命名分组下进行性能剖析（隔离冷 / 热路径报告） |
| `@frequency(N)`              | fn | 人工指定的每秒预期调用次数；在没有 PGO 数据时优化器将其视作先验真值 |
| `@branch_probability(P)`     | branch | 人工指定的分支跳转概率（`0.0`–`1.0`） |

### 内存布局 {#memory-layout}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@align(N)`            | type, field | 强制对齐到 `N` 字节 |
| `@bit_offset(N)` / `@bits(N)` | bitfield | 位级偏移放置 / 位宽 |
| `@endian(little \| big)` | type, field | 序列化字节序 |
| `@section(idx)`        | static | 放入非默认的链接器节区索引 |
| `@register_block` / `@register_offset(N)` | type | 内存映射 I/O 布局 |
| `@bitfield`            | type | 声明紧凑位域记录 |

### 层级纪律 {#tier-discipline}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@vbc_direct_lowering` | fn（内建原语） | 内建原语函数直接降级为 VBC 操作码，而不建立常规调用帧。用于 `core/intrinsics/runtime/` 中的时间 / CPU / 休眠原语；用户不应手动应用此属性。 |
| `@llvm_only`           | fn | 函数无法在 VBC 解释器（Tier 0）中运行。编译器会拒绝执行流可到达该函数的 `--tier=interpret` 运行。 |
| `@requires_runtime`    | fn | 声明对特定运行时特性的依赖（例如异步运行时、GPU 分派）；未能提供时将产生带类型的链接期诊断信息。 |

## 测试 {#testing}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@test` | fn（无参数） | 注册为单元测试；当且仅当其返回且未触发 panic 时通过 |
| `@property` | fn（带类型参数） | 基于性质的测试（property-based test）——测试框架每次调用喂入 N 个随机输入（默认为 100），并在失败时执行集成缩减（integrated shrinking）。请参阅**[工具链 → 性质测试](/zh/docs/tooling/property-testing)**。 |
| `@property(runs = N)` | fn | 覆盖单个性质测试的迭代次数（正整数）。 |
| `@property(seed = 0x…)` | fn | 固定单一确定性随机种子——适用于 CI 以及复现特定失败用例。 |
| `@test_case(args…)` | fn（位置参数） | 参数化测试。重复添加该属性会将函数展开为 `fn_name[0]`、`fn_name[1]`……每个用例作为独立测试条目运行。参数接受 `Int`、`Bool`、`Text`、`Float` 字面量（及其取负形式）。 |
| `@ignore` / `@ignored` | fn | 在正常运行时跳过。在 `--format pretty` 中显示为 `… ignored`。可通过 `--include-ignored`（运行全部）或 `--ignored`（仅运行被忽略的测试）重新启用。 |
| `@bench` | fn | 注册为基准测试——测试框架标志（`--warm-up-time`、`--measurement-time`、基线等）请参阅**[工具链 → 基准测试](/zh/docs/tooling/testing#benchmarking)**。 |
| `@bench(group)` | fn | 将该基准测试关联到指定分组（在报告中展示并保留在 JSON/CSV 输出中）。 |
| `@fuzz` | fn | 注册为模糊测试目标（VCS 模糊测试基础设施——与 PBT 不同）。 |


## 条件编译 {#conditional-compilation}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@cfg(feature = "X")` | any | 若启用特性 X 则包含 |
| `@cfg(target_os = "X")` | any | 操作系统守卫 |
| `@cfg(target_arch = "X")` | any | 体系结构守卫 |
| `@cfg(debug_assertions)` | any | 仅限 debug 模式 |
| `@cfg(not(X))`、`@cfg(any(...))`、`@cfg(all(...))` | any | 逻辑组合 |

## 参数与字段 {#parameters-fields}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@unused` | param | 抑制未使用参数警告 |
| `@must_use` | fn, type, field | 若返回值被丢弃则发出警告 |
| `@validate(min = X, max = Y)` | field | 派生精化约束 |
| `@validate(matches = rx#"...")` | field | 正则表达式校验 |
| `@serialize(rename = "...", skip, skip_if_null)` | field | 序列化控制 |
| `@deserialize(default, alias = "...")` | field | 反序列化控制 |

## 元编程 {#meta}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@const expr` | expr | 强制编译期求值 |
| `@meta_macro` | meta fn | 暴露为可调用的 `@name(...)` 宏 |
| `@tactic` | meta fn | 暴露为证明策略（proof tactic） |
| `@llvm_only` | fn | 无法在 VBC 解释器中运行 |
| `@requires_runtime` | fn | 需要特定的运行时特性 |

## 文档 {#documentation}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@doc("...")` | any | 文档注释 |
| `@doc(hidden)` | any | 从生成的文档中排除 |
| `@deprecated(since = "...", note = "...")` | any | 标记为已弃用 |

## 杂项 {#miscellaneous}

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@std` | any | 标准库标记 |
| `@internal` | any | 仅限内部使用（会被 `verum doc` 忽略） |
| `@specialize` | impl | 特化实例 |
| `@universe_poly` | fn, type | 启用宇宙多态（universe polymorphism） |
| `@cap(name = "X", domain = "Y")` | fn | 不作为内置授权注解受支持；请参阅[能力限制](/zh/docs/stdlib/security/capabilities)。 |

## Lint 抑制与升降级 {#lint-suppression-promotion}

用于 `verum lint` 的源码内严重性覆盖。第一个参数是**字符串字面量**形式的规则名称（kebab-case，与 `[lint.severity]` 键完全一致）；`reason = "..."` 目前为可选参数但建议填写。

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@allow("rule", reason = "...")` | fn, type, theorem/lemma/corollary, axiom, module-level | 为该条目源码跨度（source span）内的所有内容抑制指定规则的诊断信息 |
| `@deny("rule")` | 同上 | 将该条目跨度内所有内容中该规则的级别强制设为 **error** |
| `@warn("rule")` | 同上 | 将该规则的级别强制设为 **warning** |

示例：

```verum
@allow("redundant-refinement", reason = "kept for documentation")
type Always is Int{ true };

@deny("todo-in-code")
public fn release_critical() { … }

@warn("deprecated-syntax")
fn experimental() { … }
```

发生重叠时，最具体（源码跨度最小）的抑制规则胜出；源码内属性始终优先于 `[lint.severity]` 与 CLI 标志。请参阅**[参考 → Lint 配置 → 优先级栈](/zh/docs/reference/lint-configuration#precedence-stack)**。

## Diakrisis Part B 建议性属性 {#diakrisis-part-b-advisory-attributes}

这些属性沿 Diakrisis 基础维度标注函数 / 定理 / 类型。它们是*建议性的*——编译器不会据此进行分派；它们由 `core/meta/diakrisis_attrs.vr` 中的元函数校验，并在不导致语法膨胀的前提下暴露给下游工具链（审计、IDE、未来的验证阶梯）。

| 属性 | 目标 | 语义 |
|-----------|---------|-----------|
| `@effect(<kind>)` | fn, theorem | 计算副作用分类器。类别：`pure` \| `io` \| `state` \| `async` \| `exception`（别名 `exn`） \| `nondet`（别名 `non_det`） \| `quantum`。 |
| `@infinity_category(<level>)` | type | (∞,∞)-范畴层级。层级：整数 \| `omega` \| `omega_omega`。 |
| `@autopoietic(epsilon = <str>, depth = <int>)` | fn | ε-不动点坐标 + 有限深度近似预算（Theorem 141.T）。 |
| `@ludic_design` | type, value | 将值标记为 ludics 设计（惰性求值的证明树）。 |
| `@cut_elimination[(bound = <int>)]` | fn, theorem | 切消（cut-elimination）步数上界。默认为 1000。 |

示例：

```verum
// 被分类为执行 IO 的函数。
@effect(io)
public fn read_config() -> Result<Config, Error> { ... }

// (∞, 1)-范畴类型标记（Lurie HTT 层级）。
@infinity_category(omega)
public type Topos is { ... };

// 带深度 32 截断的自创生（autopoietic）递归计算。
@autopoietic(epsilon = "ε_construct", depth = 32)
public fn fold_autonomy(seed: Genome) -> Organism { ... }

// 使用默认切消上界（1000）的 Ludics 证明设计。
@ludic_design
@cut_elimination
public theorem cut_admissible() -> Bool { ... }

// 面向紧张 CI 预算的显式更低上界。
@cut_elimination(bound = 100)
public theorem fast_cut() -> Bool { ... }
```

**架构说明**：这些属性属于建议性标记，而非编译器分派原语。它们遵循*类型化属性（typed-attrs）保留用于编译器内部分派*的原则而位于元系统中。校验逻辑位于元函数 `parse_effect_attr`、`parse_infinity_category`、`parse_autopoietic`、`parse_ludic_design`、`parse_cut_elimination` 中（均在 `core/meta/diakrisis_attrs.vr` 内）。

### 读取建议性属性 {#reading-advisory-attributes}

通过 `Attribute.name()` 和 `Attribute.span()` 读取名称和源码跨度。`first_arg()` 与 `get_arg(index)` 按源码顺序借用参数。缺失参数、负索引或越界索引会返回 `Maybe.None`。`AttributeArg.is_named()` 用于区分命名参数与位置参数。`has_name(name)`、`as_ident()`、`as_string()` 和 `as_int()` 用于检查参数的实际名称和值种类。

`get_named_arg(name)` 借用第一个匹配的命名参数。`named_args()` 与 `positional_args()` 各自保留匹配条目的顺序，包括重复项。`as_key_values()` 返回拥有所有权的名称和借用的值。若要在属性离开作用域后仍保留完整的键值对，请使用 `into_key_values()` 消费该属性。这两种操作均会保留重复名称并省略位置参数条目。

`as_ident_list()` 按源码顺序复制位置参数和命名参数的标识符值。重复的标识符会保留各自位置。字符串字面量和数字会被跳过。返回的名称在属性离开作用域后仍然可用。

建议性解析器会保留传入的源码跨度。例如，将标识符 `ExN` 传入 `parse_effect_attr` 会产生规范类别 `DiakrisisEffectKind.Exception`。具有相同拼写的字符串字面量则会返回 `Maybe.None`。根据具体属性，可通过 `kind()`、`level()`、`epsilon()`、`depth()` 或 `bound()` 读取已校验的值。

## 自定义属性 {#custom-attributes}

通过 `@meta_macro` 由用户自定义（请参阅**[语言 → 元编程](/zh/docs/language/meta/overview)**）。

上述 Diakrisis Part B 建议性属性本身也是通过同一套元宏基础设施实现的——用户无需修改编译器即可在同级元模块中添加自己的分类器。

## 另请参阅 {#see-also}

- **[语言 → 属性](/zh/docs/language/attributes)**——用法层面的指南。
- **[语言 → 元编程](/zh/docs/language/meta/overview)**——编写自定义属性。
- **[参考 → 语法](/zh/docs/reference/grammar-ebnf#2-2-visibility-and-attributes)**——完整的属性分类（编译器内部 vs 元系统）。
