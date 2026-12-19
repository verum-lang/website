---
sidebar_position: 5
title: 多阶段引用模板
description: 运行生成元函数的元函数——跨阶段引用、`lift` 与 `$$` 转义。
locale: "zh"
canonicalId: "language/meta/staging"
canonicalSha256: "5b83b5d2ca73bf6e"
slug: "/zh/docs/language/meta/staging"
---

# 多阶段引用模板 {#multi-stage-quoting}

在常规元编程中，处于**阶段 1**（stage 1）的 `meta fn` 会生成运行在**阶段 0**（stage 0，即程序本身）的代码。对于派生宏、简单 DSL 以及大多数编译期代码生成来说，这已经足够了。但有时这还不够。

Verum 支持 **N 阶段引用模板（N-stage quoting）**——元函数本身可以生成另一个元函数，后者再生成下一个元函数，依此类推。每增加一个阶段，都会为编译期工作拆分打开新的方式，但同时也会增加概念复杂度。本页介绍何时需要多于一个阶段、如何管理额外的阶段追踪，以及编译器如何跟踪跨越阶段边界的引用。

## 阶段概览 {#stages-at-a-glance}

| 阶段  | 运行位置与内容                                                   |
|:-----:|------------------------------------------------------------------|
| 0     | 运行期 —— 用户执行的目标程序                                     |
| 1     | 编译期 —— 元函数、派生展开、属性宏                               |
| 2     | 元-元期（Meta-meta）—— 生成元函数的元函数                        |
| 3     | 元-元-元期（Meta-meta-meta）—— 极少需要；保留给扩展编写场景      |

普通的 `meta fn` 处于阶段 1。其函数体可以包含面向阶段 0 的 `quote { ... }` 块。当元函数返回时，返回的 `TokenStream` 会被拼接到阶段 0 的代码中。

`meta(2) fn` 处于阶段 2。其函数体可以包含面向阶段 1 的 `quote(2) { ... }` 块。在阶段 2 的 `quote` 内部，你可以嵌套一个阶段 1 的 `quote`——这正是编写“生成元函数的元函数”的方式。

## 何时值得使用多阶段 {#when-multi-stage-is-worth-it}

绝大多数元编程任务只需要一个阶段。只有在真正存在两级代码生成需求时，才应该使用 `meta(2)`：

- **生成宏的库** —— 库导出一个 `@declare_codec<Proto>()` 元函数，用户希望借此定义专门针对该协议的自定义 `@derive(Codec)` 风格宏。
- **用于性能的分阶段求值** —— 在编译期生成一个特化的元函数，使其自身在后续构建阶段进一步细化（这在机器学习框架中很常见：先按形状特化核函数，随后再融合算子遍）。
- **生成策略的证明脚本** —— `meta(2) fn` 生成一个策略组合子，供证明引擎在阶段 1 针对特定目标运行。

如果你无法指出其中某一项需求，通常只需要单阶段的 `meta fn`。多阶段引用模板会带来实打实的认知负担。

## 声明多阶段函数 {#declaring-a-multi-stage-function}

```verum
meta(2) fn generator_for<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();

    quote(2) {
        // 这里是阶段 2，产出阶段 1 的代码。
        meta fn inner() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            // 这里是阶段 1，产出阶段 0 的代码。
            quote {
                fn make_${lift(name)}() -> ${lift(name)} {
                    ${lift(name)} { ... }
                }
            }
        }
    }
}
```

由外向内阅读这段代码：

1. `meta(2) fn generator_for<T>` 在编译期运行。
2. 它返回一个 `quote(2)` —— 这些 Token 在拼接后会成为一个 `meta fn`（阶段 1）。
3. 该 `meta fn` 在编译期被调用时，会返回一个 `quote`，拼接后成为阶段 0 的函数。

## 跨阶段引用 {#cross-stage-references}

需要重点留意的记账规则是：阶段 N 绑定的值如何能在阶段 $(N - 1)$ 的 `quote` 内部使用。规则如下：

> 阶段 N 的绑定在阶段 $(N - 1)$ 的 `quote` 内部是**不可见的**，除非你显式地将其跨越阶段边界传输过去。

有两种操作可以跨阶段传输值：

### `lift(value)` — 值转 Token {#lift-value-value-into-tokens}

`lift` 将一个编译期值转换为字面量 Token。该值必须实现 `Quotable`。

```verum
meta fn staged() -> TokenStream {
    let x = compute_at_compile_time();   // 阶段 1 绑定
    quote {
        let y = ${lift(x)};              // x 的值被固化为
                                         //   阶段 0 的字面量
    }
}
```

对于大多数类型，`${lift(x)}` 与 `${x}` 等价；但 `lift` 让跨阶段传输显得更加明确。在多阶段代码中建议优先使用 `lift`，以保持阶段边界清晰可读。

### `$(stage N){ expr }` — 跨阶段求值拼接 {#stage-n-expr-cross-stage-evaluation-splice}

这是通用形式。`$(stage N){ expr }` 在阶段 N 对 `expr` 求值，并将结果拼接到外围的 `quote` 中。当阶段明确时（通常是上一相邻阶段），可简写为 `${expr}`。

```verum
meta(2) fn outer() -> TokenStream {
    let fields = compute_fields();   // 阶段 2 绑定

    quote(2) {
        meta fn generated() -> TokenStream {
            let f_list = $(stage 2){ lift(fields) };
                                     // 在阶段 2 求值，
                                     // 将字面量 f_list 拼接进
                                     // 阶段 1 的元函数体
            quote {
                $[for f in f_list { ${f.to_tokens()} }]
            }
        }
    }
}
```

### `$$var` — 跨单层阶段边界的原始 Token {#var-raw-tokens-across-one-stage-boundary}

当你想从外层阶段向内层 `quote` 拼接一棵 **Token 树**（而不是一个值）时，`$$var` 会执行一层阶段反转义（unescape）。每多一个 `$`，就剥离一层阶段。

```verum
meta(2) fn replicate(body: TokenStream) -> TokenStream {
    quote(2) {
        meta fn inner() -> TokenStream {
            quote {
                $$body          // 这些 Token 来自阶段 2，
                                //   原封不动地进入阶段 0
            }
        }
    }
}
```

一个常见错误是在双层嵌套的 `quote` 中直接写 `$body` 并期待传入 Token —— 这会报错，因为 `$body` 查找的是阶段 1 的绑定，而不是阶段 2 的绑定。

## 阶段不匹配错误 {#stage-mismatch-errors}

编译器会跟踪每一个绑定和每一次拼接所处的阶段。阶段不匹配会以 `MacroError` 抛出，诊断信息会同时指出两侧的绑定。常见情形如下：

| 错误                                                 | 修复方法                                         |
|------------------------------------------------------|--------------------------------------------------|
| 在阶段 0 中以 `${x}` 引用阶段 2 的值                 | 使用 `${lift(x)}` 或 `$(stage 2){ x }`           |
| 用 `$x` 将阶段 1 Token 拼接进阶段 0                  | 使用 `$$x`，或先在阶段 1 计算后再 `lift`         |
| 在 `quote { ... }` 内部于阶段 0 调用 `TypeInfo.…`    | 将调用移到 `quote { ... }` 外部                  |
| 在 `expr` 未实现 `Quotable` 时使用 `$expr`           | 为该类型实现 `Quotable`，或使用 `lift`           |

## `lift` 的限制 {#lift-limits}

并非所有值都能被 lift。编译器要求类型实现 `Quotable`——所有内置字面量类型、`TokenStream`、`Ident` 以及任意 `List<T: Quotable>` 都已实现该协议——但没有规范 Token 形式的对象则不行。你无法 `lift`：

- 函数指针或闭包（没有源码形式）。
- `&T` 或 `&checked T`（引用没有编译期值）。
- 不透明句柄（文件描述符、互斥锁等）。

失败的 lift 会报告 `MacroError`，指向出错的 `lift(...)` 调用，并指明缺少 `Quotable` 实现的类型。解决方法几乎总是：在 lift 之前提取出相关的可序列化信息——例如，lift 类型的数字 ID，而不是类型本身。

## 分阶段与卫生性 {#staging-and-hygiene}

每个阶段都有其独立的卫生上下文。在阶段 1 的 `quote` 中引入的标识符对阶段 0 不可见，除非在跨阶段点通过拼接显式将其传输过去。

```verum
meta(2) fn cross_hygiene() -> TokenStream {
    let outer_name = Hygiene.gensym("outer");

    quote(2) {
        meta fn inner() -> TokenStream using [Hygiene] {
            let inner_name = Hygiene.gensym("inner");
            quote {
                let ${lift(outer_name)} = 1;   // 外层阶段 2
                let $inner_name = 2;           // 内层阶段 1
                // ${outer_name} 与 $inner_name
                // 保证是两个截然不同的绑定。
            }
        }
    }
}
```

## 调试多阶段代码 {#debugging-multi-stage-code}

分阶段错误向来晦涩难查；编译器为你提供了三种工具：

1. **`verum build --show-expansions`** 会转储构建中每个 `quote` 展开后的源码，并保留阶段信息，使你能精确看到拼接是如何跨越阶段边界的。
   *（尚未实现——当前该标志会被作为意外参数拒绝。）*

2. **`StageInfo.current_stage()` / `StageInfo.quote_target_stage()`** 返回当前所处阶段以及外围 `quote` 将被拼接到的目标阶段。可以在元函数体中调用它们，并通过 `CompileDiag.emit_note(...)` 输出结果来核对当前位置。这两个方法都是真实可用的——`StageInfo` 是一个 `context`，与 `TypeInfo`、`AstAccess`、`Hygiene` 及 `CompileDiag` 一同声明，包含二十四个方法——其中包括 `max_stage()`、`quote_depth()`、`is_valid_transition(from, to)`、`stage_unique_ident(base)`、`generation_chain()`，以及四个阶段限制方法（`stage_iteration_limit`、`stage_recursion_limit`、`stage_memory_limit`、`stage_timeout_ms`）。较短的名称 `current()` 和 `target()` 不可用。

3. **阶段不匹配诊断** 会指出你当前所处的阶段、试图生成的阶段、期望的阶段以及修复提示。此处的旧文档曾声称会提供**四个源码跨度（span）**——拼接点、绑定点、各自所处阶段以及修复建议。实际上该诊断只携带**一个**可选的源码跨度；三个阶段编号和提示都包含在消息文本中，而非独立的跨度里。

## 实战示例 — 分阶段特化 {#practical-example-a-staged-specialisation}

一个神经网络库对外暴露 `@specialise_for(shape)` 属性，用于在编译期生成前向传播函数的类型特化版本。该宏本身接收一个形状（shape）参数，然后生成一个可在运行期构建中进一步特化的元函数：

```verum
@proc_macro_attribute(specialise_for)
pub meta(2) fn specialise_for(
    shape: List<Int>,
    f: FnAst
) -> TokenStream
    using [TypeInfo, AstAccess, Hygiene]
{
    quote(2) {
        // 针对该形状特化的阶段 1 元函数。
        meta fn generated_for_shape() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            let tile = pick_tile_size($(stage 2){ lift(shape) });
            quote {
                fn specialised_forward(input: ${lift_type(shape)})
                    -> ${lift_type(shape)}
                {
                    // 带有 tile = $tile 的形状专用核函数。
                    ${lift(expand_kernel(shape, tile))}
                }
            }
        }

        // 立即调用生成的元函数。
        @generated_for_shape
    }
}
```

用法：

```verum
@specialise_for([32, 64, 64, 256])
fn forward(input: Tensor) -> Tensor { ... }
```

在编译期，`specialise_for` 会生成一个阶段 1 的元函数 `generated_for_shape`，并立即对其进行展开，产出一个针对所选分块（tile）大小固化好的阶段 0 函数 `specialised_forward`。原始的 `forward` 会保留作为正确性测试的参考实现；而特化变体则用于生产环境运行。

## 参见 {#see-also}

- **[编译模型](./compilation-model)** — 阶段如何融入多遍编译流水线。
- **[引用模板与卫生性](./quote-and-hygiene)** — 单阶段引用模板（最常见场景）。
- **[Token 流 API](./token-api)** — 用于在阶段之间传递值的类型。
- **[诊断信息](./error-codes)** — 阶段不匹配与 lift 失败的诊断。
